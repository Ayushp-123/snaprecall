<div align="center">
  <img src="frontend/public/favicon.svg" alt="SnapRecall Logo" width="60" height="60" />
  <h1>SnapRecall</h1>
  <p><strong>Save it once. Find it when it matters.</strong></p>
  <p>
    Local-first hybrid knowledge retrieval for screenshots, multi-page PDFs, and notes — built for instant source verification, not chatbot filler.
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

## Why SnapRecall Exists

Everyone accumulates high-value fragments across unnamed screenshots (`Screenshot (482).png`), multi-page PDFs (`final_v2_revised.pdf`), and stray notes. Traditional file search scans **filenames**, missing visual text inside screenshots and conceptual phrasing inside dense manuals; cloud AI notebooks solve part of this at the expense of telemetry, recurring subscriptions, and uploading sensitive captures to third-party APIs.

**SnapRecall** turns local files into an offline-capable archival retrieval workspace: it extracts OCR text, PDF pages, and Markdown locally, fuses **code-aware lexical matching (`BM25Okapi`)** with **dense semantic vectors (`all-MiniLM-L6-v2` in `ChromaDB`)** via **Reciprocal Rank Fusion (RRF)** and optional **Cross-Encoder reranking**, and links directly back to the exact primary source and `#page=N` citation.

### Core Capabilities

| Capability | Implementation Details |
| --- | --- |
| **Multi-Format Capture** | Drag-and-drop, file browser (`PNG`, `JPG`, `JPEG`, `WEBP`, `PDF`, `TXT`, `MD`), global `Ctrl+V` clipboard screenshot paste, and Markdown quick note / URL capture (`POST /api/ingest/note`) with optional context tags (`Error`, `Receipt`, `Snippet`, `Link/Note`). |
| **Local Extraction Pipeline** | `RapidOCR` (ONNX runtime with Pillow EXIF auto-orientation, RGBA white-canvas compositing, and `0.45` confidence filtering), page-aware `pypdf` extraction (`1..N`), and overlapping word chunking (`280` words, `50`-word overlap). |
| **Hybrid Precision Search** | Exact symbol matching (`BM25Okapi` preserving tokens like `WinMain@16`, `ERR_4092`, `FirebaseOptions`, plus CamelCase sub-tokens) blended with `all-MiniLM-L6-v2` cosine similarity via `RRF` (`k=60`) and optional `cross-encoder/ms-marco-MiniLM-L6-v2` reranking. |
| **Direct Source Citations** | Highlights matched terms in extracted snippets, pins multi-page PDF hits to `Page N` (`#page=N`), and opens a split/drawer **Detail Inspector** for raw text copying, image zoom, or embedded PDF review. |
| **SHA-256 Deduplication** | Hashes normalized file/note payloads before indexing; exact duplicates return `409 Conflict` with `duplicate_of` so the user can inspect the existing entry or override with `allow_duplicate=true`. |
| **On-Demand Archival UI** | Calm archival palette (`#F6F4EE`, `#EFECE4`, `#FFFFFF`, `#1C1B18`, `#B84323`) with dedicated **Home**, **All Files / Images / PDFs / Notes / Recent** views (`List` & `Grid` modes, sorting, search-within-view), and user **Preferences**. |

---

## Hybrid Retrieval & Architecture

### Why Hybrid Lexical + Dense Fusion

Dense embeddings (`all-MiniLM-L6-v2`) handle natural-language paraphrases well (e.g., querying *"container pod crashing out of memory"* to retrieve an `OOMKilled Exit Code 137` screenshot), whereas `BM25Okapi` excels at exact identifiers (`ERR_4092`, `WinMain@16`, `INV-2026-1204`) that dense embeddings tend to smooth out.

SnapRecall indexes every ~280-word chunk (with user context note appended) across both engines and fuses chunk ranks using:

