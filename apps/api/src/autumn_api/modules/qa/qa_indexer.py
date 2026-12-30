"""Chunking, float32 vector packing, local BGE embedder, and atomic lazy indexer."""

import asyncio
import importlib
import math
import struct
from collections.abc import Callable
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Protocol

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from autumn_api.core.config import get_settings
from autumn_api.core.sentence_extractor import _SENTENCE_SPLIT_RE, _protect_abbreviations
from autumn_api.modules.processing.models import Document
from autumn_api.modules.processing.providers import _select_onnx_providers
from autumn_api.modules.qa.models import QaChunk

BGE_QUERY_PREFIX = "Represent this sentence for searching relevant passages: "
_TARGET_WORDS = 150
_HARD_MAX_WORDS = 220
_MIN_SENTENCES = 3
_MAX_SENTENCES = 5
_OVERLAP_SENTENCES = 1

_doc_index_locks: dict[int, asyncio.Lock] = {}


class ModelUnavailableError(RuntimeError):
    """Raised when the local embedding model or runtime dependencies are unavailable."""

    code = "MODEL_UNAVAILABLE"


class Embedder(Protocol):
    """Protocol for dense text embedding providers."""

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        """Return L2-normalized embedding vectors for document chunks."""
        ...

    def embed_query(self, query: str) -> list[float]:
        """Return L2-normalized embedding vector for a search query."""
        ...


@dataclass(frozen=True)
class ChunkDraft:
    """Unsaved overlapping sentence chunk with exact character offsets in cleaned_text."""

    chunk_index: int
    text: str
    char_start: int
    char_end: int


def normalize_vector(values: list[float]) -> list[float]:
    """L2-normalize a float vector."""
    norm = math.sqrt(sum(v * v for v in values))
    if norm <= 1e-12:
        return [0.0 for _ in values]
    return [v / norm for v in values]


def pack_embedding(values: list[float]) -> bytes:
    """Pack a normalized float vector into little-endian float32 bytes."""
    normed = normalize_vector(values)
    return struct.pack(f"<{len(normed)}f", *normed)


def unpack_embedding(blob: bytes) -> list[float]:
    """Unpack little-endian float32 bytes into a Python float list."""
    if not blob:
        return []
    count = len(blob) // 4
    return list(struct.unpack(f"<{count}f", blob))


def _split_sentence_spans(text: str) -> list[tuple[int, int]]:
    """Split text into (start, end) spans using shared abbreviation-safe rules."""
    if not text or not text.strip():
        return []

    protected = _protect_abbreviations(text)
    spans: list[tuple[int, int]] = []
    # Map protected string indices back to original text indices because <DOT> replaces ".".
    orig_pos = 0
    prot_pos = 0
    for match in _SENTENCE_SPLIT_RE.finditer(protected):
        segment_prot = protected[prot_pos : match.start()]
        orig_len = len(segment_prot.replace("<DOT>", "."))
        seg_start = orig_pos
        seg_end = orig_pos + orig_len
        while seg_start < seg_end and text[seg_start].isspace():
            seg_start += 1
        while seg_end > seg_start and text[seg_end - 1].isspace():
            seg_end -= 1
        if seg_end > seg_start:
            spans.append((seg_start, seg_end))

        sep_prot = protected[match.start() : match.end()]
        orig_pos = orig_pos + orig_len + len(sep_prot.replace("<DOT>", "."))
        prot_pos = match.end()

    tail_prot = protected[prot_pos:]
    tail_len = len(tail_prot.replace("<DOT>", "."))
    seg_start = orig_pos
    seg_end = orig_pos + tail_len
    while seg_start < seg_end and text[seg_start].isspace():
        seg_start += 1
    while seg_end > seg_start and text[seg_end - 1].isspace():
        seg_end -= 1
    if seg_end > seg_start:
        spans.append((seg_start, seg_end))

    return spans


def build_overlapping_chunks(
    cleaned_text: str,
    *,
    min_sentences: int = _MIN_SENTENCES,
    max_sentences: int = _MAX_SENTENCES,
    target_words: int = _TARGET_WORDS,
    hard_max_words: int = _HARD_MAX_WORDS,
    overlap_sentences: int = _OVERLAP_SENTENCES,
) -> list[ChunkDraft]:
    """Build 3-5 sentence (~150w, cap ~220w) overlapping chunks with exact char offsets."""
    spans = _split_sentence_spans(cleaned_text)
    if not spans:
        return []

    word_counts = [len(cleaned_text[s:e].split()) for s, e in spans]
    n = len(spans)
    chunks: list[ChunkDraft] = []
    start = 0

    while start < n:
        end = start
        words = 0
        while end < n and (end - start) < max_sentences:
            next_words = word_counts[end]
            if end > start and words + next_words > hard_max_words:
                break
            words += next_words
            end += 1
            if (end - start) >= min_sentences and words >= target_words:
                break

        if end <= start:
            end = start + 1

        char_start = spans[start][0]
        char_end = spans[end - 1][1]
        chunks.append(
            ChunkDraft(
                chunk_index=len(chunks),
                text=cleaned_text[char_start:char_end],
                char_start=char_start,
                char_end=char_end,
            )
        )

        if end >= n:
            break

        next_start = max(start + 1, end - overlap_sentences)
        start = next_start

    return chunks


