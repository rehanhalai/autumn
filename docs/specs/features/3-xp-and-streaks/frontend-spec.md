# Feature 3: Frontend Spec (Simple Score & Persistence)

**Source Design:** Stitch Project `Autumn` (`5387489903578391252`). Shared left sidebar updated across all 4 screens:
1. `1. Empty & Input State` (`node_16472288635054677919`, `screens/01-empty-input/EmptyInput.html`)
2. `2. Summarizing (Skeleton + Live SSE)` (`node_200447930965080279`, `screens/02-summarizing-sse/SummarizingSSE.html`)
3. `3. Summary Complete` (`node_4474355189086525110`, `screens/03-summary-done/SummaryDone.html`)
4. `4. Quiz (Focus Blur & Companion)` (`node_1776514264476439323`, `screens/04-quiz-focus/QuizFocus.html`)

## Architecture
Small extension to the shared sidebar shell and Feature 2's quiz hook (no new page or modal):
- `src/features/score/api/scoreApi.ts` — Wraps `GET /api/score` returning `{ score, total_answered }`.
- `src/features/score/components/TotalScoreBadge.tsx` — Compact footer row showing the user's total score across all documents.
- **Quiz integration:** Feature 2's `useQuizSession.ts` reads `score` from the `POST /api/cards/{card_id}/check` response and updates the shared total score state.

## Left Sidebar Change
Keep the existing shared left sidebar (`260px` on `md+`) intact:
- `Autumn` header
- `Start new +` button
- `History` list
- **NEW: `TotalScoreBadge`** placed directly above the `Workspace / ⌘K` footer
- `Workspace / ⌘K` footer

### Visual Details
- Subtle divider above or below the row to separate it cleanly from `History`.
- Label: **Total score** (distinct from the per-session `Score` card inside the quiz right panel).
- Value: tabular numerals (`tabular-nums`), e.g., `7`.
- Compact single-row height so it does not crowd the `History` list.

## Data Flow & States
- **App load (`loading` → `ready`):** Fetch `GET /api/score` once on mount and display the saved total.
- **Empty / new user:** Show `Total score: 0`.
- **Quiz answer checked:** Update total score immediately from the `score` field returned by `POST /api/cards/{card_id}/check` (no extra fetch needed).
- **Repeat answer:** `already_scored: true` leaves the displayed total unchanged.
- **Skipped card:** No change to `Total score`.
- **API error:** Fail quietly in the sidebar (keep the last known value or show `—`). Do not block reading or quizzing.
