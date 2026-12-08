# SnapRecall — Build & Verification Progress

Legend: `[x]` done · `[~]` in progress · `[ ]` planned

## Step 0: Documentation & Git Setup
- [x] Create `snaprecall/VISION.md` defining problem, local-first V1 scope, and archival editorial craft direction.
- [x] Create `snaprecall/PROGRESS.md` milestone and verification tracker.
- [x] Create `snaprecall/.gitignore` excluding virtual environments, caches, `backend/uploads/`, `backend/chroma_db/`, `frontend/node_modules/`, and `frontend/dist/`.
- [x] Initialize Git (`main` branch) with remote `origin` (`https://github.com/Ayushp-123/snaprecall.git`) and commit initial docs (`docs: add VISION, PROGRESS tracker, and .gitignore for SnapRecall`).

## Step 1: Backend (`snaprecall/backend/`)
- [x] Set up Python `3.12.10` virtual environment (`.venv`) and install FastAPI, Uvicorn, RapidOCR, pypdf, ChromaDB, SentenceTransformers (`all-MiniLM-L6-v2`), Pillow, and Pydantic.
- [x] Implement local `uploads/` + `/files` static mount and persistent `chroma_db/` cosine vector store (`hnsw:space: "cosine"`).
- [x] Implement `/api/health`, `/api/ingest`, `/api/search`, `/api/items`, and `/api/items/{doc_id}` endpoints (`feat(backend): add OCR extraction and ChromaDB semantic search API`).
- [x] Verify backend API tests (`pytest -v tests/test_api.py`).

## Step 2: Frontend (`snaprecall/frontend/`) & README
- [x] Scaffold React (Vite) + Tailwind CSS workspace with Vite proxy for `/api` and `/files`.
- [x] Build Search Header (`/` shortcut, `Esc` clear, `Show all`), drag-and-drop Ingest Panel, Vault & Search Results List, and Detail Inspector Drawer.
- [x] Create `snaprecall/README.md` with Windows setup instructions and API summary (`feat(frontend): build SnapRecall UI, detail inspector, and setup README`).

## Step 3: Verification & Final Sync
- [x] Sync `PROGRESS.md` and verify initial full-stack build (`chore: verify build and update progress log`).

## Polish Plan — Step 1: Clipboard Screenshot Paste & Quick Note / Link Capture
- [x] Add `POST /api/ingest/note` (`QuickNoteIngestRequest`) saving `.md` source files in `backend/uploads/`, indexing into ChromaDB, and returning `201 Created` (`400 Bad Request` on empty content).
- [x] Add `derive_note_filename()` in `backend/extractors.py` and two-mode capture switcher (`File / Screenshot` with `Ctrl+V` clipboard paste + `Quick Note / Link`) in `frontend/src/components/IngestPanel.jsx`.
- [x] Committed as `feat: add clipboard screenshot paste and quick note capture`.

## Polish Plan — Step 2: Vault Type Filter Pills & SHA-256 Duplicate Detection
- [x] Compute SHA-256 hex digest (`compute_sha256`) on incoming file bytes (`POST /api/ingest`) and quick-note bytes (`POST /api/ingest/note`), persisting `sha256` in ChromaDB metadata (defaulting `""` for legacy records).
- [x] Return HTTP `409 Conflict` with `{ "detail": "Duplicate item already exists in vault.", "duplicate_of": <existing_record> }` when an exact match exists and `allow_duplicate` is false (supporting both form/JSON body and query parameter override).
- [x] Surface `err.duplicateOf` in `frontend/src/api.js` and add `force` override on `ingestFile` (aliased as `ingestDocument`) and `ingestQuickNote`.
- [x] Display inline `409` duplicate notice in `frontend/src/components/IngestPanel.jsx` with `Inspect existing` (opens `DetailInspector`) and `Save anyway` actions.
- [x] Consolidate compact category filter pills (`All`, `Images`, `PDFs`, `Notes`) with per-type counts inside `frontend/src/components/VaultList.jsx` directly above the vault/search stream, preserving search score order when filtering search results.
- [x] Verified `pytest -v tests/test_api.py` (`7 passed in 16.69s`), `node --test tests/format.test.mjs tests/api.test.mjs` (`7 passed, 0 failed`), and `npm run build` (`built in 3.66s`).
- [x] Committed as `feat: add vault category filters and sha256 duplicate detection`.

