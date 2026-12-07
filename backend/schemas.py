from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Health and readiness status of the local SnapRecall service."""

    status: str = "ok"
    collection_count: int = 0
    embedding_model: str
    model_ready: bool
    ocr_ready: bool
    reranker_enabled: bool = False
    reranker_ready: bool = False


class QuickNoteIngestRequest(BaseModel):
    """JSON payload for capturing a quick note or URL directly as a Markdown record."""

    title: str | None = ""
    content: str
    note: str | None = None
    allow_duplicate: bool = False


class DocumentRecord(BaseModel):
    """Indexed knowledge record stored in ChromaDB and local uploads."""

    id: str
    filename: str
    stored_filename: str
    file_url: str
    file_type: str
    note: str = ""
    preview: str = ""
    full_text: str = ""
    sha256: str = ""
    created_at: str


class SearchResultItem(DocumentRecord):
    """Ranked search hit combining dense vector, BM25 lexical, RRF, and optional rerank scores."""

    score: float = Field(ge=0.0, le=1.0)
    semantic_score: float = Field(ge=0.0, le=1.0)
    lexical_score: float = Field(ge=0.0, le=1.0)
    rrf_score: float = Field(ge=0.0)
    rerank_score: float | None = Field(default=None, ge=0.0, le=1.0)
    matched_page: int = Field(default=0, ge=0)
    matched_terms: list[str] = Field(default_factory=list)
    snippet: str = ""


class SearchResponse(BaseModel):
    """Response payload for hybrid semantic + BM25 RRF search."""

    query: str
    results: list[SearchResultItem]
    total_indexed: int


class ItemsResponse(BaseModel):
    """Reverse-chronological listing of all indexed documents."""

    items: list[DocumentRecord]
    total: int


class DeleteResponse(BaseModel):
    """Confirmation payload after deleting a document and unreferenced source file."""

    deleted: bool
    id: str
    file_removed: bool


def resolve_parent_doc_id(chroma_id: str, metadata: dict[str, Any] | None) -> str:
    """Resolve the parent document ID from chunk metadata or legacy single-record ID."""
    meta = metadata or {}
    raw_doc_id = meta.get("doc_id")
    if raw_doc_id:
        return str(raw_doc_id)
    return str(chroma_id).split("::chunk::", 1)[0]


def record_from_metadata(doc_id: str, metadata: dict[str, Any]) -> DocumentRecord:
    """Convert a parent document ID and metadata dictionary into a DocumentRecord."""
    return DocumentRecord(
        id=doc_id,
        filename=str(metadata.get("filename", "untitled")),
        stored_filename=str(metadata.get("stored_filename", "")),
        file_url=str(metadata.get("file_url", "")),
        file_type=str(metadata.get("file_type", "note")),
        note=str(metadata.get("note", "")),
        preview=str(metadata.get("preview", "")),
        full_text=str(metadata.get("full_text", "")),
        sha256=str(metadata.get("sha256", "")),
        created_at=str(metadata.get("created_at", "")),
    )
