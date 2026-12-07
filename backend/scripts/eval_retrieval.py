from __future__ import annotations

import argparse
import json
import math
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import Settings  # noqa: E402
from store import EmbeddingService, RerankerService, SnapRecallStore  # noqa: E402


@dataclass(frozen=True)
class EvalDoc:
    key: str
    filename: str
    stored_filename: str
    file_type: str
    note: str
    segments: tuple[tuple[int, str], ...]


@dataclass(frozen=True)
class EvalQuery:
    query: str
    expected_keys: tuple[str, ...]
    category: str
    expected_page: int = 0


EVAL_DOCUMENTS: tuple[EvalDoc, ...] = (
    EvalDoc(
        key="flutter-firebase-crash",
        filename="Screenshot_2026_12_02_firebase.png",
        stored_filename="eval_firebase_crash.png",
        file_type="image",
        note="Flutter web initialization error screenshot",
        segments=(
            (
                0,
                "Unable to initialize Firebase. Assertion failed in "
                "firebase_core_web.dart:365:11: options != null "
                "FirebaseOptions cannot be null during web startup.",
            ),
        ),
    ),
    EvalDoc(
        key="winmain-bootstrap-manual",
        filename="platform_runtime_manual.pdf",
        stored_filename="eval_platform_manual.pdf",
        file_type="pdf",
        note="Desktop C++ runtime and PostgreSQL pooling guide",
        segments=(
            (
                1,
                "System startup sequence initializes runtime configuration, "
                "structured logging handlers, and background telemetry workers.",
            ),
            (
                2,
                "Database connection pooling requires pgBouncer in transaction mode "
                "listening on port 6432 with max_client_conn=200 for high concurrency.",
            ),
            (
                3,
                "Fatal linker and bootstrap fault in WinMain@16 returning ERR_4092 "
                "when CRT heap reservation is exhausted under heavy memory pressure.",
            ),
        ),
    ),
    EvalDoc(
        key="metro-rail-pass",
        filename="intercity_rail_ticket.md",
        stored_filename="eval_rail_ticket.md",
        file_type="note",
        note="Weekend train reservation and metro smart card backup",
        segments=(
            (
                0,
                "PNR: 4829104752 | Coach B4 Seat 27 (Lower)\n"
                "Departure: 06:40 AM Platform 3 | Metro Smart Card #8841-2903\n"
                "Carry valid photo ID and arrive 20 minutes early.",
            ),
        ),
    ),
    EvalDoc(
        key="k8s-oom-incident",
        filename="k8s_pod_oom_alert.png",
        stored_filename="eval_k8s_alert.png",
        file_type="image",
        note="Production Kubernetes incident capture",
        segments=(
            (
                0,
                "Pod payments-api entered CrashLoopBackOff after exceeding container "
                "memory limit (Exit Code 137 OOMKilled) on node pool prod-eu-2.",
            ),
        ),
    ),
    EvalDoc(
        key="wifi-router-admin",
        filename="studio_wifi_router.md",
        stored_filename="eval_wifi_router.md",
        file_type="note",
        note="Home broadband router IP and DNS settings",
        segments=(
            (
                0,
                "SSID: MapleStudio_5G (Guest: MapleStudio_Guest)\n"
                "Router Admin Gateway: http://192.168.1.1\n"
                "Primary DNS: 1.1.1.1 | Fallback DNS: 9.9.9.9 (Quad9)",
            ),
        ),
    ),
    EvalDoc(
        key="tax-hardware-receipt",
        filename="december_nvme_receipt.pdf",
        stored_filename="eval_nvme_receipt.pdf",
        file_type="pdf",
        note="Year-end hardware expense receipt for reimbursement",
        segments=(
            (
                1,
                "Receipt #INV-2026-1204 | Total: $48.00 USD\n"
                "Item: 2 TB NVMe enclosure and braided USB-C cable for local encrypted cold backups.",
            ),
        ),
    ),
    EvalDoc(
        key="archival-design-tokens",
        filename="editorial_palette_tokens.md",
        stored_filename="eval_palette_tokens.md",
        file_type="note",
        note="SnapRecall UI typography and color system",
        segments=(
            (
                0,
                "Canvas #F6F4EE, card surface #FFFFFF, stone rail #EFECE4, "
                "terracotta accent #B84323, Newsreader editorial serif, JetBrains Mono.",
            ),
        ),
    ),
    EvalDoc(
        key="fastapi-lifespan-snippet",
        filename="fastapi_lifespan_cors.md",
        stored_filename="eval_fastapi_cors.md",
        file_type="note",
        note="Python backend startup pattern and local CORS recipe",
        segments=(
            (
                0,
                "Use @asynccontextmanager lifespan in FastAPI to warm up local ML models "
                "and configure CORSMiddleware allow_origins for 127.0.0.1:5173.",
            ),
        ),
    ),
)

