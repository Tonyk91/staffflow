"""The retrieval pipeline: ingest -> chunk -> index -> hybrid retrieve -> rerank.

This module exposes the building blocks so both the query CLI and the evaluation
harness use the *same* retrieval code — you evaluate what you actually ship.
"""
from pathlib import Path

from llama_index.core import SimpleDirectoryReader, VectorStoreIndex
from llama_index.core.node_parser import SentenceSplitter
from llama_index.core.retrievers import QueryFusionRetriever
from llama_index.core.postprocessor import SentenceTransformerRerank
from llama_index.retrievers.bm25 import BM25Retriever

import config

CORPUS_DIR = Path(__file__).resolve().parent.parent / "corpus"


def load_nodes():
    """Load every document in the corpus and split it into overlapping chunks.

    Chunking matters: a candidate CV or assignment brief has several distinct
    sections (skills, experience, availability), and we want retrieval to match a
    query against the *relevant* section rather than diluting it across the whole doc.
    """
    docs = SimpleDirectoryReader(
        input_dir=str(CORPUS_DIR), recursive=True
    ).load_data()
    splitter = SentenceSplitter(
        chunk_size=config.CHUNK_SIZE, chunk_overlap=config.CHUNK_OVERLAP
    )
    return splitter.get_nodes_from_documents(docs)


def build_retrievers(nodes):
    """Return the three retrieval strategies we compare in evaluation.

    - vector: dense semantic similarity (good at meaning, weak at exact terms)
    - bm25:   sparse keyword match  (good at exact terms like "Terraform", "Go")
    - hybrid: reciprocal-rank fusion of the two — the best of both
    """
    index = VectorStoreIndex(nodes)
    vector = index.as_retriever(similarity_top_k=config.RETRIEVE_TOP_K)
    bm25 = BM25Retriever.from_defaults(
        nodes=nodes, similarity_top_k=config.RETRIEVE_TOP_K
    )
    hybrid = QueryFusionRetriever(
        [vector, bm25],
        similarity_top_k=config.RETRIEVE_TOP_K,
        mode="reciprocal_rerank",
        num_queries=1,          # no LLM query-expansion -> retrieval is LLM-free
        use_async=False,
    )
    return {"vector": vector, "bm25": bm25, "hybrid": hybrid}


def build_reranker():
    """Cross-encoder reranker: scores each (query, chunk) pair jointly for precision."""
    return SentenceTransformerRerank(
        model=config.RERANK_MODEL, top_n=config.RERANK_TOP_N
    )


def source_name(scored_node) -> str:
    """The document a (possibly reranked) node came from, e.g. 'alva_lind.md'.

    Works for the NodeWithScore objects returned by both retrievers and the
    query engine's source_nodes.
    """
    return scored_node.node.metadata.get("file_name", "?")
