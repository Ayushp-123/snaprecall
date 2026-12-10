<div align="center">
  <img src="frontend/public/favicon.svg" alt="SnapRecall Logo" width="60" height="60" />
  <h1>SnapRecall</h1>
  <p><strong>Save it once. Find it when it matters.</strong></p>
  <p>
    Local-first personal knowledge retrieval for screenshots, multi-page PDFs, and notes — built for instant primary-source recall with hybrid lexical + semantic search, not chatbot filler.
  </p>
  <p>
    <img src="https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.12" />
    <img src="https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/React-19_%2B_Vite-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19 + Vite" />
    <img src="https://img.shields.io/badge/ChromaDB-HNSW_Cosine-B84323?style=flat-square" alt="ChromaDB" />
    <img src="https://img.shields.io/badge/License-MIT-1C1B18?style=flat-square" alt="MIT License" />
  </p>
</div>

---

## Live Deployment

- **Live Web App (Vercel):** https://snaprecall-ayush.vercel.app/
- **Backend API & Interactive Docs (Railway):** https://snaprecall-production-4f30e232.up.railway.app/docs

---

## Overview & Key Features

Everyone accumulates high-value fragments across unnamed screenshots (`Screenshot (482).png`), multi-page PDFs (`final_v2_revised.pdf`), and stray notes. Traditional file search scans **filenames**, missing text trapped inside screenshots and concepts inside dense documents. **SnapRecall** turns captured items into an instant archival retrieval workspace:

- **Quick Capture (Multi-Format Ingestion):** Drag-and-drop or browse `PNG`, `JPG`, `JPEG`, `WEBP`, `PDF`, `TXT`, and `MD` files, paste screenshots globally with `Ctrl+V`, or save Markdown quick notes and URLs (`POST /api/ingest/note`) with optional one-tap context tags (`Error`, `Receipt`, `Snippet`, `Link/Note`).
- **OCR & Page-Aware PDF Extraction:** Extracts visual text offline from screenshots using `RapidOCR` (with Pillow EXIF normalization, white-canvas alpha compositing, and `0.45` confidence filtering) and extracts page-numbered text (`1..N`) from PDFs via `pypdf` into overlapping ~280-word chunks.
- **Dense Vector Embeddings & ChromaDB Storage:** Embeds document chunks + user context using `sentence-transformers/all-MiniLM-L6-v2` into persistent `ChromaDB` cosine HNSW storage alongside raw files in `uploads/`.
- **Hybrid Natural-Language & Exact Keyword Search:** Combines `all-MiniLM-L6-v2` semantic vectors with code-aware `BM25Okapi` lexical matching (`WinMain@16`, `ERR_4092`, `FirebaseOptions`) via **Reciprocal Rank Fusion (`RRF`)** and optional `cross-encoder/ms-marco-MiniLM-L6-v2` reranking.
- **Grounded Source Inspection & Deduplication:** Highlights matched query terms in snippets, links multi-page PDF matches straight to `#page=N`, detects duplicate uploads via `SHA-256` (`409 Conflict` with **Inspect existing** / **Save anyway**), and provides on-demand **Home**, **All Files / Images / PDFs / Notes / Recent**, and **Settings** views.

---

## Tech Stack

| Layer | Technology | Role |
| --- | --- | --- |
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, `lucide-react` | Responsive archival workspace (`HomeWorkspace`, `SearchResultsView`, `LibraryView`, `IngestPanel`, `DetailInspector`, `SettingsView`, `NavSidebar`, `SnapRecallLogo`) hosted on Vercel |
| **Backend API** | FastAPI, Uvicorn, Pydantic | REST API (`/api/health`, `/api/ingest`, `/api/ingest/note`, `/api/search`, `/api/items`, `/files`), upload limits, path safety & CORS middleware hosted on Railway |
| **Embeddings & Rerank** | `sentence-transformers/all-MiniLM-L6-v2`, `cross-encoder/ms-marco-MiniLM-L6-v2` | L2-normalized semantic retrieval (`384`-dim vectors) and optional top-15 Cross-Encoder rescoring with offline RRF fallback |
| **Vector & Lexical Index** | ChromaDB (`PersistentClient`, cosine HNSW) + `BM25Okapi` | Persistent chunk vectors/metadata paired with code-symbol lexical scoring fused via RRF (`k=60`) |
| **OCR & Document Parsing** | `rapidocr-onnxruntime`, Pillow, `pypdf` | Local screenshot OCR, EXIF/alpha preprocessing, page-level PDF parsing, and UTF-8 Markdown/text reading |

