"""Pydantic schemas for the text processing pipeline."""

from pydantic import BaseModel, Field, field_validator


class ProcessRequest(BaseModel):
    """Input payload for POST /api/process."""

    text: str = Field(..., description="Raw pasted article or chapter text.")

    @field_validator("text")
    @classmethod
    def validate_non_empty_text(cls, value: str) -> str:
        """Reject empty or whitespace-only text."""
        stripped = value.strip()
        if not stripped:
            raise ValueError("text must not be empty or whitespace only")
        return stripped


class SentenceItem(BaseModel):
    """Single indexed sentence with its combined extractive score."""

    id: int = Field(..., ge=0)
    text: str
    score: float = Field(..., ge=0.0, le=1.0)


class SummaryItem(BaseModel):
    """Single summary sentence linked to original sentence IDs."""

    text: str
    source_ids: list[int] = Field(default_factory=list)


class ProcessedDoc(BaseModel):
    """Response payload returned by POST /api/process."""

    sentences: list[SentenceItem]
    summary: list[SummaryItem]