EVAL_QUERIES: tuple[EvalQuery, ...] = (
    EvalQuery(
        query="WinMain@16 ERR_4092",
        expected_keys=("winmain-bootstrap-manual",),
        category="exact-code",
        expected_page=3,
    ),
    EvalQuery(
        query="FirebaseOptions cannot be null",
        expected_keys=("flutter-firebase-crash",),
        category="exact-code",
    ),
    EvalQuery(
        query="pgBouncer transaction mode port 6432",
        expected_keys=("winmain-bootstrap-manual",),
        category="multipage-pdf",
        expected_page=2,
    ),
    EvalQuery(
        query="container pod crashing out of memory",
        expected_keys=("k8s-oom-incident",),
        category="semantic-paraphrase",
    ),
    EvalQuery(
        query="subway card train seat reservation",
        expected_keys=("metro-rail-pass",),
        category="semantic-paraphrase",
    ),
    EvalQuery(
        query="home broadband router IP address and DNS",
        expected_keys=("wifi-router-admin",),
        category="semantic-paraphrase",
    ),
    EvalQuery(
        query="INV-2026-1204 backup drive expense",
        expected_keys=("tax-hardware-receipt",),
        category="exact-id",
    ),
    EvalQuery(
        query="terracotta hex color and serif font",
        expected_keys=("archival-design-tokens",),
        category="semantic-paraphrase",
    ),
    EvalQuery(
        query="python web framework startup hook and local origin headers",
        expected_keys=("fastapi-lifespan-snippet",),
        category="semantic-paraphrase",
    ),
    EvalQuery(
        query="8841-2903 PNR 4829104752",
        expected_keys=("metro-rail-pass",),
        category="exact-id",
    ),
)


def compute_percentile(sorted_values: list[float], pct: float) -> float:
    """Compute a linear-interpolated percentile (0..100) from sorted numeric samples."""
    if not sorted_values:
        return 0.0
    if len(sorted_values) == 1:
        return float(sorted_values[0])
    pos = (max(0.0, min(100.0, pct)) / 100.0) * (len(sorted_values) - 1)
    lower = math.floor(pos)
    upper = math.ceil(pos)
    if lower == upper:
        return float(sorted_values[lower])
    frac = pos - lower
    return float(sorted_values[lower] + frac * (sorted_values[upper] - sorted_values[lower]))


def _create_reranker(mode: str, cfg: Settings) -> RerankerService:
    if mode == "off":
        return RerankerService(model_name=cfg.reranker_model_name, enabled=False)
    if mode == "on":
        return RerankerService(model_name=cfg.reranker_model_name, enabled=True)

    # 'auto': only enable if weights are already locally cached so evaluation never stalls offline.
    try:
        import torch
        from sentence_transformers import CrossEncoder

        service = RerankerService(model_name=cfg.reranker_model_name, enabled=True)
        service._model = CrossEncoder(
            cfg.reranker_model_name,
            activation_fn=torch.nn.Identity(),
            local_files_only=True,
        )
        return service
    except Exception:
        return RerankerService(model_name=cfg.reranker_model_name, enabled=False)


