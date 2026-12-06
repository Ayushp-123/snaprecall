from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Callable

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import Settings  # noqa: E402
from extractors import derive_note_filename, sanitize_filename  # noqa: E402
from store import (  # noqa: E402
    DuplicateDocumentError,
    EmbeddingService,
    SnapRecallStore,
    compute_sha256,
)

DEMO_ITEMS: list[dict[str, str]] = [
    {
        "title": "Metro & Intercity Rail Pass",
        "content": (
            "PNR: 4829104752 | Coach B4 Seat 27 (Lower)\n"
            "Departure: 06:40 AM Platform 3 | Return Metro Smart Card #8841-2903\n"
            "Carry valid photo ID and arrive 20 minutes before boarding."
        ),
        "note": "Weekend train ticket booking and transit card backup",
    },
    {
        "title": "Hostel & Studio Wi-Fi Setup",
        "content": (
            "SSID: MapleStudio_5G (Guest: MapleStudio_Guest)\n"
            "Router Admin Gateway: http://192.168.1.1\n"
            "Primary DNS: 1.1.1.1 | Fallback DNS: 9.9.9.9 (Quad9)"
        ),
        "note": "Home/hostel broadband router bookmark and DNS settings",
    },
    {
        "title": "FastAPI Lifespan & CORS Snippet",
        "content": (
            "```python\n"
            "from contextlib import asynccontextmanager\n"
            "from fastapi import FastAPI\n\n"
            "@asynccontextmanager\n"
            "async def lifespan(app: FastAPI):\n"
            "    # Warm up local embedding and OCR models once on startup\n"
            "    yield\n"
            "```\n"
            "Ensure SNAPRECALL_CORS_ORIGINS includes both http://127.0.0.1:5173 and http://localhost:5173."
        ),
        "note": "Python backend startup pattern and Vite dev CORS fix",
    },
    {
        "title": "December Hardware & Backup Receipt",
        "content": (
            "Receipt #INV-2026-1204 | Total: $48.00 USD\n"
            "Item: 2 TB NVMe enclosure and braided USB-C cable for local cold backups\n"
            "Vendor: Local Electronics Depot | Category: Hardware & Storage"
        ),
        "note": "Year-end workstation backup drive expense for reimbursement",
    },
]


def _api_reachable(api_url: str, timeout: float = 2.5) -> bool:
    health_url = f"{api_url.rstrip('/')}/api/health"
    try:
        with urllib.request.urlopen(health_url, timeout=timeout) as resp:
            return resp.status == 200
    except (urllib.error.URLError, OSError, ValueError):
        return False


def _http_post_note(api_url: str, item: dict[str, str]) -> tuple[int, dict[str, Any]]:
    endpoint = f"{api_url.rstrip('/')}/api/ingest/note"
    body = json.dumps(item).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
            return resp.status, payload
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            payload = {"detail": raw or str(exc)}
        return exc.code, payload


def seed_via_post(
    post_fn: Callable[[dict[str, str]], tuple[int, dict[str, Any]]],
    items: list[dict[str, str]] | None = None,
    quiet: bool = False,
) -> tuple[int, int]:
    """Seed demo notes through an HTTP-like POST callable, skipping 409 duplicates."""
    target_items = DEMO_ITEMS if items is None else items
    created = 0
    skipped = 0

    for item in target_items:
        status_code, payload = post_fn(item)
        if status_code in (200, 201):
            created += 1
            if not quiet:
                print(f"[added] {payload.get('filename', item.get('title', 'note'))}")
        elif status_code == 409:
            skipped += 1
            existing_name = (
                (payload.get("duplicate_of") or {}).get("filename")
                or item.get("title")
                or "item"
            )
            if not quiet:
                print(f"[skip]  Already indexed: {existing_name}")
        else:
            detail = payload.get("detail", f"HTTP {status_code}")
            raise RuntimeError(f"Failed seeding '{item.get('title', '')}': {detail}")

    return created, skipped


def seed_via_store(
    store: SnapRecallStore,
    items: list[dict[str, str]] | None = None,
    quiet: bool = False,
) -> tuple[int, int]:
    """Seed demo notes directly into a SnapRecallStore instance, skipping duplicates."""
    target_items = DEMO_ITEMS if items is None else items
    created = 0
    skipped = 0

    for item in target_items:
        clean_title = (item.get("title") or "").strip()
        clean_content = (item.get("content") or "").strip()
        clean_note = (item.get("note") or "").strip()
        if not clean_content:
            continue

        if clean_title and not clean_content.lower().startswith(f"# {clean_title.lower()}"):
            markdown_body = f"# {clean_title}\n\n{clean_content}"
        else:
            markdown_body = clean_content

        raw_bytes = f"{markdown_body}\n".encode("utf-8")
        digest = compute_sha256(raw_bytes)
        candidate_name = derive_note_filename(clean_title, clean_content)
        display_filename, stored_filename, _ = sanitize_filename(candidate_name)

        try:
            record = store.ingest(
                raw_bytes=raw_bytes,
                display_filename=display_filename,
                stored_filename=stored_filename,
                file_type="note",
                full_text=markdown_body,
                note=clean_note,
                sha256=digest,
                allow_duplicate=False,
            )
            created += 1
            if not quiet:
                print(f"[added] {record.filename}")
        except DuplicateDocumentError as exc:
            skipped += 1
            if not quiet:
                print(f"[skip]  Already indexed: {exc.existing.filename}")

    return created, skipped


def main(argv: list[str] | None = None) -> int:
    cfg = Settings()
    default_url = f"http://{cfg.host}:{cfg.port}"

    parser = argparse.ArgumentParser(
        description="Idempotently seed SnapRecall with sample travel, Wi-Fi, code, and receipt notes."
    )
    parser.add_argument(
        "--api-url",
        default=default_url,
        help=f"Running SnapRecall API base URL (default: {default_url}).",
    )
    parser.add_argument(
        "--mode",
        choices=("auto", "api", "store"),
        default="auto",
        help="Seed via running HTTP API ('api'), local ChromaDB store ('store'), or auto-detect.",
    )
    args = parser.parse_args(argv)

    use_api = args.mode == "api" or (
        args.mode == "auto" and _api_reachable(args.api_url)
    )

    if use_api:
        if args.mode == "api" and not _api_reachable(args.api_url):
            print(f"Error: SnapRecall API is not reachable at {args.api_url}", file=sys.stderr)
            return 1
        print(f"Seeding SnapRecall via API at {args.api_url}...")
        created, skipped = seed_via_post(
            lambda item: _http_post_note(args.api_url, item)
        )
    else:
        print("API not running; seeding local SnapRecall store directly...")
        embedder = EmbeddingService(model_name=cfg.embedding_model_name)
        embedder.warmup()
        store = SnapRecallStore(
            uploads_dir=cfg.uploads_dir,
            chroma_dir=cfg.chroma_dir,
            collection_name=cfg.collection_name,
            embedder=embedder,
        )
        created, skipped = seed_via_store(store)

    print(f"Done: {created} added, {skipped} skipped (already in vault).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
