# Feature 2: Cloze Cards & Recall Quiz (Backend Spec)

## Goal
Generate verbatim fill-in-the-blank (cloze) flashcards from a document's top selected sentences using **YAKE**, store them in SQLite, and serve them for active recall quizzing with zero hallucination and 1-click source traceability.

## API Contract
- **`POST /api/documents/{doc_id}/cards`**
  - Generates cloze cards for the given document.
  - **Idempotent / Cached:** If cards already exist for `doc_id`, return the existing cards immediately without re-running extraction.
  - **404 Not Found:** If `doc_id` does not exist in `documents`.
  - **Response (`200 OK`):** List of cards (`id`, `doc_id`, `prompt`, `answer`, `source_sentence_id`, `source_text`, `status`).
- **`GET /api/documents/{doc_id}/cards`**
  - Returns saved active cards (and source sentence text) for `doc_id`.
- **`POST /api/cards/{card_id}/check`**
  - Accepts `{ "user_answer": "...", "response_time_ms": 1200 }`.
  - Checks answer using case-insensitive normalization + fuzzy match (e.g., typo tolerance).
  - Returns `{ "correct": true | false, "expected_answer": "...", "match_score": 0.92 }`.
  - Clean extension point for **Feature 3 (XP & Streaks)** to log `attempts` and award XP.
- **`PATCH /api/cards/{card_id}/skip`**
  - Marks a card's `status` as `skipped` so awkward auto-generated cards do not disrupt future quiz sessions.

## Shared Module
- Extract `split sentences → TF-IDF → Centroid + TextRank + DPP` from Feature 1 into a shared module (e.g., `services/sentence_extractor.py`).
- Both **Feature 1 (Summary)** and **Feature 2 (Quiz/Cloze Cards)** import and reuse this module.

## Backend Pipeline
1. **Load Saved Key Sentences:**
   - Query SQLite `sentences` where `doc_id = ?` and `is_selected = 1`, ordered by `sentence_index`.
   - **Fallback (short `<= 500` token docs):** If no selected sentences were saved during Feature 1, run the shared extractor on `documents.cleaned_text` and persist them first.
2. **Extract Key Term (YAKE):**
   - Run **YAKE** (pure statistical, offline, zero extra model/RAM) on each selected sentence.
   - Pick the top-ranked keyword or short phrase (1–3 words).
3. **Filter Bad Blanks:**
   - Skip candidates that are:
     - stopwords only
     - numbers only
     - shorter than 3 characters
     - not present verbatim (case-insensitive) in the sentence
   - If the top candidate fails, try the next YAKE candidate; if none pass, skip that sentence.
4. **Build Verbatim Cloze Card & Deduplicate:**
   - Replace the exact first match of the chosen term with `_____`.
   - Attach `source_sentence_id` pointing to `sentences.id`.
   - Skip duplicate answers (case-insensitive) within the same document.
5. **Save & Return:**
   - Insert cards into SQLite `cards` with `status = 'active'`.
   - Return the generated cards to the frontend.

## Edge Cases Handled
- **Repeat click on Generate Quiz:** Returns cached rows from `cards` (no duplicate cards created).
- **Short document (`<= 500` tokens):** Falls back to running the shared sentence extractor.
- **No valid cards generated:** Returns `200 OK` with an empty list `[]` and a clear message (never crashes).
- **Answer checking:** Trims whitespace, ignores case, and allows minor typos via fuzzy ratio.

## Database Schema Changes (SQLite)
- **`sentences`** *(new table populated at the end of Feature 1)*:
  - `id` (PK)
  - `doc_id` (FK → `documents.id`)
  - `sentence_index` (INTEGER)
  - `text` (TEXT)
  - `score` (REAL)
  - `is_selected` (BOOLEAN / INTEGER)
  - `created_at` (DATETIME)
- **`cards`** *(new table for Feature 2)*:
  - `id` (PK)
  - `doc_id` (FK → `documents.id`)
  - `source_sentence_id` (FK → `sentences.id`)
  - `prompt` (TEXT — verbatim sentence with `_____`)
  - `answer` (TEXT — verbatim extracted term)
  - `status` (TEXT — `active` | `skipped`, default `active`)
  - `created_at` (DATETIME)
  - `updated_at` (DATETIME)

*(No existing columns on `documents`, `summaries`, or `jobs` need to be changed.)*

## Testing
- Dedicated test suite covering:
  - Shared extractor reuse
  - Feature 1 saving `sentences`
  - YAKE extraction + bad-blank filtering
  - Cloze card creation + verbatim match + deduplication
  - Idempotency (`POST /api/documents/{doc_id}/cards` called twice returns same cards)
  - Answer check fuzzy matching + skip endpoint