1. **Candidate Recall:** Fetches up to `top_k = min(total_chunks, max(limit * 4, rerank_candidates, 20))` chunk candidates from ChromaDB (`hnsw:space: cosine`) and `BM25Okapi` (with an overlap guard for small corpora).
2. **Reciprocal Rank Fusion (RRF):** Combines ranks with `rrf = sum(1 / (rrf_k + rank))` (`rrf_k = 60` default), normalized cleanly against `2 / (rrf_k + 1)`.
3. **Optional Cross-Encoder Reranking:** Rescores the top `SNAPRECALL_RERANK_CANDIDATES` (`15` default) chunks using `cross-encoder/ms-marco-MiniLM-L6-v2` (`0.55 * sigmoid_rerank + 0.45 * rrf_norm`), falling back transparently to `RRF` offline or when disabled.
4. **Parent Deduplication & Page Grounding:** Deduplicates chunk hits by parent `doc_id` to surface each document's highest-scoring chunk and `matched_page` citation.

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
    subgraph UI["Frontend (React 19 + Vite + Tailwind CSS v4)"]
        direction LR
        NAV["NavSidebar + SnapRecallLogo"]
        HOME["HomeWorkspace (Search + Quick Capture + Recent)"]
        SRCH["SearchHeader + SearchResultsView + MatchBadge + HighlightText"]
        LIB["LibraryView + MediaThumb (List & Grid)"]
        ING["IngestPanel (Dropzone, Ctrl+V, Quick Note, 409 Guard)"]
        INSP["DetailInspector (Preview, #page=N PDF, Raw Text, Delete)"]
        SET["SettingsView (Vault Status + User Preferences)"]
        CLIENT["api.js + format.js (sanitizeSafeHref, Proxy / VITE_API_BASE_URL)"]
    end

    subgraph API["Backend API (FastAPI + Python 3.12)"]
        HEALTH["GET /api/health"]
        INGEST["POST /api/ingest & /api/ingest/note"]
        SEARCH["GET /api/search"]
        ITEMS["GET /api/items & DELETE /api/items/:doc_id"]
        FILES["GET /files/:stored_filename (nosniff + containment)"]
    end

    subgraph CORE["Extraction, Embeddings & Store"]
        SEC["Validation (413 Chunk Limit, MIME Check, Safe Note/URL Guard)"]
        EXT["extractors.py (RapidOCR + pypdf + Segment Chunker)"]
        STR["store.py (SHA-256 Dedupe + Embedder + BM25 + RRF + CrossEncoder)"]
    end

    subgraph DISK["On-Disk Persistence"]
        UP["SNAPRECALL_UPLOADS_DIR (backend/uploads/)"]
        DB["SNAPRECALL_CHROMA_DIR (backend/chroma_db/)"]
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

---

## Retrieval Evaluation & Methodology

SnapRecall ships with an isolated evaluation benchmark harness in [backend/scripts/eval_retrieval.py](backend/scripts/eval_retrieval.py). It spins up an ephemeral `tempfile.TemporaryDirectory` so local user data (`backend/uploads/` and `backend/chroma_db/`) is never touched.

- **Corpus Composition:** `8` synthetic multi-format documents (`10` chunks across Flutter/Firebase error screenshots, a 3-page C++/pgBouncer manual, Kubernetes OOM alert, travel ticket, router config, NVMe receipt, design tokens, and FastAPI startup snippet).
- **Query Suite:** `10` labeled queries spanning `exact-code`, `exact-id`, `multipage-pdf` (verifying `Page@1` precision), and `semantic-paraphrase`.

Run the benchmark locally:

```powershell
cd snaprecall\backend
.\.venv\Scripts\python.exe scripts\eval_retrieval.py
.\.venv\Scripts\python.exe scripts\eval_retrieval.py --json
```

### Recorded Local Benchmark (`all-MiniLM-L6-v2` + `BM25Okapi` RRF)

