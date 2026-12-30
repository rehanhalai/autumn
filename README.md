# Autumn

**Autumn** is a local-first reading companion for self-directed learners grounded in the testing effect. Built with FastAPI, SQLite, and React (`shadcn/ui`), it supports pluggable AI providers (local models, Ollama/LM Studio, or cloud APIs) to help you summarize readings, practice active recall, and explore concepts.

## Module Structure

```text
autumn/
├── apps/
│   ├── api/
│   │   ├── src/autumn_api/
│   │   │   ├── core/             # Shared config & infrastructure
│   │   │   └── modules/<name>/   # Feature modules (router, schemas, service, models)
│   │   └── tests/modules/<name>/ # Module-mirrored pytest suites
│   └── web/
│       └── src/
│           ├── app/              # Root app shell & providers
│           ├── shared/           # Shared UI (shadcn), components, lib
│           └── modules/<name>/   # Feature modules (api, components, types, index.ts)
├── .github/workflows/            # CI quality & E2E checks
├── lefthook.yml                  # Git pre-commit & pre-push hooks
└── package.json                  # Root workspace scripts
```

## Quick Start

### Automated setup (recommended)

Run the hardware-aware setup script. It checks required tools (`node`, `pnpm`, `uv`), detects your hardware (NVIDIA GPU, Apple Silicon, or CPU), installs dependencies, and downloads local model weights if missing.

```bash
bash scripts/setup.sh
pnpm dev
```

**Using an AI agent?** Clone this repo, open your agent in the project folder, and say: *"Set up this project using `scripts/setup.sh`."*

### Manual setup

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
