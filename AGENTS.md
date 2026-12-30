# Autumn Monorepo Guide (`AGENTS.md`)

Autumn is a Python (`apps/api`) + TypeScript (`apps/web`) monorepo organized by **feature modules**.

## Monorepo Layout & Module Conventions

- `apps/api`: FastAPI skeleton managed by `uv` (Python 3.12).
  - `src/autumn_api/core/`: Shared config and cross-cutting infrastructure.
  - `src/autumn_api/modules/<feature>/`: Self-contained feature modules (each owning its `router.py`, `schemas.py`, `service.py`, `models.py`, and `__init__.py` exporting `router`).
  - `tests/modules/<feature>/`: Tests mirrored by feature module.
- `apps/web`: React 19 + Vite + TypeScript + Tailwind CSS v4 + `shadcn/ui` (`base-nova` preset `b7jZ9GoYZn`), managed by `pnpm`.
  - `src/app/`: Root application entry and global providers.
  - `src/shared/`: Shared `ui/` primitives (`shadcn` aliases point here), `components/`, and `lib/`.
  - `src/modules/<feature>/`: Self-contained feature modules (`api/`, `components/`, `types.ts`, and `index.ts` barrel).
- `apps/web/e2e`: Playwright end-to-end smoke test against FastAPI + Vite.

## Verification Commands

Run these from `/home/rehanhalai/code/autumn`:

- **All quality + unit checks:** `pnpm check`
- **Lint (Oxlint + Ruff):** `pnpm lint` (`pnpm lint:web`, `pnpm lint:api`)
- **Format check (Oxfmt + Ruff):** `pnpm format:check` (fix with `pnpm format`)
- **Typecheck (`tsc` + `ty`):** `pnpm typecheck` (`pnpm typecheck:web`, `pnpm typecheck:api`)
- **Unit & API tests (`pytest` + `vitest`):** `pnpm test` (`pnpm test:api`, `pnpm test:web`)
- **End-to-end tests (Playwright):** `pnpm e2e`
- **Frontend production build:** `pnpm build`

## Architecture Decisions (`docs/adr/`)

Read [docs/adr/index.md](docs/adr/index.md) before changing module layout, dependencies, SQLite schema, model providers, queueing, SSE events, or Q&A retrieval.

## Architectural Rules

- **Base install footprint:** Keep `apps/api/pyproject.toml` base dependencies lightweight (`fastapi`, `sqlalchemy`, `aiosqlite`, `httpx`, `pydantic-settings`, `pymupdf`, `python-multipart`, `trafilatura`). Optional ML libraries (`onnxruntime`, `tokenizers`, `numpy`, `huggingface-hub`, `yake`) belong strictly in `[project.optional-dependencies] local-ai` (and `onnxruntime-gpu` in `local-ai-gpu`).