| Metric | Recorded Result | Scope / Notes |
| --- | --- | --- |
| `Hit@1` | `100.0%` (`1.0000`) | Measured on 10 queries / 8 docs (`10` chunks) |
| `Hit@3` | `100.0%` (`1.0000`) | Exact tokens + semantic paraphrases |
| `MRR` | `1.0000` | Mean Reciprocal Rank across the 10-query benchmark |
| `Page@1` | `100.0%` (`2/2`) | Correct page localization inside the 3-page PDF (`pages 2 & 3`) |
| Latency (`p50` / `p95`) | `12.44 ms` / `13.19 ms` | `11.84 ms` / `12.92 ms` on `--json` run (BM25 + Dense RRF, reranker off) |

> **Honest methodology note:** This small 8-document suite validates regression-free hybrid ranking, exact code-symbol preservation, and page citation accuracy cleanly in isolation; absolute recall and `p50`/`p95` latencies on larger real-world vaults will vary with document count, chunk volume, CPU/RAM hardware, and whether Cross-Encoder reranking (`--rerank on`) is active.

---

## Quickstart & Setup

### Prerequisites
- **Python 3.12** (recommended on Windows via `py -3.12` so prebuilt binary wheels for `onnxruntime`, `torch`, and `chromadb` install cleanly)
- **Node.js 20+** and **npm**
- **Docker** *(optional, for containerized backend runs)*

### 1. Clone the Repository

```powershell
git clone https://github.com/Ayushp-123/snaprecall.git
cd snaprecall
```

### 2. Backend Setup & Launch (Windows PowerShell)

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env   # Optional: override ports, CORS, OCR threshold, or paths
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

> **First startup note:** `sentence-transformers` downloads `all-MiniLM-L6-v2` (~90 MB) and `RapidOCR` caches its lightweight ONNX OCR models locally. Once cached, ingestion and search run offline. If Cross-Encoder reranking is enabled (`SNAPRECALL_ENABLE_RERANKER=true`), `cross-encoder/ms-marco-MiniLM-L6-v2` lazy-loads on search and falls back to RRF when offline.

### 3. Frontend Setup & Launch (Second Terminal)

```powershell
cd frontend
Copy-Item .env.example .env   # Optional: leave VITE_API_BASE_URL blank to use Vite's /api proxy
npm install
npm run dev
```

Open `http://127.0.0.1:5173/` (`vite.config.js` proxies `/api` and `/files` to `http://127.0.0.1:8000`).

### 4. Seed Sample Data (Optional)

Populate 4 realistic starter items (train ticket, router config, FastAPI snippet, and hardware receipt) idempotently via the running API (skipping `409` duplicates) or directly against `ChromaDB` when stopped:

```powershell
cd backend
.\.venv\Scripts\python.exe scripts\seed_demo.py
```

### 5. Docker Local Run (Backend)

```bash
cd backend
docker build -t snaprecall-backend .
docker run -d -p 8080:8000 \
  -e SNAPRECALL_CORS_ORIGINS="http://127.0.0.1:5173,http://localhost:5173" \
  -v snaprecall_uploads:/app/uploads \
  -v snaprecall_chroma:/app/chroma_db \
  snaprecall-backend
```

---

## Testing & Verification

### Backend Suite (`17` Tests)

Covers empty/seeded vault health, image/PDF/note ingestion, non-ASCII filenames, `413` byte limit, MIME validation, path traversal containment, unsafe URL scheme checks, `409` SHA-256 deduplication, idempotent seeding, real RapidOCR + MiniLM end-to-end indexing, multi-page PDF chunking, reranker fallback/scoring, evaluation harness isolation, and CORS headers:

```powershell
cd snaprecall\backend
.\.venv\Scripts\pip.exe install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -v tests/test_api.py
```

### Frontend Unit Tests (`17` Tests) & Production Build

Covers `VITE_API_BASE_URL` normalization, `sanitizeSafeHref()` security checks, `409` duplicate handling, query highlight splitting without HTML injection, clipboard queue/batch deduplication, quick-query extraction, recent access helpers, library sorting/filtering, and Vite bundling (`dist/`):

