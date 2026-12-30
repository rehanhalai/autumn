"""Routes and background worker for Feature 5 single-turn Hybrid RAG Q&A."""

import asyncio
import json
import uuid
from datetime import UTC, datetime
from typing import Annotated, Any, cast

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from autumn_api.core.database import AsyncSessionLocal, get_db
from autumn_api.core.model_queue import QueueEntry, QueueFullError, model_queue
from autumn_api.modules.processing.models import Document
from autumn_api.modules.processing.providers import (
    LocalAIUnavailableError,
    get_local_summarizer,
)
from autumn_api.modules.processing.router import broadcast_sse_event
from autumn_api.modules.qa.models import QaMessage
from autumn_api.modules.qa.qa_generator import (
    ABSTENTION_ANSWER,
    finalize_answer,
    stream_grounded_answer,
)
from autumn_api.modules.qa.qa_indexer import (
    Embedder,
    ModelUnavailableError,
    ensure_document_indexed,
    get_local_embedder,
)
from autumn_api.modules.qa.qa_retriever import RetrievedChunk, retrieve_chunks
from autumn_api.modules.qa.schemas import QaAskRequest, QaCitationItem, QaMessageItem, QaStatus

router = APIRouter(tags=["qa"])

_MAX_QUESTION_CHARS = 500
_TOKEN_BATCH_SECONDS = 0.05
_qa_background_tasks: set[asyncio.Task[None]] = set()


def get_qa_embedder() -> Embedder:
    """Dependency provider for the local BGE embedder."""
    return get_local_embedder()


def get_qa_summarizer() -> Any:
    """Dependency provider for the local Qwen3 generator."""
    return get_local_summarizer()


def _serialize_citations(chunks: list[RetrievedChunk]) -> list[dict[str, Any]]:
    return [
        {
            "chunk_id": chunk.chunk_id,
            "chunk_index": chunk.chunk_index,
            "snippet": chunk.text,
            "score": round(float(chunk.score), 4),
        }
        for chunk in chunks
    ]


async def recover_stuck_qa_messages(
    session_factory: async_sessionmaker[AsyncSession] | None = None,
) -> int:
    """Mark any queued/running Q&A rows left from a crash/restart as failed."""
    factory = session_factory or AsyncSessionLocal
    async with factory() as db:
        result = await db.execute(
            update(QaMessage)
            .where(QaMessage.status.in_(("queued", "running")))
            .values(
                status="failed",
                answer="Interrupted by server restart",
                updated_at=datetime.now(UTC),
            )
        )
        await db.commit()
        rowcount = getattr(result, "rowcount", 0)
        return int(rowcount or 0)


async def _doc_exists(doc_id: int, session_factory: async_sessionmaker[AsyncSession]) -> bool:
    async with session_factory() as db:
        return (await db.get(Document, doc_id)) is not None


async def _emit_qa_if_doc_exists(
    event: str,
    doc_id: int,
    message_id: str,
    session_factory: async_sessionmaker[AsyncSession],
    extra: dict[str, Any] | None = None,
) -> bool:
    if not await _doc_exists(doc_id, session_factory):
        return False
    payload: dict[str, Any] = {"doc_id": doc_id, "message_id": message_id}
    if extra:
        payload.update(extra)
    broadcast_sse_event(event, payload)
    return True


