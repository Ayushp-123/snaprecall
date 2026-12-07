from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from config import Settings
from extractors import (
    OCREngine,
    TextExtractionError,
    classify_file_type,
    derive_note_filename,
    extract_document_segments,
    sanitize_filename,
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

    application.mount(
        "/files",
        StaticFiles(directory=str(cfg.uploads_dir)),
        name="files",
    )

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
            file_type = classify_file_type(extension)
        except TextExtractionError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
            ) from exc

        raw_bytes = await file.read()
        if not raw_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty (0 bytes).",
            )
        if len(raw_bytes) > cfg.max_file_size_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File exceeds maximum local limit of {cfg.max_file_size_bytes // (1024 * 1024)} MB.",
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

        clean_note = (note or "").strip()
        if not extracted_text.strip() and not clean_note:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "No readable text could be extracted from this file and no context note was provided. "
                    "Add a short note or upload a file with legible content."
                ),
            )

        try:
            return store.ingest(
                raw_bytes=raw_bytes,
                display_filename=display_filename,
                stored_filename=stored_filename,
                file_type=file_type,
                full_text=extracted_text,
                note=clean_note,
                sha256=digest,
                allow_duplicate=effective_allow,
                segments=segments,
            )
        except DuplicateDocumentError as exc:
            return _duplicate_conflict_response(exc.existing)

    @application.post(
        "/api/ingest/note",
        response_model=DocumentRecord,
        status_code=status.HTTP_201_CREATED,
    )
    def ingest_quick_note(
        payload: QuickNoteIngestRequest,
        request: Request,
    ) -> DocumentRecord | JSONResponse:
        clean_content = (
            payload.content.replace("\r\n", "\n").replace("\r", "\n").strip()
        )
        if not clean_content:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Note or link content cannot be empty.",
            )

        clean_title = (payload.title or "").strip()
        clean_note = (payload.note or "").strip()

        if clean_title and not clean_content.lower().startswith(f"# {clean_title.lower()}"):
            markdown_body = f"# {clean_title}\n\n{clean_content}"
        else:
            markdown_body = clean_content

        raw_bytes = f"{markdown_body}\n".encode("utf-8")
        if len(raw_bytes) > cfg.max_file_size_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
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

        try:
            return store.ingest(
                raw_bytes=raw_bytes,
                display_filename=display_filename,
                stored_filename=stored_filename,
                file_type="note",
                full_text=markdown_body,
                note=clean_note,
                sha256=digest,
                allow_duplicate=effective_allow,
            )
        except DuplicateDocumentError as exc:
            return _duplicate_conflict_response(exc.existing)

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
                detail=f"Document '{doc_id}' was not found.",
            ) from exc
        return DeleteResponse(deleted=deleted, id=doc_id, file_removed=file_removed)

    return application


app = create_app()


if __name__ == "__main__":
    import uvicorn

    runtime_cfg = app.state.settings
    uvicorn.run("main:app", host=runtime_cfg.host, port=runtime_cfg.port)
