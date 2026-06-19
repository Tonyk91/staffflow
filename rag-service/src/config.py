"""Central configuration for the StaffFlow RAG service.

Embeddings run locally (HuggingFace) so no external embedding key is needed.
Generation uses Claude via the ANTHROPIC_API_KEY already used elsewhere in StaffFlow.
"""
import os

from llama_index.core import Settings
from llama_index.embeddings.huggingface import HuggingFaceEmbedding

# --- Models ---
EMBED_MODEL = "BAAI/bge-small-en-v1.5"          # 384-dim, small + fast, runs on CPU
LLM_MODEL = "claude-sonnet-4-6"                  # grounded answer generation
RERANK_MODEL = "BAAI/bge-reranker-base"   # purpose-built cross-encoder reranker

# --- Retrieval / chunking knobs (the things you tune in a real RAG system) ---
CHUNK_SIZE = 512          # tokens per chunk
CHUNK_OVERLAP = 64        # overlap keeps context across chunk boundaries
RETRIEVE_TOP_K = 8        # breadth pulled by each retriever before reranking
RERANK_TOP_N = 4          # kept after the cross-encoder reranks for precision


def configure(require_llm: bool = False) -> bool:
    """Wire up the global LlamaIndex Settings. Returns True if an LLM is configured.

    Embeddings are always set. The LLM is optional: retrieval and evaluation work
    without it, so the eval harness can run with no API key at all.
    """
    Settings.embed_model = HuggingFaceEmbedding(model_name=EMBED_MODEL)

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if api_key:
        from llama_index.llms.anthropic import Anthropic

        Settings.llm = Anthropic(model=LLM_MODEL, api_key=api_key, max_tokens=1024)
        return True

    Settings.llm = None
    if require_llm:
        raise SystemExit(
            "ANTHROPIC_API_KEY is not set — generation needs it. "
            "Export it first, or run the eval harness which does not require an LLM."
        )
    return False
