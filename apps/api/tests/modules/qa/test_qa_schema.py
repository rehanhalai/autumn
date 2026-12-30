"""Tests for QA SQLite schema, FTS5 triggers, FK cascades, and status reset."""

import struct
from pathlib import Path

from sqlalchemy import text

from autumn_api.core.database import create_engine, init_db


def _pack_vec(values: list[float]) -> bytes:
    return struct.pack(f"<{len(values)}f", *values)


async def test_qa_schema_fts_triggers_and_fk_cascade(tmp_path: Path) -> None:
    db_path = tmp_path / "autumn_qa_schema.db"
    engine = create_engine(f"sqlite+aiosqlite:///{db_path}")
    try:
        await init_db(engine)

        async with engine.begin() as conn:
            fk = (await conn.execute(text("PRAGMA foreign_keys"))).scalar_one()
            assert fk == 1

            doc_id = (
                await conn.execute(
                    text(
                        "INSERT INTO documents "
                        "(source_type, cleaned_text, token_count, created_at, updated_at) "
                        "VALUES ('raw', 'Alpha beta gamma.', 3, "
                        "CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
                    )
                )
            ).lastrowid
            assert doc_id is not None

            status = (
                await conn.execute(
                    text("SELECT qa_index_status FROM documents WHERE id = :id"),
                    {"id": doc_id},
                )
            ).scalar_one()
            assert status == "unindexed"

            # Insert chunk -> AFTER INSERT trigger syncs qa_chunks_fts.
            await conn.execute(
                text(
                    "INSERT INTO qa_chunks "
                    "(doc_id, chunk_index, text, char_start, char_end, embedding, created_at) "
                    "VALUES (:doc_id, 0, 'Quantum entanglement connects particles.', "
                    "0, 38, :emb, CURRENT_TIMESTAMP)"
                ),
                {"doc_id": doc_id, "emb": _pack_vec([1.0, 0.0])},
            )
            hits = (
                await conn.execute(
                    text(
                        "SELECT text FROM qa_chunks_fts "
                        "WHERE qa_chunks_fts MATCH 'quantum' AND doc_id = :doc_id"
                    ),
                    {"doc_id": doc_id},
                )
            ).fetchall()
            assert len(hits) == 1

            # Insert qa_messages row.
            await conn.execute(
                text(
                    "INSERT INTO qa_messages "
                    "(id, doc_id, question, status, created_at, updated_at) "
                    "VALUES ('msg-1', :doc_id, 'What connects particles?', 'queued', "
                    "CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
                ),
                {"doc_id": doc_id},
            )

            # Reset qa_index_status when cleaned_text changes.
            await conn.execute(
                text("UPDATE documents SET qa_index_status = 'ready' WHERE id = :id"),
                {"id": doc_id},
            )
            await conn.execute(
                text("UPDATE documents SET cleaned_text = 'Updated text.' WHERE id = :id"),
                {"id": doc_id},
            )
            reset_status = (
                await conn.execute(
                    text("SELECT qa_index_status FROM documents WHERE id = :id"),
                    {"id": doc_id},
                )
            ).scalar_one()
            assert reset_status == "unindexed"

            # Delete document -> CASCADE deletes qa_chunks + qa_messages, trigger deletes FTS row.
            await conn.execute(text("DELETE FROM documents WHERE id = :id"), {"id": doc_id})

            chunk_count = (await conn.execute(text("SELECT COUNT(*) FROM qa_chunks"))).scalar_one()
            msg_count = (await conn.execute(text("SELECT COUNT(*) FROM qa_messages"))).scalar_one()
            fts_hits = (
                await conn.execute(
                    text("SELECT rowid FROM qa_chunks_fts WHERE qa_chunks_fts MATCH 'quantum'")
                )
            ).fetchall()
            assert chunk_count == 0
            assert msg_count == 0
            assert fts_hits == []
    finally:
        await engine.dispose()


async def test_init_db_migrates_existing_documents_without_qa_index_status(tmp_path: Path) -> None:
    db_path = tmp_path / "legacy.db"
    engine = create_engine(f"sqlite+aiosqlite:///{db_path}")
    try:
        async with engine.begin() as conn:
            await conn.execute(
                text(
                    "CREATE TABLE documents ("
                    "id INTEGER PRIMARY KEY AUTOINCREMENT, "
                    "content_hash VARCHAR(64), "
                    "source_type VARCHAR(16) NOT NULL, "
                    "source_ref TEXT, "
                    "cleaned_text TEXT NOT NULL, "
                    "token_count INTEGER NOT NULL, "
                    "created_at DATETIME DEFAULT CURRENT_TIMESTAMP, "
                    "updated_at DATETIME DEFAULT CURRENT_TIMESTAMP"
                    ")"
                )
            )
            await conn.execute(
                text(
                    "INSERT INTO documents (source_type, cleaned_text, token_count) "
                    "VALUES ('raw', 'Old doc.', 2)"
                )
            )

        await init_db(engine)

        async with engine.begin() as conn:
            status = (
                await conn.execute(text("SELECT qa_index_status FROM documents LIMIT 1"))
            ).scalar_one()
            assert status == "unindexed"
    finally:
        await engine.dispose()