```powershell
cd snaprecall\frontend
node --test tests/format.test.mjs tests/api.test.mjs
npm run build
```

---

## API Reference & Environment Variables

### REST Endpoints

| Method | Endpoint | Request / Behavior | Response |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Service readiness, parent `collection_count`, embedder/OCR readiness, and reranker flags | `200 OK` (`HealthResponse`) |
| `POST` | `/api/ingest` | Multipart `file` + optional `note` + `allow_duplicate`; checks `413` limit, MIME type, SHA-256 (`409` w/ `duplicate_of`), OCR/PDF text | `201 Created` (`DocumentRecord`) |
| `POST` | `/api/ingest/note` | JSON `{ title, content, note, allow_duplicate }`; validates `content` (`400`) & safe URLs, stores `.md`, checks SHA-256 (`409`) | `201 Created` (`DocumentRecord`) |
| `GET` | `/api/search` | Query `?q=...&limit=6` (`1..50`); dense cosine + `BM25Okapi` RRF fusion + optional reranker, deduped by `doc_id` | `200 OK` (`SearchResponse`) |
| `GET` | `/api/items` | Lists all parent documents sorted reverse-chronologically (`created_at` desc) | `200 OK` (`ItemsResponse`) |
| `DELETE` | `/api/items/{doc_id}` | Removes all chunk vectors for `doc_id` (`404` if missing) and unlinks upload file only when unreferenced | `200 OK` (`DeleteResponse`) |
| `GET` | `/files/{stored_filename}` | Path-contained file response (`404` on traversal/missing); serves `.txt`/`.md` safely as `text/plain; charset=utf-8` | `200 OK` (File bytes) |

### Environment Configuration

Full templates live in [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example).

| Variable | Default | Purpose |
| --- | --- | --- |
| `SNAPRECALL_HOST` | `127.0.0.1` | FastAPI/Uvicorn bind host (overridden to `0.0.0.0` in [backend/Dockerfile](backend/Dockerfile)) |
| `SNAPRECALL_PORT` | `8000` | Backend listen port |
| `SNAPRECALL_CORS_ORIGINS` | Local dev origins (`5173`, `4173`, `3000`) | Comma-separated allowed browser origins (`trailing slashes` stripped cleanly) |
| `SNAPRECALL_CORS_ORIGIN_REGEX` | `""` | Optional regex for preview origins (e.g., `https://.*\.vercel\.app`) |
| `SNAPRECALL_MAX_UPLOAD_MB` | `25` | Enforced max file/note byte size (`413` returned if exceeded) |
| `SNAPRECALL_ENABLE_RERANKER` | `true` | Enables optional Cross-Encoder rescoring over top candidates |
| `SNAPRECALL_RERANK_CANDIDATES` | `15` | Number of top RRF chunk candidates passed to the Cross-Encoder |
| `SNAPRECALL_RERANKER_MODEL` | `cross-encoder/ms-marco-MiniLM-L6-v2` | Cross-Encoder model identifier |
| `SNAPRECALL_OCR_MIN_CONFIDENCE` | `0.45` | Minimum RapidOCR line confidence (`0.0–1.0`) |
| `SNAPRECALL_RRF_K` | `60` | Reciprocal Rank Fusion smoothing constant |
| `SNAPRECALL_CHUNK_WORDS` | `280` | Approximate target word count per indexed document chunk |
| `SNAPRECALL_CHUNK_OVERLAP_WORDS` | `50` | Overlapping words preserved across consecutive chunks |
| `SNAPRECALL_UPLOADS_DIR` | `./uploads` | Directory storing raw uploaded files and `.md` notes |
| `SNAPRECALL_CHROMA_DIR` | `./chroma_db` | Persistent ChromaDB HNSW vector index directory |
| `SNAPRECALL_COLLECTION` | `snaprecall_items` | ChromaDB collection name |
| `SNAPRECALL_EMBEDDING_MODEL` | `all-MiniLM-L6-v2` | Sentence-Transformer embedding model name |
| `VITE_API_BASE_URL` | `""` | Blank in local Vite dev proxy mode; set to hosted backend origin in production |

