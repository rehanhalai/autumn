# Architecture Decision Records

This folder tracks the key architecture decisions for the Autumn monorepo. Read the relevant ADR before changing layout, dependencies, database setup, model execution, streaming, or Q&A retrieval.

| ID | Title | Status |
|---|---|---|
| [0001](0001-feature-module-monorepo-layout.md) | Feature-module monorepo layout | Accepted |
| [0002](0002-lightweight-base-install-optional-local-ai.md) | Lightweight base install and optional local AI | Accepted |
| [0003](0003-sqlite-wal-fts5-startup-schema.md) | Single SQLite database with WAL and FTS5 | Accepted |
| [0004](0004-local-first-onnx-protocols.md) | Local-first ONNX inference behind protocols | Accepted |
| [0005](0005-single-in-process-model-queue.md) | Single in-process FIFO model queue | Accepted |
| [0006](0006-single-app-wide-sse-stream.md) | Single app-wide SSE event stream | Accepted |
| [0007](0007-hybrid-rag-abstention-gate.md) | Hybrid RAG Q&A with abstention gate | Accepted |
| [0008](0008-deterministic-nlp-quiz-concept-map.md) | Deterministic NLP for quiz and concept map | Accepted |
| [0009](0009-ingestion-limits-cleaning-dedupe.md) | Input limits, cleaning, and dedupe | Accepted |
| [0010](0010-relative-api-paths-vite-proxy.md) | Relative `/api` paths via Vite proxy | Accepted |

## Adding a new ADR

1. Create `NNNN-short-kebab-title.md` with **Status**, **Context**, **Decision**, and **Consequences**.
2. Keep it short and grounded in the actual codebase.
3. Add a row to the table above.