## Polish Plan — Step 3: Environment Config, Demo Seed Script & MIT License
- [x] Add `snaprecall/backend/.env.example` (`SNAPRECALL_HOST`, `SNAPRECALL_PORT`, `SNAPRECALL_CORS_ORIGINS`, `SNAPRECALL_OCR_MIN_CONFIDENCE`) and wire `Settings` (`backend/config.py`) + `main.py` with `python-dotenv` loading and safe fallback defaults.
- [x] Add `snaprecall/frontend/.env.example` (`VITE_API_BASE_URL`) and helper `buildApiUrl()` / `normalizeApiBase()` in `frontend/src/api.js` stripping trailing slashes cleanly.
- [x] Create idempotent CLI seed script `snaprecall/backend/scripts/seed_demo.py` (supports running API `POST /api/ingest/note` skipping `409` duplicates, or direct `SnapRecallStore` fallback when offline).
- [x] Add `snaprecall/LICENSE` (MIT License, Copyright 2026 Ayush Patnayak) and document env templates + seeding in `snaprecall/README.md`.
- [x] Verified `python scripts/seed_demo.py --help`, `pytest -v tests/test_api.py` (`9 passed in 20.41s`), `node --test tests/format.test.mjs tests/api.test.mjs` (`8 passed, 0 failed`), and `npm run build` (`built in 5.02s`).
- [x] Committed as `chore: add env examples, demo seed script, and MIT license`.

## Polish Plan — Step 4: GitHub README Polish & Deployment Readiness
- [x] Create `snaprecall/backend/Dockerfile` (`python:3.12-slim` with `libgomp1`, `libglib2.0-0`, `libgl1`, `uploads/` & `chroma_db/` creation, port `8000`, `uvicorn main:app --host 0.0.0.0 --port 8000`) and `snaprecall/backend/.dockerignore`.
- [x] Create `snaprecall/frontend/vercel.json` with Vite build and SPA rewrite configuration for hosted frontend deployments using `VITE_API_BASE_URL`.
- [x] Update `snaprecall/.gitignore` to exclude `frontend/.vercel/` and `.env.local` deploy artifacts.
- [x] Upgrade `snaprecall/README.md` with a Mermaid system architecture diagram, Visual Walkthrough & Screenshot Guide (`docs/assets/search-results.png`, `ingest-clipboard.png`, `detail-drawer.png`), and Local vs. Hosted deployment table.
- [x] Verified `pytest -v tests/test_api.py` (`9 passed in 28.64s`), `vercel.json` JSON validity, `node --test tests/format.test.mjs tests/api.test.mjs` (`8 passed, 0 failed`), and `npm run build` (`built in 5.56s`).
- [x] Committed as `docs: polish README with architecture diagram and add deployment config`.

## Polish Plan — Step 5: Multi-File Selection & Batch Indexing
- [x] Add `detectCaptureKind()`, `appendFilesToQueue()`, and `formatBatchSummary()` helpers in `frontend/src/utils/format.js` with unit coverage in `frontend/tests/format.test.mjs`.
- [x] Upgrade `frontend/src/components/IngestPanel.jsx` with `<input type="file" multiple>`, multi-file drag-and-drop, non-destructive `Ctrl+V` clipboard append queuing, per-item removal/clear controls, and `DuplicateConflictBox` helper component.
- [x] Implement sequential batch indexing (`Index N Items to Vault`) showing live per-row status badges (`Ready`, `Indexing...`, `Indexed`, `Duplicate`, `Error`), inline **Inspect** / **Save anyway** controls on `409` items, and clean removal of succeeded items while keeping unresolved items actionable.
- [x] Verified `node --test tests/format.test.mjs tests/api.test.mjs` (`10 passed, 0 failed`), `npm run build` (`built in 4.44s`), and `pytest -v tests/test_api.py` (`9 passed in 17.17s`).
- [x] Committed as `feat(frontend): support multi-file selection and batch vault indexing`.

