"""Integration tests for Q&A routes, app-wide SSE events, dedupe, queue cap, and recovery."""

import asyncio
import importlib
from collections.abc import AsyncGenerator, Callable
from pathlib import Path
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from autumn_api.core.database import create_engine, get_db, init_db
from autumn_api.core.model_queue import model_queue
from autumn_api.main import create_app
from autumn_api.modules.processing.models import Document
from autumn_api.modules.qa.models import QaMessage
from autumn_api.modules.qa.qa_generator import ABSTENTION_ANSWER
from autumn_api.modules.qa.qa_indexer import ModelUnavailableError
from autumn_api.modules.qa.router import (
    get_qa_embedder,
    get_qa_summarizer,
    recover_stuck_qa_messages,
)

processing_router = importlib.import_module("autumn_api.modules.processing.router")


class _FakeEmbedder:
    def __init__(self, *, fail: bool = False, query_vec: list[float] | None = None) -> None:
        self.fail = fail
        self.query_vec = query_vec or [1.0, 0.0]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        if self.fail:
            raise ModelUnavailableError("Embedding model missing offline.")
        return [[1.0, 0.0] for _ in texts]

    def embed_query(self, query: str) -> list[float]:
        if self.fail:
            raise ModelUnavailableError("Embedding model missing offline.")
        return list(self.query_vec)


class _FakeSummarizer:
    def __init__(self, tokens: list[str] | None = None) -> None:
        self.tokens = tokens or ["ATP ", "powers ", "cells [1] [9]."]
        self.calls = 0

    def count_tokens(self, text: str) -> int:
        return len(text.split())

    def summarize(self, text: str, *, on_progress: Any = None) -> str:
        self.calls += 1
        return "".join(self.tokens)

    def generate_stream(self, prompt: str, on_token: Callable[[str], None]) -> str:
        self.calls += 1
        for tok in self.tokens:
            on_token(tok)
        return "".join(self.tokens)


@pytest.fixture
async def qa_env(
    tmp_path: Path,
) -> AsyncGenerator[
    tuple[AsyncClient, async_sessionmaker[AsyncSession], _FakeEmbedder, _FakeSummarizer], None
]:
    # Ensure shared queue is clean between tests.
    model_queue._pending.clear()
    model_queue._active_entry = None

    engine = create_engine(f"sqlite+aiosqlite:///{tmp_path / 'qa_api.db'}")
    await init_db(engine)
    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    app = create_app()
    fake_embedder = _FakeEmbedder()
    fake_summarizer = _FakeSummarizer()

    async def _override_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_qa_embedder] = lambda: fake_embedder
    app.dependency_overrides[get_qa_summarizer] = lambda: fake_summarizer

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client, session_factory, fake_embedder, fake_summarizer

    model_queue._pending.clear()
    model_queue._active_entry = None
    await engine.dispose()


async def test_post_qa_validation_and_conflict(qa_env: Any) -> None:
    client, session_factory, _, _ = qa_env

    # 404 missing doc.
    r404 = await client.post("/api/documents/999/qa", json={"question": "Hello?"})
    assert r404.status_code == 404

    async with session_factory() as db:
        empty_doc = Document(source_type="raw", cleaned_text="", token_count=0)
        db.add(empty_doc)
        await db.commit()
        empty_id = empty_doc.id

    # 400 empty question.
    r_empty = await client.post(f"/api/documents/{empty_id}/qa", json={"question": "   "})
    assert r_empty.status_code == 400

    # 400 > 500 chars.
    r_long = await client.post(f"/api/documents/{empty_id}/qa", json={"question": "a" * 501})
    assert r_long.status_code == 400

    # 409 when cleaned_text is missing (still summarizing).
    r409 = await client.post(f"/api/documents/{empty_id}/qa", json={"question": "What is this?"})
    assert r409.status_code == 409


async def test_post_qa_streams_events_and_persists_history(qa_env: Any) -> None:
    client, session_factory, _, fake_summarizer = qa_env

    async with session_factory() as db:
        doc = Document(
            source_type="raw",
            cleaned_text=(
                "ATP powers cells. Mitochondria produce ATP. Energy flows through pathways."
            ),
            token_count=10,
        )
        db.add(doc)
        await db.commit()
        doc_id = doc.id

    sub_queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=128)
    processing_router._job_subscribers.add(sub_queue)
    try:
        res = await client.post(
            f"/api/documents/{doc_id}/qa", json={"question": "What powers cells?"}
        )
        assert res.status_code == 202
        body = res.json()
        assert body["deduped"] is False
        msg_id = body["message_id"]

        # Wait for terminal qa.done event.
        events: list[tuple[str, dict[str, Any]]] = []
        deadline = asyncio.get_running_loop().time() + 5.0
        while asyncio.get_running_loop().time() < deadline:
            evt = await asyncio.wait_for(sub_queue.get(), timeout=2.0)
            evt_name = evt.get("_event", "job_status")
            events.append((evt_name, evt))
            if evt_name == "qa.done" and evt.get("message_id") == msg_id:
                break

        names = [name for name, _ in events]
        assert "qa.indexing" in names
        assert "qa.retrieving" in names
        assert "qa.citations" in names
        assert "qa.token" in names
        assert "qa.done" in names
        for name, payload in events:
            if name.startswith("qa."):
                assert payload["doc_id"] == doc_id
                assert payload["message_id"] == msg_id

        done_payload = next(p for n, p in events if n == "qa.done")
        assert done_payload["status"] == "completed"
        assert "[1]" in done_payload["answer"]
        assert "[9]" not in done_payload["answer"]
        assert fake_summarizer.calls == 1

        history_res = await client.get(f"/api/documents/{doc_id}/qa")
        assert history_res.status_code == 200
        history = history_res.json()
        assert len(history) == 1
        assert history[0]["id"] == msg_id
        assert history[0]["status"] == "completed"
        assert len(history[0]["citations"]) == 1
    finally:
        processing_router._job_subscribers.discard(sub_queue)


