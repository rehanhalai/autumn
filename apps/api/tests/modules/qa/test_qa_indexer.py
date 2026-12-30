"""Tests for QA chunking and atomic lazy indexing."""

import asyncio
from pathlib import Path

import pytest
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from autumn_api.core.database import create_engine, init_db
from autumn_api.modules.processing.models import Document
from autumn_api.modules.qa.models import QaChunk
from autumn_api.modules.qa.qa_indexer import (
    ModelUnavailableError,
    build_overlapping_chunks,
    ensure_document_indexed,
    get_local_embedder,
)


class _FakeEmbedder:
    def __init__(self, *, fail: bool = False) -> None:
        self.fail = fail
        self.calls: list[list[str]] = []

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        self.calls.append(list(texts))
        if self.fail:
            raise ModelUnavailableError("Embedding model not found locally.")
        return [[1.0, 0.0, 0.0] for _ in texts]

    def embed_query(self, query: str) -> list[float]:
        return [1.0, 0.0, 0.0]


def test_build_overlapping_chunks_respects_abbreviations_and_offsets() -> None:
    doc = (
        "Dr. Smith studied cells, e.g. neurons vs. glia. "
        "J. Doe confirmed the membrane potential. "
        "The third sentence explains ion channels in detail. "
        "The fourth sentence describes synaptic plasticity. "
        "The fifth sentence covers long-term potentiation. "
        "The sixth sentence summarizes memory consolidation."
    )
    chunks = build_overlapping_chunks(doc)
    assert len(chunks) >= 2
    assert chunks[0].chunk_index == 0
    assert chunks[1].chunk_index == 1
    assert "Dr. Smith" in chunks[0].text
    assert "e.g. neurons vs. glia." in chunks[0].text
    for chunk in chunks:
        assert doc[chunk.char_start : chunk.char_end] == chunk.text
    # 1-sentence overlap: last sentence of chunk 0 appears at start of chunk 1.
    assert chunks[0].text.split(".")[-2].strip() in chunks[1].text


def test_build_overlapping_chunks_handles_tiny_and_empty_docs() -> None:
    assert build_overlapping_chunks("   \n\t  ") == []

    tiny = "One short sentence. And a second one."
    chunks = build_overlapping_chunks(tiny)
    assert len(chunks) == 1
    assert chunks[0].chunk_index == 0
    assert chunks[0].text == tiny
    assert chunks[0].char_start == 0
    assert chunks[0].char_end == len(tiny)


async def test_ensure_document_indexed_empty_doc_marks_ready(tmp_path: Path) -> None:
    engine = create_engine(f"sqlite+aiosqlite:///{tmp_path / 'qa_empty.db'}")
    try:
        await init_db(engine)
        session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with session_factory() as db:
            doc = Document(source_type="raw", cleaned_text="   ", token_count=0)
            db.add(doc)
            await db.commit()
            doc_id = doc.id

        embedder = _FakeEmbedder()
        indexed = await ensure_document_indexed(doc_id, session_factory, embedder)
        assert indexed is False

        async with session_factory() as db:
            refreshed = await db.get(Document, doc_id)
            assert refreshed is not None
            assert refreshed.qa_index_status == "ready"
            chunks = (await db.scalars(select(QaChunk).where(QaChunk.doc_id == doc_id))).all()
            assert chunks == []
    finally:
        await engine.dispose()


async def test_ensure_document_indexed_atomic_and_failure_status(tmp_path: Path) -> None:
    engine = create_engine(f"sqlite+aiosqlite:///{tmp_path / 'qa_atomic.db'}")
    try:
        await init_db(engine)
        session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with session_factory() as db:
            doc = Document(
                source_type="raw",
                cleaned_text="First sentence here. Second sentence here. Third sentence here.",
                token_count=9,
            )
            db.add(doc)
            await db.commit()
            doc_id = doc.id

        # Failure leaves zero chunks and marks status = failed.
        with pytest.raises(ModelUnavailableError):
            await ensure_document_indexed(doc_id, session_factory, _FakeEmbedder(fail=True))

        async with session_factory() as db:
            refreshed = await db.get(Document, doc_id)
            assert refreshed is not None
            assert refreshed.qa_index_status == "failed"
            assert (await db.scalars(select(QaChunk).where(QaChunk.doc_id == doc_id))).all() == []

        # Retry succeeds atomically and syncs FTS5.
        embedder = _FakeEmbedder()
        did_index = await ensure_document_indexed(doc_id, session_factory, embedder)
        assert did_index is True

        async with session_factory() as db:
            refreshed = await db.get(Document, doc_id)
            assert refreshed is not None
            assert refreshed.qa_index_status == "ready"
            chunks = (await db.scalars(select(QaChunk).where(QaChunk.doc_id == doc_id))).all()
            assert len(chunks) == 1
            fts = (
                await db.execute(
                    text(
                        "SELECT text FROM qa_chunks_fts "
                        "WHERE qa_chunks_fts MATCH 'Second' AND doc_id = :id"
                    ),
                    {"id": doc_id},
                )
            ).fetchall()
            assert len(fts) == 1
    finally:
        await engine.dispose()


async def test_ensure_document_indexed_serializes_concurrent_calls(tmp_path: Path) -> None:
    engine = create_engine(f"sqlite+aiosqlite:///{tmp_path / 'qa_lock.db'}")
    try:
        await init_db(engine)
        session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with session_factory() as db:
            doc = Document(
                source_type="raw",
                cleaned_text="Sentence one. Sentence two. Sentence three.",
                token_count=6,
            )
            db.add(doc)
            await db.commit()
            doc_id = doc.id

        embedder = _FakeEmbedder()
        results = await asyncio.gather(
            ensure_document_indexed(doc_id, session_factory, embedder),
            ensure_document_indexed(doc_id, session_factory, embedder),
        )
        assert sorted(results) == [False, True]
        assert len(embedder.calls) == 1
    finally:
        await engine.dispose()


def test_get_local_embedder_raises_model_unavailable_when_missing(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("AUTUMN_MODELS_DIR", str(tmp_path / "empty_models"))
    from autumn_api.core.config import get_settings

    get_settings.cache_clear()
    try:
        with pytest.raises(ModelUnavailableError):
            get_local_embedder()
    finally:
        get_settings.cache_clear()
