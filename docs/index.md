# Autumn Documentation

This folder is the single source of truth for Autumn's architecture decisions, feature specs, and design assets.

| Folder | Purpose | Status |
|---|---|---|
| [adr/](adr/index.md) | Architecture Decision Records (`0001` to `0010` + future ADRs) | **Active (authoritative)** |
| `specs/` | New production and feature specs (e.g. `auth.md`, `server-ops.md`, `visual-prefs.md`, `notes-highlights.md`) | Active |
| `specs/features/` | Existing feature specs and designs (`1-text-pipeline-and-summary` to `5-qa-base`) | Active reference |
| `design/` | Design system (`design-system.md`) and brand SVG assets | Reference |

## For Agents

- Read `docs/adr/index.md` first before changing layout, dependencies, DB schema, model execution, streaming, or Q&A retrieval.
- Write new feature specs under `docs/specs/<feature>.md`.
