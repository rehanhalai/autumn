"""API tests for POST /api/summary SSE stream, concurrency lock, token cap, and persistence."""

import asyncio
import importlib
import json
from collections.abc import AsyncGenerator, Callable

import fitz
import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from autumn_api.core.database import create_engine, get_db, init_db
from autumn_api.main import app
from autumn_api.modules.processing.models import Document, Job, Sentence, Summary
from autumn_api.modules.processing.router import get_summarizer

processing_router = importlib.import_module("autumn_api.modules.processing.router")


class FakeSummarizer:
    """Mock Qwen3-0.6B-Instruct summarizer."""

    def __init__(self, *, fail: bool = False) -> None:
        self.fail = fail

    def count_tokens(self, text: str) -> int:
        return len(text.split())

    def summarize(
        self,
        text: str,
        *,
        on_progress: Callable[[dict[str, int]], None] | None = None,
    ) -> str:
        if self.fail:
            raise RuntimeError("Model inference failed")
        if on_progress is not None:
            on_progress({"completed": 1, "total": 1})
        return "Concise mock summary."


def _parse_sse(raw_body: str) -> list[tuple[str, dict[str, object]]]:
    events: list[tuple[str, dict[str, object]]] = []
    for block in raw_body.strip().split("\n\n"):
        if not block.strip():
            continue
        event_name = ""
        data_line = "{}"
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line[len("event:") :].strip()
            elif line.startswith("data:"):
                data_line = line[len("data:") :].strip()
        events.append((event_name, json.loads(data_line)))
    return events


def _make_pdf_bytes(text_content: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text_content)
    data = doc.tobytes()
    doc.close()
    return data


@pytest.fixture
async def db_override() -> AsyncGenerator[async_sessionmaker[AsyncSession], None]:
    """Provide an isolated in-memory SQLite session factory for each test."""
    test_engine = create_engine("sqlite+aiosqlite:///:memory:")
    await init_db(test_engine)
    session_factory = async_sessionmaker(
        bind=test_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )

    async def _get_test_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _get_test_db
    try:
        yield session_factory
    finally:
        app.dependency_overrides.pop(get_db, None)
        await test_engine.dispose()


