# SnapRecall — Build & Verification Progress

Legend: `[x]` done · `[~]` in progress · `[ ]` planned

## Step 0: Documentation & Git Setup
- [x] Create `snaprecall/VISION.md` defining problem, local-first V1 scope, and archival editorial craft direction.
- [x] Create `snaprecall/PROGRESS.md` milestone and verification tracker.
- [x] Create `snaprecall/.gitignore` excluding virtual environments, caches, `backend/uploads/`, `backend/chroma_db/`, `frontend/node_modules/`, and `frontend/dist/`.
- [~] Initialize Git (`main` branch) and create initial documentation commit.

## Step 1: Backend (`snaprecall/backend/`)
- [ ] Set up Python 3.12 virtual environment and install FastAPI, Uvicorn, RapidOCR, pypdf, ChromaDB, SentenceTransformers, Pillow, and Pydantic.
- [ ] Implement local `uploads/` + `/files` static mount and persistent `chroma_db/` cosine vector store (`all-MiniLM-L6-v2`).
- [ ] Implement `/api/health`, `/api/ingest`, `/api/search`, `/api/items`, and `/api/items/{doc_id}` endpoints.
- [ ] Write and run `pytest` API tests covering ingestion, search, edge cases, and deletion.

## Step 2: Frontend (`snaprecall/frontend/`) & README
- [ ] Scaffold React (Vite) + Tailwind CSS workspace with Vite proxy for `/api` and `/files`.
- [ ] Build Search Header, drag-and-drop Ingest Panel, Vault & Search Results List, and Detail Inspector Drawer.
- [ ] Create `snaprecall/README.md` with Windows setup instructions and API summary.
- [ ] Run frontend utility tests and production Vite build.

## Step 3: Verification & Final Sync
- [ ] Run full backend and frontend verification checks and sync `PROGRESS.md` with exact counts, caveats, and live server details.

## Environment Notes
- *Windows Python Runtime:* Default system `python` resolves to `Python 3.15.0rc1`; `Python 3.12.10` is available via `py -3.12` and should be used for `backend/.venv` so binary wheels (`onnxruntime`, `torch`, `chromadb`) install cleanly.
