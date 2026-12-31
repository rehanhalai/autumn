# Feature 1: Frontend Spec (Text Pipeline & Summary)

## Design System Setup
- Built with `shadcn/ui` (`base-nova` preset), Tailwind CSS v4, and React 19 + Vite + TypeScript.
- Page `<title>` is `Autumn`.

## Architecture (Module-Based + Custom Hooks + Code Splitting)
Organized inside `apps/web/src/modules/summary/`:
- `api/summaryStream.ts` — Submits `POST /api/summary` via `submitSummary()` JSON request (returns `200`/`202` JSON `{ doc_id, job_id, status }`).
- `hooks/useSummaryPipeline.ts` — Manages pipeline state (`idle` | `processing` | `done` | `error`), ignores stale document responses with a selection token, and subscribes to the single app-wide `EventSource("/api/jobs/events")` stream while `status === "processing"`.
- `hooks/useHistory.ts` — Manages sidebar history items, loading skeleton rows for queued/running jobs, and active document selection.
- `components/`:
  - `SidebarHistory.tsx` — Left sidebar with `start new +` button and `history` list (shows loading skeletons while generating, resolves to topic title when done).
  - `SourceInput.tsx` — Empty-state input supporting `RAW` text, `URL`, and `PDF` upload.
  - `SplitWorkspace.tsx` — Lazy-loaded split-pane view (`resource` on left, `summary` on right) with independent scroll panes on desktop and stacked summary-first scroll flow on mobile.
  - `SummaryPane.tsx` — Shows stacked/blurred live progress indicator while `processing`, and Markdown-formatted summary (without token count) + concept map and quiz actions when `done`.

## UI States & Flows
1. **Shell:** Left sidebar (`history`, `start new +`) + top header (`Autumn`).
2. **Empty (`idle`):** Centered `SourceInput` for `RAW`, `URL`, or `PDF`.
3. **Processing (`processing`):** Split-pane view with skeleton loading for resources and live progress stack in `SummaryPane`.
4. **Done (`done`):** Split-pane view with Markdown `resource` on the left, Markdown `summary` on the right, and concept map / quiz action buttons.
5. **Error (`error`):** Inline error alert for `413 Payload Too Large`, `422` validation/fetch errors, or SSE `failed` events with a retry/reset action.
