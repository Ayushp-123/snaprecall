from __future__ import annotations

import hashlib
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import chromadb

from extractors import build_preview
from schemas import DocumentRecord, SearchResultItem, record_from_metadata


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


def tokenize_query(query: str) -> list[str]:
    """Extract deduplicated lowercase query terms preserving meaningful short tokens when needed."""
    raw_tokens = re.findall(r"\w+", query.lower(), flags=re.UNICODE)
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
    full_text: str,
    note: str,
    matched_terms: list[str],
    max_len: int = 240,
) -> str:
    """Extract a contextual passage centered around the strongest matched keyword."""
    primary_source = " ".join(full_text.split())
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
    """Manages persistent file storage, ChromaDB cosine vector indexing, and hybrid search."""

    def __init__(
        self,
        uploads_dir: Path,
        chroma_dir: Path,
        collection_name: str,
        embedder: Any,
    ) -> None:
        self.uploads_dir = uploads_dir
        self.chroma_dir = chroma_dir
        self.uploads_dir.mkdir(parents=True, exist_ok=True)
        self.chroma_dir.mkdir(parents=True, exist_ok=True)

        self.embedder = embedder
        self._client = chromadb.PersistentClient(path=str(self.chroma_dir))
        self._collection = self._client.get_or_create_collection(
            name=collection_name,
            metadata={"hnsw:space": "cosine"},
        )

    def count(self) -> int:
        """Return total number of indexed items in ChromaDB."""
        return int(self._collection.count())

    def find_by_sha256(self, sha256: str) -> DocumentRecord | None:
        """Return the newest indexed record matching a SHA-256 digest, if present."""
        if not sha256 or self.count() == 0:
            return None
        found = self._collection.get(
            where={"sha256": sha256},
            include=["metadatas"],
        )
        ids = found.get("ids") or []
        metadatas = found.get("metadatas") or []
        if not ids:
            return None
        matches = [
            record_from_metadata(doc_id, meta or {})
            for doc_id, meta in zip(ids, metadatas)
        ]
        matches.sort(key=lambda item: item.created_at, reverse=True)
        return matches[0]

    @staticmethod
    def build_embedding_text(full_text: str, note: str) -> str:
        """Combine user context note and extracted text into the indexed document payload."""
        clean_note = note.strip()
        clean_text = full_text.strip()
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
    ) -> DocumentRecord:
        """Save source file to uploads/, embed document text, and persist metadata in ChromaDB."""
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

        target_path = (self.uploads_dir / stored_filename).resolve()
        if target_path.parent != self.uploads_dir.resolve():
            raise ValueError("Invalid stored filename target path.")

        target_path.write_bytes(raw_bytes)
        try:
            doc_text = self.build_embedding_text(clean_text, clean_note)
            embedding = self.embedder.embed_texts([doc_text])[0]
            metadata = {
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
            self._collection.add(
                ids=[doc_id],
                embeddings=[embedding],
                documents=[doc_text],
                metadatas=[metadata],
            )
        except Exception:
            if target_path.exists():
                target_path.unlink()
            raise

        return record_from_metadata(doc_id, metadata)

    def list_items(self) -> list[DocumentRecord]:
        """Return all indexed documents sorted newest first."""
        if self.count() == 0:
            return []
        payload = self._collection.get(include=["metadatas"])
        ids = payload.get("ids") or []
        metadatas = payload.get("metadatas") or []
        records = [
            record_from_metadata(doc_id, meta or {})
            for doc_id, meta in zip(ids, metadatas)
        ]
        records.sort(key=lambda item: item.created_at, reverse=True)
        return records

    def search(self, query: str, limit: int = 6) -> tuple[list[SearchResultItem], int]:
        """Run semantic vector query plus deterministic keyword-match boost and snippet extraction."""
        total = self.count()
        clean_query = query.strip()
        if total == 0 or not clean_query:
            return [], total

        candidate_limit = min(total, max(limit * 4, 24))
        query_embedding = self.embedder.embed_texts([clean_query])[0]
        raw = self._collection.query(
            query_embeddings=[query_embedding],
            n_results=candidate_limit,
            include=["metadatas", "distances"],
        )

        ids = (raw.get("ids") or [[]])[0]
        metadatas = (raw.get("metadatas") or [[]])[0]
        distances = (raw.get("distances") or [[]])[0]

        query_terms = tokenize_query(clean_query)
        normalized_phrase = " ".join(clean_query.lower().split())

        scored_results: list[SearchResultItem] = []
        for doc_id, meta, dist in zip(ids, metadatas, distances):
            record = record_from_metadata(doc_id, meta or {})
            # Cosine distance in [0, 2]; map similarity into [0, 1].
            semantic_score = round(max(0.0, min(1.0, 1.0 - float(dist))), 4)

            searchable = f"{record.filename}\n{record.note}\n{record.full_text}".lower()
            matched_terms = [
                term for term in query_terms if _term_matches(term, searchable)
            ]

            if query_terms:
                term_coverage = len(matched_terms) / len(query_terms)
            else:
                term_coverage = 0.0

            phrase_hit = (
                1.0
                if (
                    len(query_terms) > 1
                    and normalized_phrase in " ".join(searchable.split())
                )
                else 0.0
            )
            title_or_note_lower = f"{record.filename} {record.note}".lower()
            meta_bonus = (
                0.05
                if any(_term_matches(term, title_or_note_lower) for term in matched_terms)
                else 0.0
            )

            keyword_boost = round(
                min(0.32, 0.22 * term_coverage + 0.06 * phrase_hit + meta_bonus), 4
            )
            final_score = round(min(1.0, semantic_score + keyword_boost), 4)
            snippet = _extract_relevant_snippet(
                record.full_text, record.note, matched_terms
            )

            scored_results.append(
                SearchResultItem(
                    **record.model_dump(),
                    score=final_score,
                    semantic_score=semantic_score,
                    keyword_boost=keyword_boost,
                    matched_terms=matched_terms,
                    snippet=snippet,
                )
            )

        scored_results.sort(
            key=lambda item: (item.score, item.semantic_score, item.created_at),
            reverse=True,
        )
        return scored_results[:limit], total

    def delete_item(self, doc_id: str) -> tuple[bool, bool]:
        """Delete a record from ChromaDB and unlink its stored file if no longer referenced."""
        existing = self._collection.get(ids=[doc_id], include=["metadatas"])
        found_ids = existing.get("ids") or []
        if not found_ids:
            raise KeyError(doc_id)

        meta = (existing.get("metadatas") or [{}])[0] or {}
        stored_filename = str(meta.get("stored_filename", ""))

        self._collection.delete(ids=[doc_id])

        file_removed = False
        if stored_filename:
            still_referenced = False
            if self.count() > 0:
                remaining = self._collection.get(include=["metadatas"])
                for rem_meta in remaining.get("metadatas") or []:
                    if rem_meta and rem_meta.get("stored_filename") == stored_filename:
                        still_referenced = True
                        break

            if not still_referenced:
                target_path = (self.uploads_dir / stored_filename).resolve()
                if (
                    target_path.parent == self.uploads_dir.resolve()
                    and target_path.is_file()
                ):
                    target_path.unlink()
                    file_removed = True

        return True, file_removed
