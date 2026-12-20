"""Extractive sentence scoring (Centroid + TextRank) and MMR selection."""

import math
from collections.abc import Callable


def dot_product(vec_a: list[float], vec_b: list[float]) -> float:
    """Compute dot product between two equal-length vectors."""
    return sum(a * b for a, b in zip(vec_a, vec_b, strict=True))


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    """Compute cosine similarity between two vectors."""
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot_product(vec_a, vec_b) / (norm_a * norm_b)


def _min_max_normalize(values: list[float]) -> list[float]:
    if not values:
        return []
    low = min(values)
    high = max(values)
    span = high - low
    if span <= 1e-12:
        return [1.0 for _ in values]
    return [(v - low) / span for v in values]


def _centroid_scores(embeddings: list[list[float]]) -> list[float]:
    n = len(embeddings)
    if n == 0:
        return []
    dim = len(embeddings[0])
    centroid = [sum(vec[d] for vec in embeddings) / n for d in range(dim)]
    raw = [cosine_similarity(vec, centroid) for vec in embeddings]
    return _min_max_normalize(raw)


def _textrank_scores(
    embeddings: list[list[float]],
    damping: float = 0.85,
    max_iter: int = 50,
    tol: float = 1e-6,
) -> list[float]:
    n = len(embeddings)
    if n == 0:
        return []
    if n == 1:
        return [1.0]

    matrix: list[list[float]] = [[0.0] * n for _ in range(n)]
    for i in range(n):
        row_sum = 0.0
        for j in range(n):
            if i == j:
                continue
            sim = max(0.0, cosine_similarity(embeddings[i], embeddings[j]))
            matrix[i][j] = sim
            row_sum += sim
        if row_sum > 0.0:
            for j in range(n):
                matrix[i][j] /= row_sum

    ranks = [1.0 / n] * n
    base = (1.0 - damping) / n
    for _ in range(max_iter):
        next_ranks = [base] * n
        for i in range(n):
            for j in range(n):
                if matrix[j][i] > 0.0:
                    next_ranks[i] += damping * ranks[j] * matrix[j][i]
        diff = sum(abs(a - b) for a, b in zip(next_ranks, ranks, strict=True))
        ranks = next_ranks
        if diff < tol:
            break

    return _min_max_normalize(ranks)


def score_sentences(embeddings: list[list[float]]) -> list[float]:
    """Compute 50/50 Centroid + TextRank scores normalized to [0, 1]."""
    if not embeddings:
        return []
    centroid = _centroid_scores(embeddings)
    textrank = _textrank_scores(embeddings)
    return [0.5 * c + 0.5 * t for c, t in zip(centroid, textrank, strict=True)]


def select_mmr_sentences(
    sentences: list[str],
    embeddings: list[list[float]],
    scores: list[float],
    count_tokens: Callable[[str], int],
    *,
    lambda_param: float = 0.7,
    max_tokens: int = 512,
) -> list[int]:
    """Select diverse high-scoring sentence indices within token budget in original order."""
    n = len(sentences)
    if n == 0:
        return []

    selected: list[int] = []
    remaining = set(range(n))
    used_tokens = 0

    while remaining:
        best_idx: int | None = None
        best_mmr = float("-inf")

        for idx in remaining:
            relevance = scores[idx]
            redundancy = (
                max(cosine_similarity(embeddings[idx], embeddings[s]) for s in selected)
                if selected
                else 0.0
            )
            mmr_score = lambda_param * relevance - (1.0 - lambda_param) * redundancy
            if mmr_score > best_mmr:
                best_mmr = mmr_score
                best_idx = idx

        if best_idx is None:
            break

        candidate_tokens = count_tokens(sentences[best_idx])
        if selected and used_tokens + candidate_tokens > max_tokens:
            remaining.remove(best_idx)
            continue

        selected.append(best_idx)
        remaining.remove(best_idx)
        used_tokens += candidate_tokens

        if used_tokens >= max_tokens:
            break

    return sorted(selected)


def chunk_sentences_by_tokens(
    sentences: list[str],
    count_tokens: Callable[[str], int],
    *,
    max_chunk_tokens: int = 900,
) -> list[str]:
    """Group ordered sentences into text chunks within max_chunk_tokens."""
    if not sentences:
        return []

    chunks: list[str] = []
    current_group: list[str] = []
    current_tokens = 0

    for sentence in sentences:
        tokens = count_tokens(sentence)
        if current_group and current_tokens + tokens > max_chunk_tokens:
            chunks.append(" ".join(current_group))
            current_group = [sentence]
            current_tokens = tokens
        else:
            current_group.append(sentence)
            current_tokens += tokens

    if current_group:
        chunks.append(" ".join(current_group))

    return chunks