---

## Security, Privacy & Production Deployment

### Built-In Security & Hygiene Guards
- **Bounded Uploads (`413`):** `_read_upload_bytes_limited()` streams uploads in `1 MB` chunks and aborts cleanly once `SNAPRECALL_MAX_UPLOAD_MB` (`25 MB`) is exceeded.
- **Extension + MIME Allowlisting:** `validate_upload_content_type()` checks file extensions and non-generic MIME headers against `ALLOWED_MIME_BY_TYPE` before processing.
- **Strict Path Containment:** `resolve_upload_path()` rejects `/`, `\`, `..`, NUL bytes, and symlinks/paths escaping `SNAPRECALL_UPLOADS_DIR`.
- **URL & Control-Char Hygiene:** Both backend `validate_note_safety()` and frontend `sanitizeSafeHref()` reject control characters, protocol-relative `//` URLs, and unsafe schemes (`javascript:`, `data:`, `file:`, `vbscript:`, `blob:`), allowing only `http://`, `https://`, or safe relative routes; external links render with `rel="noopener noreferrer"`.
- **Header & Error Hygiene:** HTTP middleware attaches `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`, `.txt`/`.md` uploads serve strictly as `text/plain; charset=utf-8`, and unexpected exceptions return sanitized `500` payloads without stack traces.

### Trust Boundaries & Hosted Deployment

> **Single-operator trust boundary:** By design ([VISION.md](VISION.md)), SnapRecall V1 ships **without user accounts, API tokens, or multi-tenant authentication**. Running locally binds strictly to `127.0.0.1` so data stays on-machine. If you host SnapRecall publicly (for example, backend Docker on Render/Railway + frontend SPA on Vercel), place it behind an authenticated proxy or private network gateway, restrict `SNAPRECALL_CORS_ORIGINS` to your frontend origin, and attach persistent storage volumes for `SNAPRECALL_UPLOADS_DIR` and `SNAPRECALL_CHROMA_DIR`.

**Hosted Deployment Setup:**
- **Backend (Render / Railway Docker):** Set root directory to `backend`, use [backend/Dockerfile](backend/Dockerfile) (`0.0.0.0:${PORT:-8000}`), set health check to `/api/health`, set `SNAPRECALL_CORS_ORIGINS`, mount persistent volumes to `/var/data/uploads` and `/var/data/chroma_db`, and optionally set `SNAPRECALL_ENABLE_RERANKER=false` on constrained RAM tiers.
- **Frontend (Vercel):** Set root directory to `frontend` (uses [frontend/vercel.json](frontend/vercel.json) SPA rewrite), set build command `npm run build` (`dist/`), and configure `VITE_API_BASE_URL=https://your-backend.example.com`.

---

## Repository Structure