## Retrieval Step 1: Document Chunking & Hybrid BM25 + Dense Vector RRF
- [x] Add `rank-bm25>=0.2.2` to `backend/requirements.txt` (installed in `.venv`) and configure `SNAPRECALL_RRF_K=60`, `SNAPRECALL_CHUNK_WORDS=280`, and `SNAPRECALL_CHUNK_OVERLAP_WORDS=50` in `backend/config.py` and `backend/.env.example`.
- [x] Update `backend/extractors.py` with `extract_pdf_pages()`, `extract_document_segments()`, and `chunk_document_segments()` preserving 1-based page numbers on PDF chunks and single-chunk behavior for short images/notes.
- [x] Upgrade `backend/store.py` & `backend/schemas.py` with multi-chunk ChromaDB indexing (`doc_id`, `chunk_index`, `total_chunks`, `page_number`), code-symbol lexical tokenization (`tokenize_lexical`), `BM25Okapi` scoring (with small-corpus overlap guard), and Reciprocal Rank Fusion (`rrf_score`, `semantic_score`, `lexical_score`, `matched_page`) deduplicated by parent `doc_id` with full parent-level deletion and legacy single-record compatibility.
- [x] Update `frontend/src/components/VaultList.jsx` and `frontend/src/components/DetailInspector.jsx` to show `Page N` citations (including `#page=N` PDF anchor links) and `Semantic` + `BM25` score indicators.
- [x] Verified `pytest -v tests/test_api.py` (`10 passed in 15.61s`), `node --test tests/format.test.mjs tests/api.test.mjs` (`10 passed, 0 failed`), and `npm run build` (`built in 2.72s`).
- [x] Committed as `feat(retrieval): add chunked indexing and BM25 + dense vector RRF search`.

## Retrieval Step 2: Optional Local Cross-Encoder Reranking
- [x] Add `SNAPRECALL_ENABLE_RERANKER=true`, `SNAPRECALL_RERANKER_MODEL=cross-encoder/ms-marco-MiniLM-L6-v2`, and `SNAPRECALL_RERANK_CANDIDATES=15` to `backend/.env.example` and `backend/config.py`.
- [x] Implement lazy/safe `RerankerService` (`CrossEncoder` with `torch.nn.Identity()`, `local_files_only=True` fast-path, sigmoid logit calibration, and graceful offline/error fallback to RRF) in `backend/store.py`.
- [x] Integrate top-candidate reranking (`0.55 * rerank_score + 0.45 * rrf_norm`) and post-rerank `doc_id` deduplication into `SnapRecallStore.search()`, exposing `rerank_score` on `SearchResultItem` and `reranker_enabled`/`reranker_ready` on `HealthResponse` (`backend/schemas.py`, `backend/main.py`).
- [x] Display `Rerank` alongside `RRF`, `Semantic`, `BM25`, and `Page N` in `frontend/src/components/VaultList.jsx` and `frontend/src/components/DetailInspector.jsx`.
- [x] Update `README.md` with updated Mermaid diagram, hybrid retrieval + reranking summary, and API reference.
- [x] Verified `pytest -v tests/test_api.py` (`13 passed in 13.91s`), `node --test tests/format.test.mjs tests/api.test.mjs` (`10 passed, 0 failed`), and `npm run build` (`built in 2.60s`).
- [x] Committed as `feat(retrieval): add cross-encoder reranking stage to search pipeline`.

