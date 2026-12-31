# Feature 3: Simple Score & Persistence

## Goal
Track a simple recall score directly on the `cards` table in SQLite so users can see how many cards they answered correctly.

## Database (SQLite — `autumn.db`)
- `documents`: existing Feature 1 table (`id`, `content_hash`, `source_type`, `source_ref`, `cleaned_text`, `token_count`, timestamps).
- `summaries`: existing Feature 1 table (`id`, `doc_id`, `content`, timestamps).
- `sentences`: existing Feature 1/2 table linked to `documents.id`.
- `cards`: existing Feature 2 table, with one added column:
  - `answered_correct` (`NULL` = unanswered, `1` = correct, `0` = wrong).
  - Skipping continues to use Feature 2's existing `status` (`active` | `skipped`).

## How It Works
1. **On Answer Check (`POST /api/cards/{card_id}/check`):**
   - Grade the answer using Feature 2's fuzzy match.
   - Save `answered_correct` **once per card** (only when it is `NULL`).
   - Repeat answers are still graded in the response, but do not change the score.
2. **Total Score (`GET /api/score`):**
   - Returns `score` (cards where `answered_correct = 1`) and `total_answered` (cards where `answered_correct IS NOT NULL`).

## Frontend (React)
- Shared left sidebar bottom (above the `Workspace / ⌘K` footer) displaying **Total score** (e.g., **Total score: 7**).
- Loads on app start via `GET /api/score` and updates from the `score` returned by `POST /api/cards/{card_id}/check`.
- Labeled **Total score** to stay distinct from the per-session `Score` card inside the quiz view.
