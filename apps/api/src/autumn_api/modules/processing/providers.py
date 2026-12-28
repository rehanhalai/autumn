"""Model provider protocol and lazy local CPU ONNX Qwen3-0.6B-Instruct implementation."""

import importlib
import json
import re
from collections.abc import Callable
from functools import lru_cache
from pathlib import Path
from typing import Any, Protocol

from autumn_api.core.config import get_settings

_SYSTEM_PROMPT = (
    "Summarize the provided excerpts clearly and concisely in Markdown. "
    "Start with a brief overview sentence, then group key points under short ## headings "
    "with - bullet points. "
    "Use **bold** only for key terms. "
    "Use only facts, names, numbers, and definitions explicitly stated in the text. "
    "Do not merge claims or attribute one person's idea to another. "
    "/no_think"
)
_THINK_BLOCK_RE = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)


class LocalAIUnavailableError(RuntimeError):
    """Raised when optional local-ai ML dependencies or weights are missing."""


class Summarizer(Protocol):
    """Protocol for abstractive summarization providers."""

    def count_tokens(self, text: str) -> int:
        """Count tokens for budget enforcement."""
        ...

    def summarize(
        self,
        text: str,
        *,
        on_progress: Callable[[dict[str, int]], None] | None = None,
    ) -> str:
        """Generate a concise abstractive summary."""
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


def _resolve_onnx_model_path(model_dir: Path) -> Path:
    candidates = [
        model_dir / "onnx" / "model_q4.onnx",
        model_dir / "onnx" / "model_int8.onnx",
        model_dir / "onnx" / "model_uint8.onnx",
        model_dir / "onnx" / "model.onnx",
    ]
    for path in candidates:
        if path.exists():
            return path
    raise LocalAIUnavailableError(
        f"No ONNX model file found under '{model_dir / 'onnx'}'. Run: pnpm download:models"
    )


def _select_onnx_providers(ort: Any) -> list[str]:
    """Prefer GPU execution providers when available, always falling back to CPU."""
    available = (
        set(ort.get_available_providers()) if hasattr(ort, "get_available_providers") else set()
    )
    preferred = [
        "CUDAExecutionProvider",
        "ROCmExecutionProvider",
        "CoreMLExecutionProvider",
    ]
    selected = [provider for provider in preferred if provider in available]
    selected.append("CPUExecutionProvider")
    return selected


