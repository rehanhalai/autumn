"""Unit tests for sentence segmentation and Phase 3 sentence prep."""

from autumn_api.modules.processing.segmentation import (
    prepare_extractive_sentences,
    segment_sentences,
)


def test_segment_sentences_cleans_whitespace_and_splits() -> None:
    text = "  First   sentence.\n\nSecond\t\tsentence!   Third sentence?  "
    assert segment_sentences(text) == [
        "First sentence.",
        "Second sentence!",
        "Third sentence?",
    ]


def test_segment_sentences_preserves_abbreviations_initials_and_decimals() -> None:
    text = (
        "George A. Miller and Dr. Smith measured 3.14 units, e.g. yesterday. "
        "Then they published the findings."
    )
    assert segment_sentences(text) == [
        "George A. Miller and Dr. Smith measured 3.14 units, e.g. yesterday.",
        "Then they published the findings.",
    ]


def test_segment_sentences_handles_empty_and_single_sentence() -> None:
    assert segment_sentences("   \n\t  ") == []
    assert segment_sentences("Just one sentence") == ["Just one sentence"]


def test_prepare_extractive_sentences_filters_length_dangling_and_duplicates() -> None:
    short_sentence = "Too short."
    dangling_sentence = (
        "However, this sentence starts with a dangling reference and is long enough to pass."
    )
    long_sentence = "A" * 245 + "."
    valid_a = (
        "Spaced repetition schedules reviews at expanding intervals to strengthen long-term recall."
    )
    near_dup_a = (
        "Spaced repetition schedules reviews at expanding intervals to strengthen long-term memory."
    )
    valid_b = (
        "Active recall requires retrieving information from memory rather than passively rereading."
    )

    text = " ".join(
        [short_sentence, dangling_sentence, long_sentence, valid_a, near_dup_a, valid_b]
    )
    prepared = prepare_extractive_sentences(text)

    assert prepared == [valid_a, valid_b]
