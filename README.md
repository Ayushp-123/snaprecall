# SnapRecall

**Local-first personal knowledge retrieval for screenshots, PDFs, and notes — searchable by meaning and keyword.**

SnapRecall extracts text locally from screenshots (`png`, `jpg`, `jpeg`, `webp`), PDFs (`pdf`), and plain text/Markdown notes (`txt`, `md`), embeds the content with `all-MiniLM-L6-v2`, indexes it in an on-disk `ChromaDB` collection, and serves an editorial retrieval workspace in React.

---

## Architecture Overview

```text
snaprecall/
├── VISION.md                  # Product vision, privacy boundaries, visual direction
├── PROGRESS.md                # Milestone tracking & verified status
├── README.md                  # Setup & API reference
├── LICENSE                    # MIT License (2026 Ayush Patnayak)
├── .gitignore                 # Excludes venvs, caches, uploads/, chroma_db/, node_modules/, dist/
├── backend/
│   ├── .env.example           # Backend host, port, CORS, and OCR threshold defaults
│   ├── main.py                # FastAPI entrypoint, CORS, /files static mount, routes
│   ├── config.py              # Env-backed paths, server bind, CORS, OCR/search thresholds
│   ├── schemas.py             # Pydantic response models
│   ├── extractors.py          # RapidOCR, pypdf, and UTF-8 extraction + validation
│   ├── store.py               # ChromaDB PersistentClient, MiniLM embeddings, hybrid ranking
│   ├── requirements.txt       # Runtime Python dependencies
│   ├── requirements-dev.txt   # Runtime + pytest/httpx test dependencies
│   ├── scripts/
│   │   └── seed_demo.py       # Idempotent demo seed script (API or direct store)
│   ├── tests/
│   │   └── test_api.py        # FastAPI, validation, and real OCR/MiniLM/ChromaDB tests
│   ├── uploads/               # Stored source files served at /files (auto-created, gitignored)
│   └── chroma_db/             # Persistent ChromaDB cosine HNSW index (auto-created, gitignored)
└── frontend/
    ├── .env.example           # Frontend VITE_API_BASE_URL configuration
    ├── index.html             # Editorial typography & page metadata
    ├── package.json           # Vite, React, Tailwind CSS, lucide-react
    ├── vite.config.js         # Dev server (127.0.0.1:5173) & /api, /files proxy
    ├── tests/
    │   ├── format.test.mjs    # Node built-in unit tests for highlighting & formatters
    │   └── api.test.mjs       # Node unit tests for API 409 duplicate & force-ingest handling
    └── src/
        ├── App.jsx            # Asymmetric two-zone workspace & state orchestration
        ├── api.js             # REST client helpers
        ├── utils/format.js    # Highlight segment splitting & metadata formatters
        └── components/        # SearchHeader, IngestPanel, VaultList, DetailInspector, HighlightText
```

### Hybrid Retrieval Flow
1. **Ingest & Deduplication:** Files and quick notes are hashed with SHA-256 (`sha256` stored in ChromaDB metadata). Exact duplicates return `409 Conflict` with `duplicate_of` unless `allow_duplicate=true` is explicitly provided. Images pass through Pillow validation, EXIF orientation normalization, white-canvas alpha compositing, and `RapidOCR` (filtering detections below `0.45` confidence). PDFs pass through `pypdf`. Text/Markdown files and quick notes are decoded/saved as UTF-8.
2. **Index:** Validated files are saved to `backend/uploads/` with safe collision-free ASCII filenames. User note + extracted text are embedded using `sentence-transformers/all-MiniLM-L6-v2` and stored in `backend/chroma_db/` with `hnsw:space: "cosine"`.
3. **Search:** `GET /api/search` queries ChromaDB for semantic nearest neighbors, normalizes cosine similarity to `[0, 1]`, applies a deterministic keyword-match boost when query terms appear in the document text, filename, or user note, and extracts a contextual snippet around matched terms.

---

## Windows Setup Instructions

### Prerequisites
- **Python 3.12** (recommended on Windows for prebuilt `onnxruntime`, `torch`, and `chromadb` wheels; use `py -3.12` if a newer preview Python is your system default)
- **Node.js 20+** and **npm**

### 1. Backend Setup & Startup (PowerShell)
```powershell
cd snaprecall\backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env   # optional: customize host, port, CORS, or OCR confidence
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

To run the backend test suite:
```powershell
pip install -r requirements-dev.txt
pytest -v tests/test_api.py
```

To seed realistic sample items (train/travel pass, Wi-Fi setup, FastAPI snippet, and hardware receipt) idempotently:
```powershell
python scripts/seed_demo.py
```
> The script automatically uses the running API at `http://127.0.0.1:8000` (skipping `409` duplicates cleanly) or falls back to the local ChromaDB store if the server is stopped.

> **First-run note:** On initial startup, `sentence-transformers` downloads `all-MiniLM-L6-v2` (~90 MB) and `RapidOCR` downloads its lightweight ONNX OCR models into your local cache. Subsequent runs work offline.

### 2. Frontend Setup & Startup (PowerShell, second terminal)
```powershell
cd snaprecall\frontend
Copy-Item .env.example .env   # optional: leave VITE_API_BASE_URL blank to use Vite's proxy
npm install
npm run dev
```

Open `http://127.0.0.1:5173/` in your browser (Vite proxies `/api` and `/files` to `http://127.0.0.1:8000`).

To run frontend unit tests and production build:
```powershell
node --test tests/*.test.mjs
npm run build
```

---

## API Endpoint Summary

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Returns backend status, indexed ChromaDB item count, and embedding/OCR model readiness. |
| `POST` | `/api/ingest` | Multipart form upload (`file`, optional `note`, optional `allow_duplicate`). Computes SHA-256 (`409` with `duplicate_of` if already indexed), extracts text, embeds, stores in `uploads/` and `chroma_db/`, and returns `201 Created`. Rejects unsupported/corrupt files or empty extractions with blank notes (`400`). |
| `POST` | `/api/ingest/note` | JSON quick note or URL capture (`{ title, content, note, allow_duplicate }`). Validates non-empty `content` (`400`), checks SHA-256 (`409` with `duplicate_of` unless `allow_duplicate` is true), saves a `.md` file in `uploads/`, indexes in ChromaDB, and returns `201 Created`. |
| `GET` | `/api/search?q=...&limit=6` | Runs semantic vector search + deterministic keyword boost. Returns ranked matches with `score`, `semantic_score`, `keyword_boost`, `matched_terms`, relevant `snippet`, and `file_url`. |
| `GET` | `/api/items` | Lists all indexed documents in reverse chronological order (`created_at` descending). |
| `DELETE` | `/api/items/{doc_id}` | Deletes a record from ChromaDB and removes its stored file from `uploads/` if no other record references it. |
| `GET` | `/files/{stored_filename}` | Serves stored screenshots, PDFs, and notes directly from `uploads/`. |

---

## License
Released under the [MIT License](LICENSE).
