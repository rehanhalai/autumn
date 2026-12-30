"""Tests for FTS5 query sanitization, doc_id scoping, abstention gate, and RRF retrieval."""

from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from autumn_api.core.database import create_engine, init_db
from autumn_api.modules.processing.models import Document
from autumn_api.modules.qa.models import QaChunk
from autumn_api.modules.qa.qa_indexer import pack_embedding
from autumn_api.modules.qa.qa_retriever import (
    DEFAULT_MIN_COSINE_SIM,
    retrieve_chunks,
    sanitize_fts_query,
)


class _MappingEmbedder:
    def __init__(self, query_vec: list[float]) -> None:
        self.query_vec = query_vec
        self.last_query: str | None = None

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self.query_vec for _ in texts]

    def embed_query(self, query: str) -> list[float]:
        self.last_query = query
        return self.query_vec


def test_sanitize_fts_query_strips_special_chars_and_reserved_operators() -> None:
    assert sanitize_fts_query('foo"bar: AND (baz OR NOT near) -test +x*') == "foo bar baz test x"
    assert sanitize_fts_query("AND OR NOT NEAR \" ' : ( ) * + -") == ""
    assert sanitize_fts_query("  What's   gradient-descent?  ") == "What s gradient descent"


async def test_retrieve_scopes_doc_id_before_limit(tmp_path: Path) -> None:
    engine = create_engine(f"sqlite+aiosqlite:///{tmp_path / 'ret_scope.db'}")
    try:
        await init_db(engine)
        session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with session_factory() as db:
            other_doc = Document(source_type="raw", cleaned_text="other", token_count=1)
            target_doc = Document(source_type="raw", cleaned_text="target", token_count=1)
            db.add_all([other_doc, target_doc])
            await db.flush()

            # Insert 15 strongly matching chunks in OTHER doc so global LIMIT 10 would hide target.
            for idx in range(15):
                db.add(
                    QaChunk(
                        doc_id=other_doc.id,
                        chunk_index=idx,
                        text=f"quantum quantum quantum fact {idx}",
                        char_start=0,
                        char_end=20,
                        embedding=pack_embedding([1.0, 0.0]),
                    )
                )
            db.add(
                QaChunk(
                    doc_id=target_doc.id,
                    chunk_index=0,
                    text="quantum target answer",
                    char_start=0,
                    char_end=21,
                    embedding=pack_embedding([0.9, 0.1]),
                )
            )
            await db.commit()
            target_doc_id = target_doc.id

        embedder = _MappingEmbedder([1.0, 0.0])
        async with session_factory() as db:
            result = await retrieve_chunks(
                target_doc_id,
                "quantum",
                db,
                embedder,
                min_cosine_sim=0.5,
            )
        assert result.abstained is False
        assert len(result.chunks) == 1
        assert result.chunks[0].text == "quantum target answer"
        assert embedder.last_query == "quantum"
    finally:
        await engine.dispose()


async def test_retrieve_abstains_on_raw_cosine_before_rrf(tmp_path: Path) -> None:
    engine = create_engine(f"sqlite+aiosqlite:///{tmp_path / 'ret_abstain.db'}")
    try:
        await init_db(engine)
        session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with session_factory() as db:
            doc = Document(source_type="raw", cleaned_text="text", token_count=1)
            db.add(doc)
            await db.flush()
            db.add(
                QaChunk(
                    doc_id=doc.id,
                    chunk_index=0,
                    text="pizza recipe with mozzarella and basil",
                    char_start=0,
                    char_end=38,
                    embedding=pack_embedding([1.0, 0.0]),
                )
            )
            await db.commit()
            doc_id = doc.id

        # Exact keyword match in BM25, but orthogonal vector (cosine = 0.0 < threshold).
        embedder = _MappingEmbedder([0.0, 1.0])
        async with session_factory() as db:
            result = await retrieve_chunks(
                doc_id,
                "pizza recipe",
                db,
                embedder,
                min_cosine_sim=DEFAULT_MIN_COSINE_SIM,
            )
        assert result.abstained is True
        assert result.max_cosine_sim == 0.0
    finally:
        await engine.dispose()


async def test_retrieve_vector_only_when_sanitized_fts_empty(tmp_path: Path) -> None:
    engine = create_engine(f"sqlite+aiosqlite:///{tmp_path / 'ret_vec.db'}")
    try:
        await init_db(engine)
        session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with session_factory() as db:
            doc = Document(source_type="raw", cleaned_text="text", token_count=1)
            db.add(doc)
            await db.flush()
            db.add(
                QaChunk(
                    doc_id=doc.id,
                    chunk_index=0,
                    text="Neural networks learn representations.",
                    char_start=0,
                    char_end=38,
                    embedding=pack_embedding([1.0, 0.0]),
                )
            )
            await db.commit()
            doc_id = doc.id

        embedder = _MappingEmbedder([1.0, 0.0])
        async with session_factory() as db:
            result = await retrieve_chunks(
                doc_id,
                "AND OR NOT ***",
                db,
                embedder,
                min_cosine_sim=0.5,
            )
        assert result.abstained is False
        assert len(result.chunks) == 1
        assert result.chunks[0].chunk_index == 0
    finally:
        await engine.dispose()


async def test_retrieve_abstains_immediately_for_empty_index(tmp_path: Path) -> None:
    engine = create_engine(f"sqlite+aiosqlite:///{tmp_path / 'ret_empty.db'}")
    try:
        await init_db(engine)
        session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with session_factory() as db:
            doc = Document(
                source_type="raw", cleaned_text="", token_count=0, qa_index_status="ready"
            )
            db.add(doc)
            await db.commit()
            doc_id = doc.id

        embedder = _MappingEmbedder([1.0, 0.0])
        async with session_factory() as db:
            result = await retrieve_chunks(doc_id, "anything", db, embedder)
        assert result.abstained is True
        assert result.chunks == []
    finally:
        await engine.dispose()
