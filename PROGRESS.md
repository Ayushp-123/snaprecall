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
- [x] Add `derive_note_filename()` in `backend/extractors.py` (handles trailing-slash URLs and path punctuation safely before `.md` sanitization).
- [x] Add two-mode capture switcher (**File / Screenshot** and **Quick Note / Link**) in `frontend/src/components/IngestPanel.jsx`.
- [x] Add `window` `paste` listener (`Ctrl+V`) in **File / Screenshot** mode (inactive inside editable inputs/textareas) generating timestamped image files (`clipboard-YYYY-MM-DD-HHmm.png`) with preview badge.
- [x] Wire **Quick Note / Link** form to `ingestQuickNote()` in `frontend/src/api.js`.
- [x] Verified `pytest -v tests/test_api.py` (`6 passed in 23.90s`), `node --test tests/format.test.mjs` (`5 passed, 0 failed`), and `npm run build` (`built in 4.22s`).

## Environment Notes & Fixes
- **Windows Python Runtime:** Default system `python` resolves to `Python 3.15.0rc1`; `Python 3.12.10` (`py -3.12`) is used for `backend/.venv` so prebuilt binary wheels (`onnxruntime`, `torch`, `chromadb`) install cleanly.
- **Shared Image Validation:** Extracted `prepare_image_array()` in `backend/extractors.py` so Pillow image decoding, EXIF orientation correction, and transparent PNG white-canvas compositing run consistently before OCR.
- **URL-Derived Note Filenames:** `derive_note_filename()` replaces `/` and URL query punctuation before `sanitize_filename()` runs so trailing-slash URLs never collapse to an empty stem.
- **Clean Search Input UI:** Used `type="text"` with `role="searchbox"` in `frontend/src/components/SearchHeader.jsx` so Chromium does not render a duplicate native clear button alongside the custom clear control.
