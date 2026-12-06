from __future__ import annotations

import io
import re
import unicodedata
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
from pypdf import PdfReader
from pypdf.errors import PdfReadError

from config import (
    ALLOWED_EXTENSIONS,
    ALLOWED_IMAGE_EXTENSIONS,
    ALLOWED_PDF_EXTENSIONS,
    ALLOWED_TEXT_EXTENSIONS,
)


class TextExtractionError(Exception):
    """Raised when an uploaded file is unsupported, corrupt, or unreadable."""


def sanitize_filename(raw_filename: str | None) -> tuple[str, str, str]:
    """Return (display_filename, stored_filename, extension) safely handling non-ASCII and paths."""
    raw = (raw_filename or "").strip()
    # Collapse both POSIX and Windows directory separators to prevent path traversal.
    leaf = re.split(r"[\\/]+", raw)[-1].strip() if raw else ""
    leaf = "".join(ch for ch in leaf if ch >= " " and ch != "\x7f")
    display_filename = leaf or "untitled"

    extension = Path(display_filename).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        supported = ", ".join(sorted(ALLOWED_EXTENSIONS))
        raise TextExtractionError(
            f"Unsupported file type '{extension or 'unknown'}'. Supported types: {supported}."
        )

    stem = Path(display_filename).stem
    ascii_stem = (
        unicodedata.normalize("NFKD", stem)
        .encode("ascii", "ignore")
        .decode("ascii")
    )
    slug = re.sub(r"[^A-Za-z0-9_-]+", "-", ascii_stem).strip("-_")[:48]
    if not slug:
        slug = "item"

    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    short_uid = uuid.uuid4().hex[:8]
    stored_filename = f"{timestamp}_{short_uid}_{slug}{extension}"
    return display_filename, stored_filename, extension


def derive_note_filename(title: str | None, content: str) -> str:
    """Derive a clean .md display filename from an optional title, first line, or timestamp."""
    clean_title = (title or "").strip()
    if clean_title:
        base = clean_title
    else:
        first_line = ""
        for line in content.splitlines():
            stripped = line.strip().lstrip("#").strip()
            if stripped:
                first_line = stripped
                break
        if first_line.lower().startswith(("http://", "https://")):
            first_line = re.sub(r"^https?://", "", first_line, flags=re.IGNORECASE)
        base = first_line[:48].strip() if first_line else ""

    # Replace path/URL punctuation so sanitize_filename never splits on '/' or sees a leading dot.
    base = re.sub(r'[\\/:*?"<>|#&=]+', "-", base)
    base = re.sub(r"-{2,}", "-", base).strip(" .-_")

    if not base:
        base = f"note_{datetime.now(timezone.utc).strftime('%Y%m%d-%H%M')}"

    if Path(base).suffix.lower() not in ALLOWED_TEXT_EXTENSIONS:
        base = f"{base}.md"
    return base


def classify_file_type(extension: str) -> str:
    """Map a normalized file extension to 'image', 'pdf', or 'note'."""
    ext = extension.lower()
    if ext in ALLOWED_IMAGE_EXTENSIONS:
        return "image"
    if ext in ALLOWED_PDF_EXTENSIONS:
        return "pdf"
    if ext in ALLOWED_TEXT_EXTENSIONS:
        return "note"
    raise TextExtractionError(f"Unsupported file extension: {ext}")


def prepare_image_array(raw_bytes: bytes) -> np.ndarray:
    """Validate image bytes, normalize EXIF orientation/alpha channel, and return an RGB array."""
    try:
        with Image.open(io.BytesIO(raw_bytes)) as opened:
            opened.load()
            transposed = ImageOps.exif_transpose(opened)
            if transposed.width <= 0 or transposed.height <= 0:
                raise TextExtractionError("Image has invalid empty dimensions.")

            # Composite transparent images onto a white canvas so dark text remains readable.
            has_alpha = transposed.mode in ("RGBA", "LA") or (
                transposed.mode == "P" and "transparency" in transposed.info
            )
            if has_alpha:
                rgba = transposed.convert("RGBA")
                canvas = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
                rgb_image = Image.alpha_composite(canvas, rgba).convert("RGB")
            else:
                rgb_image = transposed.convert("RGB")

            return np.asarray(rgb_image)
    except TextExtractionError:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError) as exc:
        raise TextExtractionError("Corrupt or unreadable image file.") from exc


