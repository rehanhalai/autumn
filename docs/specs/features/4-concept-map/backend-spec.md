# Feature 4: Interactive Concept Map (Backend Spec)

## Goal
Build and cache a lightweight keyword concept map for a document using **YAKE** and the existing SQLite `sentences` table. Connect keywords that appear in the same sentence, attach verbatim source context from the user's own text, and serve the result from a single endpoint with zero LLM usage and zero external API calls.

## API Contract
- **`GET /api/documents/{doc_id}/concept-map`**
  - Generates the concept map lazily on the first request and caches it in SQLite; subsequent calls return cached rows immediately.
  - **404 Not Found:** If `doc_id` does not exist in `documents`.
  - **Response (`200 OK`):**
    ```json
    {
      "doc_id": 1,
      "nodes": [
        {
          "id": 1,
          "label": "neuroplasticity",
          "score": 0.94,
          "is_center": true,
          "sentence_ids": [12, 18, 25],
          "sentences": [
            { "id": 12, "sentence_index": 3, "text": "Neuroplasticity allows the brain to reorganize itself..." }
          ]
        }
      ],
      "edges": [
        { "source_id": 1, "target_id": 2, "weight": 3 }
      ]
    }
    ```
  - **Empty map (`200 OK`):** When fewer than **3** valid keywords are extracted, returns `{ "doc_id": 1, "nodes": [], "edges": [] }`.

## Backend Pipeline
1. **Validate & Check Cache:**
   - Look up `doc_id` in `documents`; return `404` if missing.
   - Check if `concept_nodes` already has rows for `doc_id`. If yes, load `concept_nodes`, `concept_edges`, and the referenced `sentences` and return immediately.
2. **Load Sentences:**
   - Query SQLite `sentences` where `doc_id = ?`, ordered by `sentence_index`.
   - **Fallback (short `<= 500` token docs):** If no sentences were saved during Feature 1, run the shared `services/sentence_extractor.py` on `documents.cleaned_text` and persist them first.
3. **Extract Keywords (Nodes):**
   - Run **YAKE** (same offline statistical extractor as Feature 2; zero extra models or RAM) on `documents.cleaned_text`.
   - Filter out stopwords-only phrases, numbers-only terms, strings shorter than 3 characters, and case-insensitive duplicates.
   - Keep the top **8 to 12** ranked keywords/short phrases (1–3 words).
   - If fewer than **3** valid nodes remain, return an empty map without persisting partial rows.
4. **Pick Center Node:**
   - Mark the single highest-scoring keyword with `is_center = 1` (all others `0`).
5. **Match Source Sentences:**
   - For each keyword, find all saved `sentences` containing it verbatim (case-insensitive).
   - Sort matching sentences by `score` descending (tie-break by `sentence_index` ascending) and attach up to the top **3** sentences (`id`, `sentence_index`, `text`) in the response.
   - Store all matching `sentence_id`s in `sentence_ids_json`.
6. **Build Edges (Same-Sentence Co-occurrence):**
   - For each pair of distinct keywords, compute `weight` = count of sentences where both keywords appear.
   - Keep only pairs with `weight >= 1`.
   - Order edges by `weight` descending and cap each node at a maximum of **10** strongest connected edges.
7. **Persist & Return:**
   - Insert rows into `concept_nodes` and `concept_edges` in a single transaction.
   - Return `{ doc_id, nodes, edges }`.

## Edge Cases Handled
- **Unknown `doc_id`:** Returns `404 Not Found` and writes nothing.
- **Repeat requests:** Served directly from `concept_nodes` and `concept_edges` (no re-running YAKE).
- **Short document (`<= 500` tokens):** Falls back to `services/sentence_extractor.py` if `sentences` is empty.
- **Very short / sparse text (`< 3` valid keywords):** Returns `200 OK` with `nodes: []` and `edges: []`.
- **Disconnected nodes (0 co-occurrences):** Node is still returned so it can be clicked for source sentences and Wikipedia search.
- **Dense text (many pairs):** Each node is capped at **10** strongest edges to keep the graph usable.
- **No external network calls:** Backend never calls Wikipedia or any remote API.

## Database Schema Changes (SQLite)
- **`concept_nodes`** *(new table)*:
  - `id` (PK, INTEGER)
  - `doc_id` (FK → `documents.id`)
  - `label` (TEXT, NOT NULL)
  - `score` (REAL, NOT NULL)
  - `is_center` (INTEGER, NOT NULL, DEFAULT `0`, `CHECK (is_center IN (0, 1))`)
  - `sentence_ids_json` (TEXT, NOT NULL — JSON array of `sentences.id`)
  - `created_at` (DATETIME, DEFAULT `CURRENT_TIMESTAMP`)
- **`concept_edges`** *(new table)*:
  - `id` (PK, INTEGER)
  - `doc_id` (FK → `documents.id`)
  - `source_id` (FK → `concept_nodes.id`)
  - `target_id` (FK → `concept_nodes.id`)
  - `weight` (INTEGER, NOT NULL, `CHECK (weight >= 1)`)
  - `created_at` (DATETIME, DEFAULT `CURRENT_TIMESTAMP`)

*(No changes to existing `documents`, `summaries`, `jobs`, `sentences`, or `cards` tables.)*

## Compute Overhead
- **Extra AI models / GPU / LLM:** None (reuses YAKE).
- **Runtime:** ~20 to 100 ms per document on CPU on first request; sub-millisecond SQLite read thereafter.
- **External API calls:** Zero.

## Testing
- Non-existent `doc_id` returns `404`.
- Generates 8 to 12 valid filtered nodes with exactly one `is_center = 1` node on normal-length documents.
- Repeated `GET /api/documents/{doc_id}/concept-map` returns cached rows without duplicating records in `concept_nodes` or `concept_edges`.
- Short document (`<= 500` tokens) with no pre-saved `sentences` triggers `sentence_extractor.py` fallback.
- Sparse text yielding `< 3` valid keywords returns `nodes: []`, `edges: []` with `200 OK`.
- Same-sentence co-occurrence computes exact edge `weight` and respects the max **10** edges per node cap.
- Attached `sentences` per node are verbatim, capped at **3**, and ordered by `score` descending.
