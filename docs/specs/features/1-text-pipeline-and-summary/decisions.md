#### general notes:
every checks should be server verified, follow no trust client philosophy

#### inputs
- user -> input (pdf,raw,url)
- if raw is empty -> error
- url not proper -> invalid url (only http/https allowed)
- pdf -> 5MB max

#### de-dups
- url already used? -> re use the existing data
- pdf hash already exists? -> reuse the existing data 
- raw -> go as normal flow for summaries

#### fetchings:
- url fetching failed ? -> retry 3 times, still failed? -> show failed to fetch URL
 
#### Extraction / cleaning: (ciritical ones)
special adapter/method per input type:
- PDF : special isolated worker for parse. 
- URL: don't execute any code. strip all script/style/iframe tags.
- RAW: any code or scripts not allowed

#### db operations
- use borrowed pool connections instead as a dependency for SSE cycle.

--- 
## Idempotency

### SSE session/reconnects
- **What**: a stable ID created _before_ work starts, stored with job status (`pending/running/done/failed`) + result pointer.
- **How**: client opens `/jobs/{job_id}/stream`; server checks status - if running, replay/attach; if done, emit final immediately and close.
- **Result**: disconnects and retries attach to the same job; no second summarization.
#### Flow
1. Request arrives → generate `job_id` (e.g. UUID) → insert job row with status `pending` **before** starting fetch/clean/summarize.
2. Client opens `GET /jobs/{job_id}/stream` → server checks status:
    - `pending/running` → attach/stream live events
    - `done` → emit stored final summary and close immediately
    - `failed` → emit error event and close
3. While running, store progress state (completed pipeline steps: fetch, clean, extractive, summary + final result) so a reconnect can replay what's already done.

### Cleaned input → key: `content_hash`
- **What**: SHA-256 of the normalized cleaned text (or raw file bytes for PDFs).
- **How**: `INSERT INTO documents (content_hash, text, ...) VALUES ($1, $2) ON CONFLICT (content_hash) DO NOTHING RETURNING id` — if it exists, select the existing ID.
- **Result**: re-submitting the same content (even twice at once) creates exactly one row.

#### Flow
1. **At POST**: compute `content_hash` from the input (raw bytes for PDF/file, cleaned text or URL-resolved content for URL/RAW). Check if an active/completed job already exists for that hash.
    - **Found & done** → return existing `job_id` (client streams and gets the stored result).
    - **Found & running** → return same `job_id` (client attaches to the live stream).
    - **Not found** → create job with `(job_id, content_hash, status=pending)` and return new `job_id`.
2. **At GET stream**: you don't recompute hash — you look up the job by `job_id`