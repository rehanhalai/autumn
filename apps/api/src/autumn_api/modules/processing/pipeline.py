"""Extractive-then-abstractive summarization pipeline."""

from collections.abc import Callable
from dataclasses import dataclass

from autumn_api.core.sentence_extractor import ExtractedSentence, extract_sentences
from autumn_api.modules.processing.providers import Summarizer


@dataclass(frozen=True)
class SummarizationResult:
    """Output of the summarization pipeline including extracted sentence metadata."""

    summary: str
    sentences: list[ExtractedSentence]


def run_summarization_with_sentences(
    cleaned_text: str,
    summarizer: Summarizer,
    *,
    extractive_threshold: int = 500,
    extractive_target_tokens: int = 500,
    on_progress: Callable[[dict[str, int]], None] | None = None,
) -> SummarizationResult:
    """Route <=500 tokens directly to Qwen3, or extract via shared pipeline and summarize."""
    total_tokens = summarizer.count_tokens(cleaned_text)
    if total_tokens <= extractive_threshold:
        summary = summarizer.summarize(cleaned_text, on_progress=on_progress).strip()
        return SummarizationResult(summary=summary, sentences=[])

    extracted = extract_sentences(
        cleaned_text,
        summarizer.count_tokens,
        max_tokens=extractive_target_tokens,
    )
    if extracted:
        selected_texts = [item.text for item in extracted if item.is_selected]
        extractive_input = " ".join(selected_texts) or cleaned_text
    else:
        extractive_input = cleaned_text

    summary = summarizer.summarize(extractive_input, on_progress=on_progress).strip()
    return SummarizationResult(summary=summary, sentences=extracted)


def run_summarization_pipeline(
    cleaned_text: str,
    summarizer: Summarizer,
    *,
    extractive_threshold: int = 500,
    extractive_target_tokens: int = 500,
    on_progress: Callable[[dict[str, int]], None] | None = None,
) -> str:
    """Return only the abstractive summary string."""
    return run_summarization_with_sentences(
        cleaned_text,
        summarizer,
        extractive_threshold=extractive_threshold,
        extractive_target_tokens=extractive_target_tokens,
        on_progress=on_progress,
    ).summary
