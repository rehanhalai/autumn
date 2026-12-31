# Feature 2: Frontend Spec (Cloze Cards & Recall Quiz)

**Source Design:** Stitch Project `Autumn` (`5387489903578391252`), Screen `4. Quiz (Focus Blur & Companion)` (`node_1776514264476439323`, `screens/04-quiz-focus/QuizFocus.html`).

## Architecture (Module-Based + Custom Hooks)
Organize the feature inside a self-contained module (e.g., `src/features/quiz/`):
- `api/quizApi.ts` — Wraps backend endpoints:
  - `POST /api/documents/{doc_id}/cards` (generate or load cached cards)
  - `GET /api/documents/{doc_id}/cards` (fetch saved active cards)
  - `POST /api/cards/{card_id}/check` (fuzzy-match answer check)
  - `PATCH /api/cards/{card_id}/skip` (mark card as `skipped`)
- `hooks/useQuizSession.ts` — Manages session state (`loading` | `active` | `checking` | `completed` | `empty` | `error`), `currentIndex`, `score`, elapsed `timer`, `hintVisible`, shuffled card order, transition lock (`isTransitioning`), and companion mood/message state.
- `components/`:
  - `QuizHeader.tsx` — Top bar inside the left panel with **Back to summary** (`arrow_back`), title + tabular counter (`Quiz · 2 / 5`), and **Exit quiz** (`close`).
  - `FocusStack.tsx` — 5-slot vertical reading stack with graduated depth blur around the active cloze sentence.
  - `AnswerInputBar.tsx` — Bottom input bar with text input (`Enter` to submit), **Hint** toggle button, hint pill above the bar, and **Submit** (`arrow_forward`) button.
  - `QuizSidePanel.tsx` — Right panel containing `Time` & `Score` cards, **Companion Avatar + Speech Bubble**, `Progress` segment bar, and **Skip sentence** footer action.
  - `QuizCompletion.tsx` — End-of-session state showing final score, elapsed time, and **Retry (shuffled)** / **Back to summary** actions.

## Layout & Visual Structure
- **Shared Left Sidebar (`260px` on `md+`):** Reuses Feature 1's shell (`Autumn`, `Start new +`, `History` list, `Workspace / ⌘K` footer).
- **Main Split Workspace (`12-col` grid on `lg+`):**
  - **Left Panel (`lg:col-span-7`):** Focused cloze sentence reader (`QuizHeader` → `FocusStack` → `AnswerInputBar`).
  - **Right Panel (`lg:col-span-5`):** Status and companion panel (`Time` / `Score` cards → `Companion` card → `Progress` bar → Footer with `Press Enter to submit` & `Skip sentence`).

## Key UI Mechanics & Motion
1. **Graduated Depth Blur (`FocusStack`):**
   - **Far previous / Far next (`±2`):** `blur(4.5px)`, `opacity: 0.35`, `user-select: none`.
   - **Near previous / Near next (`±1`):** `blur(2px)`, `opacity: 0.6`, `user-select: none`.
   - **Active (`0`):** Sharp focus, full opacity, larger headline typography, inline blank pill (`______`).
   - **Advance animation:** On correct answer or skip, shift stack upward (`translateY(-14px)`, `opacity: 0.45`, `220ms`), swap active card, then settle in (`translateY(0)`, `opacity: 1`, `280ms`).
2. **Inline Blank Pill:**
   - Default: highlighted outlined pill (`border-primary`, `text-primary`, `bg-surface-container-high`, monospace `______`).
   - Correct: fills with `bg-primary text-on-primary` showing the exact answer for ~`320ms` before advancing.
3. **Hint System:**
   - Clicking **Hint** reveals the pill (`Hint: starts with "<first_letter>"`) above the input bar and switches the companion to `gamer` mood.
4. **Companion Avatar (5 Moods):**
   - `judging` (default / on skip)
   - `zen` (on correct answer)
   - `blep` (on incorrect answer)
   - `gamer` (on hint reveal)
   - `laser` (on quiz completion)
   - Uses predefined short sarcastic reaction messages (no extra LLM call needed).
5. **Shuffled Playback (Optional Default):**
   - Cards come deterministically from the backend, and the frontend can shuffle display order on session start / retry so users recall concepts rather than card order.

## UI States & Flows
1. **Entry:** User clicks **"Auto generate flash notes"** in Feature 1's `SummaryPane`.
2. **Loading (`loading`):** Calls `POST /api/documents/{doc_id}/cards`, displays skeleton inside `FocusStack`.
3. **Empty (`empty`):** If backend returns `[]`, show a clear message and **Back to summary** button.
4. **Active (`active`):** Shows `FocusStack`, live `Time` counter, `Score`, `Progress` segments, and `AnswerInputBar`.
   - Submit (`Enter` or button) → calls `POST /api/cards/{card_id}/check` (also emits `quiz_answer` hook with `correct` and `response_time_ms` for **Feature 3: XP & Streaks**).
   - **Skip sentence** → calls `PATCH /api/cards/{card_id}/skip` and advances.
5. **Completed (`completed`):** Disables input, switches companion to `laser` mood, shows final score/time with **Retry** and **Back to summary**.