def run_evaluation(
    embedder: Any = None,
    reranker: Any = None,
    rerank_mode: str = "auto",
    limit: int = 6,
    documents: tuple[EvalDoc, ...] = EVAL_DOCUMENTS,
    queries: tuple[EvalQuery, ...] = EVAL_QUERIES,
) -> dict[str, Any]:
    """Run an isolated end-to-end indexing and retrieval benchmark over a temp vault."""
    cfg = Settings()
    active_embedder = embedder or EmbeddingService(model_name=cfg.embedding_model_name)
    active_embedder.warmup()
    active_reranker = (
        reranker if reranker is not None else _create_reranker(rerank_mode, cfg)
    )

    with tempfile.TemporaryDirectory(
        prefix="snaprecall_eval_", ignore_cleanup_errors=True
    ) as tmp_dir:
        tmp_path = Path(tmp_dir)
        store = SnapRecallStore(
            uploads_dir=tmp_path / "uploads",
            chroma_dir=tmp_path / "chroma_db",
            collection_name="snaprecall_eval_bench",
            embedder=active_embedder,
            rrf_k=cfg.rrf_k,
            chunk_words=cfg.chunk_words,
            chunk_overlap_words=cfg.chunk_overlap_words,
            reranker=active_reranker,
            rerank_candidates=cfg.rerank_candidates,
        )

        id_to_key: dict[str, str] = {}
        ingest_start = time.perf_counter()
        for doc in documents:
            full_text = "\n\n".join(text for _, text in doc.segments).strip()
            raw_bytes = full_text.encode("utf-8")
            created = store.ingest(
                raw_bytes=raw_bytes,
                display_filename=doc.filename,
                stored_filename=doc.stored_filename,
                file_type=doc.file_type,
                full_text=full_text,
                note=doc.note,
                allow_duplicate=True,
                segments=list(doc.segments),
            )
            id_to_key[created.id] = doc.key
        ingest_ms = (time.perf_counter() - ingest_start) * 1000.0

        # Warm-up query excluded from latency distribution.
        if queries:
            store.search(queries[0].query, limit=limit)

        latencies_ms: list[float] = []
        hit1_count = 0
        hit3_count = 0
        reciprocal_ranks: list[float] = []
        page_checked = 0
        page_hits = 0
        per_query: list[dict[str, Any]] = []

        for q in queries:
            t0 = time.perf_counter()
            results, _ = store.search(q.query, limit=limit)
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            latencies_ms.append(elapsed_ms)

            ranked_keys = [id_to_key.get(item.id, item.filename) for item in results]
            found_rank: int | None = None
            matched_page: int | None = None
            for idx, item in enumerate(results, start=1):
                key = id_to_key.get(item.id, "")
                if key in q.expected_keys:
                    found_rank = idx
                    matched_page = item.matched_page
                    break

            if found_rank == 1:
                hit1_count += 1
            if found_rank is not None and found_rank <= 3:
                hit3_count += 1
            reciprocal_ranks.append(1.0 / found_rank if found_rank is not None else 0.0)

            page_ok: bool | None = None
            if q.expected_page > 0:
                page_checked += 1
                page_ok = bool(found_rank == 1 and matched_page == q.expected_page)
                if page_ok:
                    page_hits += 1

            per_query.append(
                {
                    "query": q.query,
                    "category": q.category,
                    "expected": list(q.expected_keys),
                    "top1": ranked_keys[0] if ranked_keys else None,
                    "rank": found_rank,
                    "expected_page": q.expected_page,
                    "matched_page": matched_page,
                    "page_ok": page_ok,
                    "latency_ms": round(elapsed_ms, 2),
                }
            )

        sorted_lat = sorted(latencies_ms)
        total_q = len(queries)
        hit_at_1 = (hit1_count / total_q) if total_q else 0.0
        hit_at_3 = (hit3_count / total_q) if total_q else 0.0
        mrr = (sum(reciprocal_ranks) / total_q) if total_q else 0.0

        return {
            "documents_indexed": store.count(),
            "chunks_indexed": store.chunk_count(),
            "queries_evaluated": total_q,
            "embedding_model": getattr(active_embedder, "model_name", "custom"),
            "reranker_active": bool(
                getattr(active_reranker, "enabled", False)
                and getattr(active_reranker, "is_ready", False)
            ),
            "ingest_total_ms": round(ingest_ms, 2),
            "metrics": {
                "hit_at_1": round(hit_at_1, 4),
                "hit_at_3": round(hit_at_3, 4),
                "mrr": round(mrr, 4),
                "page_hit_at_1": (
                    round(page_hits / page_checked, 4) if page_checked else None
                ),
                "latency_p50_ms": round(compute_percentile(sorted_lat, 50.0), 2),
                "latency_p95_ms": round(compute_percentile(sorted_lat, 95.0), 2),
            },
            "per_query": per_query,
        }


def format_report(summary: dict[str, Any]) -> str:
    """Format an evaluation result dictionary into a clean CLI report."""
    m = summary["metrics"]
    lines = [
        "SnapRecall Retrieval Evaluation",
        "-" * 72,
        f"Corpus:    {summary['documents_indexed']} documents ({summary['chunks_indexed']} chunks) | "
        f"Queries: {summary['queries_evaluated']}",
        f"Embedder:  {summary['embedding_model']} | "
        f"Reranker: {'active' if summary['reranker_active'] else 'off (BM25 + Dense RRF)'}",
        f"Ingest:    {summary['ingest_total_ms']:.2f} ms",
        "",
        f"Hit@1:     {m['hit_at_1'] * 100:.1f}%",
        f"Hit@3:     {m['hit_at_3'] * 100:.1f}%",
        f"MRR:       {m['mrr']:.4f}",
    ]
    if m.get("page_hit_at_1") is not None:
        lines.append(f"Page@1:    {m['page_hit_at_1'] * 100:.1f}%")
    lines.extend(
        [
            f"Latency:   p50 = {m['latency_p50_ms']:.2f} ms | p95 = {m['latency_p95_ms']:.2f} ms",
            "",
            "Per-Query Breakdown:",
        ]
    )
    for row in summary["per_query"]:
        rank_label = f"rank #{row['rank']}" if row["rank"] else "MISS"
        page_note = (
            f" (page {row['matched_page']}/{row['expected_page']})"
            if row["expected_page"] > 0
            else ""
        )
        lines.append(
            f"  [{rank_label:<7}] {row['latency_ms']:6.2f} ms | {row['category']:<19} | "
            f"{row['query']}{page_note}"
        )
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Evaluate SnapRecall Hit@1, Hit@3, MRR, and query latency on an isolated temp corpus."
    )
    parser.add_argument(
        "--rerank",
        choices=("auto", "on", "off"),
        default="auto",
        help="Cross-encoder mode: 'auto' (use if cached locally), 'on', or 'off'.",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=6,
        help="Top-k results to retrieve per query (default: 6).",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print structured JSON output instead of formatted text.",
    )
    args = parser.parse_args(argv)

    summary = run_evaluation(rerank_mode=args.rerank, limit=max(1, args.limit))
    if args.json:
        print(json.dumps(summary, indent=2))
    else:
        print(format_report(summary))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
