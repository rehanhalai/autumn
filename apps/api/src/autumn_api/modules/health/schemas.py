"""Health response schema."""

from typing import Literal

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Response returned by GET /api/health."""

    status: Literal["ok"]
    app: str
    version: str
