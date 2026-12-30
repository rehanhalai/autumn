"""Shared in-process FIFO queue wrapping the single-model inference lock."""

import asyncio
from collections import deque
from collections.abc import AsyncGenerator, Callable
from contextlib import asynccontextmanager, suppress
from dataclasses import dataclass, field


class QueueFullError(RuntimeError):
    """Raised when the pending Q&A FIFO queue has reached its max cap."""


@dataclass
class QueueEntry:
    """Single pending or running Q&A item in the shared FIFO queue."""

    doc_id: int
    message_id: str
    question: str
    normalized_question: str
    cancelled: bool = False
    ready_event: asyncio.Event = field(default_factory=asyncio.Event)
    position_callback: Callable[[int], None] | None = None


class ModelQueue:
    """Serializes single-model CPU/RAM generations in FIFO order with cap and dedupe."""

    def __init__(self, *, max_pending: int = 5) -> None:
        self._max_pending = max_pending
        self._lock = asyncio.Lock()
        self._pending: deque[QueueEntry] = deque()
        self._active_entry: QueueEntry | None = None

    @property
    def lock(self) -> asyncio.Lock:
        """Underlying asyncio.Lock shared with Feature 1 summary jobs."""
        return self._lock

    def is_busy(self) -> bool:
        """Return True if the model lock is currently held or entries are waiting."""
        return self._lock.locked() or bool(self._pending)

    def pending_count(self) -> int:
        """Count non-cancelled pending Q&A entries waiting in the queue."""
        return sum(1 for entry in self._pending if not entry.cancelled)

    def find_inflight_qa(self, doc_id: int, question: str) -> QueueEntry | None:
        """Find an active or queued identical trimmed question for doc_id."""
        normalized = question.strip()
        if (
            self._active_entry is not None
            and not self._active_entry.cancelled
            and self._active_entry.doc_id == doc_id
            and self._active_entry.normalized_question == normalized
        ):
            return self._active_entry
        for entry in self._pending:
            if (
                not entry.cancelled
                and entry.doc_id == doc_id
                and entry.normalized_question == normalized
            ):
                return entry
        return None

    def enqueue_qa(
        self,
        *,
        doc_id: int,
        message_id: str,
        question: str,
        on_position: Callable[[int], None] | None = None,
    ) -> tuple[QueueEntry, bool, int]:
        """Enqueue a Q&A request or return existing in-flight duplicate.

        Returns (entry, deduped, position_1_indexed).
        """
        existing = self.find_inflight_qa(doc_id, question)
        if existing is not None:
            pos = self.position_of(existing.message_id)
            return existing, True, pos

        if self.pending_count() >= self._max_pending:
            raise QueueFullError("Queue is full. Wait for a running question to finish.")

        entry = QueueEntry(
            doc_id=doc_id,
            message_id=message_id,
            question=question.strip(),
            normalized_question=question.strip(),
            position_callback=on_position,
        )
        self._pending.append(entry)
        pos = self.position_of(entry.message_id)
        return entry, False, pos

    def position_of(self, message_id: str) -> int:
        """Return 1-indexed queue position for message_id, or 0 if active/not queued."""
        if self._active_entry is not None and self._active_entry.message_id == message_id:
            return 0
        pos = 1
        for entry in self._pending:
            if entry.cancelled:
                continue
            if entry.message_id == message_id:
                return pos
            pos += 1
        return 0

    def notify_positions(self, callback: Callable[[str, int], None] | None = None) -> None:
        """Broadcast updated 1-indexed queue positions to waiting entries."""
        pos = 1
        for entry in self._pending:
            if entry.cancelled:
                continue
            if callback is not None:
                callback(entry.message_id, pos)
            if entry.position_callback is not None:
                entry.position_callback(pos)
            pos += 1

    def remove_for_doc(self, doc_id: int) -> int:
        """Cancel and remove all pending Q&A entries for a deleted document."""
        removed = 0
        kept: deque[QueueEntry] = deque()
        for entry in self._pending:
            if entry.doc_id == doc_id:
                entry.cancelled = True
                entry.ready_event.set()
                removed += 1
            else:
                kept.append(entry)
        self._pending = kept
        if self._active_entry is not None and self._active_entry.doc_id == doc_id:
            self._active_entry.cancelled = True
        self.notify_positions()
        return removed

    def discard_entry(self, entry: QueueEntry) -> None:
        """Remove a specific entry if it is still pending."""
        entry.cancelled = True
        with suppress(ValueError):
            self._pending.remove(entry)
        entry.ready_event.set()
        self.notify_positions()

    @asynccontextmanager
    async def acquire(self, entry: QueueEntry) -> AsyncGenerator[bool, None]:
        """Wait in FIFO order for the single-model lock.

        Yields True if the entry should run, False if it was cancelled while waiting.
        """
        while True:
            if entry.cancelled:
                self.discard_entry(entry)
                yield False
                return
            if not self._lock.locked() and self._pending and self._pending[0] is entry:
                break
            await asyncio.sleep(0.01)

        async with self._lock:
            if entry.cancelled:
                self.discard_entry(entry)
                yield False
                return
            try:
                self._pending.remove(entry)
            except ValueError:
                yield False
                return
            self._active_entry = entry
            self.notify_positions()
            try:
                yield not entry.cancelled
            finally:
                if self._active_entry is entry:
                    self._active_entry = None
                self.notify_positions()


model_queue = ModelQueue(max_pending=5)
