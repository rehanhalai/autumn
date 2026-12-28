"""API tests for POST /api/summary (202 JSON), background queueing, token cap, and persistence."""

import asyncio
import importlib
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


def _make_pdf_bytes(text_content: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text_content)
    data = doc.tobytes()
    doc.close()
    return data


async def _wait_for_terminal_job(
    session_factory: async_sessionmaker[AsyncSession],
    job_id: int,
    *,
    timeout_steps: int = 250,
) -> Job:
    pending = list(processing_router._background_tasks)
    if pending:
        await asyncio.wait_for(
            asyncio.gather(*pending, return_exceptions=True),
            timeout=max(5.0, timeout_steps * 0.02),
        )
    async with session_factory() as session:
        job = await session.get(Job, job_id)
        if job is not None and job.status in {"completed", "failed"}:
            return job
    raise AssertionError(f"Job {job_id} did not reach a terminal status in time.")


def _drain_events(queue: asyncio.Queue[dict[str, object]]) -> list[dict[str, object]]:
    events: list[dict[str, object]] = []
    while not queue.empty():
        events.append(queue.get_nowait())
    return events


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


async def test_summary_raw_returns_202_persists_all_tables_and_broadcasts_events(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()
    sub_queue: asyncio.Queue[dict[str, object]] = asyncio.Queue(maxsize=64)
    processing_router._job_subscribers.add(sub_queue)

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.post(
                "/api/summary",
                json={"source_type": "raw", "text": "Active recall improves memory retention."},
            )
            assert resp.status_code == 202
            body = resp.json()
            assert body["status"] == "running"
            job = await _wait_for_terminal_job(db_override, body["job_id"])
    finally:
        processing_router._job_subscribers.discard(sub_queue)
        app.dependency_overrides.clear()

    assert job.status == "completed"
    assert job.finished_at is not None

    events = _drain_events(sub_queue)
    statuses = [e.get("status") for e in events]
    assert "running" in statuses
    assert "completed" in statuses
    assert any(e.get("message") for e in events if e.get("status") == "running")

    async with db_override() as session:
        docs = (await session.scalars(select(Document))).all()
        summaries = (await session.scalars(select(Summary))).all()
        assert len(docs) == 1
        assert docs[0].source_type == "raw"
        assert len(summaries) == 1
        assert summaries[0].content == "Concise mock summary."


async def test_summary_pdf_persists_pdf_source_type(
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
            assert resp.status_code == 202
            job = await _wait_for_terminal_job(db_override, resp.json()["job_id"])
    finally:
        app.dependency_overrides.clear()

    assert job.status == "completed"
    async with db_override() as session:
        doc = (await session.scalars(select(Document))).one()
        assert doc.source_type == "pdf"
        assert doc.source_ref == "paper.pdf"


async def test_summary_url_persists_url_source_type(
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
            assert resp.status_code == 202
            job = await _wait_for_terminal_job(db_override, resp.json()["job_id"])
    finally:
        app.dependency_overrides.clear()

    assert job.status == "completed"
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
    sub_queue: asyncio.Queue[dict[str, object]] = asyncio.Queue(maxsize=64)
    processing_router._job_subscribers.add(sub_queue)

    lock: asyncio.Lock = processing_router.model_lock
    await lock.acquire()
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.post(
                "/api/summary",
                json={"source_type": "raw", "text": "Concurrent request."},
            )
            assert resp.status_code == 202
            body = resp.json()
            assert body["status"] == "queued"

            await asyncio.sleep(0.05)
            lock.release()
            job = await _wait_for_terminal_job(db_override, body["job_id"])
    finally:
        processing_router._job_subscribers.discard(sub_queue)
        if lock.locked():
            lock.release()
        app.dependency_overrides.clear()

    assert job.status == "completed"
    statuses = [e.get("status") for e in _drain_events(sub_queue)]
    assert "queued" in statuses
    assert "completed" in statuses


async def test_summary_marks_job_failed_and_broadcasts_error_on_background_failure(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer(fail=True)
    sub_queue: asyncio.Queue[dict[str, object]] = asyncio.Queue(maxsize=64)
    processing_router._job_subscribers.add(sub_queue)

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.post(
                "/api/summary",
                json={"source_type": "raw", "text": "Text that triggers model error."},
            )
            assert resp.status_code == 202
            job = await _wait_for_terminal_job(db_override, resp.json()["job_id"])
    finally:
        processing_router._job_subscribers.discard(sub_queue)
        app.dependency_overrides.clear()

    assert job.status == "failed"
    assert job.error_msg is not None
    assert "Model inference failed" in job.error_msg
    assert job.finished_at is not None

    events = _drain_events(sub_queue)
    assert any(
        e.get("status") == "failed" and "Model inference failed" in str(e.get("message", ""))
        for e in events
    )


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
            assert resp.status_code == 202
            body = resp.json()
            job = await _wait_for_terminal_job(db_override, body["job_id"])
    finally:
        app.dependency_overrides.clear()

    assert job.status == "completed"
    async with db_override() as session:
        rows = (
            await session.scalars(
                select(Sentence)
                .where(Sentence.doc_id == body["doc_id"])
                .order_by(Sentence.sentence_index)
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


async def test_summary_deduplicates_completed_raw_text(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()
    text = "Spaced repetition strengthens long term memory retention."

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            first = await client.post("/api/summary", json={"source_type": "raw", "text": text})
            assert first.status_code == 202
            first_body = first.json()
            job = await _wait_for_terminal_job(db_override, first_body["job_id"])
            assert job.status == "completed"

            second = await client.post(
                "/api/summary", json={"source_type": "raw", "text": f"  {text}  "}
            )
            assert second.status_code in (200, 202)
            second_body = second.json()
    finally:
        app.dependency_overrides.clear()

    assert second_body["doc_id"] == first_body["doc_id"]
    assert second_body["job_id"] == first_body["job_id"]
    assert second_body["status"] == "completed"

    async with db_override() as session:
        docs = (await session.scalars(select(Document))).all()
        assert len(docs) == 1


async def test_summary_deduplicates_while_job_is_running(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    class _SlowFakeSummarizer(FakeSummarizer):
        def __init__(self) -> None:
            super().__init__()
            self.started = asyncio.Event()

        def summarize(
            self,
            text: str,
            *,
            on_progress: Callable[[dict[str, int]], None] | None = None,
        ) -> str:
            import time

            self.started.set()
            time.sleep(0.15)
            return super().summarize(text, on_progress=on_progress)

    app.dependency_overrides[get_summarizer] = _SlowFakeSummarizer
    text = "Retrieval practice improves delayed recall."

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            first = await client.post("/api/summary", json={"source_type": "raw", "text": text})
            assert first.status_code == 202
            first_body = first.json()

            second = await client.post("/api/summary", json={"source_type": "raw", "text": text})
            assert second.status_code in (200, 202)
            second_body = second.json()

            await _wait_for_terminal_job(db_override, first_body["job_id"])
    finally:
        app.dependency_overrides.clear()

    assert second_body["doc_id"] == first_body["doc_id"]
    assert second_body["job_id"] == first_body["job_id"]

    async with db_override() as session:
        docs = (await session.scalars(select(Document))).all()
        assert len(docs) == 1


async def test_summary_retries_when_previous_job_failed(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    text = "Retryable summary input text."

    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer(fail=True)
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            first = await client.post("/api/summary", json={"source_type": "raw", "text": text})
            assert first.status_code == 202
            first_job = await _wait_for_terminal_job(db_override, first.json()["job_id"])
            assert first_job.status == "failed"

            app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer(fail=False)
            second = await client.post("/api/summary", json={"source_type": "raw", "text": text})
            assert second.status_code == 202
            second_body = second.json()
            second_job = await _wait_for_terminal_job(db_override, second_body["job_id"])
    finally:
        app.dependency_overrides.clear()

    assert second_job.status == "completed"
    assert second_body["job_id"] != first_job.id
