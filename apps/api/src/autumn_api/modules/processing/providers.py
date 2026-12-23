"""Model provider protocols and lazy local CPU ONNX implementations."""

import importlib
from functools import lru_cache
from pathlib import Path
from typing import Any, Protocol

from autumn_api.core.config import get_settings


class LocalAIUnavailableError(RuntimeError):
    """Raised when optional local-ai ML dependencies or weights are missing."""


class Embedder(Protocol):
    """Protocol for sentence embedding providers."""

    def encode_tokens(self, text: str) -> list[int]:
        """Encode text into token IDs without truncation."""
        ...

    def decode_tokens(self, token_ids: list[int]) -> str:
        """Decode token IDs back into text."""
        ...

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

    def summarize_batch(self, texts: list[str]) -> list[str]:
        """Generate abstractive summaries for a batch of texts."""
        ...


def _import_onnx_deps() -> tuple[Any, Any, Any]:
    try:
        np_module = importlib.import_module("numpy")
        ort_module = importlib.import_module("onnxruntime")
        tok_module = importlib.import_module("tokenizers")
    except ImportError as exc:
        raise LocalAIUnavailableError(
            "Local AI dependencies are not installed. "
            "Run: uv --directory apps/api sync --extra local-ai"
        ) from exc
    return np_module, ort_module, tok_module


def _require_model_dir(folder_name: str) -> Path:
    model_dir = Path(get_settings().models_dir) / folder_name
    if not model_dir.exists():
        raise LocalAIUnavailableError(
            f"Model directory '{model_dir}' not found. Run: pnpm download:models"
        )
    return model_dir


class LocalEmbedder:
    """CPU-only ONNX embedder using all-MiniLM-L6-v2."""

    def __init__(self, model_dir: Path | None = None) -> None:
        self._np, ort, tok = _import_onnx_deps()
        resolved_dir = model_dir or _require_model_dir("all-MiniLM-L6-v2")
        self._count_tokenizer: Any = tok.Tokenizer.from_file(str(resolved_dir / "tokenizer.json"))
        self._tokenizer: Any = tok.Tokenizer.from_file(str(resolved_dir / "tokenizer.json"))
        self._tokenizer.enable_truncation(max_length=256)
        self._tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")
        self._session: Any = ort.InferenceSession(
            str(resolved_dir / "onnx" / "model.onnx"),
            providers=["CPUExecutionProvider"],
        )

    def encode_tokens(self, text: str) -> list[int]:
        """Encode text into token IDs without truncation."""
        return list(self._count_tokenizer.encode(text, add_special_tokens=False).ids)

    def decode_tokens(self, token_ids: list[int]) -> str:
        """Decode token IDs back into text."""
        return str(self._count_tokenizer.decode(token_ids, skip_special_tokens=True))

    def embed(self, texts: list[str]) -> list[list[float]]:
        """Encode texts into L2-normalized float vectors."""
        if not texts:
            return []
        np = self._np
        encodings = self._tokenizer.encode_batch(texts)
        input_ids = np.array([enc.ids for enc in encodings], dtype=np.int64)
        attention_mask = np.array([enc.attention_mask for enc in encodings], dtype=np.int64)
        token_type_ids = np.zeros_like(input_ids, dtype=np.int64)

        outputs = self._session.run(
            None,
            {
                "input_ids": input_ids,
                "attention_mask": attention_mask,
                "token_type_ids": token_type_ids,
            },
        )
        token_embeddings = outputs[0]
        mask_expanded = np.expand_dims(attention_mask, axis=-1).astype(np.float32)
        summed = np.sum(token_embeddings * mask_expanded, axis=1)
        counts = np.clip(np.sum(mask_expanded, axis=1), a_min=1e-9, a_max=None)
        pooled = summed / counts
        norms = np.clip(np.linalg.norm(pooled, axis=1, keepdims=True), a_min=1e-9, a_max=None)
        normalized = pooled / norms
        return [vec.tolist() for vec in normalized]


class LocalSummarizer:
    """CPU-only ONNX Seq2Seq summarizer using distilbart-cnn-6-6."""

    def __init__(self, model_dir: Path | None = None) -> None:
        self._np, ort, tok = _import_onnx_deps()
        resolved_dir = model_dir or _require_model_dir("distilbart-cnn-6-6")
        self._tokenizer: Any = tok.Tokenizer.from_file(str(resolved_dir / "tokenizer.json"))
        self._tokenizer.enable_truncation(max_length=1024)
        self._encoder: Any = ort.InferenceSession(
            str(resolved_dir / "onnx" / "encoder_model.onnx"),
            providers=["CPUExecutionProvider"],
        )
        self._decoder: Any = ort.InferenceSession(
            str(resolved_dir / "onnx" / "decoder_model.onnx"),
            providers=["CPUExecutionProvider"],
        )

    def count_tokens(self, text: str) -> int:
        """Count tokens using the distilbart-cnn-6-6 tokenizer."""
        return len(self._tokenizer.encode(text, add_special_tokens=False).ids)

    def summarize_batch(self, texts: list[str]) -> list[str]:
        """Generate abstractive summaries for a batch of texts."""
        return [self.summarize(text) for text in texts]

    def summarize(self, text: str) -> str:
        """Generate a concise summary from selected source sentences."""
        np = self._np
        encoded = self._tokenizer.encode(text)
        input_ids = np.array([encoded.ids], dtype=np.int64)
        attention_mask = np.array([encoded.attention_mask], dtype=np.int64)

        encoder_hidden = self._encoder.run(
            None,
            {"input_ids": input_ids, "attention_mask": attention_mask},
        )[0]

        decoder_ids = [2]
        eos_token_id = 2
        min_new_tokens = 60
        max_new_tokens = 256
        no_repeat_ngram_size = 3

        for step in range(max_new_tokens):
            dec_input = np.array([decoder_ids], dtype=np.int64)
            logits = self._decoder.run(
                None,
                {
                    "input_ids": dec_input,
                    "encoder_hidden_states": encoder_hidden,
                    "encoder_attention_mask": attention_mask,
                },
            )[0]
            next_logits = logits[0, -1, :].copy()
            if step < min_new_tokens:
                next_logits[eos_token_id] = float("-inf")
            if len(decoder_ids) >= no_repeat_ngram_size:
                prefix = tuple(decoder_ids[-(no_repeat_ngram_size - 1) :])
                for idx in range(len(decoder_ids) - no_repeat_ngram_size + 1):
                    if tuple(decoder_ids[idx : idx + no_repeat_ngram_size - 1]) == prefix:
                        next_logits[decoder_ids[idx + no_repeat_ngram_size - 1]] = float("-inf")
            next_token = int(np.argmax(next_logits))
            if next_token == eos_token_id:
                break
            decoder_ids.append(next_token)

        decoded = str(self._tokenizer.decode(decoder_ids[1:], skip_special_tokens=True)).strip()
        last_punct = max(decoded.rfind("."), decoded.rfind("!"), decoded.rfind("?"))
        if last_punct != -1:
            return decoded[: last_punct + 1].strip()
        return decoded


@lru_cache(maxsize=1)
def get_local_embedder() -> LocalEmbedder:
    """Return cached local embedder instance."""
    return LocalEmbedder()


@lru_cache(maxsize=1)
def get_local_summarizer() -> LocalSummarizer:
    """Return cached local summarizer instance."""
    return LocalSummarizer()
