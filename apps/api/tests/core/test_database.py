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
