# Feature 2: Cloze Cards & Recall Quiz

## Goal
Automatically turn the most important sentences into verbatim fill-in-the-blank (cloze) flashcards so the user actively tests recall instead of passively rereading.

## Data Shape (SQLite `cards` table linked to `documents.id`)
```json
{
  "cloze_cards": [
    {
      "id": "card_0",
      "doc_id": 1,
      "prompt": "_____ is the brain's ability to reorganize itself by forming new neural connections.",
      "answer": "Neuroplasticity",
      "source_sentence_id": 4
    }
  ]
}
```

## Backend Pipeline & Why Each Step Exists
1. **Load Saved Key Sentences (from Feature 1):**
   - *What:* Read the top 5–10 already-computed sentences saved in SQLite `sentences` (fallback: call the shared `split → TF-IDF → Centroid + TextRank + DPP` module if missing, e.g. short `<= 500` token docs).
   - *Why:* Avoids duplicating logic and skips recomputing sentence scores.
2. **Extract Key Term (YAKE default):**
   - *What:* Use **YAKE** (pure statistical, offline, zero extra model/RAM) to pick 1 important word or short phrase (1–3 words) per sentence. Skip stopwords, numbers-only terms, terms `< 3` chars, or terms not found verbatim in the sentence.
   - *Why:* Instant on CPU, zero extra memory, and blanks the core concept instead of filler words.
3. **Build Verbatim Cloze Card & Deduplicate:**
   - *What:* Replace the exact first match of the key term with `_____`, attach `source_sentence_id`, skip duplicate answers, and save to SQLite `cards`.
   - *Why:* Cards are verbatim from the source (zero hallucination), varied, and 1-click traceable.

## Testing
- Add a dedicated test suite covering the full Feature 2 flow (shared extractor reuse, keyword blanking, SQLite `cards` persistence, dedup/cache on re-click, and answer checking).

## Frontend (React Quiz UI)
- Displays one card at a time; user types the answer (or reveals it) and marks **Got it** / **Missed it** (with fuzzy-match auto-check).
- Includes a **"Skip / Bad Card"** button so awkward auto-generated cards don't disrupt the session.
- Emits a `quiz_answer` event consumed by **Feature 3 (XP & Streaks)**.
