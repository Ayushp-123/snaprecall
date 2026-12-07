# SnapRecall

**Local-first personal knowledge retrieval for screenshots, PDFs, and notes — searchable by meaning and keyword.**

SnapRecall extracts text locally from screenshots (`png`, `jpg`, `jpeg`, `webp`), PDFs (`pdf`), and plain text/Markdown notes (`txt`, `md`), embeds the content with `all-MiniLM-L6-v2`, indexes it in an on-disk `ChromaDB` collection, and serves a calm, archival retrieval workspace in React.

---

## System Architecture

```mermaid
flowchart LR
    subgraph UI["React + Tailwind Workspace"]
        SH["SearchHeader (/ focus, Esc clear)"]
        IP["IngestPanel (Drop, Ctrl+V, Quick Note)"]
        VL["VaultList (Category Pills & Ranked Snippets)"]
        DI["DetailInspector (Preview, Copy, Delete)"]
    end

    subgraph API["FastAPI Service"]
        H["GET /api/health"]
        I["POST /api/ingest & /api/ingest/note"]
        S["GET /api/search"]
        L["GET /api/items & DELETE /api/items/:id"]
        F["Static /files"]
    end

    subgraph Pipeline["Local Extraction, Chunking & Ranking"]
        SHA["SHA-256 Deduplication (409 Conflict)"]
        EXT["RapidOCR + pypdf + UTF-8 Chunker"]
        EMB["all-MiniLM-L6-v2 Embeddings"]
        BM25["BM25Okapi Code-Symbol Index"]
        RRF["RRF Fusion + CrossEncoder Rerank"]
    end

    subgraph Storage["On-Disk Persistence"]
        UP["backend/uploads/"]
        DB["backend/chroma_db/ (Cosine HNSW)"]
    end

    IP --> I
    SH --> S
    VL --> L
    DI --> L
    DI --> F
    I --> SHA --> EXT --> EMB
    EXT --> BM25
    EMB --> DB
    I --> UP
    S --> EMB
    S --> DB
    S --> BM25
    DB --> RRF
    BM25 --> RRF
    L --> DB
    L --> UP
    F --> UP
    H --> DB
```

### Repository Layout

```text
snaprecall/
├── VISION.md                  # Product vision, privacy boundaries, visual direction
├── PROGRESS.md                # Milestone tracking & verified status
├── README.md                  # Setup, architecture, visual guide & deployment docs
├── LICENSE                    # MIT License (2026 Ayush Patnayak)
├── .gitignore                 # Excludes venvs, caches, uploads/, chroma_db/, node_modules/, dist/, .vercel/
├── backend/
│   ├── Dockerfile             # Slim Python 3.12 container for hosted Uvicorn deployment
│   ├── .dockerignore          # Excludes local caches, tests, venvs, and runtime data
│   ├── .env.example           # Backend host, port, CORS, and OCR threshold defaults
│   ├── main.py                # FastAPI entrypoint, CORS, /files static mount, routes
│   ├── config.py              # Env-backed paths, server bind, CORS, OCR/search thresholds
│   ├── schemas.py             # Pydantic response & request models
│   ├── extractors.py          # RapidOCR, pypdf, UTF-8 extraction & filename sanitization
│   ├── store.py               # ChromaDB PersistentClient, MiniLM embeddings, SHA-256 & hybrid ranking
│   ├── requirements.txt       # Runtime Python dependencies
│   ├── requirements-dev.txt   # Runtime + pytest/httpx test dependencies
│   ├── scripts/
│   │   ├── seed_demo.py       # Idempotent demo seed script (API or direct store)
│   │   └── eval_retrieval.py  # Isolated Hit@1, Hit@3, MRR & p50/p95 latency benchmark
│   ├── tests/
│   │   └── test_api.py        # FastAPI, SHA-256, seeding, and real OCR/MiniLM/ChromaDB tests
│   ├── uploads/               # Stored source files served at /files (auto-created, gitignored)
│   └── chroma_db/             # Persistent ChromaDB cosine HNSW index (auto-created, gitignored)
└── frontend/
    ├── vercel.json            # Vercel SPA rewrite & Vite build configuration
    ├── .env.example           # Frontend VITE_API_BASE_URL configuration
    ├── index.html             # Editorial typography & page metadata
    ├── package.json           # Vite, React, Tailwind CSS, lucide-react
    ├── vite.config.js         # Dev server (127.0.0.1:5173) & /api, /files proxy
    ├── tests/
    │   ├── format.test.mjs    # Node built-in unit tests for highlighting & formatters
    │   └── api.test.mjs       # Node unit tests for API base URL & 409 duplicate handling
    └── src/
        ├── App.jsx            # Asymmetric two-zone workspace & state orchestration
        ├── api.js             # REST client helpers (Vite proxy or VITE_API_BASE_URL)
        ├── utils/format.js    # Highlight segment splitting & metadata formatters
        └── components/        # SearchHeader, IngestPanel, VaultList, DetailInspector, HighlightText
```

