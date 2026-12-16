# Autumn Monorepo Guide (`AGENTS.md`)

Autumn is structured as a Python (`apps/api`) + TypeScript (`apps/web`) monorepo.

## Monorepo Layout

- `apps/api`: Minimal FastAPI + Pydantic Settings skeleton (`GET /api/health`), managed by `uv` (Python 3.12).
- `apps/web`: React 19 + Vite + TypeScript + Tailwind CSS v4 + `shadcn/ui` (`base-nova` preset `b7jZ9GoYZn`), managed by `pnpm`.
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

## Architectural Rules

- **Base install footprint:** Keep `apps/api/pyproject.toml` base dependencies lightweight (`fastapi`, `sqlalchemy`, `aiosqlite`, `httpx`, `pydantic-settings`). Heavy ML libraries (`torch`, `transformers`, `sentence-transformers`, `yake`) belong strictly in `[project.optional-dependencies] local-ai`.
