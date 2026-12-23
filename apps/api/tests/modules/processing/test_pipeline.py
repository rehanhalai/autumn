"""Tests for chunking, batched hierarchical summarization, and chunk embeddings."""

import math

from autumn_api.modules.processing.pipeline import (
    chunk_text_for_summary,
    embed_chunk_mean_pooled,
    split_for_embedding,
    summarize_hierarchically,
)


class FakeSummarizer:
    """Mock distilbart-cnn-6-6 summarizer tracking batch calls and token counts."""

    def __init__(self) -> None:
        self.calls: list[list[str]] = []

    def count_tokens(self, text: str) -> int:
        return len(text.split())

    def summarize(self, text: str) -> str:
        self.calls.append([text])
        words = text.split()[:8]
        return "Summary: " + " ".join(words) + "."

    def summarize_batch(self, texts: list[str]) -> list[str]:
        self.calls.append(list(texts))
        return [f"Summary: {' '.join(t.split()[:8])}." for t in texts]


class FakeEmbedder:
    """Mock all-MiniLM-L6-v2 embedder returning 384-dim unit vectors."""

    def __init__(self) -> None:
        self.embedded_batches: list[list[str]] = []

    def encode_tokens(self, text: str) -> list[int]:
        return list(range(len(text.split())))

    def decode_tokens(self, token_ids: list[int]) -> str:
        return " ".join(f"tok{i}" for i in token_ids)

    def embed(self, texts: list[str]) -> list[list[float]]:
        self.embedded_batches.append(list(texts))
        vectors: list[list[float]] = []
        for idx, _ in enumerate(texts):
            vec = [0.0] * 384
            vec[idx % 384] = 1.0
            vectors.append(vec)
        return vectors


def test_chunk_text_for_summary_respects_800_token_cap_and_2_sentence_overlap() -> None:
    # 20 sentences * 100 words = 2000 tokens
    sentences = [f"Sentence{i} " + " ".join(["word"] * 98) + "." for i in range(20)]
    text = " ".join(sentences)
    count_tokens = lambda s: len(s.split())  # noqa: E731

    chunks = chunk_text_for_summary(text, count_tokens, max_tokens=800, sentence_overlap=2)
    assert len(chunks) >= 3
    for chunk in chunks:
        assert count_tokens(chunk) <= 800

    # Verify 2-sentence overlap between chunk 0 and chunk 1
    assert "Sentence6" in chunks[0]
    assert "Sentence7" in chunks[0]
    assert "Sentence6" in chunks[1]
    assert "Sentence7" in chunks[1]


def test_summarize_hierarchically_direct_when_under_1024_tokens() -> None:
    summarizer = FakeSummarizer()
    short_text = " ".join(["alpha"] * 200) + "."
    progress_events: list[dict[str, int]] = []

    summary, chunks = summarize_hierarchically(
        short_text,
        summarizer,
        batch_size=4,
        on_progress=progress_events.append,
    )
    assert summary.startswith("Summary:")
    assert len(chunks) == 1
    assert len(summarizer.calls) == 1
    assert len(progress_events) == 1


def test_summarize_hierarchically_batches_and_merges_when_at_least_1024_tokens() -> None:
    summarizer = FakeSummarizer()
    # 60 sentences * 40 words = 2400 tokens -> >= 4 chunks at max 800 tokens
    sentences = [f"S{i} " + " ".join(["token"] * 38) + "." for i in range(60)]
    long_text = " ".join(sentences)
    progress_events: list[dict[str, int]] = []

    summary, chunks = summarize_hierarchically(
        long_text,
        summarizer,
        batch_size=2,
        on_progress=progress_events.append,
    )
    assert summary.startswith("Summary:")
    assert len(chunks) >= 3
    # Batch size 2 means L1 calls had at most 2 items each, plus final merge call
    assert any(len(batch) <= 2 for batch in summarizer.calls[:-1])
    assert len(summarizer.calls) >= 3
    assert len(progress_events) >= 2


def test_split_for_embedding_220_tokens_with_30_token_overlap() -> None:
    embedder = FakeEmbedder()
    text = " ".join(f"w{i}" for i in range(500))
    pieces = split_for_embedding(
        text,
        embedder.encode_tokens,
        embedder.decode_tokens,
        piece_tokens=220,
        overlap_tokens=30,
    )
    # 500 tokens with stride 190 -> [0:220], [190:410], [380:500] => 3 pieces
    assert len(pieces) == 3
    assert len(pieces[0].split()) == 220
    assert len(pieces[1].split()) == 220
    assert len(pieces[2].split()) == 120


def test_embed_chunk_mean_pooled_returns_normalized_384_vector() -> None:
    embedder = FakeEmbedder()
    text = " ".join(f"w{i}" for i in range(500))
    vec = embed_chunk_mean_pooled(text, embedder, piece_tokens=220, overlap_tokens=30)
    assert len(vec) == 384
    norm = math.sqrt(sum(v * v for v in vec))
    assert math.isclose(norm, 1.0, rel_tol=1e-5)
    # 3 orthogonal unit vectors averaged -> first 3 dims equal 1/sqrt(3)
    expected = 1.0 / math.sqrt(3.0)
    assert math.isclose(vec[0], expected, rel_tol=1e-5)
    assert math.isclose(vec[1], expected, rel_tol=1e-5)
    assert math.isclose(vec[2], expected, rel_tol=1e-5)
