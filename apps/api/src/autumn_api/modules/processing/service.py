"""Orchestration service for Feature 1 (Text Pipeline & Summary)."""

from autumn_api.modules.processing.linking import link_summary_sources
from autumn_api.modules.processing.providers import Embedder, Summarizer
from autumn_api.modules.processing.schemas import ProcessedDoc, SentenceItem, SummaryItem
from autumn_api.modules.processing.scoring import (
    chunk_sentences_by_tokens,
    score_sentences,
    select_mmr_sentences,
)
from autumn_api.modules.processing.segmentation import segment_sentences


def process_text(
    text: str,
    embedder: Embedder,
    summarizer: Summarizer,
) -> ProcessedDoc:
    """Run segmentation, scoring/MMR, summarization, and source linking."""
    raw_sentences = segment_sentences(text)
    if not raw_sentences:
        return ProcessedDoc(sentences=[], summary=[])

    source_embeddings = embedder.embed(raw_sentences)
    scores = score_sentences(source_embeddings)

    sentence_items = [
        SentenceItem(id=idx, text=sentence, score=round(score, 4))
        for idx, (sentence, score) in enumerate(zip(raw_sentences, scores, strict=True))
    ]

    selected_indices = select_mmr_sentences(
        raw_sentences,
        source_embeddings,
        scores,
        count_tokens=summarizer.count_tokens,
        lambda_param=0.7,
        max_tokens=1800,
    )
    selected_sentences = [raw_sentences[idx] for idx in selected_indices]
    chunks = chunk_sentences_by_tokens(
        selected_sentences,
        count_tokens=summarizer.count_tokens,
        max_chunk_tokens=900,
    )

    chunk_summaries = [
        part.strip() for chunk in chunks if (part := summarizer.summarize(chunk).strip())
    ]
    raw_summary = " ".join(chunk_summaries)
    summary_sentences = segment_sentences(raw_summary)
    if not summary_sentences:
        return ProcessedDoc(sentences=sentence_items, summary=[])

    summary_embeddings = embedder.embed(summary_sentences)
    linked_ids = link_summary_sources(
        summary_embeddings,
        source_embeddings,
        threshold=0.35,
        max_sources=2,
    )

    summary_items = [
        SummaryItem(text=sum_sentence, source_ids=ids)
        for sum_sentence, ids in zip(summary_sentences, linked_ids, strict=True)
    ]

    return ProcessedDoc(sentences=sentence_items, summary=summary_items)
