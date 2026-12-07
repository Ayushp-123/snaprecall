from __future__ import annotations

import hashlib
import logging
import math
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import chromadb
from rank_bm25 import BM25Okapi

from extractors import (
    TextExtractionError,
    build_preview,
    chunk_document_segments,
    resolve_upload_path,
)
from schemas import (
    DocumentRecord,
    SearchResultItem,
    record_from_metadata,
    resolve_parent_doc_id,
)

logger = logging.getLogger(__name__)

_VALID_DOC_ID_RE = re.compile(r"^[A-Za-z0-9_.:-]{1,128}$")
_RAW_CODE_TOKEN_RE = re.compile(r"\w+(?:[@.:/-]\w+)*", re.UNICODE)
_CAMEL_PART_RE = re.compile(
    r"[A-Z]?[a-z]+|[A-Z]+(?=[A-Z][a-z]|[^a-zA-Z]|$)|[0-9]+"
)


def _sigmoid(logit: float) -> float:
    clamped = max(-30.0, min(30.0, float(logit)))
    return 1.0 / (1.0 + math.exp(-clamped))


class RerankerService:
    """Optional lazy-loaded CrossEncoder reranker with graceful offline fallback."""

    def __init__(
        self,
        model_name: str = "cross-encoder/ms-marco-MiniLM-L6-v2",
        enabled: bool = True,
    ) -> None:
        self.model_name = model_name
        self.enabled = bool(enabled)
        self._model: Any = None
        self._load_failed = False

    @property
    def is_ready(self) -> bool:
        return self._model is not None

    def _ensure_model(self) -> Any:
        if not self.enabled or self._load_failed:
            return None
        if self._model is None:
            try:
                import torch
                from sentence_transformers import CrossEncoder

                try:
                    self._model = CrossEncoder(
                        self.model_name,
                        activation_fn=torch.nn.Identity(),
                        local_files_only=True,
                    )
                except OSError:
                    self._model = CrossEncoder(
                        self.model_name,
                        activation_fn=torch.nn.Identity(),
                    )
            except Exception as exc:
                logger.warning(
                    "CrossEncoder '%s' unavailable (%s); falling back to RRF ranking.",
                    self.model_name,
                    exc,
                )
                self._load_failed = True
                return None
        return self._model

    def score_pairs(self, query: str, texts: list[str]) -> list[float] | None:
        """Score (query, candidate_text) pairs via CrossEncoder and normalize to (0, 1)."""
        if not self.enabled or not texts:
            return None
        model = self._ensure_model()
        if model is None:
            return None
        try:
            pairs = [(query, text) for text in texts]
            raw_logits = model.predict(pairs, show_progress_bar=False)
            return [_sigmoid(float(val)) for val in raw_logits]
        except Exception as exc:
            logger.warning(
                "CrossEncoder prediction failed (%s); falling back to RRF ranking.",
                exc,
            )
            return None


class EmbeddingService:
    """Sentence-transformers wrapper using all-MiniLM-L6-v2 with normalized embeddings."""

    def __init__(self, model_name: str = "all-MiniLM-L6-v2") -> None:
        self.model_name = model_name
        self._model: Any = None

    @property
    def is_ready(self) -> bool:
        return self._model is not None

    def warmup(self) -> None:
        """Load the sentence-transformer model into memory if not yet initialized."""
        if self._model is None:
            from sentence_transformers import SentenceTransformer

            self._model = SentenceTransformer(self.model_name)

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        """Encode input strings into L2-normalized dense embedding vectors."""
        self.warmup()
        vectors = self._model.encode(
            texts,
            normalize_embeddings=True,
            convert_to_numpy=True,
            show_progress_bar=False,
        )
        return vectors.tolist()


