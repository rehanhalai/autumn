# ADR-0007: Hybrid RAG Q&A with abstention gate

## Status

Accepted

## Context

Small local models hallucinate easily when given weak or off-topic context. Relying on keyword search alone misses paraphrased questions, while relying on vectors alone can miss exact terms, names, or numbers.

## Decision

Use hybrid retrieval with a pre-generation abstention gate in `apps/api/src/autumn_api/modules/qa/`:

- **Chunking:** Split `cleaned_text` into overlapping sentence chunks (`~150` target words, `220` hard max, `3-5` sentences, `1` sentence overlap) with character offsets.
- **Storage:** Store packed `float32` normalized embeddings in `qa_chunks` and mirror text in SQLite FTS5 (`qa_chunks_fts`).
- **Retrieval:** Run FTS5 BM25 (with sanitized query tokens) and dense cosine similarity, take top `10` per leg, and fuse rankings with Reciprocal Rank Fusion (`RRF_K = 60`).
- **Context budget:** Pass at most `4` chunks and `600` words to the generator.
- **Abstention gate:** If the best pre-RRF cosine similarity is below `DEFAULT_MIN_COSINE_SIM` (`0.58`), abstain instead of calling the generator.

## Consequences

- Balances exact keyword matching and semantic recall inside SQLite without a separate vector DB.
- Reduces hallucinations on out-of-scope questions and saves inference time when abstaining.
- Retrieval quality depends on the chunking parameters and `0.58` threshold, which may need tuning as documents and models change.
