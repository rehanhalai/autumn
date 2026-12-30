"""Grounded single-turn Q&A prompt builder, token streamer, and post-validation."""

import re
from collections.abc import Callable
from typing import Any

from autumn_api.modules.qa.qa_retriever import RetrievedChunk

ABSTENTION_ANSWER = "Not found in this document."

_SYSTEM_PROMPT = (
    "You are a helpful document Q&A assistant. "
    "Use the numbered sources below to answer the user's question clearly and concisely. "
    "Cite facts with [1], [2], etc. Do not repeat source labels or tags. "
    f"Only reply '{ABSTENTION_ANSWER}' if the sources have nothing related to the question. "
    "/no_think"
)

_EXCERPT_TAG_RE = re.compile(r"</?excerpt\b[^>]*>", re.IGNORECASE)
_THINK_BLOCK_RE = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)
_CITATION_RE = re.compile(r"\[(\d+)\]")
_MULTISPACE_RE = re.compile(r"[ \t]{2,}")


def escape_excerpt_tags(text: str) -> str:
    """Neutralize <excerpt> / </excerpt> tags inside document chunks to prevent breakout."""
    return _EXCERPT_TAG_RE.sub("", text)


def build_grounded_prompt(
    question: str,
    chunks: list[RetrievedChunk],
    *,
    previous_turn: tuple[str, str] | None = None,
) -> str:
    """Build a grounded chat prompt with simple Source [N] labels and optional previous turn."""
    source_blocks = [
        f"Source [{idx}]:\n{escape_excerpt_tags(chunk.text)}"
        for idx, chunk in enumerate(chunks, start=1)
    ]
    context = "\n\n".join(source_blocks)
    history_block = ""
    if previous_turn is not None:
        prev_q, prev_a = previous_turn
        if prev_q.strip() and prev_a.strip():
            history_block = (
                f"Previous question: {prev_q.strip()}\nPrevious answer: {prev_a.strip()}\n\n"
            )
    return (
        f"<|im_start|>system\n{_SYSTEM_PROMPT}<|im_end|>\n"
        f"<|im_start|>user\nSources:\n{context}\n\n"
        f"{history_block}Question: {question.strip()}<|im_end|>\n"
        "<|im_start|>assistant\n"
    )


def finalize_answer(raw_answer: str, max_citation_id: int) -> tuple[str, str]:
    """Clean model output, strip leaked tags and invalid [N] markers, and detect abstention.

    Returns (final_answer, status) where status is 'completed' or 'abstained'.
    """
    cleaned = _THINK_BLOCK_RE.sub("", raw_answer)
    cleaned = _EXCERPT_TAG_RE.sub("", cleaned).strip()
    normalized = cleaned.lower().rstrip(".").strip()
    if not normalized or normalized == ABSTENTION_ANSWER.lower().rstrip("."):
        return ABSTENTION_ANSWER, "abstained"

    def _keep_valid_citation(match: re.Match[str]) -> str:
        num = int(match.group(1))
        if 1 <= num <= max_citation_id:
            return match.group(0)
        return ""

    cleaned = _CITATION_RE.sub(_keep_valid_citation, cleaned)
    cleaned = _MULTISPACE_RE.sub(" ", cleaned)
    cleaned = re.sub(r"\s+([.,!?;:])", r"\1", cleaned).strip()
    if not cleaned:
        return ABSTENTION_ANSWER, "abstained"
    return cleaned, "completed"


def stream_grounded_answer(
    summarizer: Any,
    question: str,
    chunks: list[RetrievedChunk],
    on_token: Callable[[str], None],
    *,
    previous_turn: tuple[str, str] | None = None,
    max_new_tokens: int = 256,
) -> str:
    """Generate a grounded answer from local Qwen3 (with token streaming when available)."""
    prompt = build_grounded_prompt(question, chunks, previous_turn=previous_turn)

    # Custom/fake providers may expose generate_stream(prompt, on_token).
    stream_fn = getattr(summarizer, "generate_stream", None)
    if callable(stream_fn):
        return str(stream_fn(prompt, on_token))

    # Reuse LocalQwenSummarizer internals when present for live token streaming.
    if hasattr(summarizer, "_tokenizer") and hasattr(summarizer, "_session"):
        np = summarizer._np
        tokenizer = summarizer._tokenizer
        session = summarizer._session
        prompt_ids = list(tokenizer.encode(prompt, add_special_tokens=False).ids)
        if not prompt_ids:
            return ""

        repetition_penalty = 1.1
        generated_ids: list[int] = []
        use_kv_cache = bool(summarizer._past_inputs)
        past_kv = summarizer._init_past_kv() if use_kv_cache else {}
        all_ids = list(prompt_ids)
        emitted_text = ""

        for step in range(max_new_tokens):
            step_input_ids = (
                np.array([[generated_ids[-1]]], dtype=np.int64)
                if use_kv_cache and step > 0
                else np.array([all_ids], dtype=np.int64)
            )
            seq_len = len(all_ids)
            feeds: dict[str, Any] = {"input_ids": step_input_ids}
            if "attention_mask" in summarizer._input_names:
                feeds["attention_mask"] = np.ones((1, seq_len), dtype=np.int64)
            if "position_ids" in summarizer._input_names:
                feeds["position_ids"] = (
                    np.array([[seq_len - 1]], dtype=np.int64)
                    if use_kv_cache and step > 0
                    else np.arange(seq_len, dtype=np.int64).reshape(1, -1)
                )
            if use_kv_cache:
                feeds.update(past_kv)

            outputs = session.run(None, feeds)
            next_logits = outputs[0][0, -1, :].copy()
            for seen_id in set(generated_ids):
                if next_logits[seen_id] > 0:
                    next_logits[seen_id] /= repetition_penalty
                else:
                    next_logits[seen_id] *= repetition_penalty

            next_token = int(np.argmax(next_logits))
            if next_token in summarizer._eos_token_ids:
                break

            generated_ids.append(next_token)
            all_ids.append(next_token)
            full_decoded = str(tokenizer.decode(generated_ids, skip_special_tokens=True))
            if len(full_decoded) > len(emitted_text):
                delta = full_decoded[len(emitted_text) :]
                emitted_text = full_decoded
                on_token(delta)

            if use_kv_cache:
                for out_name, out_val in zip(
                    summarizer._output_names[1:], outputs[1:], strict=False
                ):
                    if out_name.startswith("present."):
                        past_name = "past_key_values." + out_name[len("present.") :]
                        if past_name in past_kv:
                            past_kv[past_name] = out_val

        return emitted_text

    # Fallback: single-shot summarize call.
    text = str(summarizer.summarize(prompt))
    if text:
        on_token(text)
    return text
