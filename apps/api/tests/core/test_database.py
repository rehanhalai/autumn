"""Tests for async SQLite database configuration."""

from pathlib import Path

import pytest
from sqlalchemy import text

from autumn_api.core.database import create_engine, ensure_sqlite_directory, init_db


async def test_in_memory_sqlite_foreign_keys_enabled() -> None:
    """SQLite connections enable foreign_keys pragma."""
    test_engine = create_engine("sqlite+aiosqlite:///:memory:")
    try:
        async with test_engine.connect() as conn:
            result = await conn.execute(text("PRAGMA foreign_keys"))
            assert result.scalar_one() == 1
    finally:
        await test_engine.dispose()


async def test_file_sqlite_wal_mode_and_init(tmp_path: Path) -> None:
    """File-backed SQLite enables WAL mode and creates parent directory."""
    db_file = tmp_path / "nested" / "test.db"
    db_url = f"sqlite+aiosqlite:///{db_file}"
    ensure_sqlite_directory(db_url)
    assert db_file.parent.exists()

    test_engine = create_engine(db_url)
    try:
        await init_db(test_engine)
        async with test_engine.connect() as conn:
            result = await conn.execute(text("PRAGMA journal_mode"))
            assert result.scalar_one().lower() == "wal"
    finally:
        await test_engine.dispose()


@pytest.mark.asyncio
async def test_init_db_runs_cleanly_in_memory() -> None:
    """init_db completes without errors on an in-memory engine."""
    test_engine = create_engine("sqlite+aiosqlite:///:memory:")
    try:
        await init_db(test_engine)
    finally:
        await test_engine.dispose()


async def test_init_db_creates_schema_tables_and_vec_chunk() -> None:
    """init_db creates documents, document_chunks, summaries, jobs, and vec_chunk."""
    import sqlite_vec

    test_engine = create_engine("sqlite+aiosqlite:///:memory:")
    try:
        await init_db(test_engine)
        async with test_engine.connect() as conn:
            tables = (
                (
                    await conn.execute(
                        text(
                            "SELECT name FROM sqlite_master "
                            "WHERE type IN ('table', 'view') ORDER BY name"
                        )
                    )
                )
                .scalars()
                .all()
            )
            for required in ("documents", "document_chunks", "summaries", "jobs", "vec_chunk"):
                assert required in tables

            vec_bytes = sqlite_vec.serialize_float32([0.1] * 384)
            await conn.execute(
                text("INSERT INTO vec_chunk(chunk_id, embedding) VALUES (:chunk_id, :embedding)"),
                {"chunk_id": 1, "embedding": vec_bytes},
            )
            row = (
                await conn.execute(text("SELECT chunk_id FROM vec_chunk WHERE chunk_id = 1"))
            ).first()
            assert row is not None
            assert row[0] == 1
    finally:
        await test_engine.dispose()


async def test_orm_models_persist_document_chunks_summary_and_job() -> None:
    """ORM models match the ER schema and persist with foreign keys."""
    from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

    from autumn_api.modules.processing.models import Document, DocumentChunk, Job, Summary

    test_engine = create_engine("sqlite+aiosqlite:///:memory:")
    try:
        await init_db(test_engine)
        session_factory = async_sessionmaker(
            bind=test_engine, class_=AsyncSession, expire_on_commit=False
        )
        async with session_factory() as session:
            doc = Document(
                source_type="raw",
                source_ref=None,
                cleaned_text="Cleaned sample text.",
                token_count=4,
            )
            session.add(doc)
            await session.flush()

            chunk = DocumentChunk(
                doc_id=doc.id,
                chunk_idx=0,
                content="Cleaned sample text.",
                token_count=4,
            )
            summary = Summary(doc_id=doc.id, content="Sample summary.")
            job = Job(doc_id=doc.id, status="running")
            session.add_all([chunk, summary, job])
            await session.commit()

            assert doc.id is not None
            assert doc.created_at is not None
            assert doc.updated_at is not None
            assert chunk.id is not None
            assert summary.id is not None
            assert job.id is not None
            assert job.status == "running"
            assert job.error_msg is None
            assert job.finished_at is None
    finally:
        await test_engine.dispose()
