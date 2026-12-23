"""Real-model smoke test using local ONNX distilbart-cnn-6-6 and all-MiniLM-L6-v2."""

from collections.abc import AsyncGenerator
from pathlib import Path

import httpx
import pytest
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from autumn_api.core.config import get_settings
from autumn_api.core.database import create_engine, get_db, init_db
from autumn_api.main import app
from autumn_api.modules.processing.models import Job, Summary
from tests.modules.processing.test_summary_router import _parse_sse


async def test_summary_real_models_smoke() -> None:
    """End-to-end smoke test against real distilbart-cnn-6-6 and all-MiniLM-L6-v2 ONNX models."""
    models_dir = Path(get_settings().models_dir)
    if (
        not (models_dir / "distilbart-cnn-6-6").exists()
        or not (models_dir / "all-MiniLM-L6-v2").exists()
    ):
        pytest.skip("Local ONNX models not downloaded")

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
        sample_text = (
            "Spaced repetition is a learning technique that incorporates increasing intervals "
            "of time between subsequent review of previously learned material to exploit the "
            "psychological spacing effect. Research in cognitive psychology demonstrates that "
            "active recall combined with spaced practice significantly outperforms passive "
            "rereading for long-term retention and transfer of knowledge."
        )
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver", timeout=60.0
        ) as client:
            resp = await client.post(
                "/api/summary",
                json={"source_type": "raw", "text": sample_text},
            )
        assert resp.status_code == 200
        events = _parse_sse(resp.text)
        event_names = [name for name, _ in events]
        assert "summary results" in event_names
        assert event_names[-1] == "Indexing complete"

        summary_text = str(dict(events)["summary results"]["summary"])
        assert len(summary_text) > 10

        async with session_factory() as session:
            summary_row = (await session.scalars(select(Summary))).one()
            job_row = (await session.scalars(select(Job))).one()
            vec_count = (await session.execute(text("SELECT COUNT(*) FROM vec_chunk"))).scalar_one()
            assert summary_row.content == summary_text
            assert job_row.status == "completed"
            assert vec_count == 1
    finally:
        app.dependency_overrides.pop(get_db, None)
        await test_engine.dispose()
