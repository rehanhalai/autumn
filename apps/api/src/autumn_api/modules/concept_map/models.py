"""SQLAlchemy ORM models for cached concept map nodes and edges."""

from datetime import UTC, datetime

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column

from autumn_api.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(UTC)


class ConceptNode(Base):
    """Keyword node extracted for a document's concept map."""

    __tablename__ = "concept_nodes"
    __table_args__ = (CheckConstraint("is_center IN (0, 1)", name="ck_concept_nodes_is_center"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    doc_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    label: Mapped[str] = mapped_column(Text, nullable=False)
    score: Mapped[float] = mapped_column(Float, nullable=False)
    is_center: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sentence_ids_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )


class ConceptEdge(Base):
    """Same-sentence co-occurrence edge between two concept nodes."""

    __tablename__ = "concept_edges"
    __table_args__ = (CheckConstraint("weight >= 1", name="ck_concept_edges_weight"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    doc_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("concept_nodes.id", ondelete="CASCADE"), nullable=False
    )
    target_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("concept_nodes.id", ondelete="CASCADE"), nullable=False
    )
    weight: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
