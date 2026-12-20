"""FastAPI application entrypoint registering feature modules."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from autumn_api.core.config import get_settings
from autumn_api.modules.health import router as health_router
from autumn_api.modules.processing import router as processing_router


def create_app() -> FastAPI:
    """Create and configure the Autumn FastAPI application."""
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(health_router, prefix="/api")
    application.include_router(processing_router, prefix="/api")

    return application


app = create_app()
