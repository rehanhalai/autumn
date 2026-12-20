"""Unit tests for summary-to-source cosine similarity linking."""

from autumn_api.modules.processing.linking import link_summary_sources


def test_link_summary_sources_returns_top_two_above_threshold() -> None:
    source_embeddings = [
        [1.0, 0.0, 0.0],
        [0.8, 0.6, 0.0],
        [0.0, 1.0, 0.0],
        [0.9, 0.4, 0.0],
    ]
    summary_embeddings = [
        [1.0, 0.0, 0.0],
        [0.0, 0.0, 1.0],
    ]

    links = link_summary_sources(
        summary_embeddings,
        source_embeddings,
        threshold=0.35,
        max_sources=2,
    )

    assert links[0] == [0, 3]
    assert links[1] == []
