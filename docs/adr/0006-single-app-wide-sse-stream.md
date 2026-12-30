# ADR-0006: Single app-wide SSE event stream

## Status

Accepted

## Context

Both document processing jobs and Q&A streaming need live server-to-client updates. Opening a separate `EventSource` per component wastes browser connections and complicates lifecycle cleanup.

## Decision

Expose one app-wide Server-Sent Events endpoint (`/api/jobs/events`) and multiplex all event types over it:

- Backend: `broadcast_sse_event(event, payload)` in `apps/api/src/autumn_api/modules/processing/router.py` fans out typed events (`job_status`, `qa.indexing`, `qa.queued`, `qa.retrieving`, `qa.citations`, `qa.token`, `qa.done`, `qa.error`) to subscribers.
- Frontend: `subscribeAppEvents()` in `apps/web/src/shared/lib/appEvents.ts` maintains one lazy `EventSource("/api/jobs/events")`, dispatches events to listeners, and closes the stream when the last listener unsubscribes.

## Consequences

- One persistent connection per tab for all live updates.
- New streaming features reuse `broadcast_sse_event` and `APP_SSE_EVENTS` instead of adding new SSE endpoints or `EventSource` instances.
- All events share one ordered channel, so handlers must filter by `doc_id` or `message_id` and keep payloads small.
