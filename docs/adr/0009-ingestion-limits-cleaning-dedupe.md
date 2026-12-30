# ADR-0009: Input limits, cleaning, and dedupe

## Status

Accepted

## Context

Autumn accepts PDFs, URLs, and raw text for local processing. Without strict bounds and normalization, large or noisy inputs waste RAM, slow local inference, and create duplicate documents.

## Decision

Enforce input limits, cleaning, and deduplication in `apps/api/src/autumn_api/modules/processing/`:

- **Supported sources:** `pdf`, `url`, and `raw`.
- **Limits:** `max_pdf_bytes` defaults to `5 MB` and `max_input_tokens` defaults to `25_000` (`apps/api/src/autumn_api/core/config.py`).
- **URL validation:** `validate_url()` allows only `http` and `https` URLs with a non-empty host.
- **Extraction & cleaning:** Extract PDFs with `PyMuPDF` (`fitz`) and URLs with `trafilatura`, then strip unsafe/boilerplate HTML, watermarks, page numbers, and citation noise in `ingestion.py`.
- **Deduplication:** Hash source type plus payload with SHA-256 (`_compute_content_hash()` in `router.py`).

## Consequences

- Predictable memory use and cleaner input text for summaries, quizzes, concept maps, and Q&A.
- Re-submitting the same content can be detected consistently.
- Larger documents or PDFs beyond these defaults require changing `Settings` (or updating this ADR).
