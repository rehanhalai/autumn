"""Routes for the text processing pipeline."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.concurrency import run_in_threadpool

from autumn_api.modules.processing.providers import (
    Embedder,
    LocalAIUnavailableError,
    Summarizer,
    get_local_embedder,
    get_local_summarizer,
)
from autumn_api.modules.processing.schemas import ProcessedDoc, ProcessRequest
from autumn_api.modules.processing.service import process_text

router = APIRouter(tags=["processing"])


def get_embedder() -> Embedder:
    """Dependency provider for the sentence embedder."""
    try:
        return get_local_embedder()
    except LocalAIUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


def get_summarizer() -> Summarizer:
    """Dependency provider for the abstractive summarizer."""
    try:
        return get_local_summarizer()
    except LocalAIUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.post("/process")
async def process_document(
    payload: ProcessRequest,
    embedder: Annotated[Embedder, Depends(get_embedder)],
    summarizer: Annotated[Summarizer, Depends(get_summarizer)],
) -> ProcessedDoc:
    """Segment, score, summarize, and source-link raw pasted text."""
    return await run_in_threadpool(process_text, payload.text, embedder, summarizer)
