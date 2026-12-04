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
- [x] Verify backend API tests (`pytest -v tests/test_api.py`: `5 passed in 20.18s`), covering empty vault behavior, `.md`/`.pdf`/`.png` ingestion, non-ASCII filename sanitization, corrupt/blank input rejection (`400`), shared-file unlink safety, and end-to-end `RapidOCR` + `all-MiniLM-L6-v2` + `ChromaDB` search.

## Step 2: Frontend (`snaprecall/frontend/`) & README
- [x] Scaffold React (Vite) + Tailwind CSS workspace with Vite proxy for `/api` and `/files`.
- [x] Build Search Header (`/` shortcut, `Esc` clear, `Show all`), drag-and-drop Ingest Panel, Vault & Search Results List, and Detail Inspector Drawer.
- [x] Create `snaprecall/README.md` with Windows setup instructions and API summary (`feat(frontend): build SnapRecall UI, detail inspector, and setup README`).
- [x] Verify frontend utility tests (`node --test tests/format.test.mjs`: `4 passed, 0 failed`) and production bundle (`npm run build`: `built in 4.36s`).

## Step 3: Verification & Final Sync
- [x] Run full backend and frontend verification checks (`pytest`: `5 passed`, `node --test`: `4 passed`, `vite build`: succeeded in `4.36s`).
- [x] Verify live local servers running at `http://127.0.0.1:8000` (FastAPI/Uvicorn with `all-MiniLM-L6-v2` + `RapidOCR` loaded, handling live `/api/health`, `/api/items`, `/api/ingest`, `/api/search`, and `/files` requests) and `http://127.0.0.1:5173/` (Vite dev server).
- [ ] Automated Chrome DevTools subagent inspection (`browser` tool): blocked because `DevToolsActivePort` was not active in Chrome (`chrome://inspect/#remote-debugging`); live browser API traffic against `http://127.0.0.1:8000` was confirmed in Uvicorn server logs.

## Environment Notes & Fixes
- **Windows Python Runtime:** Default system `python` resolves to `Python 3.15.0rc1`; `Python 3.12.10` (`py -3.12`) is used for `backend/.venv` so prebuilt binary wheels (`onnxruntime`, `torch`, `chromadb`) install cleanly.
- **Shared Image Validation:** Extracted `prepare_image_array()` in `backend/extractors.py` so Pillow image decoding, EXIF orientation correction, and transparent PNG white-canvas compositing run consistently before OCR.
- **Clean Search Input UI:** Used `type="text"` with `role="searchbox"` in `frontend/src/components/SearchHeader.jsx` so Chromium does not render a duplicate native clear button alongside the custom clear control.
