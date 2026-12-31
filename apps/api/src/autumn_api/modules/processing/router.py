"""Routes for POST /api/summary SSE pipeline and document history."""

import asyncio
import contextlib
import hashlib
import json
from collections.abc import AsyncGenerator
from datetime import UTC, datetime
from typing import Annotated, Any, cast

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from starlette.datastructures import UploadFile

from autumn_api.core.config import get_settings
from autumn_api.core.database import get_db
from autumn_api.core.model_queue import model_queue
from autumn_api.modules.processing.ingestion import (
    MAX_PDF_BYTES,
    SourceType,
    clean_text,
    extract_from_pdf,
    extract_from_url,
    validate_url,
)
from autumn_api.modules.processing.models import Document, Job, Sentence, Summary
from autumn_api.modules.processing.pipeline import (
    SummarizationResult,
    run_summarization_with_sentences,
)
from autumn_api.modules.processing.providers import (
    LocalAIUnavailableError,
    Summarizer,
    get_local_summarizer,
)
from autumn_api.modules.processing.schemas import DocumentDetail, DocumentSummary

router = APIRouter(tags=["processing"])

model_lock = model_queue.lock
_job_subscribers: set[asyncio.Queue[dict[str, Any]]] = set()
_background_tasks: set[asyncio.Task[None]] = set()


def broadcast_sse_event(event: str, payload: dict[str, Any]) -> None:
    """Broadcast a typed SSE event over the single app-wide /jobs/events stream."""
    envelope: dict[str, Any] = {"_event": event, **payload}
    for queue in list(_job_subscribers):
        with contextlib.suppress(asyncio.QueueFull):
            queue.put_nowait(envelope)


def _broadcast_job_event(
    *,
    doc_id: int,
    job_id: int,
    job_status: str,
    title: str | None = None,
    message: str | None = None,
) -> None:
    payload: dict[str, Any] = {"doc_id": doc_id, "job_id": job_id, "status": job_status}
    if title is not None:
        payload["title"] = title
    if message is not None:
        payload["message"] = message
    broadcast_sse_event("job_status", payload)


def _format_sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


def _compute_content_hash(
    source_type: SourceType,
    pdf_bytes: bytes | None,
    url: str | None,
    raw_text: str | None,
) -> str:
    hasher = hashlib.sha256()
    hasher.update(source_type.encode("utf-8"))
    hasher.update(b":")
    if source_type == "pdf":
        hasher.update(pdf_bytes or b"")
    elif source_type == "url":
        hasher.update((url or "").strip().encode("utf-8"))
    else:
        hasher.update((raw_text or "").strip().encode("utf-8"))
    return hasher.hexdigest()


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

        if isinstance(upload, UploadFile):
            chunks: list[bytes] = []
            total_bytes = 0
            while chunk := await upload.read(1024 * 1024):
                total_bytes += len(chunk)
                if total_bytes > MAX_PDF_BYTES:
                    raise HTTPException(
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                        detail=f"PDF file exceeds the {MAX_PDF_BYTES // (1024 * 1024)} MB limit.",
                    )
                chunks.append(chunk)
            pdf_bytes = b"".join(chunks)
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


