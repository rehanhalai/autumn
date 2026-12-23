"""Async SQLite database engine, session factory, and base model."""

from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

import sqlite_vec
from sqlalchemy import event, text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from autumn_api.core.config import get_settings


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models."""


def _unwrap_sqlite_connection(dbapi_connection: Any) -> Any:
    """Unwrap SQLAlchemy/aiosqlite connection wrappers to the raw sqlite3 connection."""
    conn = dbapi_connection
    if hasattr(conn, "driver_connection"):
        conn = conn.driver_connection
    elif hasattr(conn, "_connection"):
        conn = conn._connection
    if hasattr(conn, "_conn"):
        conn = conn._conn
    return conn


def _configure_sqlite_connection(dbapi_connection: Any, _connection_record: Any) -> None:
    """Enable WAL mode, foreign keys, and sqlite-vec on SQLite connections."""
    raw_conn = _unwrap_sqlite_connection(dbapi_connection)
    raw_conn.enable_load_extension(True)
    sqlite_vec.load(raw_conn)
    raw_conn.enable_load_extension(False)

    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def ensure_sqlite_directory(database_url: str) -> None:
    """Create the parent directory for file-backed SQLite databases."""
    url = make_url(database_url)
    if url.drivername.startswith("sqlite") and url.database and url.database != ":memory:":
        Path(url.database).parent.mkdir(parents=True, exist_ok=True)


def create_engine(database_url: str | None = None) -> AsyncEngine:
    """Create an async SQLAlchemy engine configured for SQLite."""
    url = database_url or get_settings().database_url
    ensure_sqlite_directory(url)
    is_sqlite = make_url(url).drivername.startswith("sqlite")
    connect_args = {"check_same_thread": False} if is_sqlite else {}
    async_engine = create_async_engine(url, echo=False, connect_args=connect_args)
    if is_sqlite:
        event.listen(async_engine.sync_engine, "connect", _configure_sqlite_connection)
    return async_engine


engine = create_engine()
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def init_db(target_engine: AsyncEngine | None = None) -> None:
    """Create all database tables and vec_chunk virtual table if they do not exist."""
    import autumn_api.modules.processing.models  # noqa: F401

    active_engine = target_engine or engine
    async with active_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.execute(
            text(
                "CREATE VIRTUAL TABLE IF NOT EXISTS vec_chunk USING vec0("
                "id INTEGER PRIMARY KEY, "
                "chunk_id INTEGER, "
                "embedding float[384]"
                ")"
            )
        )


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Yield an async database session and roll back on unhandled errors."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