async def _run_qa_worker(
    *,
    doc_id: int,
    message_id: str,
    question: str,
    entry: QueueEntry,
    session_factory: async_sessionmaker[AsyncSession],
    embedder: Embedder,
    summarizer: Any,
) -> None:
    try:
        if entry.cancelled or not await _doc_exists(doc_id, session_factory):
            model_queue.discard_entry(entry)
            return

        async with model_queue.acquire(entry) as should_run:
            if not should_run or not await _doc_exists(doc_id, session_factory):
                return

            async with session_factory() as db:
                msg = await db.get(QaMessage, message_id)
                if msg is None:
                    return
                msg.status = "running"
                msg.updated_at = datetime.now(UTC)
                await db.commit()

            def _emit_indexing() -> None:
                broadcast_sse_event(
                    "qa.indexing",
                    {
                        "doc_id": doc_id,
                        "message_id": message_id,
                        "message": "Indexing document for search...",
                    },
                )

            await ensure_document_indexed(
                doc_id,
                session_factory,
                embedder,
                on_indexing=_emit_indexing,
            )

            if not await _emit_qa_if_doc_exists(
                "qa.retrieving",
                doc_id,
                message_id,
                session_factory,
                {"message": "Searching relevant passages..."},
            ):
                return

            async with session_factory() as db:
                retrieval = await retrieve_chunks(doc_id, question, db, embedder)
                prev_row = await db.scalar(
                    select(QaMessage)
                    .where(
                        QaMessage.doc_id == doc_id,
                        QaMessage.id != message_id,
                        QaMessage.status == "completed",
                    )
                    .order_by(QaMessage.created_at.desc(), QaMessage.id.desc())
                    .limit(1)
                )
                previous_turn = (prev_row.question, prev_row.answer) if prev_row else None

            citations = _serialize_citations(retrieval.chunks)
            if retrieval.abstained:
                async with session_factory() as db:
                    msg = await db.get(QaMessage, message_id)
                    if msg is None:
                        return
                    msg.answer = ABSTENTION_ANSWER
                    msg.status = "abstained"
                    msg.citations_json = json.dumps(citations)
                    msg.updated_at = datetime.now(UTC)
                    await db.commit()
                await _emit_qa_if_doc_exists(
                    "qa.done",
                    doc_id,
                    message_id,
                    session_factory,
                    {
                        "answer": ABSTENTION_ANSWER,
                        "status": "abstained",
                        "citations": citations,
                    },
                )
                return

            if not await _emit_qa_if_doc_exists(
                "qa.citations",
                doc_id,
                message_id,
                session_factory,
                {"items": citations},
            ):
                return

            # Stream tokens batched at ~50 ms to avoid flooding listeners.
            loop = asyncio.get_running_loop()
            token_queue: asyncio.Queue[str | None] = asyncio.Queue()

            def _on_token(tok: str) -> None:
                if tok:
                    loop.call_soon_threadsafe(token_queue.put_nowait, tok)

            def _generate() -> str:
                try:
                    return stream_grounded_answer(
                        summarizer,
                        question,
                        retrieval.chunks,
                        _on_token,
                        previous_turn=previous_turn,
                    )
                finally:
                    loop.call_soon_threadsafe(token_queue.put_nowait, None)

            gen_task = asyncio.create_task(run_in_threadpool(_generate))
            buffer: list[str] = []
            last_flush = loop.time()

            while True:
                try:
                    item = await asyncio.wait_for(token_queue.get(), timeout=_TOKEN_BATCH_SECONDS)
                except TimeoutError:
                    item = ""

                if item is None:
                    break
                if item:
                    buffer.append(item)

                now = loop.time()
                if buffer and (now - last_flush) >= _TOKEN_BATCH_SECONDS:
                    chunk_text = "".join(buffer)
                    buffer.clear()
                    last_flush = now
                    await _emit_qa_if_doc_exists(
                        "qa.token",
                        doc_id,
                        message_id,
                        session_factory,
                        {"text": chunk_text},
                    )

            if buffer:
                await _emit_qa_if_doc_exists(
                    "qa.token",
                    doc_id,
                    message_id,
                    session_factory,
                    {"text": "".join(buffer)},
                )

            raw_answer = await gen_task
            final_answer, final_status = finalize_answer(raw_answer, len(retrieval.chunks))

            if not await _doc_exists(doc_id, session_factory):
                return

            async with session_factory() as db:
                msg = await db.get(QaMessage, message_id)
                if msg is None:
                    return
                msg.answer = final_answer
                msg.status = final_status
                msg.citations_json = json.dumps(citations)
                msg.updated_at = datetime.now(UTC)
                await db.commit()

            await _emit_qa_if_doc_exists(
                "qa.done",
                doc_id,
                message_id,
                session_factory,
                {
                    "answer": final_answer,
                    "status": final_status,
                    "citations": citations,
                },
            )
    except (ModelUnavailableError, LocalAIUnavailableError) as exc:
        await _persist_and_emit_error(
            doc_id, message_id, "MODEL_UNAVAILABLE", str(exc), session_factory
        )
    except Exception as exc:
        await _persist_and_emit_error(doc_id, message_id, "QA_FAILED", str(exc), session_factory)


