# Implementation Plan: Feature 1 (Text Pipeline & Summary)

Branch: `feat/1-text-pipeline-and-summary`

## Locked-In Defaults

| Area | Choice |
|---|---|
| Backend API | FastAPI `POST /api/process` returning `processed_doc` |
| Frontend UI | React + Vite split-pane view with clickable `[S4]` badges |
| Embeddings & Linking | ONNX `all-MiniLM-L6-v2` (`onnxruntime` + `tokenizers`, local CPU) |
| Sentence Scoring | Centroid + TextRank (50/50 average) + MMR (`lambda = 0.7`), up to ~1,000 tokens |
| Summary Model | ONNX `distilbart-cnn-6-6` (local CPU, ~450-token chunked map-reduce for long texts) |
| Source Linking | Top 1-2 original sentences per summary sentence with cosine similarity >= 0.35 |

---

## Step 1: Project Structure

New files and folders follow the feature-module layout in `AGENTS.md`:

```text
autumn/
├── spec/1-text-pipeline-and-summary/
│   ├── spec.md
│   ├── decisions.md
│   └── plan.md
├── apps/api/
│   ├── src/autumn_api/modules/processing/
│   │   ├── __init__.py          # Exports router
│   │   ├── schemas.py           # ProcessRequest, SentenceItem, SummaryItem, ProcessedDoc
│   │   ├── segmentation.py      # Clean whitespace & split into indexed sentences (S0, S1, ...)
│   │   ├── scoring.py           # Pure-Python Centroid, TextRank, 50/50 blend, MMR (lambda=0.7)
│   │   ├── linking.py           # Cosine similarity matching (top 1-2, threshold >= 0.35)
│   │   ├── providers.py         # Protocols + lazy CPU loaders (all-MiniLM-L6-v2, flan-t5-base)
│   │   ├── service.py           # Pipeline orchestrator (segment -> score/MMR -> summarize -> link)
│   │   └── router.py            # POST /api/process route + FastAPI dependency injection
│   └── tests/modules/processing/
│       ├── __init__.py
│       ├── test_segmentation.py
│       ├── test_scoring.py
│       ├── test_linking.py
│       └── test_router.py
└── apps/web/
    ├── src/shared/ui/           # Add shadcn primitives: badge, textarea, card (as needed)
    ├── src/modules/processing/
    │   ├── index.ts             # Public barrel exports
    │   ├── types.ts             # TypeScript types matching ProcessedDoc
    │   ├── api/
    │   │   └── process-text.ts  # POST /api/process client + useMutation hook
    │   └── components/
    │       ├── TextInputPanel.tsx
    │       ├── SummaryPane.tsx
    │       ├── SourcePane.tsx
    │       ├── SplitWorkspace.tsx
    │       └── SplitWorkspace.test.tsx
    └── e2e/
        └── process.spec.ts      # Playwright flow for split-pane + source badge click
```

---

## Step 2: Dependencies & Environment

### Backend (`apps/api/pyproject.toml`)
- Keep base dependencies lightweight per `AGENTS.md` (no changes needed to base `dependencies`).
- Confirm `local-ai` optional group already includes `sentence-transformers>=3.3.0`, `torch>=2.5.0`, `transformers>=4.46.0`.
- Keep `segmentation.py`, `scoring.py`, and `linking.py` dependency-free (standard library `math` and `re`) so CI tests run without installing `local-ai`.
- Guard `sentence_transformers` and `transformers` imports inside `providers.py` so `autumn_api.main` imports cleanly and raises a clear `503 Service Unavailable` if `local-ai` is not installed locally.
- Local setup command to run ML models: `uv --directory apps/api sync --extra local-ai`.

### Frontend (`apps/web`)
- No new npm packages required (`@tanstack/react-query`, `@remixicon/react`, `tailwindcss`, `shadcn` are already installed).
- Add required `shadcn` UI primitives into `apps/web/src/shared/ui/` (e.g., `badge`, `textarea`, `card`).

---

## Step 3: Backend Implementation (`apps/api`)

1. **Schemas (`schemas.py`):**
   - `ProcessRequest`: `text: str` validated to reject empty or whitespace-only input (422).
   - `SentenceItem`: `id: int`, `text: str`, `score: float`.
   - `SummaryItem`: `text: str`, `source_ids: list[int]`.
   - `ProcessedDoc`: `sentences: list[SentenceItem]`, `summary: list[SummaryItem]`.
2. **Segmentation (`segmentation.py`):**
   - Normalize whitespace and line breaks.
   - Split text into clean sentences while avoiding false splits on decimals and common abbreviations (`Dr.`, `Mr.`, `e.g.`, `i.e.`).
   - Return indexed items starting at `0`.