---

## Architecture & Folder Structure

### Hybrid Retrieval Pipeline

```mermaid
flowchart LR
    Q["User Query (SearchHeader / HomeWorkspace)"] --> TOK["Code-Aware Tokenizer (Symbols + CamelCase)"]
    Q --> QEMB["all-MiniLM-L6-v2 Query Embedding"]

    TOK --> BM25["BM25Okapi Chunk Index"]
    QEMB --> CHROMA["ChromaDB Cosine HNSW"]

    BM25 --> RRF["Chunk-Level RRF Fusion (k=60)"]
    CHROMA --> RRF

    RRF --> RERANK{"Cross-Encoder Reranker Enabled & Ready?"}
    RERANK -- Yes --> CE["ms-marco-MiniLM-L6-v2 Top-15 Blend (0.55 CE + 0.45 RRF)"]
    RERANK -- "Fallback / Off" --> DEDUP["Deduplicate by Parent doc_id"]
    CE --> DEDUP

    DEDUP --> SNIP["Context Snippet + Matched Terms + matched_page"]
    SNIP --> RES["SearchResultsView + DetailInspector (#page=N)"]
```

### End-to-End System Architecture

```mermaid
flowchart TB
    subgraph UI["Frontend (Vercel SPA — React 19 + Vite)"]
        direction LR
        NAV["NavSidebar + SnapRecallLogo"]
        HOME["HomeWorkspace (Search + Quick Capture + Recent)"]
        SRCH["SearchHeader + SearchResultsView + MatchBadge + HighlightText"]
        LIB["LibraryView + MediaThumb (List & Grid)"]
        ING["IngestPanel (Dropzone, Ctrl+V, Quick Note, 409 Guard)"]
        INSP["DetailInspector (Preview, #page=N PDF, Raw Text, Delete)"]
        SET["SettingsView (Vault Status + User Preferences)"]
        CLIENT["api.js + format.js (sanitizeSafeHref, VITE_API_BASE_URL / Vite Proxy)"]
    end

    subgraph API["Backend API (Railway Docker — FastAPI + Uvicorn)"]
        HEALTH["GET / HEAD /api/health"]
        INGEST["POST /api/ingest & /api/ingest/note"]
        SEARCH["GET /api/search"]
        ITEMS["GET /api/items & DELETE /api/items/:doc_id"]
        FILES["GET / HEAD /files/:stored_filename"]
    end

    subgraph CORE["Extraction, Embeddings & Store"]
        SEC["Security Guards (413 Chunk Limit, MIME Check, Safe Note/URL Validation)"]
        EXT["extractors.py (RapidOCR + pypdf + Chunking + Path Containment)"]
        STR["store.py (SHA-256 Dedupe + MiniLM + BM25 + RRF + CrossEncoder)"]
    end

    subgraph DISK["Persistent Storage"]
        UP["SNAPRECALL_UPLOADS_DIR (uploads/)"]
        DB["SNAPRECALL_CHROMA_DIR (chroma_db/)"]
    end

    NAV --> HOME
    NAV --> LIB
    NAV --> SET
    HOME --> INSP
    LIB --> INSP
    SRCH --> INSP
    HOME --> CLIENT
    SRCH --> CLIENT
    ING --> CLIENT
    INSP --> CLIENT
    SET --> CLIENT

    CLIENT --> HEALTH
    CLIENT --> INGEST
    CLIENT --> SEARCH
    CLIENT --> ITEMS
    CLIENT --> FILES
    INGEST --> SEC
    SEC --> EXT
    EXT --> STR
    INGEST --> UP
    SEARCH --> STR
    STR --> DB
    ITEMS --> STR
    ITEMS --> UP
    FILES --> UP
    HEALTH --> STR
```

### Repository Tree

