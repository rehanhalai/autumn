# ADR-0002: Lightweight base install and optional local AI

## Status

Accepted

## Context

Autumn runs local AI models for summarization and embeddings, which pull in larger ML packages. Installing those packages in the default backend environment slows down setup, CI, and non-AI development or testing.

## Decision

Keep `apps/api/pyproject.toml` base dependencies focused on the web API, ingestion, and database:

- Base deps: `fastapi`, `uvicorn[standard]`, `sqlalchemy[asyncio]`, `aiosqlite`, `httpx`, `pydantic-settings`, `pymupdf`, `python-multipart`, `trafilatura`.
- Optional CPU AI extra (`local-ai`): `huggingface-hub`, `numpy`, `onnxruntime`, `tokenizers`, `yake`.
- Optional GPU AI extra (`local-ai-gpu`): same packages with `onnxruntime-gpu` instead of `onnxruntime`.

Import optional AI libraries lazily inside provider and feature modules (for example, ONNX deps in `providers.py` and `qa_indexer.py`, and `yake` in `quiz/service.py` and `concept_map/service.py`, raising `YakeUnavailableError`) so the API can start and tests can run without ML packages installed.

## Consequences

- Fast base install and lightweight unit test environment.
- Developers and agents must not add heavy ML packages to `[project.dependencies]`.
- Endpoints that need local AI must handle missing extras gracefully and return clear setup errors.