@router.post("/summary", status_code=status.HTTP_202_ACCEPTED)
async def summarize_document(
    request: Request,
    summarizer: Annotated[Summarizer, Depends(get_summarizer)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> JSONResponse:
    """Ingest PDF/URL/RAW text, clean, enqueue Qwen3 summary, and broadcast via /jobs/events."""
    source_type, source_ref, pdf_bytes, url, raw_text = await _parse_summary_input(request)
    settings = get_settings()

    if source_type == "url":
        try:
            validate_url(url or "")
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
            ) from exc

    content_hash = _compute_content_hash(source_type, pdf_bytes, url, raw_text)
    existing_doc = (
        await db.scalars(select(Document).where(Document.content_hash == content_hash))
    ).first()
    if existing_doc is not None:
        existing_job = (
            await db.scalars(
                select(Job).where(Job.doc_id == existing_doc.id).order_by(Job.id.desc())
            )
        ).first()
        if existing_job is not None and existing_job.status in ("queued", "running", "completed"):
            response_status = (
                status.HTTP_200_OK
                if existing_job.status == "completed"
                else status.HTTP_202_ACCEPTED
            )
            return JSONResponse(
                status_code=response_status,
                content={
                    "doc_id": existing_doc.id,
                    "job_id": existing_job.id,
                    "status": existing_job.status,
                },
            )
        doc = existing_doc
        doc.source_ref = source_ref
        doc.cleaned_text = ""
        doc.token_count = 0
        doc.qa_index_status = "unindexed"
    else:
        doc = Document(
            content_hash=content_hash,
            source_type=source_type,
            source_ref=source_ref,
            cleaned_text="",
            token_count=0,
        )
        db.add(doc)
    await db.flush()

    initial_job_status = "queued" if model_lock.locked() else "running"
    job = Job(doc_id=doc.id, status=initial_job_status)
    db.add(job)
    await db.commit()
    await db.refresh(doc)
    await db.refresh(job)
    doc_id = doc.id
    job_id = job.id
    _broadcast_job_event(doc_id=doc_id, job_id=job_id, job_status=initial_job_status)

    async def _fail_job_and_raise(
        status_code: int, detail: str, exc: Exception | None = None
    ) -> None:
        job_row = await db.get(Job, job_id)
        if job_row is not None:
            job_row.status = "failed"
            job_row.error_msg = detail
            job_row.finished_at = datetime.now(UTC)
            await db.commit()
            _broadcast_job_event(doc_id=doc_id, job_id=job_id, job_status="failed", message=detail)
        if exc is not None:
            raise HTTPException(status_code=status_code, detail=detail) from exc
        raise HTTPException(status_code=status_code, detail=detail)

    if source_type == "pdf":
        _broadcast_job_event(
            doc_id=doc_id,
            job_id=job_id,
            job_status=initial_job_status,
            message="Fetching PDF...",
        )
        try:
            extracted = await run_in_threadpool(
                extract_from_pdf,
                pdf_bytes or b"",
                max_bytes=settings.max_pdf_bytes,
            )
        except ValueError as exc:
            await _fail_job_and_raise(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc), exc)
    elif source_type == "url":
        _broadcast_job_event(
            doc_id=doc_id,
            job_id=job_id,
            job_status=initial_job_status,
            message="Fetching URL...",
        )
        try:
            extracted = await extract_from_url(url or "")
        except Exception as exc:
            await _fail_job_and_raise(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                f"Failed to fetch URL: {exc}",
                exc,
            )
    else:
        extracted = raw_text or ""

    cleaned = clean_text(extracted, source_type=source_type)
    if not cleaned:
        await _fail_job_and_raise(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "No usable text remained after cleaning.",
        )

    token_count = await run_in_threadpool(summarizer.count_tokens, cleaned)

    if token_count > settings.max_input_tokens:
        await _fail_job_and_raise(
            status.HTTP_413_CONTENT_TOO_LARGE,
            f"Input exceeds maximum of {settings.max_input_tokens} tokens (got {token_count}).",
        )

    doc.cleaned_text = cleaned
    doc.token_count = token_count
    await db.commit()

    task_session_factory = async_sessionmaker(
        bind=db.bind,
        class_=AsyncSession,
        expire_on_commit=False,
    )

    async def _run_job() -> None:
        async with task_session_factory() as task_db:
            if model_lock.locked():
                _broadcast_job_event(
                    doc_id=doc_id,
                    job_id=job_id,
                    job_status="queued",
                    message="Queued behind another job...",
                )

            async with model_lock:
                try:
                    job_row = await task_db.get(Job, job_id)
                    if job_row is not None and job_row.status != "running":
                        job_row.status = "running"
                        await task_db.commit()

                    _broadcast_job_event(
                        doc_id=doc_id,
                        job_id=job_id,
                        job_status="running",
                        message="Starting summarization...",
                    )

                    loop = asyncio.get_running_loop()
                    progress_queue: asyncio.Queue[dict[str, int] | None] = asyncio.Queue()

                    def _on_progress(info: dict[str, int]) -> None:
                        loop.call_soon_threadsafe(progress_queue.put_nowait, info)

                    def _run_summarize() -> SummarizationResult:
                        try:
                            return run_summarization_with_sentences(
                                cleaned,
                                summarizer,
                                extractive_threshold=settings.extractive_threshold_tokens,
                                extractive_target_tokens=settings.extractive_target_tokens,
                                on_progress=_on_progress,
                            )
                        finally:
                            loop.call_soon_threadsafe(progress_queue.put_nowait, None)

                    sum_task = asyncio.create_task(run_in_threadpool(_run_summarize))
                    while True:
                        progress = await progress_queue.get()
                        if progress is None:
                            break
                        completed_chunks = progress.get("completed", 0)
                        total_chunks = progress.get("total", 0)
                        msg = (
                            f"Summarizing ({completed_chunks}/{total_chunks})..."
                            if total_chunks
                            else "Summarizing..."
                        )
                        _broadcast_job_event(
                            doc_id=doc_id,
                            job_id=job_id,
                            job_status="running",
                            message=msg,
                        )

                    result = await sum_task
                    final_summary = result.summary

                    for item in result.sentences:
                        task_db.add(
                            Sentence(
                                doc_id=doc_id,
                                sentence_index=item.sentence_index,
                                text=item.text,
                                score=item.score,
                                is_selected=item.is_selected,
                            )
                        )

                    summary_row = Summary(doc_id=doc_id, content=final_summary)
                    task_db.add(summary_row)

                    job_row = await task_db.get(Job, job_id)
                    if job_row is not None:
                        job_row.status = "completed"
                        job_row.finished_at = datetime.now(UTC)
                    await task_db.commit()
                    _broadcast_job_event(
                        doc_id=doc_id,
                        job_id=job_id,
                        job_status="completed",
                        title=_extract_topic_title(cleaned, final_summary),
                    )
                except Exception as exc:
                    await task_db.rollback()
                    job_row = await task_db.get(Job, job_id)
                    if job_row is not None:
                        job_row.status = "failed"
                        job_row.error_msg = str(exc)
                        job_row.finished_at = datetime.now(UTC)
                        await task_db.commit()
                    _broadcast_job_event(
                        doc_id=doc_id,
                        job_id=job_id,
                        job_status="failed",
                        message=str(exc),
                    )

    task = asyncio.create_task(_run_job())
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)

    return JSONResponse(
        status_code=status.HTTP_202_ACCEPTED,
        content={"doc_id": doc_id, "job_id": job_id, "status": initial_job_status},
    )


