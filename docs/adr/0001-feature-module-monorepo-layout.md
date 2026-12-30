# ADR-0001: Feature-module monorepo layout

## Status

Accepted

## Context

Autumn has a Python FastAPI backend (`apps/api`) and a React TypeScript frontend (`apps/web`). Grouping files by technical layer (all routers together, all components together) makes changes spread across the whole repo and harder for coding agents to navigate.

## Decision

Organize both apps by feature module:

- `apps/api/src/autumn_api/modules/<feature>/`: Each backend feature owns its `router.py`, `schemas.py`, `models.py`, feature logic, and `__init__.py` exporting `router`.
- `apps/api/src/autumn_api/core/`: Shared config, database engine, and cross-cutting infrastructure (`config.py`, `database.py`, `model_queue.py`, `sentence_extractor.py`).
- `apps/api/tests/modules/<feature>/`: Backend tests mirror the module layout.
- `apps/web/src/modules/<feature>/`: Each frontend feature owns its `api/`, `components/`, `hooks/`, `types.ts`, and `index.ts` barrel export.
- `apps/web/src/shared/`: Shared UI primitives, components, hooks, and utilities.
- `apps/web/src/app/`: App entrypoint, routing, and top-level providers.

## Consequences

- Features are easy to locate, read, and change in isolation.
- Cross-module coupling stays visible through explicit imports (for example, `qa` importing `broadcast_sse_event` from `processing`).
- New features must follow the same module layout instead of adding top-level layer folders.
