"""API tests for POST /api/process."""

import importlib

import httpx
import pytest

from autumn_api.main import app
from autumn_api.modules.processing.providers import LocalAIUnavailableError
from autumn_api.modules.processing.router import get_embedder, get_summarizer


class FakeEmbedder:
    """Deterministic embedder for API tests."""

    def embed(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for text in texts:
            lower = text.lower()
            if "memory" in lower or "recall" in lower:
                vectors.append([1.0, 0.0, 0.0])
            elif "sleep" in lower:
                vectors.append([0.0, 1.0, 0.0])
            else:
                vectors.append([0.0, 0.0, 1.0])
        return vectors


class FakeSummarizer:
    """Deterministic summarizer for API tests."""

    def count_tokens(self, text: str) -> int:
        return len(text.split())

    def summarize(self, text: str) -> str:
        return "Active recall strengthens memory. Sleep consolidates learning."


async def test_process_endpoint_returns_processed_doc() -> None:
    app.dependency_overrides[get_embedder] = lambda: FakeEmbedder()
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            response = await client.post(
                "/api/process",
                json={
                    "text": (
                        "Active recall improves long-term memory. "
                        "Sleep helps consolidate new knowledge. "
                        "Notes should stay concise."
                    )
                },
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    data = response.json()
    assert len(data["sentences"]) == 3
    assert data["sentences"][0]["id"] == 0
    assert len(data["summary"]) == 2
    assert data["summary"][0]["source_ids"] == [0]
    assert data["summary"][1]["source_ids"] == [1]


async def test_process_endpoint_rejects_blank_text() -> None:
    app.dependency_overrides[get_embedder] = lambda: FakeEmbedder()
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            response = await client.post("/api/process", json={"text": "   \n  "})
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 422


async def test_process_endpoint_returns_503_when_local_ai_missing(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def raise_unavailable() -> FakeEmbedder:
        raise LocalAIUnavailableError("Local AI dependencies are not installed.")

    processing_router = importlib.import_module("autumn_api.modules.processing.router")
    monkeypatch.setattr(processing_router, "get_local_embedder", raise_unavailable)
    app.dependency_overrides[get_summarizer] = lambda: FakeSummarizer()

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            response = await client.post("/api/process", json={"text": "Hello world."})
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 503
