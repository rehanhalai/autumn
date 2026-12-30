# ADR-0005: Single in-process FIFO model queue

## Status

Accepted

## Context

Local ONNX inference for summarization and Q&A is CPU and RAM heavy. Running multiple generations in parallel on one machine causes memory spikes, slow responses, or crashes.

## Decision

Serialize all heavy model inference through a single shared in-process queue (`model_queue` in `apps/api/src/autumn_api/core/model_queue.py`):

- Wrap one `asyncio.Lock` shared between summary jobs and Q&A jobs.
- Process waiting Q&A entries in FIFO order.
- Cap pending Q&A requests (`max_pending=5`) and raise `QueueFullError` when full.
- Deduplicate identical trimmed in-flight Q&A questions for the same document.
- Broadcast 1-indexed queue position updates as entries move.
- Support cancellation and cleanup when a document is deleted (`remove_for_doc`).
- On startup, mark any leftover `queued` or `running` Q&A rows as `failed` (`recover_stuck_qa_messages`).

## Consequences

- Predictable memory and CPU usage under concurrent requests.
- Clear backpressure and no duplicate work for accidental double submits.
- Because state is in-process, this design assumes a single FastAPI worker process.
