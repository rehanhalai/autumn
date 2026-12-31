# Feature 5: Q&A Base (Hybrid RAG)

## Goal
Let users ask questions about the active document and get grounded, streaming answers from local `Qwen3-0.6B-Instruct` with clickable source citations back to exact passages. Strictly grounded to the document (no hallucinated outside facts).

## Key Design Decisions
- **Scope:** Single active document only.
- **Retrieval (Hybrid RAG):** Overlapping sentence chunks indexed with **SQLite FTS5 (BM25 keyword)** + **small local embedding model** (`BAAI/bge-small-en-v1.5`), merged with **Reciprocal Rank Fusion (RRF)**.
- **Chunking:** 3 to 5 sentences (~150 words) with 1-sentence overlap, built from `cleaned_text`. Tiny docs (1 to 2 sentences) produce a single short chunk; empty docs abstain immediately.
- **Indexing:** Lazy build on the first Q&A request for a document (keeps Feature 1 summary ingestion fast). Atomic write inside a single transaction, tracked with `qa_index_status` on `documents` (reset to `unindexed` if `cleaned_text` changes). Embedding model is loaded from local cache/bundle for offline safety.
- **Turns:** Single-turn only. Every question runs fresh retrieval and sends only the retrieved chunks to `Qwen3-0.6B-Instruct` (no prior chat history sent to the model).
- **Grounding & Citations:** Strict grounded prompt with `<excerpt id="N">` delimiters (to limit prompt injection) and clickable chunk citations. Abstain with `"Not found in this document."` when **raw cosine similarity** (before RRF, calibrated for BGE score range) falls below threshold or context does not support the answer. Invalid `[N]` markers are stripped post-generation.
- **Delivery & Concurrency:** Stream answer tokens (batched ~50 ms) over the **existing single app-wide SSE connection** (no separate Q&A SSE stream). Every `qa.*` event carries `{ doc_id, message_id, ... }`. Persist Q&A pairs in SQLite per document (with `PRAGMA foreign_keys = ON`). If the single-model lock is busy, add the request to a capped FIFO **queue** (max 5) instead of rejecting with `503`. Deleting a doc skips/cancels pending jobs. On startup, stuck `queued`/`running` rows are marked `failed`.
- **UI Placement:** Only a question input sits on the left side under the Resource tab. Pressing Enter clears the right side (summary pane) and switches it into a normal AI chat view showing the question and streamed response, with a subtle single-turn hint.

## Database (SQLite — `autumn.db`)
- Reuses existing tables: `documents` (adds `qa_index_status` column: `unindexed` | `indexing` | `ready` | `failed`; existing `jobs` table remains for Feature 1 summary jobs only).
- Adds three tables:
  - `qa_chunks`: `id` (PK), `doc_id` (FK), `chunk_index`, `text`, `char_start`, `char_end`, `embedding` (BLOB, float32 vector), `created_at`
  - `qa_chunks_fts`: FTS5 virtual table mirroring `qa_chunks` with `doc_id UNINDEXED` and `AFTER INSERT` / `AFTER DELETE` triggers
  - `qa_messages`: `id` (PK), `doc_id` (FK), `question`, `answer`, `status` (`queued` | `running` | `completed` | `failed` | `abstained`), `citations_json`, `created_at`, `updated_at`

## End-to-End Flow
1. User types a question (max 500 chars) in the left-side input under the Resource tab and presses **Enter**.
2. Right-side pane switches from Summary to Chat view and shows the question bubble.
3. Backend validates `cleaned_text` exists (`409` if still summarizing), checks queue cap (`429` if full) and dedupes identical in-flight question, commits the `qa_messages` row, and returns `202 Accepted` with `message_id`.
4. Only after the row is committed, the worker checks `qa_index_status`. If not `ready`, it builds chunks + FTS5 + embeddings atomically in one transaction.
5. Hybrid retrieval sanitizes the query for FTS5, runs BM25 (scoped to `doc_id`) + cosine similarity (embeddings), and checks **raw max cosine similarity** against the abstention threshold.
6. If below threshold (or doc is empty), save and stream `"Not found in this document."` (no LLM call needed).
7. Otherwise merge both lists via RRF (`k = 60`), pick top 3 to 4 chunks, acquire the single-model lock (or wait in FIFO queue with `qa.queued` position updates), and stream tokens from `Qwen3-0.6B-Instruct` over the app-wide SSE connection.
8. Strip invalid `[N]` tags, loosely match abstention phrase, and save the final Q&A pair (`answer`, `citations_json`, `status`) in `qa_messages`.
