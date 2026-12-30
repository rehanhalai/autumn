# ADR-0008: Deterministic NLP for quiz and concept map

## Status

Accepted

## Context

Running the local Qwen model for every study aid would be slow and compete for the single model queue (`model_queue`). Cloze flashcards and concept graphs can be built deterministically from the extracted sentences.

## Decision

Use lightweight, zero-LLM NLP for `quiz` and `concept_map`:

- Both `apps/api/src/autumn_api/modules/quiz/service.py` and `apps/api/src/autumn_api/modules/concept_map/service.py` lazily import `yake` from the `local-ai` extra and reuse `STOPWORDS` from `apps/api/src/autumn_api/core/sentence_extractor.py`.
- **Quiz:** Extracts verbatim cloze blanks (up to `MAX_CARDS_PER_DOC = 10`), filters invalid blanks (numbers, stopwords, length `< 3`), and grades answers with fuzzy matching (`FUZZY_MATCH_THRESHOLD = 0.80`).
- **Concept map:** Extracts filtered 1-3 word keywords (`MIN_NODES = 3`, `MAX_NODES = 12`), inverts YAKE scores into `(0, 1]`, and builds co-occurrence edges (`MAX_EDGES_PER_NODE = 10`).
- Raise `YakeUnavailableError` when `yake` is missing.

## Consequences

- Quiz and concept map generation stays fast and does not block the local model queue.
- Future agents must not replace these features with LLM calls without a new ADR.
- Output quality depends on sentence extraction and YAKE heuristics rather than generative paraphrasing.