class OCREngine:
    """Lazy/pre-warmable RapidOCR wrapper for local screenshot text extraction."""

    def __init__(self) -> None:
        self._engine: Any = None

    @property
    def is_ready(self) -> bool:
        return self._engine is not None

    def warmup(self) -> None:
        """Instantiate RapidOCR ONNX runtime engine if not yet loaded."""
        if self._engine is None:
            from rapidocr_onnxruntime import RapidOCR

            self._engine = RapidOCR()

    def extract_text(self, raw_bytes: bytes, min_confidence: float = 0.45) -> str:
        """Decode image bytes, normalize orientation/alpha, and filter OCR lines by confidence."""
        img_array = prepare_image_array(raw_bytes)

        self.warmup()
        result, _ = self._engine(img_array)
        if not result:
            return ""

        lines: list[str] = []
        for entry in result:
            if not isinstance(entry, (list, tuple)) or len(entry) < 3:
                continue
            text_val = str(entry[1] or "").strip()
            try:
                confidence = float(entry[2])
            except (TypeError, ValueError):
                confidence = 0.0
            if text_val and confidence >= min_confidence:
                lines.append(text_val)

        return "\n".join(lines).strip()


def extract_pdf_text(raw_bytes: bytes) -> str:
    """Extract text across all readable pages of a PDF byte stream."""
    try:
        reader = PdfReader(io.BytesIO(raw_bytes))
        if reader.is_encrypted:
            decrypt_status = reader.decrypt("")
            if not decrypt_status:
                raise TextExtractionError(
                    "Encrypted PDF files requiring a password cannot be indexed."
                )

        pages: list[str] = []
        for page in reader.pages:
            page_text = (page.extract_text() or "").strip()
            if page_text:
                pages.append(page_text)
        return "\n\n".join(pages).strip()
    except TextExtractionError:
        raise
    except (PdfReadError, OSError, ValueError, KeyError, IndexError) as exc:
        raise TextExtractionError("Corrupt or unreadable PDF file.") from exc


def extract_utf8_text(raw_bytes: bytes) -> str:
    """Decode UTF-8 plain text or Markdown content with clean newline normalization."""
    try:
        decoded = raw_bytes.decode("utf-8-sig", errors="strict")
    except UnicodeDecodeError as exc:
        raise TextExtractionError(
            "Text or Markdown file is not valid UTF-8 encoded text."
        ) from exc
    return decoded.replace("\r\n", "\n").replace("\r", "\n").strip()


def extract_document_text(
    raw_bytes: bytes,
    extension: str,
    ocr_engine: OCREngine,
    min_confidence: float = 0.45,
) -> str:
    """Dispatch text extraction based on validated file extension."""
    file_type = classify_file_type(extension)
    if file_type == "image":
        return ocr_engine.extract_text(raw_bytes, min_confidence=min_confidence)
    if file_type == "pdf":
        return extract_pdf_text(raw_bytes)
    return extract_utf8_text(raw_bytes)


def build_preview(full_text: str, note: str, max_len: int = 240) -> str:
    """Create a compact single-line preview from extracted text or fallback note."""
    source = full_text.strip() or note.strip()
    collapsed = " ".join(source.split())
    if len(collapsed) <= max_len:
        return collapsed
    cutoff = collapsed.rfind(" ", 0, max_len)
    if cutoff < max_len // 2:
        cutoff = max_len
    return f"{collapsed[:cutoff].rstrip()}..."