async def test_summary_raw_streams_sse_and_persists_all_tables(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.post(
                "/api/summary",
                json={"source_type": "raw", "text": "Active recall improves memory retention."},
            )
            assert resp.status_code == 200
            assert resp.headers["content-type"].startswith("text/event-stream")
            events = _parse_sse(resp.text)
    finally:
        app.dependency_overrides.clear()

    names = [name for name, _ in events]
    assert names == [
        "cleaning data",
        "starting Summarizing text",
        "Summarizing progression",
        "summary results",
    ]
    summary_payload = dict(events)["summary results"]
    assert summary_payload["summary"] == "Concise mock summary."

    async with db_override() as session:
        docs = (await session.scalars(select(Document))).all()
        summaries = (await session.scalars(select(Summary))).all()
        jobs = (await session.scalars(select(Job))).all()

        assert len(docs) == 1
        assert docs[0].source_type == "raw"
        assert len(summaries) == 1
        assert summaries[0].content == "Concise mock summary."
        assert len(jobs) == 1
        assert jobs[0].status == "completed"
        assert jobs[0].finished_at is not None


async def test_summary_pdf_emits_fetch_events_and_persists_pdf_source_type(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()

    pdf_bytes = _make_pdf_bytes("PDF research paper content about memory.")
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.post(
                "/api/summary",
                files={"file": ("paper.pdf", pdf_bytes, "application/pdf")},
            )
            assert resp.status_code == 200
            events = _parse_sse(resp.text)
    finally:
        app.dependency_overrides.clear()

    names = [name for name, _ in events]
    assert names[0] == "fetch_started"
    assert names[1] == "fetch_done"
    assert names[-1] == "summary results"

    async with db_override() as session:
        doc = (await session.scalars(select(Document))).one()
        assert doc.source_type == "pdf"
        assert doc.source_ref == "paper.pdf"


async def test_summary_url_emits_fetch_events_and_persists_url_source_type(
    monkeypatch: pytest.MonkeyPatch,
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    async def fake_extract_url(url: str) -> str:
        return f"# Article\n\nExtracted content from {url}."

    monkeypatch.setattr(processing_router, "extract_from_url", fake_extract_url)
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.post(
                "/api/summary",
                json={"source_type": "url", "url": "https://example.com/article"},
            )
            assert resp.status_code == 200
            events = _parse_sse(resp.text)
    finally:
        app.dependency_overrides.clear()

    names = [name for name, _ in events]
    assert names[:3] == ["fetch_started", "fetch_done", "cleaning data"]
    assert names[-1] == "summary results"

    async with db_override() as session:
        doc = (await session.scalars(select(Document))).one()
        assert doc.source_type == "url"
        assert doc.source_ref == "https://example.com/article"


async def test_summary_rejects_over_25000_tokens_with_413(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()

    oversized = " ".join(["word"] * 25_001)
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.post(
                "/api/summary",
                json={"source_type": "raw", "text": oversized},
            )
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 413


async def test_summary_queues_when_model_lock_occupied(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()

    lock: asyncio.Lock = processing_router.model_lock
    await lock.acquire()
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:

            async def _release_soon() -> None:
                await asyncio.sleep(0.05)
                if lock.locked():
                    lock.release()

            releaser = asyncio.create_task(_release_soon())
            resp = await client.post(
                "/api/summary",
                json={"source_type": "raw", "text": "Concurrent request."},
            )
            await releaser
    finally:
        if lock.locked():
            lock.release()
        app.dependency_overrides.clear()

    assert resp.status_code == 200
    assert "event: queued" in resp.text
    assert "event: summary results" in resp.text


async def test_summary_emits_error_event_and_marks_job_failed_on_midstream_failure(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer(fail=True)

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.post(
                "/api/summary",
                json={"source_type": "raw", "text": "Text that triggers model error."},
            )
            assert resp.status_code == 200
            events = _parse_sse(resp.text)
    finally:
        app.dependency_overrides.clear()

    assert events[-1][0] == "error"
    assert "code" in events[-1][1]
    assert "Model inference failed" in str(events[-1][1]["message"])

    async with db_override() as session:
        job = (await session.scalars(select(Job))).one()
        assert job.status == "failed"
        assert job.error_msg is not None
        assert job.finished_at is not None


async def test_summary_long_document_persists_extracted_sentences(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()
    topics = [
        "Neuroplasticity lets the human brain rewire neural pathways throughout adulthood",
        "Spaced repetition strengthens long term memory by reviewing material before decay",
        "Retrieval practice outperforms passive rereading on delayed comprehension tests",
        "Working memory capacity limits how many novel ideas learners process simultaneously",
        "Sleep consolidation stabilizes fragile daytime memories inside neocortical networks",
        "Elaborative interrogation connects unfamiliar principles directly to prior knowledge",
        "Interleaved practice improves discrimination between closely related problem types",
        "Dual coding combines verbal explanations with clear diagrams for stronger recall",
    ]
    long_text = " ".join(
        f"{topics[i % len(topics)]} during study session number {i + 100}." for i in range(60)
    )

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.post(
                "/api/summary",
                json={"source_type": "raw", "text": long_text},
            )
            assert resp.status_code == 200
            events = _parse_sse(resp.text)
    finally:
        app.dependency_overrides.clear()

    summary_payload = dict(events)["summary results"]
    doc_id = summary_payload["doc_id"]

    async with db_override() as session:
        rows = (
            await session.scalars(
                select(Sentence).where(Sentence.doc_id == doc_id).order_by(Sentence.sentence_index)
            )
        ).all()
        assert len(rows) > 0
        assert any(row.is_selected for row in rows)
        assert all(0.0 <= row.score <= 1.0 for row in rows)


async def test_summary_creates_job_before_fetch_and_marks_failed_on_fetch_error(
    db_override: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()

    async def _fail_fetch(url: str) -> str:
        raise RuntimeError("Upstream 502")

    monkeypatch.setattr(processing_router, "extract_from_url", _fail_fetch)

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.post(
                "/api/summary",
                json={"source_type": "url", "url": "https://example.com/broken"},
            )
            assert resp.status_code == 422

            docs_resp = await client.get("/api/documents")
            assert docs_resp.status_code == 200
            docs = docs_resp.json()
    finally:
        app.dependency_overrides.clear()

    assert len(docs) == 1
    assert docs[0]["job_status"] == "failed"

    async with db_override() as session:
        job = (await session.scalars(select(Job))).one()
        assert job.status == "failed"
        assert job.error_msg is not None
        assert "Upstream 502" in job.error_msg
        assert job.finished_at is not None


async def test_summary_completes_after_client_disconnect_and_broadcasts_progress(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()

    sub_queue: asyncio.Queue[dict[str, object]] = asyncio.Queue(maxsize=64)
    processing_router._job_subscribers.add(sub_queue)
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            async with client.stream(
                "POST",
                "/api/summary",
                json={"source_type": "raw", "text": "Detached background job test text."},
            ) as resp:
                assert resp.status_code == 200
                # Disconnect after reading only the first event.
                async for _ in resp.aiter_lines():
                    break

            for _ in range(50):
                await asyncio.sleep(0.02)
                async with db_override() as session:
                    job = (await session.scalars(select(Job))).first()
                    if job is not None and job.status == "completed":
                        break
    finally:
        processing_router._job_subscribers.discard(sub_queue)
        app.dependency_overrides.clear()

    async with db_override() as session:
        job = (await session.scalars(select(Job))).one()
        summary = (await session.scalars(select(Summary))).one()
        assert job.status == "completed"
        assert summary.content == "Concise mock summary."

    events: list[dict[str, object]] = []
    while not sub_queue.empty():
        events.append(sub_queue.get_nowait())
    statuses = [e.get("status") for e in events]
    assert "completed" in statuses
    assert any(e.get("message") for e in events if e.get("status") == "running")
