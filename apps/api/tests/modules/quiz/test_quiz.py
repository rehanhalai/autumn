"""Dedicated test suite for Feature 2 (Cloze Cards & Recall Quiz) HTTP seams."""

from collections.abc import AsyncGenerator

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from autumn_api.core.database import create_engine, get_db, init_db
from autumn_api.main import app
from autumn_api.modules.processing.models import Document, Sentence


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


async def test_generate_cards_from_saved_sentences_is_verbatim_and_idempotent(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    saved = [
        (
            0,
            "Neuroplasticity allows the human brain to reorganize neural pathways after learning.",
            0.95,
            True,
        ),
        (
            1,
            "Spaced repetition strengthens long term memory retention across "
            "multiple review sessions.",
            0.88,
            True,
        ),
        (
            2,
            "Active recall testing outperforms passive rereading on delayed "
            "comprehension examinations.",
            0.82,
            True,
        ),
    ]
    doc_id = await _seed_document(
        db_override,
        cleaned_text=" ".join(item[1] for item in saved),
        sentences=saved,
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        first = await client.post(f"/api/documents/{doc_id}/cards")
        second = await client.post(f"/api/documents/{doc_id}/cards")
        fetched = await client.get(f"/api/documents/{doc_id}/cards")

    assert first.status_code == 200
    assert second.status_code == 200
    assert fetched.status_code == 200

    cards = first.json()
    assert len(cards) == 3
    # Idempotency: repeat POST returns the exact same card IDs and contents
    assert second.json() == cards
    assert fetched.json() == cards

    seen_answers: set[str] = set()
    for card in cards:
        assert "_____" in card["prompt"]
        assert card["answer"]
        assert len(card["answer"]) >= 3
        assert card["answer"].lower() in card["source_text"].lower()
        assert card["status"] == "active"
        assert card["answer"].lower() not in seen_answers
        seen_answers.add(card["answer"].lower())


async def test_generate_cards_caps_at_ten_cards(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    topics = [
        (
            "Neuroplasticity allows the brain to form new synaptic connections during adulthood.",
            0.99,
        ),
        (
            "Metacognition helps students monitor and regulate their own learning "
            "strategies effectively.",
            0.97,
        ),
        (
            "Photosynthesis converts solar radiation into chemical energy inside "
            "plant chloroplasts.",
            0.95,
        ),
        (
            "Mitochondria synthesize adenosine triphosphate to fuel essential cellular operations.",
            0.93,
        ),
        (
            "Homeostasis preserves stable internal physiological conditions despite "
            "external shifts.",
            0.91,
        ),
        (
            "Cryptography protects confidential digital communication through "
            "mathematical algorithms.",
            0.89,
        ),
        (
            "Compilers translate high level programming instructions into optimized "
            "machine bytecode.",
            0.87,
        ),
        (
            "Thermodynamics governs energy conservation and entropy growth in physical systems.",
            0.85,
        ),
        (
            "Econometrics applies statistical inference to quantify real world "
            "financial relationships.",
            0.83,
        ),
        (
            "Epigenetics modifies gene expression patterns without altering underlying "
            "nucleotide sequences.",
            0.81,
        ),
        (
            "Immunology investigates defensive leukocyte responses against invading "
            "viral pathogens.",
            0.79,
        ),
        (
            "Cartography translates spherical planetary surfaces into accurate planar "
            "geographic maps.",
            0.77,
        ),
    ]
    saved = [(idx, text, score, True) for idx, (text, score) in enumerate(topics)]
    doc_id = await _seed_document(
        db_override,
        cleaned_text=" ".join(text for text, _ in topics),
        sentences=saved,
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        resp = await client.post(f"/api/documents/{doc_id}/cards")

    assert resp.status_code == 200
    assert len(resp.json()) == 10


async def test_generate_cards_falls_back_when_no_sentences_saved(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    short_text = (
        "Neuroplasticity lets the adult brain adapt neural circuits after focused practice. "
        "Spaced repetition schedules review intervals right before natural memory decay begins. "
        "Active recall challenges learners to retrieve knowledge instead of "
        "highlighting paragraphs."
    )
    doc_id = await _seed_document(db_override, cleaned_text=short_text, sentences=None)

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        resp = await client.post(f"/api/documents/{doc_id}/cards")

    assert resp.status_code == 200
    cards = resp.json()
    assert len(cards) >= 1

    async with db_override() as session:
        saved_sentences = (
            await session.scalars(select(Sentence).where(Sentence.doc_id == doc_id))
        ).all()
        assert len(saved_sentences) >= 1


async def test_generate_cards_returns_empty_list_when_no_valid_terms(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    doc_id = await _seed_document(
        db_override,
        cleaned_text="12345 67890 11111 22222",
        sentences=[(0, "12345 67890 11111 22222", 1.0, True)],
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        resp = await client.post(f"/api/documents/{doc_id}/cards")

    assert resp.status_code == 200
    assert resp.json() == []


async def test_check_answer_fuzzy_matching_and_skip_endpoint(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    saved = [
        (
            0,
            "Neuroplasticity allows the human brain to reorganize neural pathways after learning.",
            0.95,
            True,
        )
    ]
    doc_id = await _seed_document(db_override, cleaned_text=saved[0][1], sentences=saved)

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        created = (await client.post(f"/api/documents/{doc_id}/cards")).json()
        assert len(created) == 1
        card_id = created[0]["id"]
        expected = created[0]["answer"]

        exact = await client.post(
            f"/api/cards/{card_id}/check",
            json={"user_answer": f"  {expected.upper()}  ", "response_time_ms": 950},
        )
        assert exact.status_code == 200
        assert exact.json()["correct"] is True
        assert exact.json()["expected_answer"] == expected
        assert exact.json()["match_score"] == 1.0

        # Minor single-char typo should still pass (>= 0.80) for long answers
        typo_guess = expected[:-1] if len(expected) >= 6 else expected
        fuzzy = await client.post(
            f"/api/cards/{card_id}/check",
            json={"user_answer": typo_guess, "response_time_ms": 1200},
        )
        assert fuzzy.status_code == 200
        assert fuzzy.json()["correct"] is True
        assert fuzzy.json()["match_score"] >= 0.80

        wrong = await client.post(
            f"/api/cards/{card_id}/check",
            json={"user_answer": "zzzzzzzz", "response_time_ms": 500},
        )
        assert wrong.status_code == 200
        assert wrong.json()["correct"] is False
        assert wrong.json()["match_score"] < 0.80

        skip = await client.patch(f"/api/cards/{card_id}/skip")
        assert skip.status_code == 200
        assert skip.json() == {"id": card_id, "status": "skipped"}

        active_after_skip = await client.get(f"/api/documents/{doc_id}/cards")
        assert active_after_skip.status_code == 200
        assert active_after_skip.json() == []


async def test_missing_document_or_card_returns_404(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        assert (await client.post("/api/documents/99999/cards")).status_code == 404
        assert (await client.get("/api/documents/99999/cards")).status_code == 404
        assert (
            await client.post("/api/cards/99999/check", json={"user_answer": "hi"})
        ).status_code == 404
        assert (await client.patch("/api/cards/99999/skip")).status_code == 404


async def test_generate_cards_returns_503_when_yake_missing(
    db_override: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import sys

    doc_id = await _seed_document(
        db_override,
        cleaned_text="Neuroplasticity lets the brain rewire neural pathways after learning.",
        sentences=[
            (
                0,
                "Neuroplasticity lets the brain rewire neural pathways after learning.",
                0.9,
                True,
            )
        ],
    )
    monkeypatch.setitem(sys.modules, "yake", None)

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        resp = await client.post(f"/api/documents/{doc_id}/cards")

    assert resp.status_code == 503
    assert "local-ai" in resp.json()["detail"]


async def test_score_empty_db_returns_zeros(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        resp = await client.get("/api/score")

    assert resp.status_code == 200
    assert resp.json() == {"score": 0, "total_answered": 0}


async def test_score_persists_once_per_card_and_ignores_repeats_and_skips(
    db_override: async_sessionmaker[AsyncSession],
) -> None:
    from autumn_api.modules.quiz.models import Card

    saved = [
        (
            0,
            "Neuroplasticity allows the human brain to reorganize neural pathways after learning.",
            0.95,
            True,
        ),
        (
            1,
            "Spaced repetition strengthens long term memory retention across "
            "multiple review sessions.",
            0.88,
            True,
        ),
        (
            2,
            "Active recall testing outperforms passive rereading on delayed "
            "comprehension examinations.",
            0.82,
            True,
        ),
    ]
    doc_id = await _seed_document(
        db_override,
        cleaned_text=" ".join(item[1] for item in saved),
        sentences=saved,
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        cards = (await client.post(f"/api/documents/{doc_id}/cards")).json()
        assert len(cards) == 3
        c1, c2, c3 = cards[0], cards[1], cards[2]

        # 1. First correct answer on c1 sets answered_correct = 1
        r1 = await client.post(
            f"/api/cards/{c1['id']}/check",
            json={"user_answer": c1["answer"], "response_time_ms": 1200},
        )
        assert r1.status_code == 200
        assert r1.json() == {
            "correct": True,
            "expected_answer": c1["answer"],
            "match_score": 1.0,
            "already_scored": False,
            "score": 1,
            "total_answered": 1,
        }

        # 2. Repeat wrong answer on c1 does NOT overwrite score
        r1_repeat = await client.post(
            f"/api/cards/{c1['id']}/check",
            json={"user_answer": "totallywronganswer"},
        )
        assert r1_repeat.status_code == 200
        assert r1_repeat.json()["correct"] is False
        assert r1_repeat.json()["already_scored"] is True
        assert r1_repeat.json()["score"] == 1
        assert r1_repeat.json()["total_answered"] == 1

        # 3. First wrong answer on c2 sets answered_correct = 0
        r2 = await client.post(
            f"/api/cards/{c2['id']}/check",
            json={"user_answer": "totallywronganswer"},
        )
        assert r2.status_code == 200
        assert r2.json()["correct"] is False
        assert r2.json()["already_scored"] is False
        assert r2.json()["score"] == 1
        assert r2.json()["total_answered"] == 2

        # 4. Repeat correct answer on c2 leaves answered_correct = 0 and score unchanged
        r2_repeat = await client.post(
            f"/api/cards/{c2['id']}/check",
            json={"user_answer": c2["answer"]},
        )
        assert r2_repeat.status_code == 200
        assert r2_repeat.json()["correct"] is True
        assert r2_repeat.json()["already_scored"] is True
        assert r2_repeat.json()["score"] == 1
        assert r2_repeat.json()["total_answered"] == 2

        # 5. Skipping c3 leaves answered_correct as NULL and does not affect totals
        skip_resp = await client.patch(f"/api/cards/{c3['id']}/skip")
        assert skip_resp.status_code == 200

        # 6. GET /api/score returns exact totals
        score_resp = await client.get("/api/score")
        assert score_resp.status_code == 200
        assert score_resp.json() == {"score": 1, "total_answered": 2}

    async with db_override() as session:
        row1 = await session.get(Card, c1["id"])
        row2 = await session.get(Card, c2["id"])
        row3 = await session.get(Card, c3["id"])
        assert row1 is not None
        assert row1.answered_correct == 1
        assert row2 is not None
        assert row2.answered_correct == 0
        assert row3 is not None
        assert row3.answered_correct is None
