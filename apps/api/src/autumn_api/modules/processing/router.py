"""Routes for POST /api/summary SSE pipeline and document history."""

import asyncio
import json
from collections.abc import AsyncGenerator
from datetime import UTC, datetime
from typing import Annotated, Any, cast

import sqlite_vec
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.datastructures import UploadFile

from autumn_api.core.config import get_settings
from autumn_api.core.database import get_db
from autumn_api.modules.processing.ingestion import (
    SourceType,
    clean_text,
    extract_from_pdf,
    extract_from_url,
)
from autumn_api.modules.processing.models import Document, DocumentChunk, Job, Summary
from autumn_api.modules.processing.pipeline import (
    embed_chunk_mean_pooled,
    summarize_hierarchically,
)
from autumn_api.modules.processing.providers import (
    Embedder,
    LocalAIUnavailableError,
    Summarizer,
    get_local_embedder,
    get_local_summarizer,
)
from autumn_api.modules.processing.schemas import DocumentDetail, DocumentSummary

router = APIRouter(tags=["processing"])

model_lock = asyncio.Lock()


def _format_sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


def get_embedder() -> Embedder:
    """Dependency provider for the sentence embedder."""
    try:
        return get_local_embedder()
    except LocalAIUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


def get_summarizer() -> Summarizer:
    """Dependency provider for the abstractive summarizer."""
    try:
        return get_local_summarizer()
    except LocalAIUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


async def _parse_summary_input(
    request: Request,
) -> tuple[SourceType, str | None, bytes | None, str | None, str | None]:
    """Extract (source_type, source_ref, pdf_bytes, url, raw_text) from JSON or multipart."""
    content_type = request.headers.get("content-type", "").lower()

    if "multipart/form-data" in content_type:
        form = await request.form()
        upload = form.get("file")
        url_val = str(form.get("url") or "").strip() or None
        text_val = str(form.get("text") or "").strip() or None
        explicit_type = str(form.get("source_type") or "").strip().lower()

        if isinstance(upload, UploadFile):
            pdf_bytes = await upload.read()
            filename = upload.filename or "upload.pdf"
            return "pdf", filename, pdf_bytes, None, None
        if url_val:
            return "url", url_val, None, url_val, None
        if text_val:
            return "raw", None, None, None, text_val
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide a PDF file, url, or non-empty text.",
        )

    try:
        body = await request.json()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Invalid request body.",
        ) from exc

    if not isinstance(body, dict):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="JSON body must be an object.",
        )

    url_val = str(body.get("url") or "").strip() or None
    text_val = str(body.get("text") or "").strip() or None
    explicit_type = str(body.get("source_type") or "").strip().lower()

    if explicit_type == "url" or (url_val and not text_val):
        if not url_val:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="url must not be empty.",
            )
        return "url", url_val, None, url_val, None

    if text_val:
        return "raw", None, None, None, text_val

    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        detail="Provide a PDF file, url, or non-empty text.",
    )


