"""Health check routes."""

from fastapi import APIRouter

from autumn_api.core.config import get_settings
from autumn_api.modules.health.schemas import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health")
async def get_health() -> HealthResponse:
    """Basic health check endpoint."""
    settings = get_settings()
    return HealthResponse(
        status="ok",
        app=settings.app_name,
        version=settings.app_version,
    )
