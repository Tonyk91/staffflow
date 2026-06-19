# StaffFlow RAG service (Python · LlamaIndex)

A production-style retrieval-augmented-generation service over a corpus of staffing
documents — candidate CVs and assignment briefs. A recruiter asks in plain language
("who can build a healthcare assistant that cites its sources?") and gets a grounded,
**sourced** recommendation drawn only from the documents.

This is the Python counterpart to the StaffFlow demo's TypeScript edge function: same
product, built the way a real RAG system is built so the retrieval quality can be
*measured*, not assumed.

## What it demonstrates

| RAG technique | Where |
|---|---|
| **Chunking** (sentence splitter, 512 tok / 64 overlap) | `src/pipeline.py · load_nodes` |
| **Embeddings** (local HuggingFace `bge-small`, no external key) | `src/config.py` |
| **Vector + keyword (BM25) hybrid retrieval** via reciprocal-rank fusion | `src/pipeline.py · build_retrievers` |
| **Reranking** with a cross-encoder for precision | `src/pipeline.py · build_reranker` |
| **Retrieval evaluation** (Hit Rate & MRR, strategy comparison) | `eval/evaluate.py` |
| **Grounded generation + source trail** ("AI proposes, human verifies") | `src/query.py` |

The grounding rule mirrors the validation gate in the rest of StaffFlow: the model
answers **only** from retrieved chunks, every answer prints the source documents it
used, and if retrieval surfaces nothing relevant the model says so instead of guessing.

## Layout

```
rag-service/
├── corpus/                 # the knowledge base (markdown documents)
│   ├── candidates/         # 8 candidate CVs
│   └── assignments/        # 3 assignment briefs
├── src/
│   ├── config.py           # models + chunking/retrieval knobs
│   ├── pipeline.py         # ingest → chunk → index → hybrid retrieve → rerank
│   └── query.py            # CLI: grounded, sourced answer
└── eval/
    ├── eval_set.json       # labelled queries → relevant documents
    └── evaluate.py         # Hit Rate / MRR over vector vs hybrid vs hybrid+rerank
```

## Run it

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# Retrieval evaluation — no API key required:
python eval/evaluate.py

# Grounded answer — needs ANTHROPIC_API_KEY:
export ANTHROPIC_API_KEY=sk-ant-...
python src/query.py "applied AI engineer with Python and RAG experience"
```

Embeddings and the reranker run locally on CPU; the first run downloads the two small
models (~150 MB total). Only answer *generation* calls an API (Claude).

## Evaluation results

10 queries, top-k = 4, relevance judged topically. Reproduce with `python eval/evaluate.py`
(no API key needed — this exercises retrieval, not generation).

| strategy        | Hit Rate | MRR   | Recall@4 |
|-----------------|:--------:|:-----:|:--------:|
| vector          |  1.000   | 1.000 |  0.950   |
| bm25            |  1.000   | 1.000 |  0.917   |
| hybrid          |  1.000   | 1.000 |  0.950   |
| **hybrid+rerank** | **1.000** | **1.000** | **0.967** |

**Reading the numbers honestly:**

- **Hit Rate and MRR saturate at 1.0.** The corpus is small and the documents are
  distinct, so the single best result is essentially always relevant and ranked first.
  On an easy corpus these metrics simply can't separate the strategies — which is itself
  worth knowing before you trust them.
- **Recall@4 is where the strategies separate.** BM25 alone is weakest (0.917): it misses
  matches phrased differently from the document ("LLM guardrails" vs the CV's
  "human-in-the-loop"). Dense vector search recovers those. The set also includes
  exact-term queries (gRPC, GraphQL) where the opposite holds and keyword search wins —
  so neither method dominates, and **hybrid + reranking gives the best recall (0.967)** by
  combining both and letting the cross-encoder pull a borderline-relevant chunk into the
  top-k. That is the empirical case for hybrid retrieval, not an assumed one.

The point of the harness is exactly this: measure before you claim. The same code would
expose much larger gaps on a bigger, noisier corpus.

## Design notes

- **Why hybrid?** Dense vector search captures meaning ("LLM guardrails" ≈ "human-in-the-loop")
  but misses exact tokens that matter in staffing — "Terraform", "Go", "React Native".
  BM25 nails those. Reciprocal-rank fusion combines both without tuning a weight.
- **Why a cross-encoder reranker?** Bi-encoder retrieval is fast but approximate. Re-scoring
  the shortlist with a cross-encoder that sees the query and chunk together sharpens the
  top results — the part a human actually reads.
- **Why measure retrieval separately from generation?** Most RAG failures are retrieval
  failures. If the right document never makes the shortlist, no amount of prompting fixes
  the answer. The eval harness isolates that.
