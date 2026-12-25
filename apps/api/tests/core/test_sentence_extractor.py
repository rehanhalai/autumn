"""Tests for the shared sentence extraction, scoring, and DPP selection module."""

from autumn_api.core.sentence_extractor import ExtractedSentence, extract_sentences


def _word_count(text: str) -> int:
    return len(text.split())


def test_extract_sentences_returns_scored_items_in_reading_order() -> None:
    text = (
        "Neuroplasticity allows the adult brain to reorganize neural pathways "
        "after injury or learning. "
        "Cognitive scientists study how repeated retrieval strengthens long term "
        "memory retention. "
        "Quantum entanglement describes correlated particle states across large "
        "physical distances. "
        "Spaced repetition schedules review intervals right before forgetting "
        "naturally occurs. "
        "Active recall quizzes force learners to reconstruct concepts rather than "
        "passively reread notes."
    )

    results = extract_sentences(text, _word_count, max_tokens=30)

    assert len(results) == 5
    assert all(isinstance(item, ExtractedSentence) for item in results)
    assert [item.sentence_index for item in results] == [0, 1, 2, 3, 4]
    assert all(0.0 <= item.score <= 1.0 for item in results)

    selected = [item for item in results if item.is_selected]
    assert len(selected) >= 1
    assert len(selected) < len(results)
    assert [item.sentence_index for item in selected] == sorted(
        item.sentence_index for item in selected
    )
    assert all(item.text in text for item in selected)


def test_extract_sentences_handles_empty_input() -> None:
    assert extract_sentences("   \n\t  ", _word_count, max_tokens=100) == []
