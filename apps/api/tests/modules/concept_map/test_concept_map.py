"""Tests for Feature 4 (Interactive Concept Map) service logic and HTTP endpoints."""

from collections.abc import AsyncGenerator

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from autumn_api.core.database import create_engine, get_db, init_db
from autumn_api.main import app
from autumn_api.modules.concept_map.models import ConceptEdge, ConceptNode
from autumn_api.modules.concept_map.service import (
    SentenceRecord,
    build_concept_edges,
    match_sentences_for_keyword,
)
from autumn_api.modules.processing.models import Document, Sentence

_SAMPLE_ARTICLE = (
    "Neuroplasticity allows the human brain to reorganize neural pathways after learning "
    "and new experiences throughout adult life. "
    "Metacognition refers to awareness of one's own thought processes and problem-solving "
    "strategies during complex study tasks. "
    "Active recall strengthens memory consolidation more effectively than passive rereading "
    "of textbook chapters. "
    "Spaced repetition schedules review intervals so long-term memory retention grows with "
    "minimal study fatigue. "
    "When learners combine active recall with spaced repetition, neuroplasticity reinforces "
    "durable synaptic connections. "
    "Cognitive regulation helps students monitor comprehension, adjust reading speed, and "
    "evaluate problem-solving outcomes accurately. "
    "Metamemory involves knowing how memory works and selecting mnemonic strategies that match "
    "the difficulty of the material. "
    "Research shows that both metacognition and cognitive regulation play central roles in "
    "transferable knowledge and independent learning."
)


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
        app.dependency_overrides.clear()
        await test_engine.dispose()


async def _seed_document(
    session_factory: async_sessionmaker[AsyncSession],
    *,
    cleaned_text: str,
    sentences: list[tuple[int, str, float, bool]] | None = None,
) -> int:
    async with session_factory() as session:
        doc = Document(
            source_type="raw",
            source_ref=None,
            cleaned_text=cleaned_text,
            token_count=len(cleaned_text.split()),
        )
        session.add(doc)
        await session.flush()
        if sentences:
            for idx, text, score, is_selected in sentences:
                session.add(
                    Sentence(
                        doc_id=doc.id,
                        sentence_index=idx,
                        text=text,
                        score=score,
                        is_selected=is_selected,
                    )
                )
        await session.commit()
        return doc.id


def test_build_concept_edges_computes_exact_weight_and_respects_cap() -> None:
    # Build 12 nodes that all share sentence 1, creating a complete graph (degree 11 each).
    nodes = [(node_id, {1, 2} if node_id <= 3 else {1}) for node_id in range(1, 13)]
    edges = build_concept_edges(nodes, max_edges_per_node=10)

    degree: dict[int, int] = {}
    for source_id, target_id, weight in edges:
        degree[source_id] = degree.get(source_id, 0) + 1
        degree[target_id] = degree.get(target_id, 0) + 1
        if source_id <= 3 and target_id <= 3:
            assert weight == 2
        else:
            assert weight == 1

    assert all(count <= 10 for count in degree.values())
    # Strongest weight-2 pairs must be preserved.
    pair_weights = {(s, t): w for s, t, w in edges}
    assert pair_weights[(1, 2)] == 2
    assert pair_weights[(1, 3)] == 2
    assert pair_weights[(2, 3)] == 2


def test_match_sentences_orders_by_score_desc_and_caps_top_three() -> None:
    records = [
        SentenceRecord(id=10, sentence_index=0, text="Memory fades quickly.", score=0.3),
        SentenceRecord(id=11, sentence_index=1, text="Active memory recall helps.", score=0.9),
        SentenceRecord(id=12, sentence_index=2, text="Long-term memory builds.", score=0.7),
        SentenceRecord(id=13, sentence_index=3, text="Working memory is finite.", score=0.9),
    ]
    all_ids, top_three = match_sentences_for_keyword("memory", records, top_k=3)

    assert all_ids == [11, 13, 12, 10]
    assert [row.id for row in top_three] == [11, 13, 12]


async def test_concept_map_unknown_doc_returns_404(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/documents/9999/concept-map")
    assert response.status_code == 404


async def test_concept_map_generates_nodes_center_and_caches(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    saved_sentences: list[tuple[int, str, float, bool]] = [
        (0, sentence.strip() + ".", 1.0 - idx * 0.05, True)
        for idx, sentence in enumerate(_SAMPLE_ARTICLE.split("."))
        if sentence.strip()
    ]
    doc_id = await _seed_document(
        db_override,
        cleaned_text=_SAMPLE_ARTICLE,
        sentences=saved_sentences,
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        first = await client.get(f"/api/documents/{doc_id}/concept-map")
        second = await client.get(f"/api/documents/{doc_id}/concept-map")

    assert first.status_code == 200
    assert second.status_code == 200

    data = first.json()
    assert data["doc_id"] == doc_id
    assert 8 <= len(data["nodes"]) <= 12
    assert sum(1 for node in data["nodes"] if node["is_center"]) == 1
    for node in data["nodes"]:
        assert len(node["label"]) >= 3
        assert 0.0 < node["score"] <= 1.0
        assert len(node["sentences"]) <= 3

    # Repeated GET must return the exact same cached rows.
    assert second.json() == data

    async with db_override() as session:
        node_count = await session.scalar(
            select(func.count()).select_from(ConceptNode).where(ConceptNode.doc_id == doc_id)
        )
        edge_count = await session.scalar(
            select(func.count()).select_from(ConceptEdge).where(ConceptEdge.doc_id == doc_id)
        )
    assert node_count == len(data["nodes"])
    assert edge_count == len(data["edges"])


async def test_concept_map_triggers_sentence_extractor_fallback_when_sentences_empty(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    doc_id = await _seed_document(db_override, cleaned_text=_SAMPLE_ARTICLE, sentences=None)

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get(f"/api/documents/{doc_id}/concept-map")

    assert response.status_code == 200
    data = response.json()
    assert len(data["nodes"]) >= 3

    async with db_override() as session:
        sentence_count = await session.scalar(
            select(func.count()).select_from(Sentence).where(Sentence.doc_id == doc_id)
        )
    assert sentence_count is not None
    assert sentence_count > 0


async def test_concept_map_sparse_text_returns_empty_map_without_persisting(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    doc_id = await _seed_document(
        db_override,
        cleaned_text="Hello world.",
        sentences=None,
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get(f"/api/documents/{doc_id}/concept-map")

    assert response.status_code == 200
    assert response.json() == {"doc_id": doc_id, "nodes": [], "edges": []}

    async with db_override() as session:
        node_count = await session.scalar(
            select(func.count()).select_from(ConceptNode).where(ConceptNode.doc_id == doc_id)
        )
        edge_count = await session.scalar(
            select(func.count()).select_from(ConceptEdge).where(ConceptEdge.doc_id == doc_id)
        )
    assert node_count == 0
    assert edge_count == 0
