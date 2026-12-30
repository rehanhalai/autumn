"""FastAPI application entrypoint registering feature modules."""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from autumn_api.core.config import get_settings
from autumn_api.core.database import engine, init_db
from autumn_api.modules.concept_map import router as concept_map_router
from autumn_api.modules.health import router as health_router
from autumn_api.modules.processing import router as processing_router
from autumn_api.modules.qa import recover_stuck_qa_messages
from autumn_api.modules.qa import router as qa_router
from autumn_api.modules.quiz import router as quiz_router


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    """Initialize database tables on startup and dispose engine on shutdown."""
    await init_db()
    await recover_stuck_qa_messages()
    yield
    await engine.dispose()


def create_app() -> FastAPI:
    """Create and configure the Autumn FastAPI application."""
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        lifespan=lifespan,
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
    application.include_router(quiz_router, prefix="/api")
    application.include_router(concept_map_router, prefix="/api")
    application.include_router(qa_router, prefix="/api")

    return application


app = create_app()
