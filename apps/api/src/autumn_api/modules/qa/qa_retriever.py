"""Hybrid FTS5 (BM25) + cosine similarity retriever with RRF and abstention gate."""

import re
from dataclasses import dataclass

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from autumn_api.modules.qa.models import QaChunk
from autumn_api.modules.qa.qa_indexer import Embedder, normalize_vector, unpack_embedding

DEFAULT_MIN_COSINE_SIM = 0.58
RRF_K = 60
_TOP_PER_LEG = 10
_MAX_SELECTED_CHUNKS = 4
_MAX_CONTEXT_WORDS = 600

_RESERVED_FTS_OPERATORS = frozenset({"AND", "OR", "NOT", "NEAR"})
_NON_TOKEN_RE = re.compile(r"[^\w]+", re.UNICODE)


@dataclass(frozen=True)
class RetrievedChunk:
    """Single ranked passage returned by hybrid retrieval."""

    chunk_id: int
    chunk_index: int
    text: str
    score: float
    cosine_sim: float


@dataclass(frozen=True)
class RetrievalResult:
    """Result of hybrid search with pre-RRF cosine abstention decision."""

    chunks: list[RetrievedChunk]
    max_cosine_sim: float
    abstained: bool


def sanitize_fts_query(raw_query: str) -> str:
    """Strip FTS5 syntax chars and reserved operators so MATCH cannot error or inject."""
    cleaned = _NON_TOKEN_RE.sub(" ", raw_query)
    tokens = [tok for tok in cleaned.split() if tok and tok.upper() not in _RESERVED_FTS_OPERATORS]
    return " ".join(tokens)


def _dot(vec_a: list[float], vec_b: list[float]) -> float:
    return sum(a * b for a, b in zip(vec_a, vec_b, strict=False))


def _select_within_budget(
    ranked: list[RetrievedChunk],
    *,
    max_chunks: int = _MAX_SELECTED_CHUNKS,
    max_words: int = _MAX_CONTEXT_WORDS,
) -> list[RetrievedChunk]:
    selected: list[RetrievedChunk] = []
    used_words = 0
    for item in ranked:
        if len(selected) >= max_chunks:
            break
        words = len(item.text.split())
        if selected and used_words + words > max_words:
            continue
        selected.append(item)
        used_words += words
    return selected


async def retrieve_chunks(
    doc_id: int,
    question: str,
    db: AsyncSession,
    embedder: Embedder,
    *,
    min_cosine_sim: float = DEFAULT_MIN_COSINE_SIM,
    top_k: int = _MAX_SELECTED_CHUNKS,
) -> RetrievalResult:
    """Run scoped BM25 + cosine similarity, gate abstention pre-RRF, and fuse with RRF."""
    rows = (
        await db.scalars(
            select(QaChunk).where(QaChunk.doc_id == doc_id).order_by(QaChunk.chunk_index.asc())
        )
    ).all()
    if not rows:
        return RetrievalResult(chunks=[], max_cosine_sim=0.0, abstained=True)

    query_vec = normalize_vector(await run_in_threadpool(embedder.embed_query, question))
    chunk_by_id: dict[int, QaChunk] = {}
    cosine_scores: dict[int, float] = {}

    for row in rows:
        chunk_by_id[row.id] = row
        emb = unpack_embedding(row.embedding)
        sim = _dot(query_vec, emb) if emb else 0.0
        cosine_scores[row.id] = sim

    max_cosine = max(cosine_scores.values(), default=0.0)
    vec_ranked = sorted(
        cosine_scores.items(),
        key=lambda item: item[1],
        reverse=True,
    )[:_TOP_PER_LEG]

    # Gate strictly on raw max cosine similarity BEFORE RRF.
    if max_cosine < min_cosine_sim:
        closest = [
            RetrievedChunk(
                chunk_id=chunk_id,
                chunk_index=chunk_by_id[chunk_id].chunk_index,
                text=chunk_by_id[chunk_id].text,
                score=sim,
                cosine_sim=sim,
            )
            for chunk_id, sim in vec_ranked[:2]
        ]
        return RetrievalResult(chunks=closest, max_cosine_sim=max_cosine, abstained=True)

    # Scoped BM25 lexical leg: doc_id filter applied inside FTS query BEFORE LIMIT.
    bm25_ids: list[int] = []
    sanitized = sanitize_fts_query(question)
    if sanitized:
        fts_rows = (
            await db.execute(
                text(
                    "SELECT rowid FROM qa_chunks_fts "
                    "WHERE qa_chunks_fts MATCH :query AND doc_id = :doc_id "
                    "ORDER BY bm25(qa_chunks_fts) "
                    "LIMIT :limit"
                ),
                {"query": sanitized, "doc_id": doc_id, "limit": _TOP_PER_LEG},
            )
        ).fetchall()
        bm25_ids = [int(r[0]) for r in fts_rows if int(r[0]) in chunk_by_id]

    rrf_scores: dict[int, float] = {}
    for rank, chunk_id in enumerate(bm25_ids, start=1):
        rrf_scores[chunk_id] = rrf_scores.get(chunk_id, 0.0) + 1.0 / (RRF_K + rank)
    for rank, (chunk_id, _sim) in enumerate(vec_ranked, start=1):
        rrf_scores[chunk_id] = rrf_scores.get(chunk_id, 0.0) + 1.0 / (RRF_K + rank)

    fused = sorted(
        rrf_scores.items(),
        key=lambda item: (item[1], cosine_scores.get(item[0], 0.0)),
        reverse=True,
    )
    ranked_chunks = [
        RetrievedChunk(
            chunk_id=chunk_id,
            chunk_index=chunk_by_id[chunk_id].chunk_index,
            text=chunk_by_id[chunk_id].text,
            score=rrf_score,
            cosine_sim=cosine_scores.get(chunk_id, 0.0),
        )
        for chunk_id, rrf_score in fused
    ]
    selected = _select_within_budget(ranked_chunks, max_chunks=top_k)
    return RetrievalResult(chunks=selected, max_cosine_sim=max_cosine, abstained=False)