## Retrieval Step 3: Evaluation Harness & Latency Benchmark
- [x] Create isolated benchmark harness `snaprecall/backend/scripts/eval_retrieval.py` (`tempfile.TemporaryDirectory`, `8` curated documents / `10` chunks, `10` labeled queries covering exact codes, multi-page PDF page citations, and semantic paraphrases, supporting `--rerank`, `--limit`, and `--json`).
- [x] Add `test_eval_retrieval_harness_runs_in_isolated_temp_store` to `backend/tests/test_api.py`.
- [x] Measured benchmark via `python scripts/eval_retrieval.py` (`all-MiniLM-L6-v2` + `BM25Okapi` RRF): `Hit@1 = 100.0%`, `Hit@3 = 100.0%`, `MRR = 1.0000`, `Page@1 = 100.0%`, `p50 = 12.44 ms`, `p95 = 13.19 ms` (`11.84 ms` / `12.92 ms` in `--json` run).
- [x] Documented evaluation commands and measured metrics in `snaprecall/README.md`.
- [x] Verified `pytest -v tests/test_api.py` (`14 passed in 13.98s`), `node --test tests/format.test.mjs tests/api.test.mjs` (`10 passed, 0 failed`), and `npm run build` (`built in 2.58s`).
- [x] Committed as `test(retrieval): add evaluation harness for Hit@K, MRR, and latency`.

## Hosted Deployment Readiness
- [x] Updated `backend/Dockerfile` (`CMD` binds `0.0.0.0:${PORT:-8000}`), `backend/config.py`, `backend/main.py`, and `backend/.env.example` with `SNAPRECALL_CORS_ORIGIN_REGEX` support and browser-safe wildcard CORS handling (`allow_credentials` disabled automatically when `*` is present).
- [x] Documented step-by-step hosted setup (Docker backend on Render/Railway + Vercel Vite frontend via `frontend/vercel.json`, `VITE_API_BASE_URL`, `SNAPRECALL_CORS_ORIGINS`, and persistent storage paths) in `README.md`.
- [x] Checked hosting environment: `docker`, `vercel`, `railway`, `fly`, `render`, and `gh` CLIs are not installed locally, so live cloud deploy requires dashboard/browser authentication.
- [x] Verified `pytest -v tests/test_api.py` (`15 passed in 19.03s`, including `test_hosted_cors_origins_and_regex`), `node --test tests/format.test.mjs tests/api.test.mjs` (`10 passed, 0 failed`), and `npm run build` (`built in 3.64s`).

## UI Simplification & On-Demand Vault Browse
- [x] Stripped unnecessary helper/meta copy across `SearchHeader.jsx`, `IngestPanel.jsx`, `VaultList.jsx`, and `DetailInspector.jsx`, and removed the bottom info banner in `App.jsx` while keeping the warm archival editorial palette (`#F6F4EE`, `#FFFFFF`, `#EFECE4`, `#B84323`).
- [x] Focused the default view on centered Search + Capture (`IngestPanel`), moving full vault browsing behind an explicit `All Files (N)` slide-over drawer (`z-40`, full-width on mobile, `max-w-2xl` on desktop) with `DetailInspector` (`z-50`) layering above it and priority-ordered `Escape` closing (`DetailInspector` first, then `All Files` drawer).
- [x] Verified `node --test tests/format.test.mjs tests/api.test.mjs` (`10 passed, 0 failed`), `npm run build` (`built in 4.84s`), Vite HMR clean updates on all 5 JSX files, and `pytest -v tests/test_api.py` (`15 passed in 23.14s`).