async def test_post_qa_abstains_without_calling_llm(qa_env: Any) -> None:
    client, session_factory, fake_embedder, fake_summarizer = qa_env
    fake_embedder.query_vec = [0.0, 1.0]

    async with session_factory() as db:
        doc = Document(
            source_type="raw",
            cleaned_text="ATP powers cells. Mitochondria produce ATP.",
            token_count=6,
        )
        db.add(doc)
        await db.commit()
        doc_id = doc.id

    sub_queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=64)
    processing_router._job_subscribers.add(sub_queue)
    try:
        res = await client.post(f"/api/documents/{doc_id}/qa", json={"question": "Pizza toppings?"})
        assert res.status_code == 202
        msg_id = res.json()["message_id"]

        done_payload: dict[str, Any] | None = None
        for _ in range(20):
            evt = await asyncio.wait_for(sub_queue.get(), timeout=2.0)
            if evt.get("_event") == "qa.done" and evt.get("message_id") == msg_id:
                done_payload = evt
                break

        assert done_payload is not None
        assert done_payload["status"] == "abstained"
        assert done_payload["answer"] == ABSTENTION_ANSWER
        assert fake_summarizer.calls == 0
    finally:
        processing_router._job_subscribers.discard(sub_queue)


async def test_post_qa_offline_model_emits_model_unavailable(qa_env: Any) -> None:
    client, session_factory, fake_embedder, _ = qa_env
    fake_embedder.fail = True

    async with session_factory() as db:
        doc = Document(
            source_type="raw",
            cleaned_text="ATP powers cells.",
            token_count=3,
        )
        db.add(doc)
        await db.commit()
        doc_id = doc.id

    sub_queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=64)
    processing_router._job_subscribers.add(sub_queue)
    try:
        res = await client.post(
            f"/api/documents/{doc_id}/qa", json={"question": "What powers cells?"}
        )
        assert res.status_code == 202
        msg_id = res.json()["message_id"]

        error_payload: dict[str, Any] | None = None
        for _ in range(20):
            evt = await asyncio.wait_for(sub_queue.get(), timeout=2.0)
            if evt.get("_event") == "qa.error" and evt.get("message_id") == msg_id:
                error_payload = evt
                break

        assert error_payload is not None
        assert error_payload["code"] == "MODEL_UNAVAILABLE"

        async with session_factory() as db:
            msg = await db.get(QaMessage, msg_id)
            assert msg is not None
            assert msg.status == "failed"
    finally:
        processing_router._job_subscribers.discard(sub_queue)


async def test_post_qa_dedupe_and_queue_cap_429(qa_env: Any) -> None:
    client, session_factory, _, _ = qa_env

    async with session_factory() as db:
        doc = Document(source_type="raw", cleaned_text="Some valid content.", token_count=3)
        db.add(doc)
        await db.commit()
        doc_id = doc.id

    # Hold the shared model lock so requests stay queued.
    async with model_queue.lock:
        first = await client.post(
            f"/api/documents/{doc_id}/qa", json={"question": "Same question?"}
        )
        assert first.status_code == 202
        first_id = first.json()["message_id"]

        dup = await client.post(
            f"/api/documents/{doc_id}/qa", json={"question": "  Same question?  "}
        )
        assert dup.status_code == 202
        assert dup.json()["deduped"] is True
        assert dup.json()["message_id"] == first_id

        for i in range(4):
            r = await client.post(f"/api/documents/{doc_id}/qa", json={"question": f"Unique Q{i}?"})
            assert r.status_code == 202

        full = await client.post(f"/api/documents/{doc_id}/qa", json={"question": "Overflow Q?"})
        assert full.status_code == 429

        # Deleting the document removes its queued entries.
        del_res = await client.delete(f"/api/documents/{doc_id}")
        assert del_res.status_code == 204
        assert model_queue.pending_count() == 0


async def test_startup_recovery_marks_stuck_rows_failed(tmp_path: Path) -> None:
    engine = create_engine(f"sqlite+aiosqlite:///{tmp_path / 'qa_recover.db'}")
    try:
        await init_db(engine)
        session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with session_factory() as db:
            doc = Document(source_type="raw", cleaned_text="Text.", token_count=1)
            db.add(doc)
            await db.flush()
            db.add_all(
                [
                    QaMessage(id="stuck-q", doc_id=doc.id, question="Q1?", status="queued"),
                    QaMessage(id="stuck-r", doc_id=doc.id, question="Q2?", status="running"),
                    QaMessage(
                        id="done-1", doc_id=doc.id, question="Q3?", answer="Ok.", status="completed"
                    ),
                ]
            )
            await db.commit()

        count = await recover_stuck_qa_messages(session_factory)
        assert count == 2

        async with session_factory() as db:
            rows = {r.id: r for r in (await db.scalars(select(QaMessage))).all()}
            assert rows["stuck-q"].status == "failed"
            assert rows["stuck-q"].answer == "Interrupted by server restart"
            assert rows["stuck-r"].status == "failed"
            assert rows["done-1"].status == "completed"
    finally:
        await engine.dispose()
