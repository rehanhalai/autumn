"""Unit tests for Centroid + TextRank scoring and MMR selection."""

from autumn_api.modules.processing.scoring import (
    chunk_sentences_by_tokens,
    score_sentences,
    select_mmr_sentences,
)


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


def test_select_mmr_respects_token_budget_and_original_order() -> None:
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

    selected = select_mmr_sentences(
        sentences,
        embeddings,
        scores,
        count_tokens=lambda s: len(s.split()),
        lambda_param=0.7,
        max_tokens=6,
    )

    assert selected == sorted(selected)
    assert 0 in selected
    assert 2 in selected
    assert 1 not in selected


def test_chunk_sentences_by_tokens_splits_at_budget() -> None:
    sentences = [
        "One two three.",
        "Four five six.",
        "Seven eight nine.",
    ]
    chunks = chunk_sentences_by_tokens(
        sentences,
        count_tokens=lambda s: len(s.split()),
        max_chunk_tokens=6,
    )
    assert chunks == [
        "One two three. Four five six.",
        "Seven eight nine.",
    ]
