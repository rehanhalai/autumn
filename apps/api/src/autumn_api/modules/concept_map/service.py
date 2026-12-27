"""YAKE keyword extraction, sentence matching, and co-occurrence edge building."""

import re
from dataclasses import dataclass

from autumn_api.core.sentence_extractor import STOPWORDS

MIN_NODES = 3
MAX_NODES = 12
MAX_EDGES_PER_NODE = 10
MAX_SENTENCES_PER_NODE = 3

_WORD_RE = re.compile(r"[a-zA-Z]+")
_NON_ALNUM_RE = re.compile(r"[^a-zA-Z0-9\s]")


class YakeUnavailableError(RuntimeError):
    """Raised when the optional `yake` package (local-ai extra) is not installed."""


@dataclass(frozen=True)
class SentenceRecord:
    """Minimal sentence data needed for concept matching and ranking."""

    id: int
    sentence_index: int
    text: str
    score: float


def _normalize_key(text: str) -> str:
    return re.sub(r"\s+", " ", _NON_ALNUM_RE.sub("", text.strip().lower())).strip()


def _is_valid_keyword(candidate: str) -> bool:
    """Return True if candidate passes length, non-number, and stopword filters."""
    cleaned = candidate.strip()
    if len(cleaned) < 3:
        return False
    words = _WORD_RE.findall(cleaned.lower())
    if not words:
        return False
    return not all(word in STOPWORDS for word in words)


def _normalize_yake_score(raw_score: float) -> float:
    """Invert YAKE raw score (lower is better) into (0, 1] where higher is better."""
    return round(1.0 / (1.0 + max(0.0, float(raw_score))), 4)


def extract_concept_keywords(
    text: str,
    *,
    max_nodes: int = MAX_NODES,
) -> list[tuple[str, float]]:
    """Extract top filtered keywords/phrases (1-3 words) with normalized importance scores."""
    if not text.strip():
        return []

    import importlib

    try:
        yake = importlib.import_module("yake")
    except ImportError as exc:
        raise YakeUnavailableError(
            "Concept map generation requires the optional local-ai extra (`yake`). "
            "Install it with: uv sync --extra local-ai"
        ) from exc

    extractor = yake.KeywordExtractor(lan="en", n=3, dedupLim=0.9, top=40, features=None)
    raw_keywords = extractor.extract_keywords(text)

    kept: list[tuple[str, float]] = []
    seen: set[str] = set()

    for candidate, raw_score in raw_keywords:
        cleaned = re.sub(r"\s+", " ", candidate.strip())
        if not _is_valid_keyword(cleaned):
            continue
        key = _normalize_key(cleaned)
        if not key or key in seen:
            continue
        seen.add(key)
        kept.append((cleaned, _normalize_yake_score(raw_score)))

    kept.sort(key=lambda item: (-item[1], item[0].lower()))
    return kept[:max_nodes]


def match_sentences_for_keyword(
    label: str,
    sentences: list[SentenceRecord],
    *,
    top_k: int = MAX_SENTENCES_PER_NODE,
) -> tuple[list[int], list[SentenceRecord]]:
    """Find verbatim case-insensitive matches ordered by score desc, sentence_index asc."""
    pattern = re.compile(rf"(?<!\w){re.escape(label.strip())}(?!\w)", re.IGNORECASE)
    matches = [row for row in sentences if pattern.search(row.text)]
    matches.sort(key=lambda row: (-row.score, row.sentence_index))
    return [row.id for row in matches], matches[:top_k]


def build_concept_edges(
    node_sentence_sets: list[tuple[int, set[int]]],
    *,
    max_edges_per_node: int = MAX_EDGES_PER_NODE,
) -> list[tuple[int, int, int]]:
    """Build undirected co-occurrence edges sorted by weight desc with per-node cap."""
    candidates: list[tuple[int, int, int]] = []
    n = len(node_sentence_sets)
    for i in range(n):
        source_id, source_sents = node_sentence_sets[i]
        if not source_sents:
            continue
        for j in range(i + 1, n):
            target_id, target_sents = node_sentence_sets[j]
            if not target_sents:
                continue
            weight = len(source_sents & target_sents)
            if weight >= 1:
                pair_src, pair_tgt = (
                    (source_id, target_id) if source_id < target_id else (target_id, source_id)
                )
                candidates.append((pair_src, pair_tgt, weight))

    candidates.sort(key=lambda item: (-item[2], item[0], item[1]))

    degrees: dict[int, int] = {}
    selected: list[tuple[int, int, int]] = []
    for source_id, target_id, weight in candidates:
        if degrees.get(source_id, 0) >= max_edges_per_node:
            continue
        if degrees.get(target_id, 0) >= max_edges_per_node:
            continue
        selected.append((source_id, target_id, weight))
        degrees[source_id] = degrees.get(source_id, 0) + 1
        degrees[target_id] = degrees.get(target_id, 0) + 1

    return selected