### Hybrid Retrieval Flow
1. **Ingest & Deduplication:** Files and quick notes are hashed with SHA-256 (`sha256` stored in ChromaDB metadata). Exact duplicates return `409 Conflict` with `duplicate_of` unless `allow_duplicate=true` is explicitly provided. Images pass through Pillow validation, EXIF orientation normalization, white-canvas alpha compositing, and `RapidOCR` (filtering detections below `0.45` confidence). PDFs pass through per-page `pypdf` extraction (`1..N`), and long texts are split into overlapping ~280-word chunks (`SNAPRECALL_CHUNK_WORDS`).
2. **Index:** Validated files are saved to `backend/uploads/` with safe collision-free ASCII filenames. Chunks are embedded with `sentence-transformers/all-MiniLM-L6-v2` into `backend/chroma_db/` (`hnsw:space: "cosine"`) and tokenized into an in-memory `BM25Okapi` index preserving exact code tokens (e.g. `WinMain@16`, `ERR_4092`, `FirebaseOptions`).
3. **Search & Rerank:** `GET /api/search` queries top dense vector and BM25 chunk candidates, fuses ranks via **Reciprocal Rank Fusion (`RRF`)**, optionally scores top `SNAPRECALL_RERANK_CANDIDATES` chunks with `cross-encoder/ms-marco-MiniLM-L6-v2` (falling back gracefully to RRF offline/when disabled), deduplicates by parent `doc_id`, and returns ranked hits with `score`, `semantic_score`, `lexical_score`, `rrf_score`, `rerank_score`, `matched_page`, and contextual snippets.

---

## Visual Walkthrough & Screenshot Guide

To publish clean visual previews on GitHub, save screenshots of the running workspace under `docs/assets/` using the three core views below:

| Capture File | View & What to Show |
| --- | --- |
| `docs/assets/search-results.png` | **Semantic & Keyword Recall:** Active search query in `SearchHeader`, category filter pills (`All`, `Images`, `PDFs`, `Notes`) with item counts, match percentage bar (`Semantic`, `BM25`, `RRF`, `Rerank`, and `Page N` badges), and amber-highlighted snippets. |
| `docs/assets/ingest-clipboard.png` | **Capture Desk & Deduplication:** `IngestPanel` showing the **File / Screenshot** tab with a `Ctrl+V` clipboard paste preview badge (or the **Quick Note / Link** form and `409` duplicate notice with **Inspect existing** / **Save anyway**). |
| `docs/assets/detail-drawer.png` | **Detail Inspector Slide-Over:** Full-resolution screenshot or embedded PDF preview, context note callout, copyable full extracted OCR/PDF text, and the two-step delete confirmation footer. |

Once those images are saved in `docs/assets/`, embed them in Markdown with:

```markdown
![SnapRecall Search Results](docs/assets/search-results.png)
![SnapRecall Clipboard & Quick Note Ingest](docs/assets/ingest-clipboard.png)
![SnapRecall Detail Inspector Drawer](docs/assets/detail-drawer.png)
```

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

### Retrieval Evaluation & Latency
Run the self-contained evaluation harness in an isolated temporary directory (`tempfile.TemporaryDirectory`, leaving `uploads/` and `chroma_db/` untouched):
```powershell
python scripts/eval_retrieval.py
python scripts/eval_retrieval.py --json
```

Latest measured benchmark across `8` documents (`10` chunks, `10` labeled queries spanning exact error/ID tokens, multi-page PDF citations, and semantic paraphrases using `all-MiniLM-L6-v2` + `BM25Okapi` RRF):

| Metric | Measured Result |
| --- | --- |
| `Hit@1` | `100.0%` (`1.0000`) |
| `Hit@3` | `100.0%` (`1.0000`) |
| `MRR` | `1.0000` |
| `Page@1` (multi-page PDF citations) | `100.0%` (`2/2`) |
| Query Latency (`p50` / `p95`) | `12.44 ms` / `13.19 ms` (`11.84 ms` / `12.92 ms` JSON run) |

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

## Deployment (Local vs. Hosted)