class LocalQwenSummarizer:
    """ONNX causal LM summarizer using Qwen3-0.6B-Instruct with CPU fallback."""

    def __init__(self, model_dir: Path | None = None) -> None:
        self._np, ort, tok = _import_onnx_deps()
        resolved_dir = model_dir or _require_model_dir("Qwen3-0.6B-Instruct")
        self._tokenizer: Any = tok.Tokenizer.from_file(str(resolved_dir / "tokenizer.json"))
        self._session: Any = ort.InferenceSession(
            str(_resolve_onnx_model_path(resolved_dir)),
            providers=_select_onnx_providers(ort),
        )
        self._input_names: set[str] = {inp.name for inp in self._session.get_inputs()}
        self._output_names: list[str] = [out.name for out in self._session.get_outputs()]
        self._past_inputs: list[Any] = [
            inp for inp in self._session.get_inputs() if inp.name.startswith("past_key_values.")
        ]

        config_path = resolved_dir / "config.json"
        config = json.loads(config_path.read_text(encoding="utf-8")) if config_path.exists() else {}
        self._num_kv_heads: int = int(config.get("num_key_value_heads", 8))
        hidden_size = int(config.get("hidden_size", 1024))
        num_attn_heads = int(config.get("num_attention_heads", 16))
        self._head_dim: int = int(config.get("head_dim", hidden_size // max(1, num_attn_heads)))

        eos_ids: list[int] = []
        for token_str in ("<|im_end|>", "<|endoftext|>"):
            tid = self._tokenizer.token_to_id(token_str)
            if tid is not None:
                eos_ids.append(int(tid))
        self._eos_token_ids: set[int] = set(eos_ids)

    def count_tokens(self, text: str) -> int:
        """Count tokens using the Qwen3-0.6B-Instruct tokenizer."""
        return len(self._tokenizer.encode(text, add_special_tokens=False).ids)

    def _build_prompt(self, text: str) -> str:
        return (
            f"<|im_start|>system\n{_SYSTEM_PROMPT}<|im_end|>\n"
            f"<|im_start|>user\n{text}<|im_end|>\n"
            "<|im_start|>assistant\n"
        )

    def _init_past_kv(self) -> dict[str, Any]:
        np = self._np
        return {
            inp.name: np.zeros((1, self._num_kv_heads, 0, self._head_dim), dtype=np.float32)
            for inp in self._past_inputs
        }

    def summarize(
        self,
        text: str,
        *,
        on_progress: Callable[[dict[str, int]], None] | None = None,
    ) -> str:
        """Generate an abstractive summary using Qwen3-0.6B-Instruct."""
        np = self._np
        prompt = self._build_prompt(text)
        prompt_ids = list(self._tokenizer.encode(prompt, add_special_tokens=False).ids)
        if not prompt_ids:
            return ""

        max_new_tokens = 384
        repetition_penalty = 1.15
        generated_ids: list[int] = []
        use_kv_cache = bool(self._past_inputs)
        past_kv = self._init_past_kv() if use_kv_cache else {}

        all_ids = list(prompt_ids)
        for step in range(max_new_tokens):
            if use_kv_cache and step > 0:
                step_input_ids = np.array([[generated_ids[-1]]], dtype=np.int64)
            else:
                step_input_ids = np.array([all_ids], dtype=np.int64)

            seq_len = len(all_ids)
            feeds: dict[str, Any] = {"input_ids": step_input_ids}
            if "attention_mask" in self._input_names:
                feeds["attention_mask"] = np.ones((1, seq_len), dtype=np.int64)
            if "position_ids" in self._input_names:
                if use_kv_cache and step > 0:
                    feeds["position_ids"] = np.array([[seq_len - 1]], dtype=np.int64)
                else:
                    feeds["position_ids"] = np.arange(seq_len, dtype=np.int64).reshape(1, -1)
            if use_kv_cache:
                feeds.update(past_kv)

            outputs = self._session.run(None, feeds)
            logits = outputs[0]
            next_logits = logits[0, -1, :].copy()

            for seen_id in set(generated_ids):
                if next_logits[seen_id] > 0:
                    next_logits[seen_id] /= repetition_penalty
                else:
                    next_logits[seen_id] *= repetition_penalty

            next_token = int(np.argmax(next_logits))
            if next_token in self._eos_token_ids:
                break

            generated_ids.append(next_token)
            all_ids.append(next_token)

            if use_kv_cache:
                for out_name, out_val in zip(self._output_names[1:], outputs[1:], strict=False):
                    if out_name.startswith("present."):
                        past_name = "past_key_values." + out_name[len("present.") :]
                        if past_name in past_kv:
                            past_kv[past_name] = out_val

        if on_progress is not None:
            on_progress({"completed": 1, "total": 1})

        decoded = str(self._tokenizer.decode(generated_ids, skip_special_tokens=True)).strip()
        decoded = _THINK_BLOCK_RE.sub("", decoded).strip()
        decoded = re.sub(r"\s+([.,!?;:])", r"\1", decoded)
        decoded = re.sub(r"\s{2,}", " ", decoded)
        decoded = re.sub(r"(?:\s+[-*•])+$", "", decoded).strip()
        return decoded


@lru_cache(maxsize=1)
def get_local_summarizer() -> LocalQwenSummarizer:
    """Return cached local Qwen3-0.6B-Instruct summarizer instance."""
    return LocalQwenSummarizer()
