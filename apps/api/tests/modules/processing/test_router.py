"""API tests for /api/documents endpoints and dependency availability."""

import importlib
from collections.abc import AsyncGenerator

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from autumn_api.core.database import create_engine, get_db, init_db
from autumn_api.main import app
from autumn_api.modules.processing.models import Document, Summary
from autumn_api.modules.processing.providers import LocalAIUnavailableError
from autumn_api.modules.processing.router import get_summarizer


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


async def test_documents_crud_endpoints(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    async with db_override() as session:
        doc = Document(
            source_type="raw",
            source_ref=None,
            cleaned_text="Active recall improves memory.",
            token_count=4,
        )
        session.add(doc)
        await session.flush()
        session.add(Summary(doc_id=doc.id, content="Active recall helps memory."))
        await session.commit()

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        list_resp = await client.get("/api/documents")
        assert list_resp.status_code == 200
        docs = list_resp.json()
        assert len(docs) == 1
        assert docs[0]["source_type"] == "raw"

        detail_resp = await client.get("/api/documents/1")
        assert detail_resp.status_code == 200
        assert detail_resp.json()["summary"] == "Active recall helps memory."

        del_resp = await client.delete("/api/documents/1")
        assert del_resp.status_code == 204

        missing_resp = await client.get("/api/documents/1")
        assert missing_resp.status_code == 404


async def test_summary_endpoint_returns_503_when_local_ai_missing(
    monkeypatch: pytest.MonkeyPatch,
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    def raise_unavailable() -> None:
        raise LocalAIUnavailableError("Local AI dependencies are not installed.")

    processing_router = importlib.import_module("autumn_api.modules.processing.router")
    monkeypatch.setattr(processing_router, "get_local_embedder", raise_unavailable)
    app.dependency_overrides[get_summarizer] = lambda: object()

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            response = await client.post("/api/summary", json={"text": "Hello world."})
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 503