def tokenize_lexical(text: str) -> list[str]:
    """Tokenize text preserving exact code symbols (e.g. WinMain@16, ERR_4092) plus sub-parts."""
    if not text:
        return []

    tokens: list[str] = []
    for match in _RAW_CODE_TOKEN_RE.finditer(text):
        raw = match.group(0)
        lowered = raw.lower()
        tokens.append(lowered)

        sub_seen: set[str] = {lowered}
        if any(sep in raw for sep in "@._:/-"):
            for part in re.findall(r"[^\W_]+", raw, flags=re.UNICODE):
                part_lower = part.lower()
                if part_lower and part_lower not in sub_seen:
                    sub_seen.add(part_lower)
                    tokens.append(part_lower)
                for camel in _CAMEL_PART_RE.findall(part):
                    camel_lower = camel.lower()
                    if len(camel_lower) >= 2 and camel_lower not in sub_seen:
                        sub_seen.add(camel_lower)
                        tokens.append(camel_lower)
        else:
            for camel in _CAMEL_PART_RE.findall(raw):
                camel_lower = camel.lower()
                if len(camel_lower) >= 2 and camel_lower not in sub_seen:
                    sub_seen.add(camel_lower)
                    tokens.append(camel_lower)

    return tokens


def tokenize_query(query: str) -> list[str]:
    """Extract deduplicated lowercase query terms for snippet highlighting and matching."""
    raw_tokens = _RAW_CODE_TOKEN_RE.findall(query.lower())
    if not raw_tokens:
        return []
    long_tokens = [tok for tok in raw_tokens if len(tok) >= 2]
    selected = long_tokens if long_tokens else raw_tokens
    seen: set[str] = set()
    ordered: list[str] = []
    for tok in selected:
        if tok not in seen:
            seen.add(tok)
            ordered.append(tok)
    return ordered


def _term_matches(term: str, haystack_lower: str) -> bool:
    if len(term) >= 3:
        return term in haystack_lower
    return re.search(rf"\b{re.escape(term)}\b", haystack_lower) is not None


def _extract_relevant_snippet(
    chunk_text: str,
    note: str,
    matched_terms: list[str],
    max_len: int = 240,
) -> str:
    """Extract a contextual passage centered around the strongest matched keyword."""
    primary_source = " ".join(chunk_text.split())
    note_source = " ".join(note.split())

    target_text = ""
    if primary_source:
        lower_primary = primary_source.lower()
        if any(_term_matches(term, lower_primary) for term in matched_terms):
            target_text = primary_source

    if not target_text and note_source:
        lower_note = note_source.lower()
        if any(_term_matches(term, lower_note) for term in matched_terms):
            target_text = note_source

    if not target_text:
        target_text = primary_source or note_source

    if not target_text:
        return ""
    if len(target_text) <= max_len:
        return target_text

    lower_target = target_text.lower()
    hit_index = -1
    for term in sorted(matched_terms, key=len, reverse=True):
        idx = lower_target.find(term)
        if idx != -1:
            hit_index = idx
            break

    if hit_index == -1:
        return build_preview(target_text, "", max_len=max_len)

    window_before = max_len // 3
    start = max(0, hit_index - window_before)
    if start > 0:
        next_space = target_text.find(" ", start)
        if next_space != -1 and next_space < hit_index:
            start = next_space + 1

    end = min(len(target_text), start + max_len)
    if end < len(target_text):
        prev_space = target_text.rfind(" ", start, end)
        if prev_space > start + max_len // 2:
            end = prev_space

    snippet = target_text[start:end].strip()
    if start > 0:
        snippet = f"...{snippet}"
    if end < len(target_text):
        snippet = f"{snippet}..."
    return snippet


def compute_sha256(raw_bytes: bytes) -> str:
    """Compute a lowercase hexadecimal SHA-256 digest for exact-duplicate detection."""
    return hashlib.sha256(raw_bytes).hexdigest()


class DuplicateDocumentError(Exception):
    """Raised when an incoming file or note matches an already indexed SHA-256 digest."""

    def __init__(self, existing: DocumentRecord) -> None:
        self.existing = existing
        super().__init__("Duplicate item already exists in vault.")