## Workspace Polish & Vault View Controls
- [x] Elevated default workspace into a dual-pane `lg:grid-cols-12` layout (`App.jsx`) pairing an upgraded **Capture** card (`IngestPanel.jsx` with structured card header, framed dropzone, crisp focus states, and one-tap `Error`, `Receipt`, `Snippet`, `Link/Note` context chips) with `RecentStrip.jsx` (latest 4 visual thumbnail/preview tiles + **All Files** trigger + live **Try searching** quick query pills extracted via `deriveQuickQueries`).
- [x] Refined `SearchHeader.jsx` active/focus states and `/` keyboard hint, and added a persistent **List / Grid** layout toggle (`GridThumb` cards + enhanced search result cards and score/page pills) in `VaultList.jsx`.
- [x] Verified `node --test tests/format.test.mjs tests/api.test.mjs` (`12 passed, 0 failed`), `npm run build` (`built in 3.77s`), Vite HMR clean reloads, and `pytest -v tests/test_api.py` (`15 passed in 18.08s`).

## Visual Craft & Product Identity Upgrade
- [x] Upgraded visual craft and depth across `index.css`, `SearchHeader.jsx`, `IngestPanel.jsx`, `RecentStrip.jsx`, `VaultList.jsx`, `DetailInspector.jsx`, and the `All Files` drawer (`App.jsx`) using `rounded-xl`/`rounded-2xl` surface hierarchy, `rounded-full` status/tag/score pills, subtle layered archival shadows, warm `#F6F4EE` top radiance, `#B84323` accent states, and an integrated command-bar search header.
- [x] Updated `deriveQuickQueries()` in `src/utils/format.js` to sample terms round-robin across distinct vault records and split underscore/hyphen filename stems cleanly, and balanced the companion column in `RecentStrip.jsx` with a compact local vault status pill row (`Ready · N indexed` + `img / pdf / note` breakdown).
- [x] Verified `node --test tests/format.test.mjs tests/api.test.mjs` (`12 passed, 0 failed`), `npm run build` (`built in 4.97s`), Vite HMR clean reloads, and `pytest -v tests/test_api.py` (`15 passed in 22.96s`).

## Memory Workspace Shell & Home View (Phase 1)
- [x] Added semantic theme variables (`--sr-bg: #F6F4EE`, `--sr-surface: #EFECE4`, `--sr-card: #FFFFFF`, `--sr-ink: #1C1B18`, `--sr-muted: #5C5850`, `--sr-border: #E3DFD5`, `--sr-accent: #B84323`) and `.sr-card` utilities in `index.html` and `src/index.css` paired with `Newsreader`, `Plus Jakarta Sans`, and `JetBrains Mono`.
- [x] Built responsive `NavSidebar.jsx` supporting `Home`, `All Files`, `Images`, `PDFs`, `Notes`, `Recent`, and `Settings` across desktop (`w-60` sidebar), tablet (`w-16` compact rail + expandable drawer), and mobile (top bar + compact bottom nav bar + full menu drawer), plus a global `+ Capture` dialog (`IngestPanel`).
- [x] Built `HomeWorkspace.jsx` (`"Your knowledge, within reach."`, global `/` search bar, inline Quick Capture, clickable library overview tiles, live `/api/health` Indexing Status indicator, `Recently added`, and `Recently accessed`), `RecentView.jsx`, `SettingsView.jsx`, and `localStorage` persistence helpers (`snaprecall_recent_accessed_v1` + automatic delete pruning) in `src/utils/format.js`.
- [x] Verified `node --test tests/format.test.mjs tests/api.test.mjs` (`13 passed, 0 failed`), `npm run build` (`built in 3.10s`), Vite HMR clean reloads, and `pytest -v tests/test_api.py` (`15 passed in 15.05s`).

