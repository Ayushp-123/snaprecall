from __future__ import annotations

import io
import math
import re
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import Settings  # noqa: E402
from extractors import OCREngine, prepare_image_array  # noqa: E402
from main import create_app  # noqa: E402
from scripts.eval_retrieval import EVAL_DOCUMENTS, EVAL_QUERIES, run_evaluation  # noqa: E402
from scripts.seed_demo import DEMO_ITEMS, seed_via_post, seed_via_store  # noqa: E402
from store import EmbeddingService, RerankerService  # noqa: E402


def make_multipage_pdf(pages_text: list[str]) -> bytes:
    """Construct a valid multi-page PDF 1.4 byte payload with one text block per page."""
    # Object layout:
    # 1: Catalog, 2: Pages, 3: Helvetica Font, then pairs (Page obj, Contents obj) per page.
    page_objs_start = 4
    page_refs = [f"{page_objs_start + i * 2} 0 R" for i in range(len(pages_text))]
    objects: list[bytes] = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        f"2 0 obj\n<< /Type /Pages /Kids [{' '.join(page_refs)}] /Count {len(pages_text)} >>\nendobj\n".encode(
            "ascii"
        ),
        b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    ]

    for i, text in enumerate(pages_text):
        page_num = page_objs_start + i * 2
        content_num = page_num + 1
        escaped = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        stream = f"BT /F1 12 Tf 72 720 Td ({escaped}) Tj ET".encode("latin-1")
        objects.append(
            (
                f"{page_num} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
                f"/Contents {content_num} 0 R /Resources << /Font << /F1 3 0 R >> >> >>\nendobj\n"
            ).encode("ascii")
        )
        objects.append(
            f"{content_num} 0 obj\n<< /Length {len(stream)} >>\nstream\n".encode("ascii")
            + stream
            + b"\nendstream\nendobj\n"
        )

    buf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(buf))
        buf.extend(obj)

    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    buf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.extend(f"{off:010d} 00000 n \n".encode("ascii"))

    buf.extend(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(buf)


def make_minimal_pdf(text: str) -> bytes:
    """Construct a valid single-page PDF 1.4 byte payload containing selectable text."""
    return make_multipage_pdf([text])


def make_text_png(lines: list[str], blank: bool = False) -> bytes:
    """Create an in-memory PNG image with crisp dark text or a blank canvas."""
    img = Image.new("RGB", (680, 220), color=(255, 255, 255))
    if not blank:
        draw = ImageDraw.Draw(img)
        y = 32
        for line in lines:
            draw.text((28, y), line, fill=(15, 15, 15))
            y += 38
    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()


class DeterministicTestEmbedder:
    """Lightweight bag-of-words L2-normalized embedder for fast isolated API tests."""

    is_ready = True
    DIM = 64

    def warmup(self) -> None:
        self.is_ready = True

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for text in texts:
            vec = [0.0] * self.DIM
            tokens = re.findall(r"\w+", text.lower())
            if not tokens:
                vec[0] = 1.0
            else:
                for tok in tokens:
                    idx = sum(ord(ch) for ch in tok) % self.DIM
                    vec[idx] += 1.0
            norm = math.sqrt(sum(v * v for v in vec)) or 1.0
            vectors.append([v / norm for v in vec])
        return vectors


class DeterministicTestOCR:
    """Deterministic OCR stub simulating extracted text or blank screenshot."""

    is_ready = True

    def warmup(self) -> None:
        self.is_ready = True

    def extract_text(self, raw_bytes: bytes, min_confidence: float = 0.45) -> str:
        img_array = prepare_image_array(raw_bytes)
        if img_array.min() == 255 and img_array.max() == 255:
            return ""
        return "ERROR ECONNREFUSED 127.0.0.1:5432 PostgreSQL service offline"


@pytest.fixture()
def isolated_client(tmp_path: Path):
    settings = Settings(
        uploads_dir=tmp_path / "uploads",
        chroma_dir=tmp_path / "chroma_db",
        collection_name="test_snaprecall",
        enable_reranker=False,
    )
    app = create_app(
        settings=settings,
        embedder=DeterministicTestEmbedder(),
        ocr_engine=DeterministicTestOCR(),
        warmup_on_startup=True,
    )
    with TestClient(app) as client:
        yield client, settings


def test_empty_vault_health_items_and_search(isolated_client):
    client, _ = isolated_client

    health = client.get("/api/health")
    assert health.status_code == 200
    payload = health.json()
    assert payload["status"] == "ok"
    assert payload["collection_count"] == 0
    assert payload["model_ready"] is True
    assert payload["ocr_ready"] is True

    items = client.get("/api/items")
    assert items.status_code == 200
    assert items.json() == {"items": [], "total": 0}

    search = client.get("/api/search", params={"q": "database error", "limit": 6})
    assert search.status_code == 200
    assert search.json() == {
        "query": "database error",
        "results": [],
        "total_indexed": 0,
    }


def test_ingest_notes_pdf_image_non_ascii_and_delete(isolated_client):
    client, settings = isolated_client

    # 1. Ingest Markdown note with non-ASCII filename
    md_res = client.post(
        "/api/ingest",
        files={"file": ("設計メモ_cache.md", b"# Redis TTL\nSet maxmemory-policy allkeys-lru.\n", "text/markdown")},
        data={"note": "Production cache eviction configuration"},
    )
    assert md_res.status_code == 201
    md_doc = md_res.json()
    assert md_doc["filename"] == "設計メモ_cache.md"
    assert md_doc["file_type"] == "note"
    assert md_doc["stored_filename"].endswith(".md")
    assert md_doc["stored_filename"].isascii()

    # 2. Ingest PDF document
    pdf_bytes = make_minimal_pdf("Quarterly cloud invoice AWS EC2 GPU training receipt")
    pdf_res = client.post(
        "/api/ingest",
        files={"file": ("invoice_q4.pdf", pdf_bytes, "application/pdf")},
        data={"note": "December infrastructure expense"},
    )
    assert pdf_res.status_code == 201
    pdf_doc = pdf_res.json()
    assert pdf_doc["file_type"] == "pdf"
    assert "AWS EC2" in pdf_doc["full_text"]

    # 3. Ingest non-blank image
    png_bytes = make_text_png(["PostgreSQL error"])
    img_res = client.post(
        "/api/ingest",
        files={"file": ("スクリーンショット.png", png_bytes, "image/png")},
        data={"note": ""},
    )
    assert img_res.status_code == 201
    img_doc = img_res.json()
    assert img_doc["file_type"] == "image"
    assert "ECONNREFUSED" in img_doc["full_text"]

    # 4. Verify static serving under /files
    static_res = client.get(img_doc["file_url"])
    assert static_res.status_code == 200
    assert static_res.content == png_bytes

    # 5. Verify reverse chronological order in /api/items
    items_res = client.get("/api/items")
    assert items_res.status_code == 200
    items = items_res.json()["items"]
    assert len(items) == 3
    assert [i["id"] for i in items] == [img_doc["id"], pdf_doc["id"], md_doc["id"]]

    # 6. Verify hybrid search ranks keyword match highest with snippet & matched terms
    search_res = client.get("/api/search", params={"q": "ECONNREFUSED PostgreSQL", "limit": 6})
    assert search_res.status_code == 200
    hits = search_res.json()["results"]
    assert len(hits) >= 1
    assert hits[0]["id"] == img_doc["id"]
    assert hits[0]["lexical_score"] > 0
    assert hits[0]["rrf_score"] > 0
    assert "econnrefused" in hits[0]["matched_terms"]
    assert "ECONNREFUSED" in hits[0]["snippet"]

    # 7. Delete image document and verify file is removed from uploads/
    stored_path = settings.uploads_dir / img_doc["stored_filename"]
    assert stored_path.exists()
    del_res = client.delete(f"/api/items/{img_doc['id']}")
    assert del_res.status_code == 200
    assert del_res.json() == {"deleted": True, "id": img_doc["id"], "file_removed": True}
    assert not stored_path.exists()

    # 8. Deleting unknown document returns 404
    missing_del = client.delete("/api/items/nonexistent_id")
    assert missing_del.status_code == 404


def test_ingest_validation_and_edge_cases(isolated_client):
    client, settings = isolated_client

    # Blank image with blank note -> 400 Bad Request, no orphan file left
    blank_png = make_text_png([], blank=True)
    res_blank = client.post(
        "/api/ingest",
        files={"file": ("blank.png", blank_png, "image/png")},
        data={"note": "   "},
    )
    assert res_blank.status_code == 400
    assert list(settings.uploads_dir.iterdir()) == []

    # Blank image WITH non-empty note -> allowed!
    res_with_note = client.post(
        "/api/ingest",
        files={"file": ("diagram_without_ocr.png", blank_png, "image/png")},
        data={"note": "Hand-drawn architecture diagram of ingest pipeline"},
    )
    assert res_with_note.status_code == 201
    assert "Hand-drawn architecture diagram" in res_with_note.json()["preview"]

    # Corrupt image -> 400
    res_corrupt_img = client.post(
        "/api/ingest",
        files={"file": ("broken.png", b"not-a-real-png-header", "image/png")},
        data={"note": "fallback note"},
    )
    assert res_corrupt_img.status_code == 400

    # Corrupt PDF -> 400
    res_corrupt_pdf = client.post(
        "/api/ingest",
        files={"file": ("broken.pdf", b"%PDF-broken-content", "application/pdf")},
        data={"note": ""},
    )
    assert res_corrupt_pdf.status_code == 400

    # Invalid UTF-8 text file -> 400
    res_bad_utf8 = client.post(
        "/api/ingest",
        files={"file": ("binary.txt", b"\xff\xfe\x00\x80", "text/plain")},
        data={"note": ""},
    )
    assert res_bad_utf8.status_code == 400

    # Unsupported extension -> 400
    res_unsupported = client.post(
        "/api/ingest",
        files={"file": ("archive.zip", b"PK\x03\x04", "application/zip")},
        data={"note": "zip"},
    )
    assert res_unsupported.status_code == 400

    # Empty (0-byte) file -> 400
    res_empty_file = client.post(
        "/api/ingest",
        files={"file": ("empty.md", b"", "text/markdown")},
        data={"note": "even with note"},
    )
    assert res_empty_file.status_code == 400

    # Whitespace-only search query returns empty results cleanly
    res_blank_search = client.get("/api/search", params={"q": "   ", "limit": 6})
    assert res_blank_search.status_code == 200
    assert res_blank_search.json()["results"] == []


def test_shared_stored_file_only_unlinked_when_unreferenced(tmp_path: Path):
    """Deleting one record sharing a stored file must keep the file until all references are gone."""
    settings = Settings(
        uploads_dir=tmp_path / "uploads",
        chroma_dir=tmp_path / "chroma_db",
        collection_name="test_shared_file_ref",
    )
    app = create_app(
        settings=settings,
        embedder=DeterministicTestEmbedder(),
        ocr_engine=DeterministicTestOCR(),
        warmup_on_startup=True,
    )
    with TestClient(app) as client:
        store = app.state.store
        first = store.ingest(
            raw_bytes=b"shared markdown content",
            display_filename="shared.md",
            stored_filename="shared_ref.md",
            file_type="note",
            full_text="shared markdown content",
            note="first ref",
        )
        second = store.ingest(
            raw_bytes=b"shared markdown content",
            display_filename="shared.md",
            stored_filename="shared_ref.md",
            file_type="note",
            full_text="shared markdown content",
            note="second ref",
            allow_duplicate=True,
        )
        shared_path = settings.uploads_dir / "shared_ref.md"
        assert shared_path.exists()

        del_first = client.delete(f"/api/items/{first.id}")
        assert del_first.status_code == 200
        assert del_first.json()["file_removed"] is False
        assert shared_path.exists()

        del_second = client.delete(f"/api/items/{second.id}")
        assert del_second.status_code == 200
        assert del_second.json()["file_removed"] is True
        assert not shared_path.exists()


def test_ingest_quick_note_endpoint(isolated_client):
    """Verify POST /api/ingest/note creates, stores, indexes, searches, and deletes quick notes."""
    client, settings = isolated_client

    # Blank content -> 400 Bad Request and no upload written
    empty_res = client.post(
        "/api/ingest/note",
        json={"title": "Empty note", "content": "   \n  ", "note": "context"},
    )
    assert empty_res.status_code == 400
    assert list(settings.uploads_dir.iterdir()) == []

    # Valid quick note / URL with explicit title and context note
    note_res = client.post(
        "/api/ingest/note",
        json={
            "title": "ChromaDB HNSW Docs",
            "content": "https://docs.trychroma.com/guides\nUse cosine space for normalized embeddings.",
            "note": "Vector store configuration reference",
        },
    )
    assert note_res.status_code == 201
    created = note_res.json()
    assert created["file_type"] == "note"
    assert created["filename"] == "ChromaDB HNSW Docs.md"
    assert created["stored_filename"].endswith(".md")
    assert "cosine space" in created["full_text"]
    assert created["note"] == "Vector store configuration reference"

    # Stored .md file is served statically under /files
    file_res = client.get(created["file_url"])
    assert file_res.status_code == 200
    assert "https://docs.trychroma.com/guides" in file_res.text

    # Untitled quick note derives clean .md filename from first line
    untitled_res = client.post(
        "/api/ingest/note",
        json={
            "title": "",
            "content": "https://fastapi.tiangolo.com/tutorial/request-files/",
            "note": None,
        },
    )
    assert untitled_res.status_code == 201
    untitled = untitled_res.json()
    assert untitled["filename"].endswith(".md")
    assert untitled["note"] == ""

    # Search finds the quick note by meaning and keyword
    search_res = client.get("/api/search", params={"q": "cosine vector store", "limit": 6})
    assert search_res.status_code == 200
    hits = search_res.json()["results"]
    assert len(hits) >= 1
    assert hits[0]["id"] == created["id"]
    assert "cosine" in hits[0]["matched_terms"]

    # Deleting removes record and .md file from uploads/
    del_res = client.delete(f"/api/items/{created['id']}")
    assert del_res.status_code == 200
    assert del_res.json()["file_removed"] is True


def test_duplicate_sha256_detection_and_force_reingest(isolated_client):
    """Verify exact SHA-256 duplicate detection returns 409 with duplicate_of unless forced."""
    client, _ = isolated_client

    # 1. File upload duplicate detection + allow_duplicate form override
    png_bytes = make_text_png(["Duplicate receipt screenshot"])
    first_file = client.post(
        "/api/ingest",
        files={"file": ("receipt_a.png", png_bytes, "image/png")},
        data={"note": "Original receipt"},
    )
    assert first_file.status_code == 201
    first_doc = first_file.json()
    assert len(first_doc["sha256"]) == 64

    dup_file = client.post(
        "/api/ingest",
        files={"file": ("receipt_copy.png", png_bytes, "image/png")},
        data={"note": "Renamed duplicate"},
    )
    assert dup_file.status_code == 409
    dup_payload = dup_file.json()
    assert dup_payload["detail"] == "Duplicate item already exists in vault."
    assert dup_payload["duplicate_of"]["id"] == first_doc["id"]
    assert dup_payload["duplicate_of"]["filename"] == "receipt_a.png"

    forced_file = client.post(
        "/api/ingest",
        files={"file": ("receipt_copy.png", png_bytes, "image/png")},
        data={"note": "Intentional second copy", "allow_duplicate": "true"},
    )
    assert forced_file.status_code == 201
    assert forced_file.json()["id"] != first_doc["id"]
    assert forced_file.json()["sha256"] == first_doc["sha256"]

    # 2. Quick note duplicate detection + allow_duplicate JSON flag + query param fallback
    first_note = client.post(
        "/api/ingest/note",
        json={"title": "Runbook", "content": "Restart worker queue", "note": "ops"},
    )
    assert first_note.status_code == 201
    first_note_doc = first_note.json()
    assert len(first_note_doc["sha256"]) == 64

    dup_note = client.post(
        "/api/ingest/note",
        json={"title": "Runbook", "content": "Restart worker queue", "note": "ops"},
    )
    assert dup_note.status_code == 409
    assert dup_note.json()["duplicate_of"]["id"] == first_note_doc["id"]

    forced_note = client.post(
        "/api/ingest/note",
        json={
            "title": "Runbook",
            "content": "Restart worker queue",
            "note": "ops",
            "allow_duplicate": True,
        },
    )
    assert forced_note.status_code == 201

    forced_query_note = client.post(
        "/api/ingest/note?allow_duplicate=true",
        json={"title": "Runbook", "content": "Restart worker queue", "note": "ops"},
    )
    assert forced_query_note.status_code == 201


def test_settings_reads_env_overrides(monkeypatch):
    """Verify SNAPRECALL_* environment variables configure Settings cleanly."""
    monkeypatch.setenv("SNAPRECALL_HOST", "0.0.0.0")
    monkeypatch.setenv("SNAPRECALL_PORT", "8123")
    monkeypatch.setenv(
        "SNAPRECALL_CORS_ORIGINS",
        "http://127.0.0.1:5173/, http://localhost:5173 ",
    )
    monkeypatch.setenv("SNAPRECALL_OCR_MIN_CONFIDENCE", "0.62")

    cfg = Settings()
    assert cfg.host == "0.0.0.0"
    assert cfg.port == 8123
    assert cfg.cors_origins == ("http://127.0.0.1:5173", "http://localhost:5173")
    assert cfg.ocr_min_confidence == pytest.approx(0.62)


def test_demo_seed_script_is_idempotent(isolated_client, tmp_path: Path):
    """Running demo seeding twice via API or direct store creates once and skips 409 duplicates."""
    client, _ = isolated_client

    def post_note(item: dict[str, str]):
        resp = client.post("/api/ingest/note", json=item)
        return resp.status_code, resp.json()

    created_1, skipped_1 = seed_via_post(post_note, quiet=True)
    assert created_1 == len(DEMO_ITEMS)
    assert skipped_1 == 0
    assert client.get("/api/items").json()["total"] == len(DEMO_ITEMS)

    created_2, skipped_2 = seed_via_post(post_note, quiet=True)
    assert created_2 == 0
    assert skipped_2 == len(DEMO_ITEMS)
    assert client.get("/api/items").json()["total"] == len(DEMO_ITEMS)

    # Also verify direct store mode idempotency
    direct_settings = Settings(
        uploads_dir=tmp_path / "seed_uploads",
        chroma_dir=tmp_path / "seed_chroma",
        collection_name="test_seed_store",
        enable_reranker=False,
    )
    direct_app = create_app(
        settings=direct_settings,
        embedder=DeterministicTestEmbedder(),
        ocr_engine=DeterministicTestOCR(),
        warmup_on_startup=True,
    )
    with TestClient(direct_app):
        store = direct_app.state.store
        s_created_1, s_skipped_1 = seed_via_store(store, quiet=True)
        s_created_2, s_skipped_2 = seed_via_store(store, quiet=True)
        assert (s_created_1, s_skipped_1) == (len(DEMO_ITEMS), 0)
        assert (s_created_2, s_skipped_2) == (0, len(DEMO_ITEMS))
        assert store.count() == len(DEMO_ITEMS)


def test_real_ocr_and_minilm_end_to_end(tmp_path: Path):
    """Verify actual RapidOCR + SentenceTransformer all-MiniLM-L6-v2 + ChromaDB pipeline."""
    settings = Settings(
        uploads_dir=tmp_path / "uploads",
        chroma_dir=tmp_path / "chroma_db",
        collection_name="test_real_pipeline",
        enable_reranker=False,
    )
    app = create_app(
        settings=settings,
        embedder=EmbeddingService(model_name=settings.embedding_model_name),
        ocr_engine=OCREngine(),
        warmup_on_startup=True,
    )
    with TestClient(app) as client:
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["model_ready"] is True
        assert health.json()["ocr_ready"] is True

        # Render high-contrast screenshot image with large legible text for real RapidOCR recognition
        img = Image.new("RGB", (920, 200), color=(255, 255, 255))
        draw = ImageDraw.Draw(img)
        try:
            font = ImageFont.truetype("arial.ttf", 34)
        except OSError:
            font = ImageFont.load_default(size=34)
        draw.text(
            (36, 68),
            "Kubernetes CrashLoopBackOff memory limit",
            fill=(15, 15, 15),
            font=font,
        )
        buf = io.BytesIO()
        img.save(buf, format="PNG")

        up_img = client.post(
            "/api/ingest",
            files={"file": ("k8s_alert.png", buf.getvalue(), "image/png")},
            data={"note": ""},
        )
        assert up_img.status_code == 201
        created = up_img.json()
        assert created["file_type"] == "image"
        assert "kubernetes" in created["full_text"].lower()
        assert "memory" in created["full_text"].lower()

        up_note = client.post(
            "/api/ingest",
            files={"file": ("sourdough.md", b"Mix flour water starter and bulk ferment overnight.", "text/markdown")},
            data={"note": "Weekend baking recipe"},
        )
        assert up_note.status_code == 201

        up_code = client.post(
            "/api/ingest/note",
            json={
                "title": "Flutter Bootstrap Trace",
                "content": "Unhandled WinMain@16 assertion: FirebaseOptions cannot be null (ERR_4092).",
                "note": "Desktop web startup error",
            },
        )
        assert up_code.status_code == 201
        code_doc = up_code.json()

        # 1. Semantic paraphrase query without exact keyword overlap
        search_sem = client.get("/api/search", params={"q": "container pod crashing memory", "limit": 6})
        assert search_sem.status_code == 200
        sem_results = search_sem.json()["results"]
        assert len(sem_results) == 3
        assert sem_results[0]["id"] == created["id"]
        assert 0.0 < sem_results[0]["score"] <= 1.0
        assert sem_results[0]["semantic_score"] > 0
        assert sem_results[0]["rrf_score"] > 0

        # 2. Exact-symbol BM25 + RRF query
        search_lex = client.get("/api/search", params={"q": "WinMain@16 ERR_4092 FirebaseOptions", "limit": 6})
        assert search_lex.status_code == 200
        lex_results = search_lex.json()["results"]
        assert lex_results[0]["id"] == code_doc["id"]
        assert lex_results[0]["lexical_score"] > 0
        assert lex_results[0]["matched_page"] == 0


def test_multipage_pdf_chunking_bm25_rrf_and_parent_delete(tmp_path: Path):
    """Verify multi-page PDF chunking, matched_page citations, exact BM25 code tokens, and full delete."""
    settings = Settings(
        uploads_dir=tmp_path / "uploads",
        chroma_dir=tmp_path / "chroma_db",
        collection_name="test_chunking_rrf",
        chunk_words=30,
        chunk_overlap_words=8,
        rrf_k=60,
        enable_reranker=False,
    )
    app = create_app(
        settings=settings,
        embedder=DeterministicTestEmbedder(),
        ocr_engine=DeterministicTestOCR(),
        warmup_on_startup=True,
    )
    with TestClient(app) as client:
        store = app.state.store

        # Multi-page PDF where Page 2 exceeds chunk_words=30 and Page 3 holds target error code
        page1 = "Introduction overview covering project schedule and quarterly roadmap planning."
        page2 = " ".join(f"architecture_section_word_{i}" for i in range(45))
        page3 = "Critical bootstrap crash inside WinMain@16 handler returning ERR_4092 exit code."
        pdf_bytes = make_multipage_pdf([page1, page2, page3])

        res_pdf = client.post(
            "/api/ingest",
            files={"file": ("platform_manual.pdf", pdf_bytes, "application/pdf")},
            data={"note": "Core runtime troubleshooting manual"},
        )
        assert res_pdf.status_code == 201
        pdf_doc = res_pdf.json()

        # Parent count is 1, while underlying Chroma chunks are > 3 (Page 2 split into 2 chunks)
        assert store.count() == 1
        assert store.chunk_count() >= 4
        assert client.get("/api/items").json()["total"] == 1

        # Add two distraction notes so BM25 IDF is positive across multiple documents
        client.post(
            "/api/ingest/note",
            json={
                "title": "Design Palette",
                "content": "Warm alabaster stone paper surfaces with terracotta accent.",
                "note": "UI tokens",
            },
        )
        client.post(
            "/api/ingest/note",
            json={
                "title": "Baking Recipe",
                "content": "Ferment dough overnight with sea salt and hydration ratio.",
                "note": "Kitchen",
            },
        )

        # Query exact code tokens on Page 3 -> RRF deduplicates parent doc and cites Page 3
        search = client.get("/api/search", params={"q": "WinMain@16 ERR_4092", "limit": 6})
        assert search.status_code == 200
        results = search.json()["results"]
        assert len(results) >= 1
        top = results[0]
        assert top["id"] == pdf_doc["id"]
        assert top["matched_page"] == 3
        assert top["lexical_score"] > 0
        assert top["rrf_score"] > 0
        assert "ERR_4092" in top["snippet"]
        # Parent deduplication: pdf_doc appears at most once despite having >= 4 chunks
        assert sum(1 for item in results if item["id"] == pdf_doc["id"]) == 1

        # Delete parent document -> removes ALL chunks belonging to pdf_doc and unlinks file
        chunks_before = store.chunk_count()
        del_res = client.delete(f"/api/items/{pdf_doc['id']}")
        assert del_res.status_code == 200
        assert del_res.json()["file_removed"] is True
        assert store.count() == 2
        assert store.chunk_count() == 2
        assert chunks_before - store.chunk_count() >= 4


def test_settings_reads_reranker_env_overrides(monkeypatch):
    """Verify SNAPRECALL_ENABLE_RERANKER, model, and candidate count env vars."""
    monkeypatch.setenv("SNAPRECALL_ENABLE_RERANKER", "false")
    monkeypatch.setenv("SNAPRECALL_RERANKER_MODEL", "cross-encoder/custom-rerank")
    monkeypatch.setenv("SNAPRECALL_RERANK_CANDIDATES", "25")

    cfg = Settings()
    assert cfg.enable_reranker is False
    assert cfg.reranker_model_name == "cross-encoder/custom-rerank"
    assert cfg.rerank_candidates == 25


def test_reranker_promotes_relevant_candidate_and_deduplicates(tmp_path: Path):
    """Verify CrossEncoder logits calibrate into (0, 1), rerank RRF pool, and deduplicate by doc_id."""

    class FakeCrossEncoder:
        def predict(self, pairs, show_progress_bar=False):
            logits = []
            for _query, passage in pairs:
                if "root cause resolved by connection pooler" in passage.lower():
                    logits.append(8.5)
                elif "page three exact diagnostic" in passage.lower():
                    logits.append(5.5)
                else:
                    logits.append(-6.0)
            return logits

    reranker = RerankerService(enabled=True)
    reranker._model = FakeCrossEncoder()

    settings = Settings(
        uploads_dir=tmp_path / "uploads",
        chroma_dir=tmp_path / "chroma_db",
        collection_name="test_rerank_active",
        enable_reranker=True,
        rerank_candidates=10,
    )
    app = create_app(
        settings=settings,
        embedder=DeterministicTestEmbedder(),
        ocr_engine=DeterministicTestOCR(),
        reranker=reranker,
        warmup_on_startup=True,
    )

    with TestClient(app) as client:
        health = client.get("/api/health").json()
        assert health["reranker_enabled"] is True
        assert health["reranker_ready"] is True

        # Doc A has strong lexical repetition on "timeout" but wrong context
        doc_a = client.post(
            "/api/ingest/note",
            json={
                "title": "Noisy Timeout Log",
                "content": "timeout timeout timeout timeout generic noise without solution.",
                "note": "noisy log",
            },
        ).json()

        # Doc B has single mention + exact answer boosted by CrossEncoder
        doc_b = client.post(
            "/api/ingest/note",
            json={
                "title": "Database Pooler Fix",
                "content": "Timeout root cause resolved by connection pooler configuration.",
                "note": "verified fix",
            },
        ).json()

        # Multi-page PDF where Page 1 mentions "timeout" weakly and Page 3 holds strong answer
        pdf_bytes = make_multipage_pdf(
            [
                "General timeout discussion on page one.",
                "Unrelated appendix metrics.",
                "Page three exact diagnostic timeout mitigation steps.",
            ]
        )
        doc_pdf = client.post(
            "/api/ingest",
            files={"file": ("diagnostic_guide.pdf", pdf_bytes, "application/pdf")},
            data={"note": "PDF guide"},
        ).json()

        res = client.get("/api/search", params={"q": "timeout fix", "limit": 6})
        assert res.status_code == 200
        hits = res.json()["results"]
        assert len(hits) == 3

        # Doc B promoted to #1 by CrossEncoder + RRF combination
        assert hits[0]["id"] == doc_b["id"]
        assert hits[0]["rerank_score"] is not None
        assert hits[0]["rerank_score"] > 0.99
        assert hits[0]["score"] > hits[1]["score"]

        # Multi-page PDF deduplicated to single parent entry citing Page 3 (winning reranked chunk)
        pdf_hits = [h for h in hits if h["id"] == doc_pdf["id"]]
        assert len(pdf_hits) == 1
        assert pdf_hits[0]["matched_page"] == 3
        assert pdf_hits[0]["rerank_score"] is not None

        # Doc A wasn't wiped out completely by negative logit; still appears with calibrated score
        noisy_hits = [h for h in hits if h["id"] == doc_a["id"]]
        assert len(noisy_hits) == 1
        assert 0.0 < noisy_hits[0]["score"] < hits[0]["score"]


def test_reranker_graceful_fallback_when_unavailable_or_disabled(
    tmp_path: Path, monkeypatch
):
    """If CrossEncoder fails to load or predict offline, search falls back cleanly to RRF."""

    class BrokenCrossEncoder:
        def __init__(self, *args, **kwargs):
            raise OSError("Simulated offline environment without cached model")

    import sentence_transformers

    monkeypatch.setattr(sentence_transformers, "CrossEncoder", BrokenCrossEncoder)

    settings = Settings(
        uploads_dir=tmp_path / "uploads",
        chroma_dir=tmp_path / "chroma_db",
        collection_name="test_rerank_fallback",
        enable_reranker=True,
    )
    app = create_app(
        settings=settings,
        embedder=DeterministicTestEmbedder(),
        ocr_engine=DeterministicTestOCR(),
        warmup_on_startup=True,
    )

    with TestClient(app) as client:
        client.post(
            "/api/ingest/note",
            json={
                "title": "Offline Fallback Note",
                "content": "PostgreSQL connection pool settings and retry backoff.",
                "note": "database config",
            },
        )

        # First search attempts load -> catches OSError -> falls back to RRF with rerank_score=None
        res_1 = client.get("/api/search", params={"q": "PostgreSQL pool", "limit": 6})
        assert res_1.status_code == 200
        hits_1 = res_1.json()["results"]
        assert len(hits_1) == 1
        assert hits_1[0]["rerank_score"] is None
        assert hits_1[0]["rrf_score"] > 0
        assert app.state.reranker._load_failed is True

        # Second search skips retry cleanly and still returns RRF results
        res_2 = client.get("/api/search", params={"q": "retry backoff", "limit": 6})
        assert res_2.status_code == 200
        assert res_2.json()["results"][0]["rerank_score"] is None

    # Also verify runtime predict() exception falls back cleanly
    class FlakyModel:
        def predict(self, pairs, show_progress_bar=False):
            raise RuntimeError("Simulated inference error")

    flaky_reranker = RerankerService(enabled=True)
    flaky_reranker._model = FlakyModel()
    assert flaky_reranker.score_pairs("q", ["passage"]) is None


def test_eval_retrieval_harness_runs_in_isolated_temp_store():
    """Verify eval_retrieval.run_evaluation executes cleanly and reports valid metric ranges."""
    summary = run_evaluation(
        embedder=DeterministicTestEmbedder(),
        reranker=RerankerService(enabled=False),
        limit=6,
    )
    assert summary["documents_indexed"] == len(EVAL_DOCUMENTS)
    assert summary["chunks_indexed"] >= len(EVAL_DOCUMENTS)
    assert summary["queries_evaluated"] == len(EVAL_QUERIES)

    metrics = summary["metrics"]
    assert 0.0 <= metrics["hit_at_1"] <= 1.0
    assert 0.0 <= metrics["hit_at_3"] <= 1.0
    assert metrics["hit_at_1"] <= metrics["hit_at_3"]
    assert 0.0 <= metrics["mrr"] <= 1.0
    assert metrics["latency_p50_ms"] >= 0.0
    assert metrics["latency_p95_ms"] >= metrics["latency_p50_ms"]


def test_hosted_cors_origins_and_regex(tmp_path: Path, monkeypatch):
    """Verify SNAPRECALL_CORS_ORIGINS and SNAPRECALL_CORS_ORIGIN_REGEX allow hosted frontend origins."""
    monkeypatch.setenv(
        "SNAPRECALL_CORS_ORIGINS",
        "https://snaprecall.vercel.app,http://127.0.0.1:5173",
    )
    monkeypatch.setenv("SNAPRECALL_CORS_ORIGIN_REGEX", r"https://.*\.vercel\.app")

    settings = Settings(
        uploads_dir=tmp_path / "uploads",
        chroma_dir=tmp_path / "chroma_db",
        collection_name="test_hosted_cors",
        enable_reranker=False,
    )
    app = create_app(
        settings=settings,
        embedder=DeterministicTestEmbedder(),
        ocr_engine=DeterministicTestOCR(),
        warmup_on_startup=True,
    )
    with TestClient(app) as client:
        res_exact = client.get(
            "/api/health", headers={"Origin": "https://snaprecall.vercel.app"}
        )
        assert res_exact.status_code == 200
        assert (
            res_exact.headers.get("access-control-allow-origin")
            == "https://snaprecall.vercel.app"
        )

        res_preview = client.get(
            "/api/health",
            headers={"Origin": "https://snaprecall-git-main-demo.vercel.app"},
        )
        assert res_preview.status_code == 200
        assert (
            res_preview.headers.get("access-control-allow-origin")
            == "https://snaprecall-git-main-demo.vercel.app"
        )

        head_health = client.head("/api/health")
        assert head_health.status_code == 200
        preflight = client.options(
            "/api/ingest",
            headers={
                "Origin": "https://snaprecall.vercel.app",
                "Access-Control-Request-Method": "POST",
            },
        )
        assert preflight.status_code == 200
        assert (
            preflight.headers.get("access-control-allow-origin")
            == "https://snaprecall.vercel.app"
        )


def test_security_upload_limits_mime_checks_and_path_isolation(
    tmp_path: Path, monkeypatch
):
    """Verify upload byte caps, MIME validation, path-escape blocking, and nosniff headers."""
    monkeypatch.setenv("SNAPRECALL_MAX_UPLOAD_MB", "1")
    settings = Settings(
        uploads_dir=tmp_path / "uploads",
        chroma_dir=tmp_path / "chroma_db",
        collection_name="test_security_limits",
        enable_reranker=False,
        max_file_size_bytes=512,
    )
    assert Settings().max_upload_mb == 1

    # Place a secret outside uploads/ to prove traversal cannot read it
    outside_secret = tmp_path / "secret.txt"
    outside_secret.write_text("TOP_SECRET_VALUE", encoding="utf-8")

    app = create_app(
        settings=settings,
        embedder=DeterministicTestEmbedder(),
        ocr_engine=DeterministicTestOCR(),
        warmup_on_startup=True,
    )
    with TestClient(app) as client:
        # 1. Oversized file (> 512 bytes) returns HTTP 413 cleanly
        oversized = client.post(
            "/api/ingest",
            files={"file": ("big.txt", b"A" * 700, "text/plain")},
            data={"note": ""},
        )
        assert oversized.status_code == 413

        # 2. Disallowed MIME type for claimed extension -> 400
        bad_mime = client.post(
            "/api/ingest",
            files={"file": ("spoof.png", b"<svg onload=alert(1)/>", "image/svg+xml")},
            data={"note": "spoofed image"},
        )
        assert bad_mime.status_code == 400

        bad_md_mime = client.post(
            "/api/ingest",
            files={"file": ("page.md", b"<script>alert(1)</script>", "text/html")},
            data={"note": ""},
        )
        assert bad_md_mime.status_code == 400

        # 3. Valid Markdown note containing literal <script> tag serves as text/plain + nosniff
        safe_md = client.post(
            "/api/ingest",
            files={"file": ("note.md", b"Sample <script>alert(1)</script> snippet", "text/markdown")},
            data={"note": ""},
        )
        assert safe_md.status_code == 201
        served = client.get(safe_md.json()["file_url"])
        assert served.status_code == 200
        assert served.headers.get("x-content-type-options") == "nosniff"
        assert served.headers.get("content-type", "").startswith("text/plain")

        # 4. Path traversal under /files returns 404 without leaking outside file contents
        for escape_path in (
            "/files/../secret.txt",
            "/files/%2e%2e/secret.txt",
            "/files/subdir/item.txt",
        ):
            esc = client.get(escape_path)
            assert esc.status_code == 404
            assert "TOP_SECRET_VALUE" not in esc.text

        # 5. Traversal doc_id on DELETE returns 404 cleanly without internal trace
        bad_del = client.delete("/api/items/bad..id")
        assert bad_del.status_code == 404
        assert str(tmp_path) not in bad_del.text


def test_note_ingestion_blocks_unsafe_url_schemes_and_control_chars(isolated_client):
    """Verify note ingestion rejects javascript:/data:/file: URLs and raw control bytes."""
    client, _ = isolated_client

    for bad_content in (
        "javascript:alert(document.cookie)",
        "data:text/html,<script>alert(1)</script>",
        "file:///etc/passwd",
        "Check [this link](javascript:alert(1))",
        "ftp://internal.host/archive.tar.gz",
        "Line one\x00null byte",
    ):
        res = client.post(
            "/api/ingest/note",
            json={"title": "Unsafe", "content": bad_content, "note": ""},
        )
        assert res.status_code == 400, f"Expected 400 for payload: {bad_content!r}"

    # Safe https:// bookmark and developer snippet should succeed cleanly
    ok_res = client.post(
        "/api/ingest/note",
        json={
            "title": "FastAPI Security Docs",
            "content": "https://fastapi.tiangolo.com/tutorial/security/",
            "note": "reference",
        },
    )
    assert ok_res.status_code == 201
