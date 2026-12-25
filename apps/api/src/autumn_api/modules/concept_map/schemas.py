"""Pydantic response schemas for Feature 4 concept map endpoints."""

from pydantic import BaseModel


class ConceptSentenceOut(BaseModel):
    """Verbatim source sentence attached to a concept node."""

    id: int
    sentence_index: int
    text: str


class ConceptNodeOut(BaseModel):
    """Concept map keyword node with up to 3 top matching source sentences."""

    id: int
    label: str
    score: float
    is_center: bool
    sentence_ids: list[int]
    sentences: list[ConceptSentenceOut]


class ConceptEdgeOut(BaseModel):
    """Co-occurrence edge between two concept nodes."""

    source_id: int
    target_id: int
    weight: int


class ConceptMapResponse(BaseModel):
    """Full concept map payload for a document."""

    doc_id: int
    nodes: list[ConceptNodeOut]
    edges: list[ConceptEdgeOut]