def _extract_topic_title(cleaned_text: str | None, summary_text: str | None) -> str | None:
    """Derive a concise topic title from the first markdown heading or leading words."""
    for candidate in (cleaned_text, summary_text):
        if not candidate:
            continue
        for raw_line in candidate.splitlines():
            line = raw_line.strip()
            if not line:
                continue
            if line.startswith("#"):
                heading = line.lstrip("#").strip(" *:-")
                if heading:
                    return heading[:60]
        first = candidate.strip().splitlines()[0].strip(" *#:-")
        if first:
            words = first.split()[:4]
            return " ".join(words)[:60]
    return None


@router.get("/jobs/events")
async def stream_job_events(request: Request) -> StreamingResponse:
    """Multiplexed SSE stream broadcasting job status changes across all documents."""
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=64)
    _job_subscribers.add(queue)

    async def _stream() -> AsyncGenerator[str, None]:
        try:
            while not await request.is_disconnected():
                try:
                    raw_payload = await asyncio.wait_for(queue.get(), timeout=15.0)
                    event_name = str(raw_payload.get("_event", "job_status"))
                    data = {k: v for k, v in raw_payload.items() if k != "_event"}
                    yield _format_sse(event_name, data)
                except TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            _job_subscribers.discard(queue)

    return StreamingResponse(_stream(), media_type="text/event-stream")


@router.get("/documents")
async def list_documents(
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[DocumentSummary]:
    """List saved documents ordered newest first with latest job status and topic title."""
    stmt = select(Document).order_by(Document.created_at.desc(), Document.id.desc())
    rows = (await db.scalars(stmt)).all()
    if not rows:
        return []

    doc_ids = [row.id for row in rows]
    job_rows = (
        await db.scalars(select(Job).where(Job.doc_id.in_(doc_ids)).order_by(Job.id.desc()))
    ).all()
    latest_status_by_doc: dict[int, str] = {}
    for job in job_rows:
        if job.doc_id not in latest_status_by_doc:
            latest_status_by_doc[job.doc_id] = job.status

    summary_rows = (await db.scalars(select(Summary).where(Summary.doc_id.in_(doc_ids)))).all()
    summary_by_doc: dict[int, str] = {}
    for summary in summary_rows:
        if summary.doc_id not in summary_by_doc:
            summary_by_doc[summary.doc_id] = summary.content

    return [
        DocumentSummary(
            id=row.id,
            source_type=cast(SourceType, row.source_type),
            source_ref=row.source_ref,
            title=_extract_topic_title(row.cleaned_text, summary_by_doc.get(row.id)),
            job_status=latest_status_by_doc.get(row.id),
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
    model_queue.remove_for_doc(document_id)
    await db.delete(doc)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
