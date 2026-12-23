"""Chunking, batched hierarchical summarization, and mean-pooled chunk embeddings."""

import math
from collections.abc import Callable

from autumn_api.modules.processing.providers import Embedder, Summarizer
from autumn_api.modules.processing.segmentation import segment_sentences


def chunk_text_for_summary(
    text: str,
    count_tokens: Callable[[str], int],
    *,
    max_tokens: int = 800,
    sentence_overlap: int = 2,
) -> list[str]:
    """Split text into sentence-aligned chunks <= max_tokens with sentence overlap."""
    sentences = segment_sentences(text)
    if not sentences:
        return []

    chunks: list[str] = []
    start = 0
    total = len(sentences)

    while start < total:
        end = start
        current: list[str] = []
        while end < total:
            candidate = [*current, sentences[end]]
            if current and count_tokens(" ".join(candidate)) > max_tokens:
                break
            current = candidate
            end += 1

        chunks.append(" ".join(current))
        if end >= total:
            break

        next_start = max(start + 1, end - sentence_overlap)
        start = next_start

    return chunks


def summarize_hierarchically(
    text: str,
    summarizer: Summarizer,
    *,
    batch_size: int = 4,
    on_progress: Callable[[dict[str, int]], None] | None = None,
) -> tuple[str, list[str]]:
    """Summarize directly if < 1024 tokens, else batched hierarchical L1->L2->... merge."""
    effective_batch = max(1, batch_size)
    total_tokens = summarizer.count_tokens(text)

    if total_tokens < 1024:
        summary = summarizer.summarize(text).strip()
        if on_progress is not None:
            on_progress(
                {
                    "level": 1,
                    "completed_chunks": 1,
                    "total_chunks": 1,
                    "completed_batches": 1,
                    "total_batches": 1,
                }
            )
        return summary, [text]

    l1_chunks = chunk_text_for_summary(
        text,
        summarizer.count_tokens,
        max_tokens=800,
        sentence_overlap=2,
    )
    if not l1_chunks:
        return "", []

    current_chunks = l1_chunks
    level = 1

    while True:
        total_chunks = len(current_chunks)
        total_batches = math.ceil(total_chunks / effective_batch)
        level_summaries: list[str] = []
        completed_chunks = 0

        for batch_idx in range(total_batches):
            batch = current_chunks[batch_idx * effective_batch : (batch_idx + 1) * effective_batch]
            batch_out = summarizer.summarize_batch(batch)
            level_summaries.extend(part.strip() for part in batch_out if part.strip())
            completed_chunks += len(batch)
            if on_progress is not None:
                on_progress(
                    {
                        "level": level,
                        "completed_chunks": completed_chunks,
                        "total_chunks": total_chunks,
                        "completed_batches": batch_idx + 1,
                        "total_batches": total_batches,
                    }
                )

        merged = " ".join(level_summaries).strip()
        if len(level_summaries) <= 1:
            return merged, l1_chunks

        if summarizer.count_tokens(merged) < 1024:
            final_summary = summarizer.summarize(merged).strip()
            return final_summary, l1_chunks

        level += 1
        current_chunks = chunk_text_for_summary(
            merged,
            summarizer.count_tokens,
            max_tokens=800,
            sentence_overlap=2,
        )
        if not current_chunks:
            return merged, l1_chunks


def split_for_embedding(
    text: str,
    encode_tokens: Callable[[str], list[int]],
    decode_tokens: Callable[[list[int]], str],
    *,
    piece_tokens: int = 220,
    overlap_tokens: int = 30,
) -> list[str]:
    """Split text into ~220-token overlapping windows for MiniLM's 256-token limit."""
    token_ids = encode_tokens(text)
    if not token_ids:
        return []
    if len(token_ids) <= piece_tokens:
        return [decode_tokens(token_ids)]

    stride = max(1, piece_tokens - overlap_tokens)
    pieces: list[str] = []
    start = 0
    while start < len(token_ids):
        window = token_ids[start : start + piece_tokens]
        decoded = decode_tokens(window).strip()
        if decoded:
            pieces.append(decoded)
        if start + piece_tokens >= len(token_ids):
            break
        start += stride
    return pieces


def embed_chunk_mean_pooled(
    chunk_text: str,
    embedder: Embedder,
    *,
    piece_tokens: int = 220,
    overlap_tokens: int = 30,
) -> list[float]:
    """Embed ~220-token pieces of a chunk and mean-pool into one normalized float[384] vector."""
    pieces = split_for_embedding(
        chunk_text,
        embedder.encode_tokens,
        embedder.decode_tokens,
        piece_tokens=piece_tokens,
        overlap_tokens=overlap_tokens,
    )
    if not pieces:
        return [0.0] * 384

    vectors = embedder.embed(pieces)
    dim = len(vectors[0])
    count = len(vectors)
    mean_vec = [sum(vec[d] for vec in vectors) / count for d in range(dim)]
    norm = math.sqrt(sum(v * v for v in mean_vec))
    if norm <= 1e-12:
        return mean_vec
    return [v / norm for v in mean_vec]
