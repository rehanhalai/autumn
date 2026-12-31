# Feature 3: Simple Score & Persistence (Backend Spec)

## Goal
Track a simple recall score directly on the existing `cards` table in SQLite. Each card is scored **once** on its first answer: `1` if correct, `0` if wrong. Score is the count of cards answered correctly. No new tables, no streaks, no XP formulas.

## API Contract
- **`POST /api/cards/{card_id}/check`** *(extends Feature 2's endpoint)*
  - Accepts `{ "user_answer": "..." }`. (Optional `response_time_ms` from Feature 2 may still be sent and is ignored.)
  - Grades the answer using Feature 2's existing case-insensitive normalization + fuzzy match.
  - Saves the result on `cards.answered_correct` **only if it is currently `NULL`**.
  - **404 Not Found:** If `card_id` does not exist in `cards`.
  - **Response (`200 OK`):**
    ```json
    {
      "correct": true,
      "expected_answer": "retrieval practice",
      "match_score": 0.92,
      "already_scored": false,
      "score": 7,
      "total_answered": 10
    }
    ```
- **`GET /api/score`**
  - Returns the user's total score (correct cards) and total answered cards from `cards`.
  - Returns all zeros when no cards have been answered yet.
  - **Response (`200 OK`):**
    ```json
    {
      "score": 7,
      "total_answered": 10
    }
    ```

## Backend Flow
1. **Validate Card:** Look up `card_id` in `cards`; return `404` if missing.
2. **Grade Answer:** Run Feature 2's existing answer-check logic (`correct`, `expected_answer`, `match_score`).
3. **Save Once Per Card:**
   ```sql
   UPDATE cards
   SET answered_correct = ?, updated_at = CURRENT_TIMESTAMP
   WHERE id = ? AND answered_correct IS NULL
   ```
   - If updated (`rowcount == 1`): `already_scored = false`.
   - If not updated (`rowcount == 0`): `already_scored = true`.
4. **Compute Totals:**
   - `score`: `COUNT(*)` where `answered_correct = 1`.
   - `total_answered`: `COUNT(*)` where `answered_correct IS NOT NULL`.
5. **Return Response:** Return Feature 2's check fields plus `already_scored`, `score`, and `total_answered`.

## Edge Cases Handled
- **Re-answering the same card:** Grading still returns normally, but `answered_correct` is not overwritten (`already_scored = true`) and score stays unchanged.
- **Wrong first, right later:** The first attempt is the one that counts; `answered_correct` stays `0`.
- **No cards answered yet:** `GET /api/score` returns `{ "score": 0, "total_answered": 0 }`.
- **Skipped cards:** `PATCH /api/cards/{card_id}/skip` uses `status = 'skipped'`, leaves `answered_correct` as `NULL`, and does not affect score.
- **Unknown `card_id`:** Returns `404 Not Found` and writes nothing.
- **Backwards compatibility:** Feature 2's optional `response_time_ms` field is accepted if sent and ignored.

## Database Schema Changes (SQLite)
- **`cards`** *(one new column on the existing Feature 2 table)*:
  - `answered_correct` (`INTEGER`, nullable, `DEFAULT NULL`, `CHECK (answered_correct IN (0, 1))`)
    - `NULL` = not answered yet
    - `1` = first answer was correct (counts toward score)
    - `0` = first answer was wrong (does not count toward score)

*(No new tables are needed. Feature 2's existing `status` column already covers `active` and `skipped`. No changes to `documents`, `summaries`, `jobs`, or `sentences`.)*

## Testing
- First correct answer sets `answered_correct = 1` and increments `score` and `total_answered` (`already_scored = false`).
- First wrong answer sets `answered_correct = 0`, increments `total_answered`, and leaves `score` unchanged (`already_scored = false`).
- Re-answering the same card (wrong → right or right → wrong) leaves `answered_correct` and totals unchanged (`already_scored = true`).
- `GET /api/score` returns `0` / `0` when no cards are answered and exact totals after multiple cards.
- Skipping a card leaves `answered_correct` as `NULL` and does not affect score.
- Checking a non-existent `card_id` returns `404`.
