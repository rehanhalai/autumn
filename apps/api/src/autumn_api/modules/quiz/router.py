"""Routes for Feature 2 cloze card generation, fetching, checking, and skipping."""

import asyncio
from typing import Annotated, Literal, cast

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from autumn_api.core.database import get_db
from autumn_api.core.sentence_extractor import extract_sentences
from autumn_api.modules.processing.models import Document, Sentence
from autumn_api.modules.quiz.models import Card
from autumn_api.modules.quiz.schemas import (
    CardOut,
    CheckAnswerRequest,
    CheckAnswerResponse,
    SkipCardResponse,
)
from autumn_api.modules.quiz.service import (
    YakeUnavailableError,
    build_cloze_drafts,
    check_answer,
)

router = APIRouter(tags=["quiz"])

_doc_card_locks: dict[int, asyncio.Lock] = {}


def _get_doc_lock(doc_id: int) -> asyncio.Lock:
    lock = _doc_card_locks.get(doc_id)
    if lock is None:
        lock = asyncio.Lock()
        _doc_card_locks[doc_id] = lock
    return lock


def _to_card_out(card: Card, source_text: str) -> CardOut:
    return CardOut(
        id=card.id,
        doc_id=card.doc_id,
        prompt=card.prompt,
        answer=card.answer,
        source_sentence_id=card.source_sentence_id,
        source_text=source_text,
        status=cast(Literal["active", "skipped"], card.status),
    )


async def _load_active_cards(db: AsyncSession, doc_id: int) -> list[CardOut]:
    stmt = (
        select(Card, Sentence.text)
        .join(Sentence, Card.source_sentence_id == Sentence.id)
        .where(Card.doc_id == doc_id, Card.status == "active")
        .order_by(Card.id)
    )
    rows = (await db.execute(stmt)).all()
    return [_to_card_out(card, source_text) for card, source_text in rows]


@router.post("/documents/{doc_id}/cards")
async def generate_document_cards(
    doc_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[CardOut]:
    """Generate cloze cards for a document or return cached cards if already created."""
    doc = await db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    async with _get_doc_lock(doc_id):
        existing_any = (
            await db.scalars(select(Card.id).where(Card.doc_id == doc_id).limit(1))
        ).first()
        if existing_any is not None:
            return await _load_active_cards(db, doc_id)

        selected_rows = (
            await db.scalars(
                select(Sentence)
                .where(Sentence.doc_id == doc_id, Sentence.is_selected.is_(True))
                .order_by(Sentence.sentence_index)
            )
        ).all()

        if not selected_rows:
            extracted = await run_in_threadpool(
                extract_sentences,
                doc.cleaned_text,
                lambda s: len(s.split()),
            )
            persisted: list[Sentence] = []
            for item in extracted:
                row = Sentence(
                    doc_id=doc_id,
                    sentence_index=item.sentence_index,
                    text=item.text,
                    score=item.score,
                    is_selected=item.is_selected,
                )
                db.add(row)
                persisted.append(row)
            if persisted:
                await db.flush()
                selected_rows = [row for row in persisted if row.is_selected]

        candidates = [(row.id, row.text, row.score) for row in selected_rows]
        try:
            drafts = await run_in_threadpool(build_cloze_drafts, candidates)
        except YakeUnavailableError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc

        if not drafts:
            return []

        for draft in drafts:
            db.add(
                Card(
                    doc_id=doc_id,
                    source_sentence_id=draft.source_sentence_id,
                    prompt=draft.prompt,
                    answer=draft.answer,
                    status="active",
                )
            )
        await db.commit()
        return await _load_active_cards(db, doc_id)


@router.get("/documents/{doc_id}/cards")
async def get_document_cards(
    doc_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[CardOut]:
    """Return active saved cloze cards for a document."""
    doc = await db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return await _load_active_cards(db, doc_id)


@router.post("/cards/{card_id}/check")
async def check_card_answer(
    card_id: int,
    payload: CheckAnswerRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CheckAnswerResponse:
    """Check a user's answer using case-insensitive fuzzy matching."""
    card = await db.get(Card, card_id)
    if card is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Card not found.")

    correct, match_score = check_answer(payload.user_answer, card.answer)
    return CheckAnswerResponse(
        correct=correct,
        expected_answer=card.answer,
        match_score=match_score,
    )


@router.patch("/cards/{card_id}/skip")
async def skip_card(
    card_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> SkipCardResponse:
    """Mark a cloze card as skipped so it is excluded from active sessions."""
    card = await db.get(Card, card_id)
    if card is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Card not found.")

    card.status = "skipped"
    await db.commit()
    return SkipCardResponse(id=card.id, status="skipped")