class LocalBgeEmbedder:
    """Offline-safe local ONNX embedder for BAAI/bge-small-en-v1.5."""

    def __init__(self, model_dir: Path | None = None) -> None:
        try:
            np_mod = importlib.import_module("numpy")
            ort_mod = importlib.import_module("onnxruntime")
            tok_mod = importlib.import_module("tokenizers")
        except ImportError as exc:
            raise ModelUnavailableError(
                "Local AI dependencies are not installed for embeddings."
            ) from exc

        resolved_dir = model_dir or (Path(get_settings().models_dir) / "bge-small-en-v1.5")
        if not resolved_dir.exists():
            raise ModelUnavailableError(
                f"Embedding model directory '{resolved_dir}' not found locally."
            )

        candidates = [
            resolved_dir / "onnx" / "model_quantized.onnx",
            resolved_dir / "onnx" / "model_int8.onnx",
            resolved_dir / "onnx" / "model.onnx",
            resolved_dir / "model.onnx",
        ]
        onnx_path = next((p for p in candidates if p.exists()), None)
        tokenizer_path = resolved_dir / "tokenizer.json"
        if onnx_path is None or not tokenizer_path.exists():
            raise ModelUnavailableError(
                f"Missing ONNX model or tokenizer.json under '{resolved_dir}'."
            )

        self._np: Any = np_mod
        self._tokenizer: Any = tok_mod.Tokenizer.from_file(str(tokenizer_path))
        self._tokenizer.enable_truncation(max_length=512)
        self._tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")
        self._session: Any = ort_mod.InferenceSession(
            str(onnx_path),
            providers=_select_onnx_providers(ort_mod),
        )
        self._input_names: set[str] = {inp.name for inp in self._session.get_inputs()}

    def _encode_batch(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        np = self._np
        encodings = self._tokenizer.encode_batch(texts)
        input_ids = np.array([enc.ids for enc in encodings], dtype=np.int64)
        attention_mask = np.array([enc.attention_mask for enc in encodings], dtype=np.int64)
        feeds: dict[str, Any] = {"input_ids": input_ids}
        if "attention_mask" in self._input_names:
            feeds["attention_mask"] = attention_mask
        if "token_type_ids" in self._input_names:
            feeds["token_type_ids"] = np.zeros_like(input_ids, dtype=np.int64)

        outputs = self._session.run(None, feeds)
        hidden = outputs[0]
        # CLS pooling for BGE models, followed by L2 normalization.
        cls_vecs = hidden[:, 0, :]
        norms = np.linalg.norm(cls_vecs, axis=1, keepdims=True)
        norms = np.where(norms > 1e-12, norms, 1.0)
        normed = cls_vecs / norms
        return [[float(x) for x in row] for row in normed.tolist()]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        """Embed document chunk texts."""
        return self._encode_batch(texts)

    def embed_query(self, query: str) -> list[float]:
        """Embed a user query with the BGE retrieval instruction prefix."""
        return self._encode_batch([f"{BGE_QUERY_PREFIX}{query}"])[0]


@lru_cache(maxsize=1)
def _cached_local_embedder(models_dir: str) -> LocalBgeEmbedder:
    return LocalBgeEmbedder(Path(models_dir) / "bge-small-en-v1.5")


def get_local_embedder() -> Embedder:
    """Return the cached local BGE embedder or fail fast with ModelUnavailableError."""
    return _cached_local_embedder(get_settings().models_dir)


def _get_doc_lock(doc_id: int) -> asyncio.Lock:
    lock = _doc_index_locks.get(doc_id)
    if lock is None:
        lock = asyncio.Lock()
        _doc_index_locks[doc_id] = lock
    return lock


async def ensure_document_indexed(
    doc_id: int,
    session_factory: async_sessionmaker[AsyncSession],
    embedder: Embedder,
    *,
    on_indexing: Callable[[], None] | None = None,
) -> bool:
    """Lazily build chunks + FTS5 + embeddings for doc_id atomically.

    Returns True if indexing ran in this call, False if already ready or empty.
    """
    lock = _get_doc_lock(doc_id)
    async with lock:
        async with session_factory() as db:
            doc = await db.get(Document, doc_id)
            if doc is None or doc.qa_index_status == "ready":
                return False
            cleaned_text = doc.cleaned_text or ""

            if not cleaned_text.strip():
                await db.execute(delete(QaChunk).where(QaChunk.doc_id == doc_id))
                doc.qa_index_status = "ready"
                await db.commit()
                return False

            doc.qa_index_status = "indexing"
            await db.commit()

        if on_indexing is not None:
            on_indexing()

        try:
            drafts = build_overlapping_chunks(cleaned_text)
            if not drafts:
                async with session_factory() as db:
                    doc = await db.get(Document, doc_id)
                    if doc is not None:
                        await db.execute(delete(QaChunk).where(QaChunk.doc_id == doc_id))
                        doc.qa_index_status = "ready"
                        await db.commit()
                return False

            vectors = await run_in_threadpool(
                embedder.embed_documents,
                [draft.text for draft in drafts],
            )
            blobs = [pack_embedding(vec) for vec in vectors]

            async with session_factory() as db:
                doc = await db.get(Document, doc_id)
                if doc is None:
                    return False
                await db.execute(delete(QaChunk).where(QaChunk.doc_id == doc_id))
                for draft, blob in zip(drafts, blobs, strict=True):
                    db.add(
                        QaChunk(
                            doc_id=doc_id,
                            chunk_index=draft.chunk_index,
                            text=draft.text,
                            char_start=draft.char_start,
                            char_end=draft.char_end,
                            embedding=blob,
                        )
                    )
                doc.qa_index_status = "ready"
                await db.commit()
            return True
        except Exception:
            async with session_factory() as db:
                doc = await db.get(Document, doc_id)
                if doc is not None:
                    doc.qa_index_status = "failed"
                    await db.commit()
            raise
