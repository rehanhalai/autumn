"""YAKE-based cloze card generator, bad-blank filter, dedup, and fuzzy answer checker."""

import difflib
import re
from dataclasses import dataclass

from autumn_api.core.sentence_extractor import STOPWORDS

MAX_CARDS_PER_DOC = 10
FUZZY_MATCH_THRESHOLD = 0.80
_BLANK = "_____"
_WORD_RE = re.compile(r"[a-zA-Z]+")
_NON_ALNUM_RE = re.compile(r"[^a-zA-Z0-9\s]")


class YakeUnavailableError(RuntimeError):
    """Raised when the optional `yake` package (local-ai extra) is not installed."""


@dataclass(frozen=True)
class ClozeDraft:
    """Validated cloze card draft ready to persist."""

    source_sentence_id: int
    prompt: str
    answer: str


def _normalize_for_match(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


def _is_valid_candidate(candidate: str, sentence: str) -> re.Match[str] | None:
    """Return the exact first verbatim match if candidate passes all bad-blank checks."""
    cleaned = candidate.strip()
    if len(cleaned) < 3:
        return None

    # Reject numbers/punctuation-only terms.
    words = _WORD_RE.findall(cleaned.lower())
    if not words:
        return None

    # Reject stopwords-only terms.
    if all(word in STOPWORDS for word in words):
        return None

    # Must match verbatim (case-insensitive) at word boundaries in the sentence.
    pattern = re.compile(rf"(?<!\w){re.escape(cleaned)}(?!\w)", re.IGNORECASE)
    return pattern.search(sentence)


def extract_cloze_from_sentence(sentence: str) -> tuple[str, str] | None:
    """Extract the top valid YAKE term and return (prompt_with_blank, verbatim_answer)."""
    import importlib

    try:
        yake = importlib.import_module("yake")
    except ImportError as exc:
        raise YakeUnavailableError(
            "Cloze card generation requires the optional local-ai extra (`yake`). "
            "Install it with: uv sync --extra local-ai"
        ) from exc

    extractor = yake.KeywordExtractor(lan="en", n=3, dedupLim=0.9, top=10, features=None)
    keywords = extractor.extract_keywords(sentence)

    for candidate, _score in keywords:
        match = _is_valid_candidate(candidate, sentence)
        if match is not None:
            verbatim = match.group(0)
            prompt = f"{sentence[: match.start()]}{_BLANK}{sentence[match.end() :]}"
            return prompt, verbatim

    return None


def build_cloze_drafts(
    sentences: list[tuple[int, str, float]],
    *,
    max_cards: int = MAX_CARDS_PER_DOC,
) -> list[ClozeDraft]:
    """Pick up to `max_cards` highest-scored unique cloze cards from (id, text, score) rows."""
    ranked = sorted(sentences, key=lambda item: item[2], reverse=True)
    drafts: list[ClozeDraft] = []
    seen_answers: set[str] = set()

    for sentence_id, text, _score in ranked:
        if len(drafts) >= max_cards:
            break
        result = extract_cloze_from_sentence(text)
        if result is None:
            continue
        prompt, answer = result
        key = _normalize_for_match(_NON_ALNUM_RE.sub("", answer))
        if not key or key in seen_answers:
            continue
        seen_answers.add(key)
        drafts.append(ClozeDraft(source_sentence_id=sentence_id, prompt=prompt, answer=answer))

    return drafts


def check_answer(
    user_answer: str,
    expected_answer: str,
    *,
    threshold: float = FUZZY_MATCH_THRESHOLD,
) -> tuple[bool, float]:
    """Compare user answer against expected answer with case-insensitive fuzzy matching."""
    norm_user = _normalize_for_match(user_answer)
    norm_expected = _normalize_for_match(expected_answer)
    if not norm_user or not norm_expected:
        return False, 0.0
    if norm_user == norm_expected:
        return True, 1.0

    score = round(difflib.SequenceMatcher(None, norm_user, norm_expected).ratio(), 4)
    return score >= threshold, score
