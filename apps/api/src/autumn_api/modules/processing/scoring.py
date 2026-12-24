"""TF-IDF vectorization, Centroid + TextRank scoring, and DPP diversity selection."""

import math
import re
from collections import Counter
from collections.abc import Callable

_WORD_RE = re.compile(r"[a-z0-9]+")

_STOPWORDS: frozenset[str] = frozenset(
    {
        "a",
        "about",
        "above",
        "after",
        "again",
        "against",
        "all",
        "am",
        "an",
        "and",
        "any",
        "are",
        "as",
        "at",
        "be",
        "because",
        "been",
        "before",
        "being",
        "below",
        "between",
        "both",
        "but",
        "by",
        "can",
        "did",
        "do",
        "does",
        "doing",
        "don",
        "down",
        "during",
        "each",
        "few",
        "for",
        "from",
        "further",
        "had",
        "has",
        "have",
        "having",
        "he",
        "her",
        "here",
        "hers",
        "herself",
        "him",
        "himself",
        "his",
        "how",
        "i",
        "if",
        "in",
        "into",
        "is",
        "it",
        "its",
        "itself",
        "just",
        "me",
        "more",
        "most",
        "my",
        "myself",
        "no",
        "nor",
        "not",
        "now",
        "of",
        "off",
        "on",
        "once",
        "only",
        "or",
        "other",
        "our",
        "ours",
        "ourselves",
        "out",
        "over",
        "own",
        "s",
        "same",
        "she",
        "should",
        "so",
        "some",
        "such",
        "t",
        "than",
        "that",
        "the",
        "their",
        "theirs",
        "them",
        "themselves",
        "then",
        "there",
        "these",
        "they",
        "this",
        "those",
        "through",
        "to",
        "too",
        "under",
        "until",
        "up",
        "very",
        "was",
        "we",
        "were",
        "what",
        "when",
        "where",
        "which",
        "while",
        "who",
        "whom",
        "why",
        "will",
        "with",
        "you",
        "your",
        "yours",
        "yourself",
        "yourselves",
    }
)


def compute_tfidf_vectors(sentences: list[str]) -> list[list[float]]:
    """Compute L2-normalized TF-IDF vectors with stopwords removed for scoring."""
    n = len(sentences)
    if n == 0:
        return []

    tokenized: list[list[str]] = [
        [w for w in _WORD_RE.findall(s.lower()) if w not in _STOPWORDS] for s in sentences
    ]

    df: Counter[str] = Counter()
    for terms in tokenized:
        df.update(set(terms))

    vocab = sorted(df.keys())
    if not vocab:
        return [[0.0] for _ in sentences]

    term_to_idx = {term: idx for idx, term in enumerate(vocab)}
    idf = [math.log((1.0 + n) / (1.0 + df[term])) + 1.0 for term in vocab]

    vectors: list[list[float]] = []
    for terms in tokenized:
        vec = [0.0] * len(vocab)
        if not terms:
            vectors.append(vec)
            continue
        counts = Counter(terms)
        total = float(len(terms))
        for term, cnt in counts.items():
            idx = term_to_idx[term]
            vec[idx] = (cnt / total) * idf[idx]
        norm = math.sqrt(sum(v * v for v in vec))
        if norm > 0.0:
            vec = [v / norm for v in vec]
        vectors.append(vec)

    return vectors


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


def select_dpp_sentences(
    sentences: list[str],
    embeddings: list[list[float]],
    scores: list[float],
    count_tokens: Callable[[str], int],
    *,
    max_tokens: int = 500,
    quality_alpha: float = 0.5,
) -> list[int]:
    """Select a diverse high-scoring subset via greedy MAP DPP in original reading order."""
    n = len(sentences)
    if n == 0:
        return []

    qualities = [math.exp(quality_alpha * s) for s in scores]
    kernel: list[list[float]] = [
        [
            qualities[i] * max(0.0, cosine_similarity(embeddings[i], embeddings[j])) * qualities[j]
            if i != j
            else qualities[i] * qualities[i]
            for j in range(n)
        ]
        for i in range(n)
    ]

    d2 = [kernel[i][i] for i in range(n)]
    c: list[list[float]] = [[] for _ in range(n)]
    remaining = set(range(n))
    selected: list[int] = []
    used_tokens = 0

    while remaining:
        best_idx = max(remaining, key=lambda idx: d2[idx])
        if d2[best_idx] <= 1e-12:
            break

        candidate_tokens = count_tokens(sentences[best_idx])
        if selected and used_tokens + candidate_tokens > max_tokens:
            remaining.remove(best_idx)
            continue

        selected.append(best_idx)
        remaining.remove(best_idx)
        used_tokens += candidate_tokens

        if used_tokens >= max_tokens or not remaining:
            break

        denom = math.sqrt(d2[best_idx])
        c_best = c[best_idx]
        for i in list(remaining):
            proj = sum(a * b for a, b in zip(c_best, c[i], strict=True))
            e_i = (kernel[best_idx][i] - proj) / denom
            c[i].append(e_i)
            d2[i] = max(0.0, d2[i] - e_i * e_i)

    return sorted(selected)
