from __future__ import annotations

import logging
import mimetypes
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from config import Settings
from extractors import (
    OCREngine,
    TextExtractionError,
    derive_note_filename,
    extract_document_segments,
    resolve_upload_path,
    sanitize_filename,
    validate_note_safety,
    validate_upload_content_type,
)
from schemas import (
    DeleteResponse,
    DocumentRecord,
    HealthResponse,
    ItemsResponse,
    QuickNoteIngestRequest,
    SearchResponse,
)
from store import (
    DuplicateDocumentError,
    EmbeddingService,
    RerankerService,
    SnapRecallStore,
    compute_sha256,
)

logger = logging.getLogger(__name__)
_HTTP_413 = getattr(status, "HTTP_413_CONTENT_TOO_LARGE", 413)
_UPLOAD_CHUNK_BYTES = 1024 * 1024

_SAFE_MEDIA_TYPES: dict[str, str] = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/plain; charset=utf-8",
}


def _query_bool_flag(request: Request, name: str) -> bool:
    return request.query_params.get(name, "").strip().lower() in (
        "1",
        "true",
        "yes",
        "on",
    )


def _duplicate_conflict_response(existing: DocumentRecord) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={
            "detail": "Duplicate item already exists in vault.",
            "duplicate_of": existing.model_dump(),
        },
    )


