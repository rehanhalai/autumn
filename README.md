# Autumn

Minimal FastAPI + React monorepo skeleton for **Autumn**.

## Structure

```text
autumn/
├── apps/
│   ├── api/            # FastAPI + uv + Ruff + ty + pytest
│   └── web/            # React + Vite + Tailwind + shadcn/ui + Oxlint + Oxfmt + Vitest + Playwright
├── .github/workflows/  # CI quality & E2E checks
├── lefthook.yml        # Git pre-commit & pre-push hooks
└── package.json        # Root workspace scripts
```

## Quick Start

```bash
pnpm install
uv --directory apps/api sync --python 3.12
pnpm --filter @autumn/web exec playwright install chromium --only-shell
pnpm dev
```

## Quality & Testing Commands

```bash
pnpm check         # Lint + format check + typecheck + unit/API tests
pnpm lint          # oxlint + ruff check
pnpm format        # oxfmt + ruff format
pnpm typecheck     # tsc + ty check
pnpm test          # pytest + vitest
pnpm e2e           # Playwright E2E against FastAPI + Vite
pnpm build         # Production frontend build
```
