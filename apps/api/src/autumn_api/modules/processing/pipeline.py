"""Extractive-then-abstractive summarization pipeline."""

from collections.abc import Callable

from autumn_api.modules.processing.providers import Summarizer
from autumn_api.modules.processing.scoring import (
    compute_tfidf_vectors,
    score_sentences,
    select_dpp_sentences,
)
from autumn_api.modules.processing.segmentation import prepare_extractive_sentences


def run_summarization_pipeline(
    cleaned_text: str,
    summarizer: Summarizer,
    *,
    extractive_threshold: int = 500,
    extractive_target_tokens: int = 500,
    on_progress: Callable[[dict[str, int]], None] | None = None,
) -> str:
    """Route <=500 tokens directly to Qwen3, or run Phase 3 + TF-IDF + Centroid/TextRank/DPP."""
    total_tokens = summarizer.count_tokens(cleaned_text)
    if total_tokens <= extractive_threshold:
        return summarizer.summarize(cleaned_text, on_progress=on_progress).strip()

    sentences = prepare_extractive_sentences(cleaned_text)
    if sentences:
        vectors = compute_tfidf_vectors(sentences)
        scores = score_sentences(vectors)
        selected_indices = select_dpp_sentences(
            sentences,
            vectors,
            scores,
            summarizer.count_tokens,
            max_tokens=extractive_target_tokens,
        )
        extractive_input = " ".join(sentences[idx] for idx in selected_indices) or cleaned_text
    else:
        extractive_input = cleaned_text

    return summarizer.summarize(extractive_input, on_progress=on_progress).strip()