```text
snaprecall/
├── .gitignore                         # Ignores venvs, .env*, keys, DBs, uploads/, chroma_db/, dist/, .vercel/
├── LICENSE                            # MIT License (2026 Ayush Patnayak)
├── PROGRESS.md                        # Milestone tracking & verified engineering log
├── README.md                          # Live links, architecture, setup & deployment guide
├── VISION.md                          # Product vision, trust boundaries & visual system
├── backend/
│   ├── .dockerignore                  # Excludes tests, caches, venvs, local volumes & secrets
│   ├── .env.example                   # Backend configuration template
│   ├── Dockerfile                     # Python 3.12-slim container (exec uvicorn on ${PORT:-8000})
│   ├── config.py                      # Env-backed Settings, MIME allowlists & CORS defaults
│   ├── extractors.py                  # RapidOCR, pypdf page extraction, note URL validation & path safety
│   ├── main.py                        # FastAPI app, chunked 413 guard, security headers & REST routes
│   ├── requirements-dev.txt           # Runtime deps + pytest & httpx
│   ├── requirements.txt               # Core Python runtime dependencies
│   ├── schemas.py                     # Pydantic models & parent document ID helpers
│   ├── store.py                       # ChromaDB store, SHA-256 dedupe, BM25Okapi, RRF & CrossEncoder reranker
│   ├── scripts/
│   │   ├── eval_retrieval.py          # Isolated Hit@1, Hit@3, MRR, Page@1 & p50/p95 benchmark harness
│   │   └── seed_demo.py               # Idempotent demo item seeder (API or direct store)
│   └── tests/
│       └── test_api.py                # 17 FastAPI, OCR, retrieval, reranker & security tests
└── frontend/
    ├── .env.example                   # Frontend VITE_API_BASE_URL configuration template
    ├── .gitignore                     # Ignores node_modules/, dist/, .vercel/, .env* (!.env.example)
    ├── index.html                     # Editorial fonts, favicon link & app shell
    ├── package-lock.json              # Locked frontend dependency tree
    ├── package.json                   # React 19, Vite 6, Tailwind CSS v4 & lucide-react
    ├── vercel.json                    # Vercel Vite build & SPA fallback rewrites
    ├── vite.config.js                 # Local dev server (127.0.0.1:5173) proxying /api & /files
    ├── public/
    │   └── favicon.svg                # Geometric SnapRecall SVG icon
    ├── src/
    │   ├── App.jsx                    # Workspace state, search debouncing, recents & capture modal
    │   ├── api.js                     # REST client, sanitizeSafeHref(), resolveFileUrl() & 409 handling
    │   ├── index.css                  # Warm editorial theme styling & interaction utilities
    │   ├── main.jsx                   # React entrypoint
    │   ├── utils/
    │   │   └── format.js              # Highlight splitting, tag helpers, recents & sorting/filtering
    │   └── components/                # DetailInspector, HighlightText, HomeWorkspace, IngestPanel,
    │                                  # LibraryView, MatchBadge, MediaThumb, NavSidebar, SearchHeader,
    │                                  # SearchResultsView, SettingsView, SnapRecallLogo
    └── tests/
        ├── api.test.mjs               # Node unit tests for URL safety, API URLs & 409 conflict flows
        └── format.test.mjs            # Node unit tests for highlights, batch queue, tags & sorting
```

---

## Local Development Setup

### Prerequisites
- **Python 3.12** (recommended on Windows via `py -3.12` so binary wheels for `onnxruntime`, `torch`, and `chromadb` install cleanly)
- **Node.js 20+** and **npm**

### 1. Clone the Repository

```bash
git clone https://github.com/Ayushp-123/snaprecall.git
cd snaprecall
```

### 2. Backend Setup (`backend/`)

**Windows PowerShell:**
```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env   # Optional: customize port, CORS, OCR confidence, or storage paths
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

**macOS / Linux:**
```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

> On initial startup, `sentence-transformers` caches `all-MiniLM-L6-v2` (~90 MB) and `RapidOCR` caches lightweight ONNX OCR models locally. Subsequent runs work offline.

### 3. Frontend Setup (`frontend/`, second terminal)

```bash
cd frontend
cp .env.example .env   # PowerShell: Copy-Item .env.example .env (leave VITE_API_BASE_URL blank locally)
npm install
npm run dev
```

Open `http://127.0.0.1:5173/` (`vite.config.js` proxies `/api` and `/files` to `http://127.0.0.1:8000`).

### 4. Demo Data, Benchmark & Test Verification

```powershell
# Optional: seed starter items idempotently (backend/)
.\.venv\Scripts\python.exe scripts\seed_demo.py

# Isolated retrieval benchmark (backend/)
.\.venv\Scripts\python.exe scripts\eval_retrieval.py

# Backend test suite (17 tests, backend/)
.\.venv\Scripts\pip.exe install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -v tests/test_api.py

# Frontend unit tests (17 tests) & production build (frontend/)
node --test tests/format.test.mjs tests/api.test.mjs
npm run build
```

