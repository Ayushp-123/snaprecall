from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

try:
    from dotenv import load_dotenv

    load_dotenv(BASE_DIR / ".env", override=False)
except ImportError:
    pass

ALLOWED_IMAGE_EXTENSIONS: frozenset[str] = frozenset({".png", ".jpg", ".jpeg", ".webp"})
ALLOWED_PDF_EXTENSIONS: frozenset[str] = frozenset({".pdf"})
ALLOWED_TEXT_EXTENSIONS: frozenset[str] = frozenset({".txt", ".md"})
ALLOWED_EXTENSIONS: frozenset[str] = (
    ALLOWED_IMAGE_EXTENSIONS | ALLOWED_PDF_EXTENSIONS | ALLOWED_TEXT_EXTENSIONS
)
ALLOWED_MIME_BY_TYPE: dict[str, frozenset[str]] = {
    "image": frozenset({"image/png", "image/jpeg", "image/jpg", "image/webp"}),
    "pdf": frozenset({"application/pdf", "application/x-pdf"}),
    "note": frozenset(
        {"text/plain", "text/markdown", "text/x-markdown", "application/markdown"}
    ),
}

DEFAULT_CORS_ORIGINS: tuple[str, ...] = (
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://127.0.0.1:4173",
    "http://localhost:4173",
    "http://127.0.0.1:3000",
    "http://localhost:3000",
)


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name, "").strip().lower()
    if raw in ("1", "true", "yes", "on"):
        return True
    return False if raw in ("0", "false", "no", "off") else default


def _env_int(name: str, default: int, min_val: int | None = None) -> int:
    raw = os.getenv(name, "").strip()
    try:
        val = int(raw) if raw else default
    except ValueError:
        val = default
    return max(min_val, val) if min_val is not None else val


def _env_float(name: str, default: float, min_val: float = 0.0, max_val: float = 1.0) -> float:
    raw = os.getenv(name, "").strip()
    try:
        parsed = float(raw) if raw else default
    except ValueError:
        parsed = default
    return max(min_val, min(max_val, parsed))


def _env_str(name: str, default: str) -> str:
    return os.getenv(name, "").strip() or default


def _env_cors_origins(name: str, default: tuple[str, ...]) -> tuple[str, ...]:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default
    return tuple(item.strip().rstrip("/") for item in raw.split(",") if item.strip()) or default


@dataclass(frozen=True)
class Settings:
    """Runtime paths, server bind, and model configuration for SnapRecall backend."""

    host: str = field(default_factory=lambda: _env_str("SNAPRECALL_HOST", "127.0.0.1"))
    port: int = field(default_factory=lambda: _env_int("SNAPRECALL_PORT", 8000))
    uploads_dir: Path = field(default_factory=lambda: Path(_env_str("SNAPRECALL_UPLOADS_DIR", str(BASE_DIR / "uploads"))))
    chroma_dir: Path = field(default_factory=lambda: Path(_env_str("SNAPRECALL_CHROMA_DIR", str(BASE_DIR / "chroma_db"))))
    collection_name: str = field(default_factory=lambda: _env_str("SNAPRECALL_COLLECTION", "snaprecall_items"))
    embedding_model_name: str = field(default_factory=lambda: _env_str("SNAPRECALL_EMBEDDING_MODEL", "all-MiniLM-L6-v2"))
    ocr_min_confidence: float = field(default_factory=lambda: _env_float("SNAPRECALL_OCR_MIN_CONFIDENCE", 0.45))
    rrf_k: int = field(default_factory=lambda: _env_int("SNAPRECALL_RRF_K", 60, min_val=1))
    chunk_words: int = field(default_factory=lambda: _env_int("SNAPRECALL_CHUNK_WORDS", 280, min_val=20))
    chunk_overlap_words: int = field(default_factory=lambda: _env_int("SNAPRECALL_CHUNK_OVERLAP_WORDS", 50, min_val=0))
    enable_reranker: bool = field(default_factory=lambda: _env_bool("SNAPRECALL_ENABLE_RERANKER", True))
    reranker_model_name: str = field(
        default_factory=lambda: _env_str("SNAPRECALL_RERANKER_MODEL", "cross-encoder/ms-marco-MiniLM-L6-v2")
    )
    rerank_candidates: int = field(default_factory=lambda: _env_int("SNAPRECALL_RERANK_CANDIDATES", 15, min_val=1))
    max_upload_mb: int = field(default_factory=lambda: _env_int("SNAPRECALL_MAX_UPLOAD_MB", 25, min_val=1))
    max_file_size_bytes: int = 0
    cors_origins: tuple[str, ...] = field(
        default_factory=lambda: _env_cors_origins("SNAPRECALL_CORS_ORIGINS", DEFAULT_CORS_ORIGINS)
    )
    cors_origin_regex: str = field(default_factory=lambda: os.getenv("SNAPRECALL_CORS_ORIGIN_REGEX", "").strip())

    def __post_init__(self) -> None:
        if self.max_file_size_bytes <= 0:
            object.__setattr__(self, "max_file_size_bytes", self.max_upload_mb * 1024 * 1024)
