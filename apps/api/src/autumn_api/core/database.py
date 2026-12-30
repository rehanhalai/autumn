"""Async SQLite database engine, session factory, and base model."""

from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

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
    """Create all database tables, FTS5 virtual tables, triggers, and lightweight migrations."""
    import autumn_api.modules.concept_map.models
    import autumn_api.modules.processing.models
    import autumn_api.modules.qa.models
    import autumn_api.modules.quiz.models  # noqa: F401

    active_engine = target_engine or engine
    is_sqlite = active_engine.dialect.name == "sqlite"
    async with active_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        if not is_sqlite:
            return

        columns_rows = (await conn.execute(text("PRAGMA table_info(documents)"))).fetchall()
        column_names = {row[1] for row in columns_rows}
        if "qa_index_status" not in column_names:
            await conn.execute(
                text(
                    "ALTER TABLE documents "
                    "ADD COLUMN qa_index_status TEXT NOT NULL DEFAULT 'unindexed'"
                )
            )

        await conn.execute(
            text(
                """
                CREATE VIRTUAL TABLE IF NOT EXISTS qa_chunks_fts USING fts5(
                    doc_id UNINDEXED,
                    text,
                    content='qa_chunks',
                    content_rowid='id',
                    tokenize='porter unicode61'
                )
                """
            )
        )
        await conn.execute(
            text(
                """
                CREATE TRIGGER IF NOT EXISTS qa_chunks_ai AFTER INSERT ON qa_chunks BEGIN
                    INSERT INTO qa_chunks_fts(rowid, doc_id, text)
                    VALUES (new.id, new.doc_id, new.text);
                END
                """
            )
        )
        await conn.execute(
            text(
                """
                CREATE TRIGGER IF NOT EXISTS qa_chunks_ad AFTER DELETE ON qa_chunks BEGIN
                    INSERT INTO qa_chunks_fts(qa_chunks_fts, rowid, doc_id, text)
                    VALUES ('delete', old.id, old.doc_id, old.text);
                END
                """
            )
        )
        await conn.execute(
            text(
                """
                CREATE TRIGGER IF NOT EXISTS documents_reset_qa_index_status
                AFTER UPDATE OF cleaned_text ON documents
                WHEN OLD.cleaned_text != NEW.cleaned_text
                BEGIN
                    UPDATE documents SET qa_index_status = 'unindexed' WHERE id = NEW.id;
                END
                """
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
