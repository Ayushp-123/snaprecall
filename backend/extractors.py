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
    ALLOWED_MIME_BY_TYPE,
    ALLOWED_PDF_EXTENSIONS,
    ALLOWED_TEXT_EXTENSIONS,
)


class TextExtractionError(Exception):
    """Raised when an uploaded file is unsupported, corrupt, or unreadable."""


_DISALLOWED_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_UNSAFE_URL_SCHEME_RE = re.compile(
    r"(?i)(?:^|[\s(<\"'])(?:javascript|data|file|vbscript|blob)\s*:"
)
_EXPLICIT_SCHEME_URL_RE = re.compile(r"^\s*([a-zA-Z][a-zA-Z0-9+.-]*):(?://|\S)")
_MARKDOWN_LINK_SCHEME_RE = re.compile(r"\]\(\s*([a-zA-Z][a-zA-Z0-9+.-]*):")


def resolve_upload_path(uploads_dir: Path, stored_filename: str) -> Path:
    """Resolve a stored upload filename strictly inside uploads_dir, preventing traversal."""
    clean = (stored_filename or "").strip()
    if (
        not clean
        or "/" in clean
        or "\\" in clean
        or "\x00" in clean
        or clean in (".", "..")
    ):
        raise TextExtractionError("Invalid file reference.")
    root = uploads_dir.resolve()
    target = (root / clean).resolve()
    if not target.is_relative_to(root) or target.parent != root:
        raise TextExtractionError("File path escapes uploads directory.")
    return target


def validate_upload_content_type(extension: str, content_type: str | None) -> str:
    """Validate uploaded MIME type matches the extension when an explicit type is sent."""
    file_type = classify_file_type(extension)
    raw_mime = (content_type or "").split(";", 1)[0].strip().lower()
    if not raw_mime or raw_mime == "application/octet-stream":
        return file_type
    allowed = ALLOWED_MIME_BY_TYPE.get(file_type, frozenset())
    if raw_mime not in allowed:
        raise TextExtractionError(
            f"Content type '{raw_mime}' is not allowed for '{extension}' files."
        )
    return file_type


def validate_note_safety(text: str | None, *, allow_empty: bool = False) -> str:
    """Normalize line endings and reject dangerous control characters or unsafe URL schemes."""
    normalized = (text or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not normalized:
        if allow_empty:
            return ""
        raise TextExtractionError("Note or link content cannot be empty.")

    if _DISALLOWED_CONTROL_CHARS_RE.search(normalized):
        raise TextExtractionError("Input contains disallowed control characters.")

    if _UNSAFE_URL_SCHEME_RE.search(normalized):
        raise TextExtractionError("Only http:// and https:// URLs are allowed.")

    # Reject standalone non-HTTP(S) URLs (e.g., ftp://..., custom://...) and unsafe Markdown links.
    if "\n" not in normalized and " " not in normalized:
        standalone = _EXPLICIT_SCHEME_URL_RE.match(normalized)
        if standalone and standalone.group(1).lower() not in ("http", "https"):
            raise TextExtractionError("Only http:// and https:// URLs are allowed.")

    for match in _MARKDOWN_LINK_SCHEME_RE.finditer(normalized):
        if match.group(1).lower() not in ("http", "https"):
            raise TextExtractionError("Only http:// and https:// URLs are allowed.")

    return normalized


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


def extract_pdf_pages(raw_bytes: bytes) -> list[tuple[int, str]]:
    """Extract 1-based (page_number, text) pairs across all readable non-empty PDF pages."""
    try:
        reader = PdfReader(io.BytesIO(raw_bytes))
        if reader.is_encrypted:
            decrypt_status = reader.decrypt("")
            if not decrypt_status:
                raise TextExtractionError(
                    "Encrypted PDF files requiring a password cannot be indexed."
                )

        pages: list[tuple[int, str]] = []
        for page_num, page in enumerate(reader.pages, start=1):
            page_text = (page.extract_text() or "").strip()
            if page_text:
                pages.append((page_num, page_text))
        return pages
    except TextExtractionError:
        raise
    except (PdfReadError, OSError, ValueError, KeyError, IndexError) as exc:
        raise TextExtractionError("Corrupt or unreadable PDF file.") from exc


def extract_pdf_text(raw_bytes: bytes) -> str:
    """Extract concatenated text across all readable pages of a PDF byte stream."""
    pages = extract_pdf_pages(raw_bytes)
    return "\n\n".join(text for _, text in pages).strip()


def extract_utf8_text(raw_bytes: bytes) -> str:
    """Decode UTF-8 plain text or Markdown content with clean newline normalization."""
    try:
        decoded = raw_bytes.decode("utf-8-sig", errors="strict")
    except UnicodeDecodeError as exc:
        raise TextExtractionError(
            "Text or Markdown file is not valid UTF-8 encoded text."
        ) from exc
    return decoded.replace("\r\n", "\n").replace("\r", "\n").strip()


def extract_document_segments(
    raw_bytes: bytes,
    extension: str,
    ocr_engine: OCREngine,
    min_confidence: float = 0.45,
) -> tuple[str, list[tuple[int, str]]]:
    """Extract (full_text, segments) where each segment is (page_number, text)."""
    file_type = classify_file_type(extension)
    if file_type == "image":
        text = ocr_engine.extract_text(raw_bytes, min_confidence=min_confidence)
        return text, ([(0, text)] if text else [])
    if file_type == "pdf":
        pages = extract_pdf_pages(raw_bytes)
        full_text = "\n\n".join(text for _, text in pages).strip()
        return full_text, pages
    text = extract_utf8_text(raw_bytes)
    return text, ([(0, text)] if text else [])


def extract_document_text(
    raw_bytes: bytes,
    extension: str,
    ocr_engine: OCREngine,
    min_confidence: float = 0.45,
) -> str:
    """Dispatch text extraction based on validated file extension."""
    full_text, _ = extract_document_segments(
        raw_bytes=raw_bytes,
        extension=extension,
        ocr_engine=ocr_engine,
        min_confidence=min_confidence,
    )
    return full_text


def chunk_document_segments(
    segments: list[tuple[int, str]],
    chunk_words: int = 280,
    overlap_words: int = 50,
) -> list[dict[str, Any]]:
    """Split paginated or non-paginated text segments into overlapping word chunks."""
    max_words = max(20, int(chunk_words))
    overlap = max(0, min(int(overlap_words), max_words - 1))
    step = max(1, max_words - overlap)

    raw_chunks: list[dict[str, Any]] = []
    for page_number, seg_text in segments:
        clean_seg = (seg_text or "").strip()
        if not clean_seg:
            continue
        words = clean_seg.split()
        if len(words) <= max_words:
            raw_chunks.append({"page_number": int(page_number), "text": clean_seg})
            continue

        start = 0
        while start < len(words):
            end = min(len(words), start + max_words)
            chunk_text = " ".join(words[start:end]).strip()
            if chunk_text:
                raw_chunks.append({"page_number": int(page_number), "text": chunk_text})
            if end >= len(words):
                break
            start += step

    if not raw_chunks:
        raw_chunks.append({"page_number": 0, "text": ""})

    total_chunks = len(raw_chunks)
    for idx, chunk in enumerate(raw_chunks):
        chunk["chunk_index"] = idx
        chunk["total_chunks"] = total_chunks
    return raw_chunks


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
