"""Compare ranking on paraphrases, then inspect the notebook's three probes separately."""
import argparse
import json
from pathlib import Path
from time import perf_counter

import numpy as np

from rag_chatbot.embeddings import Encoder, MODELS
from rag_chatbot.faq_data import load_faqs
from rag_chatbot.preprocessing import normalize
from rag_chatbot.retrieval import Index, hybrid, rank
from rag_chatbot.pipeline_test.testset import FAQ_TEST_CASES, eval_set, evaluate_search

PROBES = [
    "Thời gian nào bắt đầu đăng kí danh hiệu?",
    "Về tiêu chí hội nhập, em cần đạt những gì?",
    "Mình cần nộp những hồ sơ gì?",
]


def check_labels(faqs):
    expected = {c["position"]: c["original"] for c in FAQ_TEST_CASES}
    if len(faqs) != len(expected) or {f.position: f.question for f in faqs} != expected:
        raise ValueError("Nhãn position đã lệch. Đối chiếu lại snapshot và testset.")
    if set(map(normalize, expected.values())) & {normalize(q) for q, _ in eval_set}:
        raise ValueError("Bộ paraphrase chứa câu gốc")


def evaluate_index(index):
    """Chấm đúng index đang dùng trong notebook, không nạp lại model."""
    from rag_chatbot.challenge import QUESTIONS

    check_labels(index.faqs)
    reports = {}
    for label, samples in [("Phát triển", eval_set), ("Câu khó", QUESTIONS)]:
        queries = [q for q, _ in samples]
        batches = index.search_batch(queries, k=3, fuse=True)
        results = {q: [f.position for f, _ in hits] for q, hits in zip(queries, batches)}
        report = evaluate_search(lambda q, k: results[q][:k], samples=samples)
        reports[label] = report
        print(f"{label} ({len(samples)} câu) - Top-1 {report['top1_accuracy']:.1%}"
              f" - Hit@3 {report['hit_rate_at_k']:.1%} - MRR@3 {report['mrr_at_k']:.4f}")
    return reports


def benchmark(models=(), latency_samples=0):
    faqs = load_faqs()
    check_labels(faqs)
    queries = [q for q, _ in eval_set] + PROBES
    reports = {}

    def record(method, scores):
        results = {q: [faqs[i].position for i in order if row[i] > 0]
                   for q, order, row in zip(queries, rank(scores), scores)}
        report = evaluate_search(lambda q, k: results[q][:k], k=3)
        report["probes"] = {q: results[q][:3] for q in PROBES}
        reports[method] = report
        print(f"{method:23} {report['top1_accuracy']:7.2%} {report['hit_rate_at_k']:7.2%} "
              f"{report['mrr_at_k']:7.4f}  {list(report['probes'].values())}", flush=True)

    print("Method                    Top-1   Hit@3   MRR@3  Top 3 per probe")
    sparse = Index(faqs)
    lexical = sparse.lexical(queries)
    record("bm25", lexical)
    if latency_samples:
        measure(sparse, queries[:latency_samples])
    focused = Index(faqs, focused=True)
    enhanced = focused.lexical(queries)
    record("bm25+", enhanced)
    if latency_samples:
        measure(focused, queries[:latency_samples])
    for name in models:
        encoder = Encoder(name)
        vectors = encoder.encode(queries)
        for full in (False, True):
            index = Index(faqs, encoder, full)
            dense = vectors @ index.vectors.T
            record(name + (" full" if full else " question"), dense)
            if not full:
                record(name + " question+bm25", hybrid(dense, lexical))
                if latency_samples:
                    measure(index, queries[:latency_samples])
        if name in ("e5", "bge-m3"):
            index = Index(faqs, encoder, focused=True)
            dense = encoder.encode([index.prepare(q) for q in queries]) @ index.vectors.T
            record(name + "+", dense)
            record(name + "+ hybrid", hybrid(dense, enhanced))
            if latency_samples:
                measure(index, queries[:latency_samples], fuse=True)
    return reports


def measure(index, queries, *, fuse=False):
    index.search(queries[0], fuse=fuse)
    times = []
    for query in queries:
        start = perf_counter()
        index.search(query, fuse=fuse)
        times.append((perf_counter() - start) * 1000)
    p50, p95 = np.percentile(times, [50, 95])
    print(f"  warm single query (fuse={fuse}), n={len(times)} p50={p50:.2f} p95={p95:.2f} ms")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--models", nargs="+", choices=MODELS, default=[])
    parser.add_argument("--latency", type=int, default=0, help="Number of warm queries")
    parser.add_argument("--output", type=Path, help="Detailed local JSON report")
    args = parser.parse_args()
    reports = benchmark(args.models, args.latency)
    if args.output:
        args.output.write_text(json.dumps(reports, indent=2, ensure_ascii=False), encoding="utf8")