async def _read_upload_bytes_limited(upload: UploadFile, max_bytes: int) -> bytes:
    """Read an uploaded file in bounded chunks to prevent oversized memory spikes."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(_UPLOAD_CHUNK_BYTES)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=_HTTP_413,
                detail=f"File exceeds maximum local limit of {max_bytes // (1024 * 1024)} MB.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


def _ingest_with_conflict_guard(
    store: SnapRecallStore,
    *,
    allow_duplicate: bool,
    digest: str,
    raw_bytes: bytes,
    display_filename: str,
    stored_filename: str,
    file_type: str,
    full_text: str,
    note: str,
    segments: list[tuple[int, str]] | None = None,
) -> DocumentRecord | JSONResponse:
    try:
        return store.ingest(
            raw_bytes=raw_bytes,
            display_filename=display_filename,
            stored_filename=stored_filename,
            file_type=file_type,
            full_text=full_text,
            note=note,
            sha256=digest,
            allow_duplicate=allow_duplicate,
            segments=segments,
        )
    except DuplicateDocumentError as exc:
        return _duplicate_conflict_response(exc.existing)


def create_app(
    settings: Settings | None = None,
    embedder: Any = None,
    ocr_engine: Any = None,
    reranker: Any = None,
    warmup_on_startup: bool = True,
) -> FastAPI:
    """Create and configure the SnapRecall FastAPI application."""
    cfg = settings or Settings()
    cfg.uploads_dir.mkdir(parents=True, exist_ok=True)
    cfg.chroma_dir.mkdir(parents=True, exist_ok=True)

    active_embedder = embedder or EmbeddingService(model_name=cfg.embedding_model_name)
    active_ocr = ocr_engine or OCREngine()
    active_reranker = reranker or RerankerService(
        model_name=cfg.reranker_model_name,
        enabled=cfg.enable_reranker,
    )
    store = SnapRecallStore(
        uploads_dir=cfg.uploads_dir,
        chroma_dir=cfg.chroma_dir,
        collection_name=cfg.collection_name,
        embedder=active_embedder,
        rrf_k=cfg.rrf_k,
        chunk_words=cfg.chunk_words,
        chunk_overlap_words=cfg.chunk_overlap_words,
        reranker=active_reranker,
        rerank_candidates=cfg.rerank_candidates,
    )

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        if warmup_on_startup:
            active_embedder.warmup()
            active_ocr.warmup()
        yield

    application = FastAPI(
        title="SnapRecall API",
        description="Local-first hybrid semantic and keyword retrieval over screenshots, PDFs, and notes.",
        version="1.0.0",
        lifespan=lifespan,
    )

    application.state.settings = cfg
    application.state.embedder = active_embedder
    application.state.ocr_engine = active_ocr
    application.state.reranker = active_reranker
    application.state.store = store

    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(cfg.cors_origins),
        allow_origin_regex=cfg.cors_origin_regex or None,
        allow_credentials=("*" not in cfg.cors_origins),
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.middleware("http")
    async def add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault(
            "Referrer-Policy", "strict-origin-when-cross-origin"
        )
        return response

    @application.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled server error on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "Internal server error."},
        )

    @application.get("/files/{stored_name:path}")
    def serve_stored_file(stored_name: str) -> FileResponse:
        try:
            target_path = resolve_upload_path(cfg.uploads_dir, stored_name)
        except TextExtractionError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="File not found.",
            ) from exc

        if not target_path.is_file():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="File not found.",
            )

        ext = target_path.suffix.lower()
        media_type = _SAFE_MEDIA_TYPES.get(ext) or (
            mimetypes.guess_type(target_path.name)[0] or "application/octet-stream"
        )
        return FileResponse(path=target_path, media_type=media_type)

    @application.get("/api/health", response_model=HealthResponse)
    def get_health() -> HealthResponse:
        return HealthResponse(
            status="ok",
            collection_count=store.count(),
            embedding_model=cfg.embedding_model_name,
            model_ready=bool(active_embedder.is_ready),
            ocr_ready=bool(active_ocr.is_ready),
            reranker_enabled=bool(active_reranker.enabled),
            reranker_ready=bool(active_reranker.is_ready),
        )

    @application.post(
        "/api/ingest",
        response_model=DocumentRecord,
        status_code=status.HTTP_201_CREATED,
    )
    async def ingest_document(
        request: Request,
        file: UploadFile = File(...),
        note: str = Form(""),
        allow_duplicate: bool = Form(False),
    ) -> DocumentRecord | JSONResponse:
        try:
            display_filename, stored_filename, extension = sanitize_filename(
                file.filename
            )
            file_type = validate_upload_content_type(extension, file.content_type)
            clean_note = validate_note_safety(note, allow_empty=True)
        except TextExtractionError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
            ) from exc

        raw_bytes = await _read_upload_bytes_limited(file, cfg.max_file_size_bytes)
        if not raw_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty (0 bytes).",
            )

        effective_allow = bool(
            allow_duplicate or _query_bool_flag(request, "allow_duplicate")
        )
        digest = compute_sha256(raw_bytes)
        if not effective_allow:
            existing = store.find_by_sha256(digest)
            if existing is not None:
                return _duplicate_conflict_response(existing)

        try:
            extracted_text, segments = extract_document_segments(
                raw_bytes=raw_bytes,
                extension=extension,
                ocr_engine=active_ocr,
                min_confidence=cfg.ocr_min_confidence,
            )
        except TextExtractionError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
            ) from exc

        if not extracted_text.strip() and not clean_note:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "No readable text could be extracted from this file and no context note was provided. "
                    "Add a short note or upload a file with legible content."
                ),
            )

        return _ingest_with_conflict_guard(
            store,
            allow_duplicate=effective_allow,
            digest=digest,
            raw_bytes=raw_bytes,
            display_filename=display_filename,
            stored_filename=stored_filename,
            file_type=file_type,
            full_text=extracted_text,
            note=clean_note,
            segments=segments,
        )

    @application.post(
        "/api/ingest/note",
        response_model=DocumentRecord,
        status_code=status.HTTP_201_CREATED,
    )
    def ingest_quick_note(
        payload: QuickNoteIngestRequest,
        request: Request,
    ) -> DocumentRecord | JSONResponse:
        try:
            clean_content = validate_note_safety(payload.content, allow_empty=False)
            clean_title = validate_note_safety(payload.title, allow_empty=True)
            clean_note = validate_note_safety(payload.note, allow_empty=True)
        except TextExtractionError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
            ) from exc

        if clean_title and not clean_content.lower().startswith(f"# {clean_title.lower()}"):
            markdown_body = f"# {clean_title}\n\n{clean_content}"
        else:
            markdown_body = clean_content

        raw_bytes = f"{markdown_body}\n".encode("utf-8")
        if len(raw_bytes) > cfg.max_file_size_bytes:
            raise HTTPException(
                status_code=_HTTP_413,
                detail=f"Note exceeds maximum local limit of {cfg.max_file_size_bytes // (1024 * 1024)} MB.",
            )

        effective_allow = bool(
            payload.allow_duplicate or _query_bool_flag(request, "allow_duplicate")
        )
        digest = compute_sha256(raw_bytes)
        if not effective_allow:
            existing = store.find_by_sha256(digest)
            if existing is not None:
                return _duplicate_conflict_response(existing)

        candidate_name = derive_note_filename(clean_title, clean_content)
        display_filename, stored_filename, _ = sanitize_filename(candidate_name)

        return _ingest_with_conflict_guard(
            store,
            allow_duplicate=effective_allow,
            digest=digest,
            raw_bytes=raw_bytes,
            display_filename=display_filename,
            stored_filename=stored_filename,
            file_type="note",
            full_text=markdown_body,
            note=clean_note,
        )

    @application.get("/api/search", response_model=SearchResponse)
    def search_documents(
        q: str = Query(..., description="Natural-language meaning or keyword query."),
        limit: int = Query(6, ge=1, le=50),
    ) -> SearchResponse:
        results, total = store.search(query=q, limit=limit)
        return SearchResponse(query=q, results=results, total_indexed=total)

    @application.get("/api/items", response_model=ItemsResponse)
    def list_all_items() -> ItemsResponse:
        items = store.list_items()
        return ItemsResponse(items=items, total=len(items))

    @application.delete("/api/items/{doc_id}", response_model=DeleteResponse)
    def delete_document(doc_id: str) -> DeleteResponse:
        try:
            deleted, file_removed = store.delete_item(doc_id)
        except KeyError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Document was not found.",
            ) from exc
        return DeleteResponse(deleted=deleted, id=doc_id, file_removed=file_removed)

    return application


app = create_app()


if __name__ == "__main__":
    import uvicorn

    runtime_cfg = app.state.settings
    uvicorn.run("main:app", host=runtime_cfg.host, port=runtime_cfg.port)
