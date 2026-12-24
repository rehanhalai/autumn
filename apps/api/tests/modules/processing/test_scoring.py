"""Unit tests for TF-IDF vectorization, Centroid + TextRank scoring, and DPP selection."""

from autumn_api.modules.processing.scoring import (
    compute_tfidf_vectors,
    score_sentences,
    select_dpp_sentences,
)


def test_compute_tfidf_vectors_removes_stopwords_and_normalizes() -> None:
    sentences = [
        "The quick brown fox jumps over the lazy dog.",
        "A completely different topic about quantum computing.",
    ]
    vectors = compute_tfidf_vectors(sentences)
    assert len(vectors) == 2
    assert len(vectors[0]) == len(vectors[1])
    assert abs(sum(v * v for v in vectors[0]) - 1.0) < 1e-6


def test_score_sentences_normalizes_between_zero_and_one() -> None:
    embeddings = [
        [1.0, 0.0, 0.0],
        [0.9, 0.1, 0.0],
        [0.0, 0.0, 1.0],
    ]
    scores = score_sentences(embeddings)
    assert len(scores) == 3
    assert all(0.0 <= score <= 1.0 for score in scores)
    assert scores[0] > scores[2]
    assert scores[1] > scores[2]


def test_score_sentences_handles_single_and_empty() -> None:
    assert score_sentences([]) == []
    assert score_sentences([[1.0, 0.0]]) == [1.0]


def test_select_dpp_sentences_respects_diversity_budget_and_reading_order() -> None:
    sentences = [
        "Alpha topic one.",
        "Alpha topic duplicate.",
        "Beta distinct topic.",
        "Gamma distinct topic.",
    ]
    embeddings = [
        [1.0, 0.0, 0.0],
        [0.99, 0.01, 0.0],
        [0.0, 1.0, 0.0],
        [0.0, 0.0, 1.0],
    ]
    scores = [0.95, 0.90, 0.80, 0.75]

    selected = select_dpp_sentences(
        sentences,
        embeddings,
        scores,
        count_tokens=lambda s: len(s.split()),
        max_tokens=6,
    )

    assert selected == sorted(selected)
    assert 0 in selected
    assert 2 in selected
    assert 1 not in selected
