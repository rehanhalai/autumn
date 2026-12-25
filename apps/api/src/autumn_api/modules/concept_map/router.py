"""Routes for Feature 4 concept map generation and cached retrieval."""

import asyncio
import json
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from autumn_api.core.database import get_db
from autumn_api.core.sentence_extractor import extract_sentences
from autumn_api.modules.concept_map.models import ConceptEdge, ConceptNode
from autumn_api.modules.concept_map.schemas import (
    ConceptEdgeOut,
    ConceptMapResponse,
    ConceptNodeOut,
    ConceptSentenceOut,
)
from autumn_api.modules.concept_map.service import (
    MAX_SENTENCES_PER_NODE,
    MIN_NODES,
    SentenceRecord,
    YakeUnavailableError,
    build_concept_edges,
    extract_concept_keywords,
    match_sentences_for_keyword,
)
from autumn_api.modules.processing.models import Document, Sentence

router = APIRouter(tags=["concept-map"])

_doc_map_locks: dict[int, asyncio.Lock] = {}


def _get_doc_lock(doc_id: int) -> asyncio.Lock:
    lock = _doc_map_locks.get(doc_id)
    if lock is None:
        lock = asyncio.Lock()
        _doc_map_locks[doc_id] = lock
    return lock


async def _load_cached_map(db: AsyncSession, doc_id: int) -> ConceptMapResponse | None:
    """Load cached nodes, edges, and top source sentences if they exist for doc_id."""
    node_rows = (
        await db.scalars(
            select(ConceptNode)
            .where(ConceptNode.doc_id == doc_id)
            .order_by(ConceptNode.is_center.desc(), ConceptNode.score.desc(), ConceptNode.id)
        )
    ).all()
    if not node_rows:
        return None

    edge_rows = (
        await db.scalars(
            select(ConceptEdge)
            .where(ConceptEdge.doc_id == doc_id)
            .order_by(ConceptEdge.weight.desc(), ConceptEdge.source_id, ConceptEdge.target_id)
        )
    ).all()

    all_sentence_ids: set[int] = set()
    parsed_ids: dict[int, list[int]] = {}
    for node in node_rows:
        ids = [int(item) for item in json.loads(node.sentence_ids_json)]
        parsed_ids[node.id] = ids
        all_sentence_ids.update(ids)

    sentence_by_id: dict[int, Sentence] = {}
    if all_sentence_ids:
        sentence_rows = (
            await db.scalars(select(Sentence).where(Sentence.id.in_(all_sentence_ids)))
        ).all()
        sentence_by_id = {row.id: row for row in sentence_rows}

    nodes_out: list[ConceptNodeOut] = []
    for node in node_rows:
        ids = parsed_ids[node.id]
        matched = [sentence_by_id[sid] for sid in ids if sid in sentence_by_id]
        matched.sort(key=lambda row: (-row.score, row.sentence_index))
        top_sentences = [
            ConceptSentenceOut(
                id=row.id,
                sentence_index=row.sentence_index,
                text=row.text,
            )
            for row in matched[:MAX_SENTENCES_PER_NODE]
        ]
        nodes_out.append(
            ConceptNodeOut(
                id=node.id,
                label=node.label,
                score=node.score,
                is_center=node.is_center == 1,
                sentence_ids=ids,
                sentences=top_sentences,
            )
        )

    edges_out = [
        ConceptEdgeOut(source_id=edge.source_id, target_id=edge.target_id, weight=edge.weight)
        for edge in edge_rows
    ]
    return ConceptMapResponse(doc_id=doc_id, nodes=nodes_out, edges=edges_out)


@router.get("/documents/{doc_id}/concept-map")
async def get_document_concept_map(
    doc_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ConceptMapResponse:
    """Return a cached concept map for doc_id, generating it lazily on first request."""
    doc = await db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    async with _get_doc_lock(doc_id):
        cached = await _load_cached_map(db, doc_id)
        if cached is not None:
            return cached

        sentence_rows = (
            await db.scalars(
                select(Sentence).where(Sentence.doc_id == doc_id).order_by(Sentence.sentence_index)
            )
        ).all()

        if not sentence_rows:
            extracted = await run_in_threadpool(
                extract_sentences,
                doc.cleaned_text,
                lambda s: len(s.split()),
            )
            persisted: list[Sentence] = []
            for item in extracted:
                row = Sentence(
                    doc_id=doc_id,
                    sentence_index=item.sentence_index,
                    text=item.text,
                    score=item.score,
                    is_selected=item.is_selected,
                )
                db.add(row)
                persisted.append(row)
            if persisted:
                await db.flush()
                sentence_rows = persisted

        try:
            keywords = await run_in_threadpool(extract_concept_keywords, doc.cleaned_text)
        except YakeUnavailableError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc

        if len(keywords) < MIN_NODES:
            if sentence_rows:
                await db.commit()
            return ConceptMapResponse(doc_id=doc_id, nodes=[], edges=[])

        records = [
            SentenceRecord(
                id=row.id,
                sentence_index=row.sentence_index,
                text=row.text,
                score=row.score,
            )
            for row in sentence_rows
        ]

        created_nodes: list[ConceptNode] = []
        node_matches: list[list[int]] = []
        for idx, (label, score) in enumerate(keywords):
            matched_ids, _top_sentences = match_sentences_for_keyword(label, records)
            node = ConceptNode(
                doc_id=doc_id,
                label=label,
                score=score,
                is_center=1 if idx == 0 else 0,
                sentence_ids_json=json.dumps(matched_ids),
            )
            db.add(node)
            created_nodes.append(node)
            node_matches.append(matched_ids)

        await db.flush()

        edge_tuples = build_concept_edges(
            [(node.id, set(ids)) for node, ids in zip(created_nodes, node_matches, strict=True)]
        )
        for source_id, target_id, weight in edge_tuples:
            db.add(
                ConceptEdge(
                    doc_id=doc_id,
                    source_id=source_id,
                    target_id=target_id,
                    weight=weight,
                )
            )

        await db.commit()
        result = await _load_cached_map(db, doc_id)
        return result or ConceptMapResponse(doc_id=doc_id, nodes=[], edges=[])
