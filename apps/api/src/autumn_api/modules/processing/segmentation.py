"""Whitespace normalization and sentence segmentation."""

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
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(\[])")


def _protect_abbreviations(text: str) -> str:
    """Temporarily replace periods in common abbreviations to avoid false splits."""
    protected = text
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