SnapRecall defaults to local-only operation, while providing container and static-host configs if you deploy your own private instance:

| Mode | Backend | Frontend | Networking & Persistence |
| --- | --- | --- | --- |
| **Local (Default)** | `uvicorn main:app --host 127.0.0.1 --port 8000` | `npm run dev` on `http://127.0.0.1:5173` | Leave `VITE_API_BASE_URL` blank; Vite proxies `/api` and `/files` to `127.0.0.1:8000`. Data stays in `backend/uploads/` and `backend/chroma_db/`. |
| **Hosted** | Build & run [backend/Dockerfile](backend/Dockerfile) (`${PORT:-8000}`) | Deploy `frontend/` to Vercel with [frontend/vercel.json](frontend/vercel.json) | Set `VITE_API_BASE_URL=https://your-backend.example.com` in Vercel (prefixes `/api/*` and `/files/*`). Set `SNAPRECALL_CORS_ORIGINS=https://your-frontend.vercel.app` (and optionally `SNAPRECALL_CORS_ORIGIN_REGEX=https://.*\.vercel\.app`) and mount persistent storage for uploads and ChromaDB. |

### Hosted Step-by-Step (Backend on Render/Railway + Frontend on Vercel)
1. **Backend (Docker Web Service — e.g. Render or Railway):**
   - **Root Directory:** `backend`
   - **Runtime / Dockerfile:** `backend/Dockerfile` (`CMD` binds `0.0.0.0:${PORT:-8000}`)
   - **Health Check Path:** `/api/health`
   - **Environment Variables:**
     - `SNAPRECALL_CORS_ORIGINS=https://your-frontend.vercel.app`
     - `SNAPRECALL_CORS_ORIGIN_REGEX=https://.*\.vercel\.app` *(optional, enables Vercel preview URLs)*
     - `SNAPRECALL_ENABLE_RERANKER=true` *(set `false` on low-RAM instances if needed)*
     - `SNAPRECALL_UPLOADS_DIR=/var/data/uploads` & `SNAPRECALL_CHROMA_DIR=/var/data/chroma_db` *(if mounting a single persistent disk at `/var/data`)*
2. **Frontend (Vercel):**
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite` (uses [frontend/vercel.json](frontend/vercel.json))
   - **Build Command:** `npm run build` | **Output Directory:** `dist`
   - **Environment Variable:** `VITE_API_BASE_URL=https://your-backend-service.onrender.com` *(no trailing slash needed; `api.js` strips trailing slashes automatically)*

Example Docker command for local container testing on port `8080`:
```bash
cd snaprecall/backend
docker build -t snaprecall-backend .
docker run -d -p 8080:8000 \
  -e SNAPRECALL_CORS_ORIGINS="https://your-frontend.vercel.app,http://127.0.0.1:5173" \
  -v snaprecall_uploads:/app/uploads \
  -v snaprecall_chroma:/app/chroma_db \
  snaprecall-backend
```

---

## API Endpoint Summary

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Returns backend status, parent ChromaDB document count, embedding/OCR readiness, and reranker enabled/ready flags. |
| `POST` | `/api/ingest` | Multipart form upload (`file`, optional `note`, optional `allow_duplicate`). Computes SHA-256 (`409` with `duplicate_of` if already indexed), extracts & chunks text, embeds, stores in `uploads/` and `chroma_db/`, and returns `201 Created`. Rejects unsupported/corrupt files or empty extractions with blank notes (`400`). |
| `POST` | `/api/ingest/note` | JSON quick note or URL capture (`{ title, content, note, allow_duplicate }`). Validates non-empty `content` (`400`), checks SHA-256 (`409` with `duplicate_of` unless `allow_duplicate` is true), saves a `.md` file in `uploads/`, indexes in ChromaDB, and returns `201 Created`. |
| `GET` | `/api/search?q=...&limit=6` | Runs chunked dense vector + `BM25Okapi` RRF fusion and optional `CrossEncoder` reranking. Returns deduplicated parent matches with `score`, `semantic_score`, `lexical_score`, `rrf_score`, `rerank_score`, `matched_page`, `matched_terms`, `snippet`, and `file_url`. |
| `GET` | `/api/items` | Lists all indexed documents in reverse chronological order (`created_at` descending). |
| `DELETE` | `/api/items/{doc_id}` | Deletes a record from ChromaDB and removes its stored file from `uploads/` if no other record references it. |
| `GET` | `/files/{stored_filename}` | Serves stored screenshots, PDFs, and notes directly from `uploads/`. |

---

## License
Released under the [MIT License](LICENSE).
