"""Whitespace normalization, abbreviation-safe segmentation, and Phase 3 sentence prep."""

import re

_ABBREVIATIONS = (
    "Dr.",
    "Mr.",
    "Mrs.",
    "Ms.",
    "Prof.",
    "Sr.",
    "Jr.",
    "St.",
    "vs.",
    "etc.",
    "e.g.",
    "i.e.",
    "Fig.",
    "Eq.",
)

_WHITESPACE_RE = re.compile(r"\s+")
_INITIAL_RE = re.compile(r"\b([A-Z])\.(?=\s+[A-Z])")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(\[])")
_DANGLING_PREFIX_RE = re.compile(
    r"^(?:this\s|these\s|it\s|in the same\b|however,|therefore,|for example,)",
    re.IGNORECASE,
)
_WORD_RE = re.compile(r"[a-z0-9]+")


def _protect_abbreviations(text: str) -> str:
    """Temporarily replace periods in abbreviations and single-letter initials."""
    protected = _INITIAL_RE.sub(r"\1<DOT>", text)
    for abbr in _ABBREVIATIONS:
        safe = abbr.replace(".", "<DOT>")
        protected = protected.replace(abbr, safe)
    return protected


def _restore_abbreviations(text: str) -> str:
    return text.replace("<DOT>", ".")


def segment_sentences(text: str) -> list[str]:
    """Clean whitespace and split raw text into non-empty sentences."""
    normalized = _WHITESPACE_RE.sub(" ", text).strip()
    if not normalized:
        return []

    protected = _protect_abbreviations(normalized)
    raw_parts = _SENTENCE_SPLIT_RE.split(protected)
    return [_restore_abbreviations(part).strip() for part in raw_parts if part.strip()]


def _word_overlap_ratio(words_a: set[str], words_b: set[str]) -> float:
    if not words_a or not words_b:
        return 0.0
    union = words_a | words_b
    return len(words_a & words_b) / len(union)


def prepare_extractive_sentences(
    text: str,
    *,
    min_chars: int = 55,
    max_chars: int = 240,
    max_overlap: float = 0.55,
) -> list[str]:
    """Run Phase 3 sentence-level prep: split, length filter, dangling ref filter, dedup."""
    candidates = segment_sentences(text)
    kept: list[str] = []
    kept_words: list[set[str]] = []

    for sentence in candidates:
        length = len(sentence)
        if length < min_chars or length > max_chars:
            continue
        if _DANGLING_PREFIX_RE.match(sentence):
            continue

        words = set(_WORD_RE.findall(sentence.lower()))
        if any(_word_overlap_ratio(words, prev_words) > max_overlap for prev_words in kept_words):
            continue

        kept.append(sentence)
        kept_words.append(words)

    return kept
