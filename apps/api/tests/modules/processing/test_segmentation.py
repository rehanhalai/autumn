"""Unit tests for sentence segmentation."""

from autumn_api.modules.processing.segmentation import segment_sentences


def test_segment_sentences_cleans_whitespace_and_splits() -> None:
    text = "  First   sentence.\n\nSecond\t\tsentence!   Third sentence?  "
    assert segment_sentences(text) == [
        "First sentence.",
        "Second sentence!",
        "Third sentence?",
    ]


def test_segment_sentences_preserves_abbreviations_and_decimals() -> None:
    text = "Dr. Smith measured 3.14 units, e.g. yesterday. Then he left."
    assert segment_sentences(text) == [
        "Dr. Smith measured 3.14 units, e.g. yesterday.",
        "Then he left.",
    ]


def test_segment_sentences_handles_empty_and_single_sentence() -> None:
    assert segment_sentences("   \n\t  ") == []
    assert segment_sentences("Just one sentence") == ["Just one sentence"]
