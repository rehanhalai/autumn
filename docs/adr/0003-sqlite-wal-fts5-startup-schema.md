# ADR-0003: Single SQLite database with WAL and FTS5

## Status

Accepted

## Context

Autumn is a local-first reading companion. Requiring users to run Postgres, a vector database, or a separate migration workflow adds setup friction for little benefit at single-user local scale.

## Decision

Use a single local SQLite database (`sqlite+aiosqlite:///./data/autumn.db` by default) managed through async SQLAlchemy in `apps/api/src/autumn_api/core/database.py`:

- Enable `PRAGMA journal_mode=WAL` for concurrent reads during writes.
- Enable `PRAGMA foreign_keys=ON` for referential integrity.
- Create tables, FTS5 virtual table (`qa_chunks_fts` with `porter unicode61` tokenizer), sync triggers, and lightweight additive column checks inside `init_db()` during FastAPI lifespan startup.
- Keep `documents.qa_index_status` reset via an `AFTER UPDATE OF cleaned_text` trigger so stale indexes are detected automatically.

## Consequences

- Zero external database services required to run Autumn locally.
- Full-text search and relational data live in one file and stay consistent via triggers.
- Schema changes must stay simple and backward-compatible inside `init_db()` until a dedicated migration tool is adopted.
- SQLite concurrency is suited for local single-user workloads, not high-write multi-user deployments.