@router.post("/summary")
async def summarize_document(
    request: Request,
    embedder: Annotated[Embedder, Depends(get_embedder)],
    summarizer: Annotated[Summarizer, Depends(get_summarizer)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> StreamingResponse:
    """Ingest PDF/URL/RAW text, summarize hierarchically, index chunks, and stream SSE."""
    if model_lock.locked():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Busy: model is currently processing another request.",
        )

    await model_lock.acquire()
    lock_handed_to_stream = False

    try:
        source_type, source_ref, pdf_bytes, url, raw_text = await _parse_summary_input(request)
        settings = get_settings()
        initial_events: list[tuple[str, dict[str, Any]]] = []

        if source_type == "pdf":
            initial_events.append(("fetch_started", {"source_type": "pdf", "ref": source_ref}))
            try:
                extracted = await run_in_threadpool(extract_from_pdf, pdf_bytes or b"")
            except ValueError as exc:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
                ) from exc
            initial_events.append(("fetch_done", {"source_type": "pdf", "ref": source_ref}))
        elif source_type == "url":
            initial_events.append(("fetch_started", {"source_type": "url", "ref": source_ref}))
            try:
                extracted = await extract_from_url(url or "")
            except Exception as exc:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail=f"Failed to fetch URL: {exc}",
                ) from exc
            initial_events.append(("fetch_done", {"source_type": "url", "ref": source_ref}))
        else:
            extracted = raw_text or ""

        cleaned = clean_text(extracted, source_type=source_type)
        if not cleaned:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="No usable text remained after cleaning.",
            )

        token_count = await run_in_threadpool(summarizer.count_tokens, cleaned)
        initial_events.append(("cleaning data", {"token_count": token_count}))

        if token_count > settings.max_input_tokens:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=(
                    f"Input exceeds maximum of {settings.max_input_tokens} tokens "
                    f"(got {token_count})."
                ),
            )

        doc = Document(
            source_type=source_type,
            source_ref=source_ref,
            cleaned_text=cleaned,
            token_count=token_count,
        )
        db.add(doc)
        await db.flush()

        job = Job(doc_id=doc.id, status="running")
        db.add(job)
        await db.commit()
        await db.refresh(doc)
        await db.refresh(job)
        doc_id = doc.id
        job_id = job.id

        async def _event_stream() -> AsyncGenerator[str, None]:
            try:
                for event_name, payload in initial_events:
                    yield _format_sse(event_name, payload)

                yield _format_sse("starting Summarizing text", {"doc_id": doc_id})

                loop = asyncio.get_running_loop()
                progress_queue: asyncio.Queue[dict[str, int] | None] = asyncio.Queue()

                def _on_progress(info: dict[str, int]) -> None:
                    loop.call_soon_threadsafe(progress_queue.put_nowait, info)

                def _run_summarize() -> tuple[str, list[str]]:
                    try:
                        return summarize_hierarchically(
                            cleaned,
                            summarizer,
                            batch_size=settings.summarize_batch_size,
                            on_progress=_on_progress,
                        )
                    finally:
                        loop.call_soon_threadsafe(progress_queue.put_nowait, None)

                sum_task = asyncio.create_task(run_in_threadpool(_run_summarize))
                while True:
                    progress = await progress_queue.get()
                    if progress is None:
                        break
                    yield _format_sse("Summarizing progression", progress)

                final_summary, l1_chunks = await sum_task

                summary_row = Summary(doc_id=doc_id, content=final_summary)
                db.add(summary_row)
                await db.commit()

                yield _format_sse(
                    "summary results",
                    {"doc_id": doc_id, "summary": final_summary, "token_count": token_count},
                )

                yield _format_sse("Indexing content", {"total_chunks": len(l1_chunks)})

                for idx, chunk_text in enumerate(l1_chunks):
                    chunk_tokens = await run_in_threadpool(summarizer.count_tokens, chunk_text)
                    chunk_row = DocumentChunk(
                        doc_id=doc_id,
                        chunk_idx=idx,
                        content=chunk_text,
                        token_count=chunk_tokens,
                    )
                    db.add(chunk_row)
                    await db.flush()

                    vec = await run_in_threadpool(embed_chunk_mean_pooled, chunk_text, embedder)
                    await db.execute(
                        text(
                            "INSERT INTO vec_chunk(chunk_id, embedding) "
                            "VALUES (:chunk_id, :embedding)"
                        ),
                        {"chunk_id": chunk_row.id, "embedding": sqlite_vec.serialize_float32(vec)},
                    )

                job_row = await db.get(Job, job_id)
                if job_row is not None:
                    job_row.status = "completed"
                    job_row.finished_at = datetime.now(UTC)
                await db.commit()

                yield _format_sse(
                    "Indexing complete",
                    {"doc_id": doc_id, "chunk_count": len(l1_chunks)},
                )
            except Exception as exc:
                await db.rollback()
                job_row = await db.get(Job, job_id)
                if job_row is not None:
                    job_row.status = "failed"
                    job_row.error_msg = str(exc)
                    job_row.finished_at = datetime.now(UTC)
                    await db.commit()
                yield _format_sse("error", {"code": "PIPELINE_ERROR", "message": str(exc)})
            finally:
                if model_lock.locked():
                    model_lock.release()

        lock_handed_to_stream = True
        return StreamingResponse(_event_stream(), media_type="text/event-stream")
    finally:
        if not lock_handed_to_stream and model_lock.locked():
            model_lock.release()


@router.get("/documents")
async def list_documents(
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[DocumentSummary]:
    """List saved documents ordered newest first."""
    stmt = select(Document).order_by(Document.created_at.desc(), Document.id.desc())
    rows = (await db.scalars(stmt)).all()
    return [
        DocumentSummary(
            id=row.id,
            source_type=cast(SourceType, row.source_type),
            source_ref=row.source_ref,
            token_count=row.token_count,
            created_at=row.created_at,
            updated_at=row.updated_at,
        )
        for row in rows
    ]


@router.get("/documents/{document_id}")
async def get_document(
    document_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> DocumentDetail:
    """Fetch a single saved document and its summary by ID."""
    doc = await db.get(Document, document_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    summary_row = (
        await db.scalars(select(Summary).where(Summary.doc_id == doc.id).limit(1))
    ).first()
    return DocumentDetail(
        id=doc.id,
        source_type=cast(SourceType, doc.source_type),
        source_ref=doc.source_ref,
        cleaned_text=doc.cleaned_text,
        token_count=doc.token_count,
        summary=summary_row.content if summary_row else None,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Response:
    """Delete a saved document by ID."""
    doc = await db.get(Document, document_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    await db.delete(doc)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