3. **Providers (`providers.py`):**
   - Define `Embedder` protocol (`embed(texts: list[str]) -> list[list[float]]`) and `Summarizer` protocol (`count_tokens(text: str) -> int`, `summarize(text: str) -> str`).
   - Implement `LocalEmbedder` (`all-MiniLM-L6-v2`, CPU, `normalize_embeddings=True`) and `LocalSummarizer` (`google/flan-t5-base`, CPU, prompt `"Summarize the following text concisely:\n\n..."`, `max_length=512`, beam search) using `@lru_cache` singletons.
4. **Scoring & MMR (`scoring.py`):**
   - Compute Centroid cosine similarity against the mean document vector; min-max normalize to `[0, 1]`.
   - Build non-negative pairwise similarity matrix (zero diagonal), row-normalize, and run damped TextRank (`damping = 0.85`) to convergence; min-max normalize to `[0, 1]`.
   - Combine scores as `0.5 * centroid + 0.5 * textrank`.
   - Run MMR (`lambda = 0.7`) to pick diverse high-scoring sentences while keeping total token count within `~512` tokens (counting with the `flan-t5-base` tokenizer), then re-sort selected IDs in original document order.
5. **Source Linking (`linking.py`):**
   - Embed generated summary sentences with `all-MiniLM-L6-v2`.
   - Compute cosine similarity against all original sentence embeddings.
   - Select top 1-2 original sentence IDs per summary sentence where similarity `>= 0.35` (sorted by descending score).
6. **Service & Router (`service.py`, `router.py`, `main.py`):**
   - Orchestrate the 4 pipeline stages inside `service.py`.
   - Expose `POST /api/process` in `router.py`, executing the CPU pipeline via `run_in_threadpool` so the async event loop stays non-blocking.
   - Register `processing_router` under `prefix="/api"` in `apps/api/src/autumn_api/main.py`.

---

## Step 4: Frontend Implementation (`apps/web`)

1. **Types & API Client (`types.ts`, `api/process-text.ts`):**
   - Mirror `ProcessRequest` and `ProcessedDoc` types.
   - Implement `processText(text)` posting to `/api/process` and throwing structured errors on non-2xx responses.
   - Wrap `App` with `QueryClientProvider` so `useMutation` handles loading, error, and result state cleanly.
2. **Input Panel (`TextInputPanel.tsx`):**
   - Paste/edit textarea, character and word count, submit button (`Summarize`), disabled/loading indicator while processing, and inline error message.
3. **Summary Pane (`SummaryPane.tsx`):**
   - Render each `SummaryItem` as a readable block/bullet with clickable `[S4]` badges for every ID in `source_ids`.
   - Indicate when a badge is currently selected.
4. **Source Pane (`SourcePane.tsx`):**
   - Render all `sentences` with `S0`, `S1`, ... labels and `data-sentence-id` refs.
   - When `activeSentenceId` changes, smoothly scroll that sentence into view (`scrollIntoView({ behavior: "smooth", block: "center" })`) and apply a visible highlight style.
5. **Workspace & App Shell (`SplitWorkspace.tsx`, `App.tsx`):**
   - Two-column responsive layout (`grid-cols-1 lg:grid-cols-2`) with summary on the left and original text on the right.
   - Preserve the existing `"Autumn"` heading and compact API health badge so `apps/web/e2e/smoke.spec.ts` remains green.

---

## Step 5: Verification Plan

1. **Backend Unit & API Tests (`pytest`):**
   - `test_segmentation.py`: whitespace cleanup, abbreviation handling, single-sentence input.
   - `test_scoring.py`: 50/50 Centroid + TextRank blend, normalization edge cases, MMR `lambda = 0.7` diversity, 512-token cap, original order restoration.
   - `test_linking.py`: top 1-2 selection, `>= 0.35` threshold filtering, empty list when no match qualifies.
   - `test_router.py`: `POST /api/process` with `dependency_overrides` fake models verifying 200 payload shape, 422 on blank input, and 503 when `local-ai` is unavailable.
2. **Frontend Unit Tests (`vitest`):**
   - `SplitWorkspace.test.tsx`: mocked `/api/process` request, verifies summary text and `[S#]` badges render, clicking `[S4]` highlights sentence `S4` and triggers `scrollIntoView`, and verifies loading/error states.
3. **End-to-End Tests (`playwright`):**
   - `e2e/process.spec.ts`: paste article, submit, confirm split panes render, click `[S#]` badge, confirm corresponding source sentence receives active highlight (using mocked `/api/process` route in CI so tests run fast without downloading model weights).
4. **Repo Quality Gates:**
   - Run `pnpm check` (`lint`, `format:check`, `typecheck`, `test`), `pnpm build`, and `pnpm e2e`.
   - Run a local manual check with `uv --directory apps/api sync --extra local-ai` against real `all-MiniLM-L6-v2` and `flan-t5-base` weights.