```text
snaprecall/
├── .gitignore                         # Ignores venvs, .env.* (!.env.example), keys, DBs, uploads/, chroma_db/, dist/
├── LICENSE                            # MIT License (2026 Ayush Patnayak)
├── PROGRESS.md                        # Engineering milestones & verified test checkpoints
├── README.md                          # Architecture, retrieval pipeline, evaluation & setup documentation
├── VISION.md                          # Product vision, trust boundaries & visual craft specification
├── backend/
│   ├── .dockerignore                  # Excludes tests, caches, venvs, runtime volumes, and local secrets
│   ├── .env.example                   # Backend configuration template
│   ├── Dockerfile                     # Slim Python 3.12 container image for hosted Uvicorn deployment
│   ├── config.py                      # Env-backed Settings, MIME allowlist & CORS defaults
│   ├── extractors.py                  # RapidOCR, pypdf page extraction, note URL validation & path containment
│   ├── main.py                        # FastAPI app, chunked upload limit, security middleware & REST routes
│   ├── requirements-dev.txt           # Runtime dependencies + pytest & httpx
│   ├── requirements.txt               # Core Python runtime dependencies
│   ├── schemas.py                     # Pydantic response & ingest models + parent doc_id resolvers
│   ├── store.py                       # ChromaDB store, SHA-256 dedupe, BM25Okapi, RRF & CrossEncoder reranker
│   ├── scripts/
│   │   ├── eval_retrieval.py          # Isolated Hit@1, Hit@3, MRR, Page@1 & p50/p95 benchmark harness
│   │   └── seed_demo.py               # Idempotent starter dataset seeder (API or direct store fallback)
│   └── tests/
│       └── test_api.py                # 17 FastAPI, retrieval, OCR, reranker & security tests
└── frontend/
    ├── .env.example                   # Frontend VITE_API_BASE_URL configuration template
    ├── index.html                     # Editorial fonts, favicon link & page shell
    ├── package-lock.json              # Locked Node dependency manifest
    ├── package.json                   # React 19, Vite 6, Tailwind CSS v4 & lucide-react scripts
    ├── vercel.json                    # Vercel Vite build & SPA fallback rewrite config
    ├── vite.config.js                 # Dev server (127.0.0.1:5173) with /api & /files backend proxy
    ├── public/
    │   └── favicon.svg                # Geometric SnapRecall SVG browser tab icon
    ├── src/
    │   ├── App.jsx                    # Workspace state, search debouncing, recents & capture modal wiring
    │   ├── api.js                     # REST client, sanitizeSafeHref(), resolveFileUrl() & 409 error parsing
    │   ├── index.css                  # Editorial warm paper styling tokens & interaction utilities
    │   ├── main.jsx                   # React entrypoint
    │   ├── utils/
    │   │   └── format.js              # Highlight segmentation, tag helpers, recent history & sorting/filtering
    │   └── components/
    │       ├── DetailInspector.jsx    # Right/sheet preview, #page=N PDF links, extracted text copy & delete
    │       ├── HighlightText.jsx      # Safe matched-term highlighting component
    │       ├── HomeWorkspace.jsx      # Hero search command bar, quick capture, library bar & recents
    │       ├── IngestPanel.jsx        # Multi-file queue, Ctrl+V paste, quick note & 409 duplicate resolution
    │       ├── LibraryView.jsx        # All Files / Images / PDFs / Notes / Recent view with List & Grid modes
    │       ├── MatchBadge.jsx         # Hybrid / Lexical / Semantic match indicator badge
    │       ├── MediaThumb.jsx         # Shared document/image thumbnail preview tile
    │       ├── NavSidebar.jsx         # Desktop sidebar, compact tablet rail & mobile bottom/drawer navigation
    │       ├── SearchHeader.jsx       # Sticky query input (/ shortcut, Esc clear)
    │       ├── SearchResultsView.jsx  # Category-filtered results stream with snippets & page citations
    │       ├── SettingsView.jsx       # User Preferences (view mode, sort, clear recents) & Vault Status
    │       └── SnapRecallLogo.jsx     # Geometric SVG brand logo mark
    └── tests/
        ├── api.test.mjs               # Node unit tests for URL sanitization, API base normalization & 409 flows
        └── format.test.mjs            # Node unit tests for highlight splitting, batch queue, tags & sorting
```

---

## Contributing

Contributions are welcome! To propose improvements or bug fixes:

1. Fork the repository and create a feature branch from `main`.
2. Ensure changes preserve security invariants (`resolve_upload_path`, `validate_note_safety`, `sanitizeSafeHref`, MIME allowlisting, and upload limits).
3. Run both test suites and verify the production build before opening a pull request:
   - Backend: `pytest -v tests/test_api.py` (`17 passed`)
   - Frontend: `node --test tests/format.test.mjs tests/api.test.mjs` (`17 passed`) and `npm run build`

---

## License & Author

- **License:** Released under the [MIT License](LICENSE).
- **Author:** **Ayush Patnayak** ([@Ayushp-123](https://github.com/Ayushp-123))
