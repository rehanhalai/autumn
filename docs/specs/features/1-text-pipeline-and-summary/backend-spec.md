# Feature 1: Text Pipeline & Summary

## Goal
Ingest text from PDF, URL, or raw input, clean it, deduplicate via `content_hash`, and generate an extractive + abstractive Markdown summary via TF-IDF/Centroid/TextRank/DPP + `Qwen3-0.6B-Instruct` with live app-wide SSE progress updates.

## API Contract
- **`POST /api/summary`:** Accepts `PDF`, `URL`, or `RAW` text input.
  - Computes a SHA-256 `content_hash` from the source type and input (`pdf` raw bytes, `url` trimmed URL, or `raw` trimmed text).
  - **Found & completed:** Returns `200 OK` JSON `{ doc_id, job_id, status: "completed" }`.
  - **Found & queued/running:** Returns `202 Accepted` JSON `{ doc_id, job_id, status }` without starting a duplicate job.
  - **Not found (or previous job failed):** Creates/reuses the document, creates a new job, starts a detached background `asyncio.Task`, and returns `202 Accepted` JSON `{ doc_id, job_id, status }`.
- **Concurrency:** Jobs queue and run in background tasks (no `503 Busy` rejection).
- **Input Limit:** Maximum **25,000 tokens** (checked after cleaning). Return `413 Payload Too Large` if exceeded.
- **`GET /api/jobs/events`:** Single app-wide Server-Sent Events (SSE) stream broadcasting all job updates (`queued`, `running` with progress messages, `completed` with title, `failed` with error message).

## Backend Pipeline
1. **Extraction & Fetching:**
   - **URL:** Download HTML and extract main content with `trafilatura` (or Wikipedia/MediaWiki API with `explaintext=1`), keeping headings (`#`, `##`).
   - **PDF:** Extract text page by page with `PyMuPDF` (`fitz`) while preserving reading order and structure (titles, lists, tables, numbers).
   - **RAW:** Passed directly to cleaning.
2. **Cleaning (Phases 1 & 2):**
   - **Phase 1 (Format-specific):**
     - **URL (HTML):** Drop navbars, cookie banners, sidebars, ads, footers, and `<script>` / `<style>` tags; keep headings.
     - **PDF:** Remove repeating headers/footers and page numbers; fix broken hyphenation across line breaks; rejoin wrapped lines.
     - **RAW:** Light normalization only (strip zero-width/control characters, fix UTF-8 encoding, preserve bullets and numbers).
   - **Phase 2 (General):**
     - Strip trailing boilerplate sections (`References`, `See also`, `Further reading`, `External links`, `Footnotes`).
     - Normalize whitespace (collapse multiple spaces, trim lines, max 2 blank lines `\n\n`).
     - Keep real structure (headings, numbers, dates, definitions, bullet lists, and formula/stat symbols like `%`, `$`, `=`).
     - Remove citation clutter (`[1]`, `[citation needed]`, `(p. 12)`, and `[text](url)` -> `text`).
     - Safety cleanup (strip scripts, HTML leftovers, and invisible Unicode characters).
3. **Token Check (`count > 500?`):**
   - Count total tokens of the cleaned input (reject if `> 25,000`).
   - If `<= 500` tokens: skip extractive selection and pass cleaned text directly to `Qwen3-0.6B-Instruct`.
   - If `> 500` tokens: run Phase 3 sentence-level prep and extractive selection.
4. **Extractive Selection (when `> 500` tokens):**
   - **Phase 3 (Sentence-level prep):**
     - Safe sentence splitting (protect single-letter initials and abbreviations).
     - Length filter (drop fragments `< 55` chars and run-on lines `> 240` chars).
     - Dangling reference filter and near-duplicate deduplication (`> 55%` word overlap).
   - **Scoring & Selection:**
     - Compute TF-IDF vectors (stopwords removed for scoring).
     - Score sentence relevance using **Centroid** + **TextRank**, and select a diverse subset with **DPP**.
     - Sort selected sentences back into their original reading order.
5. **Abstractive Summarization (`Qwen3-0.6B-Instruct`) & Storage:**
   - Pass the cleaned text (if `<= 500` tokens) or ordered extractive sentences (if `> 500` tokens) to `Qwen3-0.6B-Instruct` to produce a Markdown-formatted summary without hallucinating.
   - Runs in a detached background task so client disconnects do not cancel active jobs.
   - Automatically selects ONNX execution provider: `CUDAExecutionProvider` -> `ROCmExecutionProvider` -> `CoreMLExecutionProvider` -> `CPUExecutionProvider`.
   - Store documents, selected key sentences, summaries, and job status in SQLite.

## Setup
- Run `pnpm setup` (`scripts/setup.sh`) to install Node/Python dependencies, detect GPU vs CPU (`local-ai-gpu` or `local-ai`), and download missing models.

## Shared Module
- Extract `split sentences -> TF-IDF -> Centroid + TextRank + DPP` into a shared module so both **Feature 1 (Summary)** and **Feature 2 (Quiz/Cloze Cards)** reuse it.

## Database Schema (SQLite)
- **`documents`**: `id` (PK), `content_hash` (UNIQUE, nullable), `source_type` (`pdf` | `url` | `raw`), `source_ref` (nullable), `cleaned_text`, `token_count`, `created_at`, `updated_at`
- **`sentences`**: `id` (PK), `doc_id` (FK), `sentence_index`, `text`, `score`, `is_selected`, `created_at`
- **`summaries`**: `id` (PK), `doc_id` (FK), `content`, `created_at`, `updated_at`
- **`jobs`**: `id` (PK), `doc_id` (FK), `status` (`queued` | `running` | `completed` | `failed`), `error_msg` (nullable), `finished_at`, `created_at`, `updated_at`
