"""Pydantic schemas for Feature 5 Q&A endpoints."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

QaStatus = Literal["queued", "running", "completed", "failed", "abstained"]


class QaAskRequest(BaseModel):
    """Request body for POST /api/documents/{doc_id}/qa."""

    question: str


class QaAskResponse(BaseModel):
    """202 Accepted response for POST /api/documents/{doc_id}/qa."""

    message_id: str
    status: Literal["queued", "running"]
    queue_position: int
    deduped: bool = False


class QaCitationItem(BaseModel):
    """Source chunk citation returned with a Q&A answer."""

    chunk_id: int
    chunk_index: int
    snippet: str
    score: float


class QaMessageItem(BaseModel):
    """Persisted Q&A message item returned by GET /api/documents/{doc_id}/qa."""

    id: str
    question: str
    answer: str
    status: QaStatus
    citations: list[QaCitationItem]
    created_at: datetime
