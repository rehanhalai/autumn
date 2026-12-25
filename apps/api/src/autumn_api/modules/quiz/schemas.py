"""Pydantic schemas for Feature 2 cloze cards and recall quiz endpoints."""

from typing import Literal

from pydantic import BaseModel


class CardOut(BaseModel):
    """Cloze card returned to the frontend with 1-click source traceability."""

    id: int
    doc_id: int
    prompt: str
    answer: str
    source_sentence_id: int
    source_text: str
    status: Literal["active", "skipped"]


class CheckAnswerRequest(BaseModel):
    """Submitted answer payload for POST /api/cards/{card_id}/check."""

    user_answer: str
    response_time_ms: int | None = None


class CheckAnswerResponse(BaseModel):
    """Fuzzy-match grading result and updated persistent score totals."""

    correct: bool
    expected_answer: str
    match_score: float
    already_scored: bool
    score: int
    total_answered: int


class ScoreResponse(BaseModel):
    """Persistent recall score totals across all cards."""

    score: int
    total_answered: int


class SkipCardResponse(BaseModel):
    """Response after marking a card skipped."""

    id: int
    status: Literal["skipped"]
