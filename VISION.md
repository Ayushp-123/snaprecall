# SnapRecall — Product Vision & Craft Direction

## 1. The Core Problem: The Digital Graveyard
Everyone accumulates high-value fragments across screenshots, downloaded PDFs, and stray text notes:
- A screenshot of an error trace, receipt, whiteboard diagram, or design reference buried in `Screenshots (482).png`.
- A 12-page specification or paper saved as `final_v2_revised.pdf` that you remember by concept ("cosine annealing warmup") rather than filename.
- Quick Markdown/text snippets saved without tags or folders.

Traditional filesystem search fails because it searches **filenames**, not **visual text inside images** or **semantic meaning across documents**. Cloud note apps solve part of this at the cost of accounts, recurring subscriptions, telemetry, and sending private screenshots to remote vision APIs.

**SnapRecall** turns that passive graveyard into a fast, local-first retrieval desk.

---

## 2. Target User & Core Workflow
SnapRecall is designed for engineers, researchers, designers, and independent knowledge workers who want immediate recall over their own files without building a rigid folder taxonomy.

**The 3-step loop:**
1. **Capture (Ingest):** Drop a screenshot (`png`, `jpg`, `jpeg`, `webp`), PDF (`pdf`), or note (`txt`, `md`), optionally adding a short human context note ("why I saved this").
2. **Automatic Local Indexing:** SnapRecall extracts text locally via OCR (`RapidOCR`) or PDF/UTF-8 parsing, combines it with your context note, generates a dense semantic vector (`all-MiniLM-L6-v2`), and persists everything in an on-disk vector store (`ChromaDB`).
3. **Recall (Search & Inspect):** Query by meaning ("dark mode contrast palette", "tax deduction receipt") or exact identifier ("ERR_CONNECTION_REFUSED"). SnapRecall blends semantic similarity with deterministic keyword matching, highlights the relevant passage, and opens a full-resolution inspector with the raw extracted text and source file.

---

## 3. Local-First Privacy Guarantees
- **Zero external data egress during normal use:** Uploaded files, extracted OCR/PDF text, embeddings, and vector indexes stay strictly on your machine under `snaprecall/backend/uploads/` and `snaprecall/backend/chroma_db/`.
- **Offline-capable inference:** Once the lightweight `all-MiniLM-L6-v2` sentence-transformer and `RapidOCR` ONNX models are cached locally, ingestion and search run entirely offline with no API keys.
- **Transparent deletion:** Deleting an entry removes both its ChromaDB vector record and its source file in `uploads/` (when no other record references that file).

---

## 4. What V1 Intentionally Excludes
To keep SnapRecall fast, reliable, and auditably simple, V1 explicitly omits:
- **No user accounts, authentication, or multi-tenant sync** — single-user local workspace by design.
- **No cloud lock-in or external LLM/vision APIs** — no OpenAI/Gemini/Anthropic vision calls or hosted vector databases.
- **No background filesystem watcher daemons** — explicit drag-and-drop / file-picker ingestion keeps index state predictable and avoids indexing sensitive OS folders by accident.
- **No generative RAG chat wrapper** — SnapRecall prioritizes high-precision retrieval, transparent match scores, and primary-source inspection over synthesized summaries.

---

## 5. Visual & Craft Direction
SnapRecall should feel like a **calm, tactile archival reading desk** rather than a generic AI dashboard.

- **Palette & Surface Hierarchy:**
  - Warm archival paper canvas (`#F6F4EE`), crisp white document sheets (`#FFFFFF`), and muted stone side rails (`#EFECE4`).
  - High-contrast ink typography (`#181715`) with graphite secondary copy (`#57534B`) and stone metadata (`#878176`).
  - One purposeful accent color: **Terracotta Archival Stamp** (`#B84323`) for primary actions, active query highlights, and match indicators.
  - Strictly **zero** generic "AI purple/neon gradient" clichés, heavy drop shadows, frosted-glass clutter, or cookie-cutter card grids.
- **Typography:**
  - Editorial serif display headings (`Newsreader`) for calm authority and visual distinction.
  - Clean humanist sans-serif (`Plus Jakarta Sans` / system UI) for controls, notes, and readable body snippets.
  - Monospace (`JetBrains Mono`) with tabular numerals for match percentages, timestamps, file types, and character metrics.
- **Structure & Density:**
  - Crisp `1px` hairline structural borders (`#DFD9CD`) instead of heavy drop shadows.
  - Focused sticky top command search bar paired with an asymmetric two-zone workspace: a dedicated left ingest & filter rail alongside a dense, scannable retrieval stream and slide-over document inspector.
