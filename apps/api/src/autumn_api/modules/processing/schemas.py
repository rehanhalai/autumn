"""Pydantic schemas for document summaries and persisted records."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class DocumentSummary(BaseModel):
    """Lightweight metadata for listing saved documents."""

    id: int
    source_type: Literal["pdf", "url", "raw"]
    source_ref: str | None
    title: str | None = None
    job_status: str | None = None
    token_count: int
    created_at: datetime
    updated_at: datetime


class DocumentDetail(BaseModel):
    """Full persisted document and summary returned by GET /api/documents/{id}."""

    id: int
    source_type: Literal["pdf", "url", "raw"]
    source_ref: str | None
    cleaned_text: str
    token_count: int
    summary: str | None
    created_at: datetime
    updated_at: datetime
