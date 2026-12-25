"""Async SQLite database engine, session factory, and base model."""

from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

from sqlalchemy import event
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


def _configure_sqlite_connection(dbapi_connection: Any, _connection_record: Any) -> None:
    """Enable WAL mode and foreign keys on SQLite connections."""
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
    """Create all database tables if they do not exist."""
    import autumn_api.modules.concept_map.models
    import autumn_api.modules.processing.models
    import autumn_api.modules.quiz.models  # noqa: F401

    active_engine = target_engine or engine
    async with active_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Yield an async database session and roll back on unhandled errors."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
