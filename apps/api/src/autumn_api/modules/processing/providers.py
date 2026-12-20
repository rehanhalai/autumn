"""Model provider protocols and lazy local CPU implementations."""

import importlib
from functools import lru_cache
from pathlib import Path
from typing import Any, Protocol

from autumn_api.core.config import get_settings


class LocalAIUnavailableError(RuntimeError):
    """Raised when optional local-ai ML dependencies are not installed."""


class Embedder(Protocol):
    """Protocol for sentence embedding providers."""

    def embed(self, texts: list[str]) -> list[list[float]]:
        """Encode texts into L2-normalized embedding vectors."""
        ...


class Summarizer(Protocol):
    """Protocol for abstractive summarization providers."""

    def count_tokens(self, text: str) -> int:
        """Count tokens for budget enforcement."""
        ...

    def summarize(self, text: str) -> str:
        """Generate a concise abstractive summary."""
        ...


def _resolve_model_source(folder_name: str, fallback_id: str) -> str:
    """Return local model directory if downloaded, otherwise HuggingFace model ID."""
    local_path = Path(get_settings().models_dir) / folder_name
    if local_path.exists():
        return str(local_path)
    return fallback_id


class LocalEmbedder:
    """CPU-only SentenceTransformer embedder using all-MiniLM-L6-v2."""

    def __init__(self, model_name: str | None = None) -> None:
        try:
            st_module = importlib.import_module("sentence_transformers")
        except ImportError as exc:
            raise LocalAIUnavailableError(
                "Local AI dependencies are not installed. "
                "Run: uv --directory apps/api sync --extra local-ai"
            ) from exc
        source = model_name or _resolve_model_source("all-MiniLM-L6-v2", "all-MiniLM-L6-v2")
        self._model: Any = st_module.SentenceTransformer(source, device="cpu")

    def embed(self, texts: list[str]) -> list[list[float]]:
        """Encode texts into normalized float vectors."""
        if not texts:
            return []
        vectors = self._model.encode(texts, normalize_embeddings=True)
        return [vec.tolist() for vec in vectors]


class LocalSummarizer:
    """CPU-only Seq2Seq summarizer using google/flan-t5-base."""

    def __init__(self, model_name: str | None = None) -> None:
        try:
            transformers_module = importlib.import_module("transformers")
        except ImportError as exc:
            raise LocalAIUnavailableError(
                "Local AI dependencies are not installed. "
                "Run: uv --directory apps/api sync --extra local-ai"
            ) from exc
        source = model_name or _resolve_model_source("flan-t5-base", "google/flan-t5-base")
        self._tokenizer: Any = transformers_module.AutoTokenizer.from_pretrained(source)
        self._model: Any = transformers_module.AutoModelForSeq2SeqLM.from_pretrained(source)
        self._model.to("cpu")
        self._model.eval()

    def count_tokens(self, text: str) -> int:
        """Count tokens using the flan-t5-base tokenizer."""
        return len(self._tokenizer.encode(text, add_special_tokens=False))

    def summarize(self, text: str) -> str:
        """Generate a concise summary from selected source sentences."""
        prompt = f"Summarize the following text concisely:\n\n{text}"
        inputs = self._tokenizer(
            prompt,
            return_tensors="pt",
            truncation=True,
            max_length=512,
        )
        outputs = self._model.generate(
            **inputs,
            max_new_tokens=160,
            num_beams=4,
            no_repeat_ngram_size=3,
            early_stopping=True,
        )
        return str(self._tokenizer.decode(outputs[0], skip_special_tokens=True)).strip()


@lru_cache(maxsize=1)
def get_local_embedder() -> LocalEmbedder:
    """Return cached local embedder instance."""
    return LocalEmbedder()


@lru_cache(maxsize=1)
def get_local_summarizer() -> LocalSummarizer:
    """Return cached local summarizer instance."""
    return LocalSummarizer()
