# Feature 1: Text Pipeline & Summary

## Goal
Ingest text from PDF, URL, or raw input, clean it, deduplicate via `content_hash`, and generate an extractive + abstractive Markdown summary using TF-IDF/Centroid/TextRank/DPP and `Qwen3-0.6B-Instruct` with live app-wide SSE progress updates.

## API Contract
- **`POST /api/summary`:** Accepts `PDF`, `URL`, or `RAW` text input.
  - Computes a SHA-256 `content_hash` from the source type and input (`pdf` raw bytes, `url` trimmed URL, or `raw` trimmed text).
  - **Found & completed:** Returns `200 OK` JSON `{ doc_id, job_id, status: "completed" }`.
  - **Found & queued/running:** Returns `202 Accepted` JSON `{ doc_id, job_id, status }` without starting a duplicate job.
  - **Not found (or previous job failed):** Creates/reuses the document, creates a new job, starts a detached background task, and returns `202 Accepted` JSON `{ doc_id, job_id, status }`.
- **Input Limit:** Maximum **25,000 tokens** (checked after cleaning). Returns `413 Payload Too Large` if exceeded.
- **`GET /api/jobs/events`:** Single app-wide Server-Sent Events (SSE) stream broadcasting all job updates (`queued`, `running` with progress, `completed` with title, `failed` with error message).

## Backend Pipeline
1. **Extraction & Fetching:**
   - **URL:** Fetch HTML and extract main content with `trafilatura` (or Wikipedia/MediaWiki API), keeping headings (`#`, `##`).
   - **PDF:** Extract text page by page with `PyMuPDF` (`fitz`).
   - **RAW:** Passed directly to cleaning.
2. **Cleaning:** Format-specific and general cleanup (drop boilerplate sections, navigation/scripts, normalize whitespace, preserve structure).
3. **Token Check (`count > 500?`):**
   - Reject if `> 25,000` tokens.
   - If `<= 500` tokens: skip extractive selection and pass cleaned text directly to `Qwen3-0.6B-Instruct`.
   - If `> 500` tokens: split sentences, compute TF-IDF vectors, score with Centroid + TextRank, select diverse subset with DPP, and restore reading order.
4. **Abstractive Summarization (`Qwen3-0.6B-Instruct`) & Storage:**
   - Runs in a detached `asyncio.Task` so client disconnects do not cancel active jobs.
   - Produces a Markdown-formatted summary and stores `documents`, `sentences`, `summaries`, and `jobs` in SQLite.
   - Automatically selects ONNX execution provider: `CUDAExecutionProvider` -> `ROCmExecutionProvider` -> `CoreMLExecutionProvider` -> `CPUExecutionProvider`.

## Database Schema (SQLite)
- **`documents`**: `id` (PK), `content_hash` (UNIQUE, nullable), `source_type` (`pdf` | `url` | `raw`), `source_ref` (nullable), `cleaned_text`, `token_count`, `created_at`, `updated_at`
- **`sentences`**: `id` (PK), `doc_id` (FK), `sentence_index`, `text`, `score`, `is_selected`, `created_at`
- **`summaries`**: `id` (PK), `doc_id` (FK), `content`, `created_at`, `updated_at`
- **`jobs`**: `id` (PK), `doc_id` (FK), `status` (`queued` | `running` | `completed` | `failed`), `error_msg` (nullable), `finished_at`, `created_at`, `updated_at`

## Frontend (`apps/web/src/modules/summary/`)
- `api/summaryStream.ts` — `submitSummary()` JSON `POST` to `/api/summary`.
- `hooks/useSummaryPipeline.ts` — Manages pipeline state, ignores stale document responses, and subscribes to `EventSource("/api/jobs/events")` while processing.
- `components/` — Split-pane workspace (Markdown resource preview + Markdown summary, no token count, skeleton loading for sidebar titles and resources, stacked progress indicator, mobile scroll layout).

## Setup
- Run `pnpm setup` (`scripts/setup.sh`) to install Node/Python dependencies, detect GPU vs CPU (`local-ai-gpu` or `local-ai`), and download missing models.