## Search Match Clarity & Document Inspector (Phase 2)
- [x] Built `SearchResultsView.jsx` (paired with sticky `SearchHeader.jsx` and wired into `App.jsx`) with quick file-type filters (`All`, `Images`, `PDFs`, `Notes`), highlighted snippets/filenames, capture dates, `Page N` badges (`matched_page > 0`), and restrained match-type badges (`Exact match` for BM25 lexical hits, `Exact + Semantic` for hybrid hits, `Semantic match` for Dense/RRF/Rerank hits) backed by `classifySearchMatch()` and `summarizeMatchBreakdown()` in `src/utils/format.js`.
- [x] Refined `DetailInspector.jsx` into a full-screen mobile sheet / desktop right-side inspector keeping search results visible alongside it, displaying image or PDF `#page=N` preview + jump links, chunk/page citation & retrieval signal metadata, matched terms, context note, extracted text with copy action, SHA-256 fingerprint, and `DELETE /api/items/{doc_id}` confirmation.
- [x] Verified `node --test tests/format.test.mjs tests/api.test.mjs` (`14 passed, 0 failed`), `npm run build` (`built in 4.11s`), Vite HMR clean reloads, and `pytest -v tests/test_api.py` (`15 passed in 19.33s`).

## Capture Studio, Library Management & Settings (Phase 3)
- [x] Polished `IngestPanel.jsx` with a live batch progress bar (`Indexing N of M`), active-row highlighting (`indexing`), clickable `Inspect` action on upload confirmation, and preserved multi-file queue, drag-and-drop, `Ctrl+V` clipboard paste, quick note/URL ingestion, one-tap context tags, and `409` duplicate inspection / `Save anyway`.
- [x] Built `LibraryView.jsx` unifying `All Files`, `Images`, `PDFs`, `Notes`, and `Recent` (`Accessed` / `Added` tabs) with `Grid / List` toggle, sorting (`Newest`, `Oldest`, `Name`), client-side `Filter files...` search within files, real thumbnails, and quick external open + inline 2-step delete controls, backed by `filterAndSortLibraryItems()` in `src/utils/format.js`.
- [x] Upgraded `SettingsView.jsx` with `GET /api/health` engine diagnostics, configured `VITE_API_BASE_URL` readout (`getConfiguredApiBase()`), persisted `localStorage` defaults for library layout (`Grid` / `List`) and sort order (`Newest` / `Oldest` / `Name`), and `Recently accessed` clear action; removed superseded `VaultList.jsx` and `RecentView.jsx`.
- [x] Verified `node --test tests/format.test.mjs tests/api.test.mjs` (`16 passed, 0 failed`), `npm run build` (`built in 4.24s`), Vite HMR clean updates, and `pytest -v tests/test_api.py` (`15 passed in 17.77s`).

## Home Workspace Editorial Craft & Library Bar
- [x] Refined `HomeWorkspace.jsx` (`"Your knowledge, within reach."`) with a compact top workspace status strip (`Ready`, files/chunks count, embedding model tag, `/` & `Ctrl+V` shortcut cues), stronger command-bar elevation, crisp `TRY` quick-query chips, and replaced the boxy four-tile grid with a cohesive segmented library bar (`All Files`, `Images`, `PDFs`, `Notes` + `Open library ->`).
- [x] Elevated `Recently added` and conditional `Recently accessed` document cards (`src/index.css` `.sr-card-interactive`, inset ring image framing, document snippet sheets) capped cleanly so Home stays concise and balanced, and polished `IngestPanel.jsx` with active `Check` context tag chips and clean single-scope `progressPercent` calculation.
- [x] Verified `node --test tests/format.test.mjs tests/api.test.mjs` (`16 passed, 0 failed`), `npm run build` (`built in 3.27s`), Vite HMR clean reloads, and `pytest -v tests/test_api.py` (`15 passed in 15.84s`).

