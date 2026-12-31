# Feature 5: Q&A Base — Frontend Spec

## Layout & Placement
- **Left side (under the Resource tab):**
  - Renders **only** a clean question input box (with placeholder like `"Ask about this reading..."`).
  - Enforces `maxLength={500}` and ignores empty/whitespace-only submissions.
  - No chat history or extra buttons in the left pane.
  - Pressing **Enter** submits the question (disable submit briefly during request creation).
- **Right side (Summary pane switches to Chat view):**
  - On submit, the right-side pane clears the Summary view and transitions into a standard AI chat view showing:
    - A small header bar with a **"Back to Summary"** button so the user can return to the summary anytime.
    - A subtle single-turn hint: `"Each question is answered on its own from this document."`
    - The question message bubble and the assistant response bubble (plus any previously saved Q&A pairs loaded from `GET /api/documents/{doc_id}/qa`).
    - Auto-scroll to the latest message while tokens stream in, **only** if the user is already near the bottom (do not fight manual scrolling).
    - Deduplicate bubbles on submit: if `POST /qa` returns `deduped: true` (or a `message_id` already exists in state), focus the existing message instead of appending a duplicate.

## States & Streaming UX
The frontend subscribes to `qa.*` events on the **existing single app-wide SSE connection**. It checks `event.doc_id === activeDocId` first, then matches `event.message_id` (no extra SSE connection is opened).

To prevent losing early events before `POST /api/documents/{doc_id}/qa` returns `202`, the frontend briefly buffers unrecognized `qa.*` events for the active document (or refetches `GET /api/documents/{doc_id}/qa` on `qa.done`).

Each assistant message reflects its live state:
- **`qa.indexing`:** Subtle inline status: `"Indexing document for search..."` (shown only on the first question for a document).
- **`qa.queued`:** Status badge: `"Queued (position #N)..."` while waiting for the single-model lock.
- **`qa.retrieving`:** Subtle inline status: `"Searching relevant passages..."`.
- **`qa.token`:** Renders tokens live with a subtle typing cursor.
- **`qa.done` (`completed`):** Shows full answer and clickable citation chips (e.g. `[1]`, `[2]`).
- **`qa.done` (`abstained`):** Clearly styled muted notice: `"Not found in this document."` (shows closest searched passages collapsed by default if any).
- **`qa.error`:** Friendly error message with a **Retry** action (submits a fresh `POST /api/documents/{doc_id}/qa` with the same question).
- **HTTP errors on submit:**
  - `409 Conflict`: Show inline notice `"This document is still processing. Try again in a moment."`
  - `429 Too Many Requests`: Show inline notice `"Queue is full. Wait for a running question to finish."`

## Citations Interaction
- Inline citation markers (`[1]`, `[2]`) and chips below the answer link to the exact source chunk from `citations`.
- Clicking a citation expands/highlights the verbatim source passage (`snippet`) inline or opens a compact popover showing the exact text and chunk index so the user can verify the answer in one click.

## Navigation & Persistence
- Switching documents reloads `qa_messages` for the new `doc_id` and resets the right pane back to Summary by default.
- Switching **back** to a document that had an in-flight question refetches `GET /api/documents/{doc_id}/qa` and resumes displaying live SSE updates for that `message_id`.
- Refreshing the browser tab while a message is `running` or `queued` displays `"Still generating..."` (or `"Queued..."`) and attaches live updates from the app-wide SSE connection. (In v1, partial tokens emitted before refresh are not saved in SQLite, so text appears when `qa.done` arrives or new tokens stream.)
- Pressing Enter again from the left input appends a new single-turn Q&A card to the chat view (previous turns remain visible in the UI for reading, even though the backend answers each question fresh without prior history).
- No chat input duplication is required on the right side by default; the single left-side input under Resource drives the flow.
