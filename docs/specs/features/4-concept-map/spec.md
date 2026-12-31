# Feature 4: Interactive Concept Map

## Goal
Show a simple, clickable keyword map built from a document's own text so users can see how key ideas connect and jump straight to the exact source sentences (plus an optional Wikipedia search link). Zero extra AI models, zero LLM calls, and zero external API calls.

## Database (SQLite — `autumn.db`)
- Reuses existing tables from Features 1 and 2: `documents`, `sentences` (no changes to existing tables).
- Adds two small cache tables:
  - `concept_nodes`: `id`, `doc_id`, `label`, `score`, `is_center`, `sentence_ids_json`, `created_at`
  - `concept_edges`: `id`, `doc_id`, `source_id`, `target_id`, `weight`, `created_at`

## How It Works
1. **Generate once & cache (`GET /api/documents/{doc_id}/concept-map`):**
   - If the map already exists in SQLite for `doc_id`, return it immediately.
   - Otherwise, load saved `sentences` (falling back to the shared `sentence_extractor.py` on short docs), run **YAKE** on `cleaned_text` to pick the top **8 to 12** keywords, mark the highest-scoring keyword as the center node, and connect keywords that appear in the same sentence (up to **10** strongest edges per node).
   - Save the result to SQLite and return `{ nodes, edges }` with top matching source sentences attached.
2. **Minimum map threshold:**
   - If fewer than **3** valid nodes are found, return an empty map (`nodes: []`, `edges: []`) instead of a sparse graph.
3. **Click-to-explore (no external API calls):**
   - Clicking a node opens a right-side detail panel showing the keyword, connected concepts, up to **3** verbatim source sentences from SQLite, and a plain **Read more on Wikipedia** link (`https://en.wikipedia.org/wiki/Special:Search?search=<keyword>`).