## Code Tightening & Security Hardening
- [x] Hardened backend ingestion, storage, and static file serving across `backend/config.py` (`SNAPRECALL_MAX_UPLOAD_MB=25`, `ALLOWED_MIME_BY_TYPE`), `backend/extractors.py` (`resolve_upload_path()`, `validate_upload_content_type()`, `validate_note_safety()`), `backend/store.py` (`_VALID_DOC_ID_RE` validation), and `backend/main.py` (chunked `413` upload reader, hardened `/files/{stored_name}` route serving `.md`/`.txt` as `text/plain; charset=utf-8`, `X-Content-Type-Options: nosniff` + `Referrer-Policy` headers, shared `_ingest_with_conflict_guard()`, and generic `500` error hygiene).
- [x] Hardened frontend URL resolution with `sanitizeSafeHref()` + `resolveFileUrl()` in `src/api.js` (blocking `javascript:`, `data:`, `file:`, control chars, and protocol-relative `//` URLs), added `rel="noopener noreferrer"` on external anchors, and consolidated duplicated thumbnail/match-badge markup into shared `MediaThumb.jsx` and `MatchBadge.jsx` plus search handler cleanup in `App.jsx`.
- [x] Added targeted security tests (`test_security_upload_limits_mime_checks_and_path_isolation`, `test_note_ingestion_blocks_unsafe_url_schemes_and_control_chars`, and `sanitizeSafeHref` coverage) and verified `pytest -v tests/test_api.py` (`17 passed in 21.19s`), `node --test tests/format.test.mjs tests/api.test.mjs` (`17 passed, 0 failed`), and `npm run build` (`built in 4.40s`).

## Net Line Reduction Refactor
- [x] Tightened `backend/` (`config.py`, `extractors.py`, `main.py`, `store.py`) and `frontend/src/` (`utils/format.js`, `components/NavSidebar.jsx`, `components/IngestPanel.jsx`, `components/LibraryView.jsx`) with `-696` net code lines (`482 insertions(+), 1178 deletions(-)` across 8 source files) while preserving all UI layout/behavior, security guards (`413` byte limit, MIME allowlist, path containment, `http(s)` URL checks, `nosniff`, generic `500` errors), and API contracts.
- [x] Verified `pytest -v tests/test_api.py` (`17 passed in 35.31s`), `node --test tests/format.test.mjs tests/api.test.mjs` (`17 passed, 0 failed`), and `npm run build` (`built in 6.95s`).

## Brand SVG Mark & Favicon
- [x] Created `frontend/src/components/SnapRecallLogo.jsx` (geometric viewfinder brackets, chamfered `#EFECE4` archival card, terracotta `#B84323` rotated aperture core, and `#FFFFFF` focal iris) and matching `frontend/public/favicon.svg`, linked via `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />` in `frontend/index.html`.
- [x] Replaced the placeholder square-dot SVG inside `BrandLockup` (`frontend/src/components/NavSidebar.jsx`) with `<SnapRecallLogo size={20} />` (preserving spacing/layout) and verified `node --test tests/format.test.mjs tests/api.test.mjs` (`17 passed, 0 failed`), `npm run build` (`built in 2.78s`, `dist/favicon.svg` emitted), and `pytest -v tests/test_api.py` (`17 passed in 15.77s`).

## Settings User-Facing Cleanup
- [x] Simplified `frontend/src/components/SettingsView.jsx` from a developer diagnostic panel into an end-user screen: replaced `VITE_API_BASE_URL`, `all-MiniLM-L6-v2`, `OCR Ready`, `Cross-Encoder Reranker`, and chunk count fields with a single `Vault Status` card (`Connected` / `Offline` / `Connecting` pill + `{totalCount} items saved` + `Refresh` button) and kept `Default library view`, `Default sort order`, and `Recently accessed history` (`Clear recently opened items`, removing `localStorage` phrasing and unused `formatModelShortName` / `getConfiguredApiBase` wiring across `SettingsView.jsx` and `App.jsx`).
- [x] Verified `node --test tests/format.test.mjs tests/api.test.mjs` (`17 passed, 0 failed`), `npm run build` (`built in 2.85s`), and `pytest -v tests/test_api.py` (`17 passed in 15.41s`).