async def _persist_and_emit_error(
    doc_id: int,
    message_id: str,
    code: str,
    message: str,
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    if not await _doc_exists(doc_id, session_factory):
        return
    async with session_factory() as db:
        msg = await db.get(QaMessage, message_id)
        if msg is not None:
            msg.status = "failed"
            msg.answer = message
            msg.updated_at = datetime.now(UTC)
            await db.commit()
    broadcast_sse_event(
        "qa.error",
        {"doc_id": doc_id, "message_id": message_id, "code": code, "message": message},
    )


@router.post("/documents/{doc_id}/qa", status_code=status.HTTP_202_ACCEPTED)
async def ask_document_question(
    doc_id: int,
    payload: QaAskRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    embedder: Annotated[Embedder, Depends(get_qa_embedder)],
    summarizer: Annotated[Any, Depends(get_qa_summarizer)],
) -> JSONResponse:
    """Validate, dedupe, enqueue, commit qa_messages row, and stream over app-wide SSE."""
    question = payload.question.strip()
    if not question:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Question must not be empty.",
        )
    if len(question) > _MAX_QUESTION_CHARS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Question must be {_MAX_QUESTION_CHARS} characters or fewer.",
        )

    doc = await db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    if not (doc.cleaned_text or "").strip():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This document is still processing. Try again in a moment.",
        )

    def _on_position(msg_id: str, pos: int) -> None:
        broadcast_sse_event(
            "qa.queued",
            {"doc_id": doc_id, "message_id": msg_id, "position": pos},
        )

    new_message_id = str(uuid.uuid4())
    try:
        entry, deduped, position = model_queue.enqueue_qa(
            doc_id=doc_id,
            message_id=new_message_id,
            question=question,
            on_position=lambda pos: _on_position(new_message_id, pos),
        )
    except QueueFullError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        ) from exc

    if deduped:
        existing_row = await db.get(QaMessage, entry.message_id)
        existing_status = existing_row.status if existing_row else "queued"
        return JSONResponse(
            status_code=status.HTTP_202_ACCEPTED,
            content={
                "message_id": entry.message_id,
                "status": "running" if existing_status == "running" else "queued",
                "queue_position": position,
                "deduped": True,
            },
        )

    initial_status = "queued" if model_queue.lock.locked() or position > 1 else "running"
    row = QaMessage(
        id=entry.message_id,
        doc_id=doc_id,
        question=question,
        answer="",
        status=initial_status,
        citations_json="[]",
    )
    db.add(row)
    try:
        await db.commit()
    except Exception:
        model_queue.discard_entry(entry)
        raise

    if initial_status == "queued":
        broadcast_sse_event(
            "qa.queued",
            {"doc_id": doc_id, "message_id": entry.message_id, "position": position},
        )

    task_session_factory = async_sessionmaker(
        bind=db.bind,
        class_=AsyncSession,
        expire_on_commit=False,
    )
    task = asyncio.create_task(
        _run_qa_worker(
            doc_id=doc_id,
            message_id=entry.message_id,
            question=question,
            entry=entry,
            session_factory=task_session_factory,
            embedder=embedder,
            summarizer=summarizer,
        )
    )
    _qa_background_tasks.add(task)
    task.add_done_callback(_qa_background_tasks.discard)

    return JSONResponse(
        status_code=status.HTTP_202_ACCEPTED,
        content={
            "message_id": entry.message_id,
            "status": initial_status,
            "queue_position": 0 if initial_status == "running" else position,
            "deduped": False,
        },
    )


@router.get("/documents/{doc_id}/qa")
async def list_document_qa(
    doc_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[QaMessageItem]:
    """Load persisted single-turn Q&A history for a document in chronological order."""
    doc = await db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    rows = (
        await db.scalars(
            select(QaMessage)
            .where(QaMessage.doc_id == doc_id)
            .order_by(QaMessage.created_at.asc(), QaMessage.id.asc())
        )
    ).all()

    items: list[QaMessageItem] = []
    for row in rows:
        try:
            raw_citations = json.loads(row.citations_json or "[]")
        except json.JSONDecodeError:
            raw_citations = []
        citations = [QaCitationItem(**c) for c in raw_citations if isinstance(c, dict)]
        items.append(
            QaMessageItem(
                id=row.id,
                question=row.question,
                answer=row.answer,
                status=cast(QaStatus, row.status),
                citations=citations,
                created_at=row.created_at,
            )
        )
    return items
