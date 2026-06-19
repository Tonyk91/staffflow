"""Retrieval evaluation harness.

Compares three retrieval strategies on a labelled query set and reports two standard
information-retrieval metrics:

  - Hit Rate @k : did at least one relevant document make the top-k?
  - MRR @k      : 1 / rank of the first relevant document (rewards ranking it high).

The point is to *measure* the retrieval changes rather than asserting they help.
Runs with no API key — it only exercises retrieval, not generation.
"""
import json
import sys
from pathlib import Path

# make src/ importable when run as `python eval/evaluate.py`
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

import config  # noqa: E402
from pipeline import load_nodes, build_retrievers, build_reranker, source_name  # noqa: E402

EVAL_FILE = Path(__file__).resolve().parent / "eval_set.json"


def ranked_sources(scored_nodes, k):
    """De-duplicate to one entry per source document, preserving rank order."""
    out, seen = [], set()
    for sn in scored_nodes:
        name = source_name(sn)
        if name not in seen:
            seen.add(name)
            out.append(name)
        if len(out) == k:
            break
    return out


def score(ranked, relevant):
    """Return (hit, reciprocal_rank, recall) for one query's ranked source list.

    - hit            : 1 if any relevant doc is in the top-k
    - reciprocal_rank: 1 / rank of the first relevant doc (0 if none)
    - recall         : fraction of all relevant docs present in the top-k
    """
    rr = 0.0
    for i, name in enumerate(ranked, start=1):
        if name in relevant:
            rr = 1.0 / i
            break
    found = sum(1 for name in ranked if name in relevant)
    recall = found / len(relevant) if relevant else 0.0
    return (1.0 if rr > 0 else 0.0), rr, recall


def main():
    config.configure(require_llm=False)  # retrieval only — no LLM needed
    spec = json.loads(EVAL_FILE.read_text())
    k = spec.get("k", 4)
    queries = spec["queries"]

    nodes = load_nodes()
    retrievers = build_retrievers(nodes)
    reranker = build_reranker()

    from llama_index.core import QueryBundle

    strategies = ["vector", "bm25", "hybrid", "hybrid+rerank"]
    totals = {s: {"hit": 0.0, "mrr": 0.0, "recall": 0.0} for s in strategies}

    for item in queries:
        q, relevant = item["query"], set(item["relevant"])
        qb = QueryBundle(q)

        results = {
            "vector": retrievers["vector"].retrieve(qb),
            "bm25": retrievers["bm25"].retrieve(qb),
            "hybrid": retrievers["hybrid"].retrieve(qb),
        }
        # rerank a fresh copy so it can't mutate the hybrid result in place
        results["hybrid+rerank"] = reranker.postprocess_nodes(list(results["hybrid"]), qb)

        for s in strategies:
            hit, rr, recall = score(ranked_sources(results[s], k), relevant)
            totals[s]["hit"] += hit
            totals[s]["mrr"] += rr
            totals[s]["recall"] += recall

    n = len(queries)
    print(f"\nRetrieval evaluation over {n} queries (k={k})")
    print("(relevance is topical; queries mix paraphrase and exact-term searches)\n")
    print(f"{'strategy':<16}{'Hit Rate':>10}{'MRR':>8}{'Recall':>9}")
    print("-" * 43)
    for s in strategies:
        t = totals[s]
        print(f"{s:<16}{t['hit'] / n:>10.3f}{t['mrr'] / n:>8.3f}{t['recall'] / n:>9.3f}")
    print()


if __name__ == "__main__":
    main()