## Pre-Push Security & Repo Hygiene Audit
- [x] Audited `git status`, all `45` tracked files (`git ls-files`), full commit history (`git log -p --all`), blob sizes, and untracked/ignored directories: zero secrets, API keys, private keys, `.env` secrets, `.venv/`, `node_modules/`, `backend/uploads/`, `backend/chroma_db/`, or `frontend/dist/` artifacts are tracked or in history (largest blob: `frontend/package-lock.json` at `81,698` bytes).
- [x] Tightened `.gitignore` and `backend/.dockerignore` to exclude `.env.*` (while keeping `!.env.example`), `*.pem` / `*.key` / `*.p12` / `*.pfx`, `*.db` / `*.sqlite` / `*.sqlite3`, `*.log`, `.coverage`, `htmlcov/`, and unanchored `uploads/`, `chroma_db/`, `dist/`, `.vercel/`.
- [x] Verified `.gitignore` exclusions with `git check-ignore -v`, `pytest -v tests/test_api.py` (`17 passed in 20.74s`), `node --test tests/format.test.mjs tests/api.test.mjs` (`17 passed, 0 failed`), and `npm run build` (`built in 4.35s`).

## Technical README Overhaul
- [x] Crafted a comprehensive technical `README.md` anchored to `main` (`e340345`), featuring the centered brand hero (`frontend/public/favicon.svg`), capability summary, two Mermaid architecture diagrams (Hybrid Retrieval Pipeline & End-to-End System Architecture matching current frontend components and FastAPI layers), honest retrieval benchmark methodology (`eval_retrieval.py`), Windows PowerShell & Docker setup, full REST API and environment variable tables, security & single-operator hosted trust boundaries, accurate repository tree, contributing guide, MIT License, and author info.

## Cloud Deployment Configuration Audit
- [x] Audited `backend/Dockerfile`, `backend/.dockerignore`, `backend/config.py`, `backend/main.py`, `frontend/vercel.json`, `frontend/src/api.js`, `frontend/src/App.jsx`, `backend/.env.example`, and `frontend/.env.example` for Render/Railway Docker and Vercel compatibility.
- [x] Fixed three deployment edge cases: added `exec` to `backend/Dockerfile` `CMD` so Uvicorn receives PID 1 `SIGTERM` directly for graceful container shutdown, added `HEAD` support alongside `GET` on `/api/health` and `/files/{stored_name}` in `backend/main.py` for PaaS/uptime `HEAD` health probes, and removed the hardcoded `127.0.0.1:8000` fallback string in `frontend/src/App.jsx`.
- [x] Expanded `test_hosted_cors_origins_and_regex` in `backend/tests/test_api.py` to assert `HEAD /api/health` and CORS `OPTIONS` preflight, and verified `pytest -v tests/test_api.py` (`17 passed in 15.19s`), `node --test tests/format.test.mjs tests/api.test.mjs` (`17 passed, 0 failed`), and `npm run build` (with and without `VITE_API_BASE_URL`).

## Environment Notes & Fixes
- **Windows Python Runtime:** Default system `python` resolves to `Python 3.15.0rc1`; `Python 3.12.10` (`py -3.12`) is used for `backend/.venv` so prebuilt binary wheels (`onnxruntime`, `torch`, `chromadb`) install cleanly.
- **Shared Image Validation:** Extracted `prepare_image_array()` in `backend/extractors.py` so Pillow image decoding, EXIF orientation correction, and transparent PNG white-canvas compositing run consistently before OCR.
- **URL-Derived Note Filenames:** `derive_note_filename()` replaces `/` and URL query punctuation before `sanitize_filename()` runs so trailing-slash URLs never collapse to an empty stem.
- **Clean Search Input UI:** Used `type="text"` with `role="searchbox"` in `frontend/src/components/SearchHeader.jsx` so Chromium does not render a duplicate native clear button alongside the custom clear control.