> Latest local `eval_retrieval.py` run across `8` synthetic documents (`10` chunks, `10` queries with `all-MiniLM-L6-v2` + `BM25Okapi` RRF): `Hit@1: 100.0%`, `Hit@3: 100.0%`, `MRR: 1.0000`, `Page@1: 100.0% (2/2)`, `p50: 12.44 ms`, `p95: 13.19 ms`. Larger real-world corpora and active Cross-Encoder reranking will vary with hardware and corpus size.

---

## Production Environment Variables

In hosted production, the **Vercel** frontend connects directly to the **Railway** Docker backend:

### Vercel (`frontend/`)

| Variable | Production Value | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `https://snaprecall-production-4f30e232.up.railway.app` | Base origin prepended by `api.js` for all `/api/*` and `/files/*` requests (leave blank locally to use Vite's dev proxy) |

### Railway (`backend/`)

| Variable | Recommended / Default Value | Purpose |
| --- | --- | --- |
| `SNAPRECALL_CORS_ORIGINS` | `https://snaprecall-ayush.vercel.app` | Comma-separated allowed browser origins (`trailing slashes` stripped automatically) |
| `SNAPRECALL_CORS_ORIGIN_REGEX` | `https://.*\.vercel\.app` *(optional)* | Regex enabling Vercel preview deployment URLs |
| `SNAPRECALL_MAX_UPLOAD_MB` | `25` | Bounded upload/note byte cap (`413` if exceeded) |
| `SNAPRECALL_ENABLE_RERANKER` | `true` *(set `false` on low-RAM instances)* | Enables optional `cross-encoder/ms-marco-MiniLM-L6-v2` rescoring with graceful RRF fallback |
| `SNAPRECALL_UPLOADS_DIR` | `/var/data/uploads` *(with mounted volume)* | Directory storing uploaded screenshots, PDFs, and notes |
| `SNAPRECALL_CHROMA_DIR` | `/var/data/chroma_db` *(with mounted volume)* | Persistent ChromaDB HNSW vector index directory |

See [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example) for all optional tuning parameters (`SNAPRECALL_OCR_MIN_CONFIDENCE`, `SNAPRECALL_RRF_K`, `SNAPRECALL_CHUNK_WORDS`, `SNAPRECALL_RERANK_CANDIDATES`).

---

## API Overview & Security

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` / `HEAD` | `/api/health` | Service readiness, parent `collection_count`, embedder/OCR status, and reranker flags |
| `POST` | `/api/ingest` | Multipart `file` + optional `note` + `allow_duplicate` (`201 Created`, or `409` w/ `duplicate_of`) |
| `POST` | `/api/ingest/note` | JSON quick note/URL capture (`201 Created`, or `409` w/ `duplicate_of`) |
| `GET` | `/api/search` | Query `?q=...&limit=6` returning hybrid ranked parent documents, scores, `matched_page`, and snippets |
| `GET` | `/api/items` | Lists all indexed documents sorted newest first |
| `DELETE` | `/api/items/{doc_id}` | Removes ChromaDB vectors for `doc_id` and deletes upload file if unreferenced |
| `GET` / `HEAD` | `/files/{stored_filename}` | Path-contained file serving (`X-Content-Type-Options: nosniff`, `text/plain; charset=utf-8` for notes) |

- **Built-In Guards:** Bounded `1 MB` chunked upload reader (`413`), extension + MIME allowlist validation, strict `resolve_upload_path()` directory containment rejecting traversal, safe `http://`/`https://` URL checks (`validate_note_safety` & `sanitizeSafeHref`), and generic `500` error responses without stack trace leakage.
- **Trust Boundary ([VISION.md](VISION.md)):** V1 targets single-operator knowledge vaults without built-in multi-user authentication; when hosted publicly on Railway/Vercel, restrict `SNAPRECALL_CORS_ORIGINS` (`https://snaprecall-ayush.vercel.app`) and mount persistent storage or gate public access behind a proxy if private.

---

## License & Author

- **License:** [MIT License](LICENSE)
- **Author:** **Ayush Patnayak** ([@Ayushp-123](https://github.com/Ayushp-123))
