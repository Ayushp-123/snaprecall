from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

ALLOWED_IMAGE_EXTENSIONS: frozenset[str] = frozenset({".png", ".jpg", ".jpeg", ".webp"})
ALLOWED_PDF_EXTENSIONS: frozenset[str] = frozenset({".pdf"})
ALLOWED_TEXT_EXTENSIONS: frozenset[str] = frozenset({".txt", ".md"})
ALLOWED_EXTENSIONS: frozenset[str] = (
    ALLOWED_IMAGE_EXTENSIONS | ALLOWED_PDF_EXTENSIONS | ALLOWED_TEXT_EXTENSIONS
)


@dataclass(frozen=True)
class Settings:
    """Runtime paths and model configuration for SnapRecall backend."""

    uploads_dir: Path = field(
        default_factory=lambda: Path(
            os.getenv("SNAPRECALL_UPLOADS_DIR", str(BASE_DIR / "uploads"))
        )
    )
    chroma_dir: Path = field(
        default_factory=lambda: Path(
            os.getenv("SNAPRECALL_CHROMA_DIR", str(BASE_DIR / "chroma_db"))
        )
    )
    collection_name: str = field(
        default_factory=lambda: os.getenv("SNAPRECALL_COLLECTION", "snaprecall_items")
    )
    embedding_model_name: str = field(
        default_factory=lambda: os.getenv(
            "SNAPRECALL_EMBEDDING_MODEL", "all-MiniLM-L6-v2"
        )
    )
    ocr_min_confidence: float = 0.45
    max_file_size_bytes: int = 50 * 1024 * 1024
    cors_origins: tuple[str, ...] = (
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    )
