# Autumn API

FastAPI backend for **Autumn**, a local-first reading companion grounded in the testing effect.

## Commands

```bash
uv sync --python 3.12
uv run uvicorn autumn_api.main:app --reload --port 8000
uv run ruff check .
uv run ruff format --check .
uv run ty check
uv run pytest
```