class SnapRecallStore:
    """Manages persistent uploads, chunked ChromaDB cosine storage, and BM25+Dense RRF search."""

    def __init__(
        self,
        uploads_dir: Path,
        chroma_dir: Path,
        collection_name: str,
        embedder: Any,
        rrf_k: int = 60,
        chunk_words: int = 280,
        chunk_overlap_words: int = 50,
        reranker: Any = None,
        rerank_candidates: int = 15,
    ) -> None:
        self.uploads_dir = uploads_dir
        self.chroma_dir = chroma_dir
        self.uploads_dir.mkdir(parents=True, exist_ok=True)
        self.chroma_dir.mkdir(parents=True, exist_ok=True)

        self.embedder = embedder
        self.rrf_k = max(1, int(rrf_k))
        self.chunk_words = max(20, int(chunk_words))
        self.chunk_overlap_words = max(0, int(chunk_overlap_words))
        self.reranker = reranker
        self.rerank_candidates = max(1, int(rerank_candidates))

        self._client = chromadb.PersistentClient(path=str(self.chroma_dir))
        self._collection = self._client.get_or_create_collection(
            name=collection_name,
            metadata={"hnsw:space": "cosine"},
        )

        self._chunks: list[dict[str, Any]] = []
        self._chunk_by_id: dict[str, dict[str, Any]] = {}
        self._bm25: BM25Okapi | None = None
        self._sync_from_collection()

    def _build_chunk_entry(
        self,
        chroma_id: str,
        meta: dict[str, Any],
        document_str: str = "",
    ) -> dict[str, Any]:
        doc_id = resolve_parent_doc_id(chroma_id, meta)
        record = record_from_metadata(doc_id, meta)
        chunk_text = str(
            meta.get("chunk_text") or meta.get("full_text") or document_str or ""
        )
        lexical_source = f"{record.filename}\n{record.note}\n{chunk_text}"
        tokens = tokenize_lexical(lexical_source)
        return {
            "chroma_id": chroma_id,
            "doc_id": doc_id,
            "record": record,
            "chunk_index": int(meta.get("chunk_index", 0) or 0),
            "total_chunks": int(meta.get("total_chunks", 1) or 1),
            "page_number": int(meta.get("page_number", 0) or 0),
            "chunk_text": chunk_text,
            "tokens": tokens,
            "token_set": frozenset(tokens),
        }

    def _rebuild_bm25(self) -> None:
        self._chunk_by_id = {entry["chroma_id"]: entry for entry in self._chunks}
        if not self._chunks:
            self._bm25 = None
            return
        corpus = [entry["tokens"] or [""] for entry in self._chunks]
        self._bm25 = BM25Okapi(corpus)

    def _sync_from_collection(self) -> None:
        if self._collection.count() == 0:
            self._chunks = []
            self._rebuild_bm25()
            return

        payload = self._collection.get(include=["metadatas", "documents"])
        ids = payload.get("ids") or []
        metadatas = payload.get("metadatas") or []
        documents = payload.get("documents") or []
        if not documents:
            documents = [""] * len(ids)

        entries: list[dict[str, Any]] = []
        for chroma_id, meta, doc_str in zip(ids, metadatas, documents):
            entries.append(
                self._build_chunk_entry(chroma_id, meta or {}, str(doc_str or ""))
            )
        self._chunks = entries
        self._rebuild_bm25()

    def _ensure_synced(self) -> None:
        if len(self._chunks) != int(self._collection.count()):
            self._sync_from_collection()

    def chunk_count(self) -> int:
        """Return total number of stored chunks in ChromaDB."""
        return int(self._collection.count())

    def count(self) -> int:
        """Return total number of unique parent documents indexed in ChromaDB."""
        self._ensure_synced()
        return len({entry["doc_id"] for entry in self._chunks})

    def find_by_sha256(self, sha256: str) -> DocumentRecord | None:
        """Return the newest indexed parent record matching a SHA-256 digest, if present."""
        if not sha256 or self.chunk_count() == 0:
            return None
        found = self._collection.get(
            where={"sha256": sha256},
            include=["metadatas"],
        )
        ids = found.get("ids") or []
        metadatas = found.get("metadatas") or []
        if not ids:
            return None
        by_doc: dict[str, DocumentRecord] = {}
        for chroma_id, meta in zip(ids, metadatas):
            parent_id = resolve_parent_doc_id(chroma_id, meta)
            if parent_id not in by_doc:
                by_doc[parent_id] = record_from_metadata(parent_id, meta or {})
        matches = sorted(by_doc.values(), key=lambda item: item.created_at, reverse=True)
        return matches[0] if matches else None

    @staticmethod
    def build_embedding_text(chunk_text: str, note: str) -> str:
        """Combine user context note and chunk text into the indexed embedding payload."""
        clean_note = note.strip()
        clean_text = chunk_text.strip()
        if clean_note and clean_text:
            return f"Note: {clean_note}\n\n{clean_text}"
        if clean_note:
            return f"Note: {clean_note}"
        return clean_text

    def ingest(
        self,
        raw_bytes: bytes,
        display_filename: str,
        stored_filename: str,
        file_type: str,
        full_text: str,
        note: str,
        sha256: str | None = None,
        allow_duplicate: bool = False,
        segments: list[tuple[int, str]] | None = None,
    ) -> DocumentRecord:
        """Save source file, chunk text, embed all chunks, and update ChromaDB + BM25."""
        digest = sha256 or compute_sha256(raw_bytes)
        if not allow_duplicate:
            existing = self.find_by_sha256(digest)
            if existing is not None:
                raise DuplicateDocumentError(existing)

        doc_id = uuid.uuid4().hex
        created_at = datetime.now(timezone.utc).isoformat()
        clean_note = note.strip()
        clean_text = full_text.strip()
        preview = build_preview(clean_text, clean_note)
        file_url = f"/files/{stored_filename}"

        effective_segments = (
            segments
            if segments is not None
            else ([(0, clean_text)] if clean_text else [])
        )
        chunks = chunk_document_segments(
            effective_segments,
            chunk_words=self.chunk_words,
            overlap_words=self.chunk_overlap_words,
        )

        target_path = resolve_upload_path(self.uploads_dir, stored_filename)
        target_path.write_bytes(raw_bytes)
        try:
            chroma_ids: list[str] = []
            chunk_docs: list[str] = []
            chunk_metadatas: list[dict[str, Any]] = []

            for chunk in chunks:
                chunk_text = str(chunk["text"])
                chroma_ids.append(f"{doc_id}::chunk::{chunk['chunk_index']}")
                chunk_docs.append(self.build_embedding_text(chunk_text, clean_note))
                chunk_metadatas.append(
                    {
                        "doc_id": doc_id,
                        "chunk_index": int(chunk["chunk_index"]),
                        "total_chunks": int(chunk["total_chunks"]),
                        "page_number": int(chunk["page_number"]),
                        "chunk_text": chunk_text,
                        "filename": display_filename,
                        "stored_filename": stored_filename,
                        "file_url": file_url,
                        "file_type": file_type,
                        "note": clean_note,
                        "preview": preview,
                        "full_text": clean_text,
                        "sha256": digest,
                        "created_at": created_at,
                    }
                )

            embeddings = self.embedder.embed_texts(chunk_docs)
            self._collection.add(
                ids=chroma_ids,
                embeddings=embeddings,
                documents=chunk_docs,
                metadatas=chunk_metadatas,
            )
            for chroma_id, meta, doc_str in zip(chroma_ids, chunk_metadatas, chunk_docs):
                self._chunks.append(self._build_chunk_entry(chroma_id, meta, doc_str))
            self._rebuild_bm25()
        except Exception:
            if target_path.exists():
                target_path.unlink()
            raise

        return record_from_metadata(doc_id, chunk_metadatas[0])

    def list_items(self) -> list[DocumentRecord]:
        """Return all unique parent documents sorted newest first."""
        self._ensure_synced()
        if not self._chunks:
            return []
        by_doc: dict[str, DocumentRecord] = {}
        for entry in self._chunks:
            doc_id = entry["doc_id"]
            if doc_id not in by_doc:
                by_doc[doc_id] = entry["record"]
        records = list(by_doc.values())
        records.sort(key=lambda item: item.created_at, reverse=True)
        return records

    def search(self, query: str, limit: int = 6) -> tuple[list[SearchResultItem], int]:
        """Fuse dense vector and BM25 chunk rankings via RRF, optionally rerank, and deduplicate."""
        self._ensure_synced()
        total_docs = len({entry["doc_id"] for entry in self._chunks})
        total_chunks = len(self._chunks)
        clean_query = query.strip()
        if total_chunks == 0 or not clean_query:
            return [], total_docs

        top_k = min(total_chunks, max(limit * 4, self.rerank_candidates, 20))

        # 1. Dense semantic ranking over chunks
        query_embedding = self.embedder.embed_texts([clean_query])[0]
        dense_raw = self._collection.query(
            query_embeddings=[query_embedding],
            n_results=top_k,
            include=["distances"],
        )
        dense_ids = (dense_raw.get("ids") or [[]])[0]
        dense_dists = (dense_raw.get("distances") or [[]])[0]

        dense_ranks: dict[str, int] = {}
        dense_sim: dict[str, float] = {}
        for rank, (chroma_id, dist) in enumerate(zip(dense_ids, dense_dists), start=1):
            dense_ranks[chroma_id] = rank
            dense_sim[chroma_id] = max(0.0, min(1.0, 1.0 - float(dist)))

        # 2. BM25 lexical ranking over chunks (with small-corpus overlap guard)
        lexical_tokens = tokenize_lexical(clean_query)
        unique_lex_tokens = list(dict.fromkeys(lexical_tokens))
        bm25_ranks: dict[str, int] = {}
        bm25_norm: dict[str, float] = {}

        if self._bm25 is not None and unique_lex_tokens:
            raw_scores = self._bm25.get_scores(lexical_tokens)
            lexical_candidates: list[tuple[tuple[int, float, int], str, float, float]] = []
            max_positive_bm25 = 0.0

            for idx, entry in enumerate(self._chunks):
                overlap = sum(
                    1 for tok in unique_lex_tokens if tok in entry["token_set"]
                )
                if overlap == 0:
                    continue
                raw_score = float(raw_scores[idx])
                if raw_score > max_positive_bm25:
                    max_positive_bm25 = raw_score
                fallback = overlap / len(unique_lex_tokens)
                sort_key = (
                    1 if raw_score > 0 else 0,
                    raw_score if raw_score > 0 else fallback,
                    overlap,
                )
                lexical_candidates.append(
                    (sort_key, entry["chroma_id"], raw_score, fallback)
                )

            lexical_candidates.sort(key=lambda item: item[0], reverse=True)
            for rank, (_, chroma_id, raw_score, fallback) in enumerate(
                lexical_candidates[:top_k], start=1
            ):
                bm25_ranks[chroma_id] = rank
                if max_positive_bm25 > 0 and raw_score > 0:
                    bm25_norm[chroma_id] = min(1.0, raw_score / max_positive_bm25)
                else:
                    bm25_norm[chroma_id] = min(1.0, fallback)

        # 3. Compute chunk-level RRF scores across retrieved candidates
        candidate_ids = set(dense_ranks.keys()) | set(bm25_ranks.keys())
        max_possible_rrf = 2.0 / (self.rrf_k + 1)

        rrf_candidates: list[dict[str, Any]] = []
        for chroma_id in candidate_ids:
            entry = self._chunk_by_id.get(chroma_id)
            if entry is None:
                continue
            rrf = 0.0
            if chroma_id in dense_ranks:
                rrf += 1.0 / (self.rrf_k + dense_ranks[chroma_id])
            if chroma_id in bm25_ranks:
                rrf += 1.0 / (self.rrf_k + bm25_ranks[chroma_id])

            sem = dense_sim.get(chroma_id, 0.0)
            lex = bm25_norm.get(chroma_id, 0.0)
            rrf_norm = min(1.0, rrf / max_possible_rrf)
            rrf_candidates.append(
                {
                    "chroma_id": chroma_id,
                    "entry": entry,
                    "rrf": rrf,
                    "rrf_norm": rrf_norm,
                    "sem": sem,
                    "lex": lex,
                    "rerank": None,
                    "final_score": rrf_norm,
                }
            )

        rrf_candidates.sort(
            key=lambda item: (item["rrf"], item["sem"], item["lex"]),
            reverse=True,
        )

        # 4. Optional Cross-Encoder reranking over top RRF candidates
        reranker_active = bool(
            self.reranker is not None
            and getattr(self.reranker, "enabled", False)
            and rrf_candidates
        )
        if reranker_active:
            pool = rrf_candidates[: self.rerank_candidates]
            candidate_texts = [
                self.build_embedding_text(
                    item["entry"]["chunk_text"], item["entry"]["record"].note
                )
                for item in pool
            ]
            rerank_scores = self.reranker.score_pairs(clean_query, candidate_texts)
            if rerank_scores is not None and len(rerank_scores) == len(pool):
                for item, r_score in zip(pool, rerank_scores):
                    clamped_r = max(0.0, min(1.0, float(r_score)))
                    item["rerank"] = clamped_r
                    item["final_score"] = min(
                        1.0, 0.55 * clamped_r + 0.45 * item["rrf_norm"]
                    )
                for tail_item in rrf_candidates[self.rerank_candidates :]:
                    tail_item["final_score"] = 0.45 * tail_item["rrf_norm"]

        # 5. Deduplicate by parent doc_id after reranking, keeping top chunk per doc
        best_by_doc: dict[str, dict[str, Any]] = {}
        for item in rrf_candidates:
            doc_id = item["entry"]["doc_id"]
            rank_key = (
                item["final_score"],
                item["rrf"],
                item["sem"],
                item["lex"],
            )
            prev = best_by_doc.get(doc_id)
            if prev is None or rank_key > prev["_rank_key"]:
                item["_rank_key"] = rank_key
                best_by_doc[doc_id] = item

        highlight_candidates = list(
            dict.fromkeys([*tokenize_query(clean_query), *unique_lex_tokens])
        )

        results: list[SearchResultItem] = []
        for item in best_by_doc.values():
            entry = item["entry"]
            record = entry["record"]
            chunk_text = entry["chunk_text"]

            searchable = f"{record.filename}\n{record.note}\n{chunk_text}".lower()
            matched_terms = [
                term for term in tokenize_query(clean_query) if _term_matches(term, searchable)
            ]
            if not matched_terms:
                matched_terms = [
                    tok for tok in highlight_candidates if tok in entry["token_set"]
                ]

            snippet = _extract_relevant_snippet(chunk_text, record.note, matched_terms)

            results.append(
                SearchResultItem(
                    **record.model_dump(),
                    score=round(item["final_score"], 4),
                    semantic_score=round(item["sem"], 4),
                    lexical_score=round(item["lex"], 4),
                    rrf_score=round(item["rrf"], 6),
                    rerank_score=(
                        round(item["rerank"], 4) if item["rerank"] is not None else None
                    ),
                    matched_page=int(entry["page_number"]),
                    matched_terms=matched_terms,
                    snippet=snippet,
                )
            )

        results.sort(
            key=lambda item: (
                item.score,
                item.rrf_score,
                item.semantic_score,
                item.lexical_score,
                item.created_at,
            ),
            reverse=True,
        )
        return results[:limit], total_docs

    def delete_item(self, doc_id: str) -> tuple[bool, bool]:
        """Delete all chunks for a parent doc_id and unlink file if unreferenced."""
        if not _VALID_DOC_ID_RE.fullmatch(doc_id or ""):
            raise KeyError(doc_id)

        chunk_matches = self._collection.get(
            where={"doc_id": doc_id},
            include=["metadatas"],
        )
        target_ids = list(chunk_matches.get("ids") or [])
        metadatas = list(chunk_matches.get("metadatas") or [])

        # Also support legacy single-record items whose Chroma ID equals doc_id.
        if not target_ids:
            legacy_matches = self._collection.get(ids=[doc_id], include=["metadatas"])
            target_ids = list(legacy_matches.get("ids") or [])
            metadatas = list(legacy_matches.get("metadatas") or [])

        if not target_ids:
            raise KeyError(doc_id)

        stored_filenames = {
            str(meta.get("stored_filename", ""))
            for meta in metadatas
            if meta and meta.get("stored_filename")
        }

        self._collection.delete(ids=target_ids)
        deleted_set = set(target_ids)
        self._chunks = [
            entry for entry in self._chunks if entry["chroma_id"] not in deleted_set
        ]
        self._rebuild_bm25()

        file_removed = False
        if stored_filenames:
            remaining_files: set[str] = set()
            if self.chunk_count() > 0:
                remaining = self._collection.get(include=["metadatas"])
                for rem_meta in remaining.get("metadatas") or []:
                    if rem_meta and rem_meta.get("stored_filename"):
                        remaining_files.add(str(rem_meta["stored_filename"]))

            for stored_filename in stored_filenames:
                if stored_filename not in remaining_files:
                    try:
                        target_path = resolve_upload_path(self.uploads_dir, stored_filename)
                    except TextExtractionError:
                        continue
                    if target_path.is_file():
                        target_path.unlink()
                        file_removed = True

        return True, file_removed
