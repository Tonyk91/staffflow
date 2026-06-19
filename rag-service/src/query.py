"""Ask the corpus a natural-language question and get a grounded, sourced answer.

    python src/query.py "who can build a healthcare assistant that cites its sources?"
    python src/query.py --no-rerank "strong Terraform and Kubernetes engineer"

Every answer is generated ONLY from retrieved chunks, and the source documents are
printed alongside it — the same "AI proposes, human verifies" trail as the rest of
StaffFlow. If retrieval surfaces nothing, the model is told to say so rather than guess.
"""
import argparse

from llama_index.core import get_response_synthesizer
from llama_index.core.query_engine import RetrieverQueryEngine

import config
from pipeline import load_nodes, build_retrievers, build_reranker, source_name

GROUNDING_PROMPT = (
    "You are a staffing assistant. Answer ONLY from the candidate and assignment "
    "context provided. Recommend specific people by name and say why they fit. If the "
    "context does not contain a good match, say so plainly instead of inventing one."
)


def main():
    parser = argparse.ArgumentParser(description="Grounded RAG query over the staffing corpus.")
    parser.add_argument("query", nargs="+", help="natural-language search")
    parser.add_argument("--no-rerank", action="store_true", help="skip the cross-encoder reranker")
    args = parser.parse_args()
    question = " ".join(args.query)

    config.configure(require_llm=True)
    nodes = load_nodes()
    retrievers = build_retrievers(nodes)

    postprocessors = [] if args.no_rerank else [build_reranker()]
    engine = RetrieverQueryEngine.from_args(
        retriever=retrievers["hybrid"],
        node_postprocessors=postprocessors,
        response_synthesizer=get_response_synthesizer(
            response_mode="compact", system_prompt=GROUNDING_PROMPT
        ),
    )

    response = engine.query(question)

    print(f"\nQ: {question}\n")
    print(str(response).strip())
    print("\nGrounded in:")
    seen = set()
    for sn in response.source_nodes:
        name = source_name(sn)
        if name in seen:
            continue
        seen.add(name)
        print(f"  - {name}  (relevance {sn.score:.3f})")


if __name__ == "__main__":
    main()
