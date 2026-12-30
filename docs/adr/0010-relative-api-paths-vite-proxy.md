# ADR-0010: Relative `/api` paths via Vite proxy

## Status

Accepted

## Context

Hardcoding backend hostnames like `http://127.0.0.1:8000` in React code breaks when the API port or deployment origin changes and triggers unnecessary CORS issues in development.

## Decision

Route frontend API and SSE calls through relative `/api/...` paths:

- `apps/web/vite.config.ts` proxies `/api` to `process.env.VITE_API_URL ?? "http://127.0.0.1:8000"`.
- Shared SSE client (`apps/web/src/shared/lib/appEvents.ts`) connects to `/api/jobs/events`.
- Keep `Settings.cors_origins` configured for local dev origins (`http://localhost:5173`, `http://127.0.0.1:5173`) as a fallback.

## Consequences

- Frontend code stays environment-agnostic and uses one consistent URL prefix.
- Local dev can point to a different backend port via `VITE_API_URL` without editing source files.
- Production hosting must serve `/api` from the same origin or configure a reverse proxy.
