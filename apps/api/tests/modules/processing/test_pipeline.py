"""Tests for <=500 direct vs >500 extractive + abstractive pipeline."""

from collections.abc import Callable

from autumn_api.modules.processing.pipeline import run_summarization_pipeline


class FakeQwenSummarizer:
    """Mock Qwen3-0.6B-Instruct summarizer recording inputs."""

    def __init__(self) -> None:
        self.calls: list[str] = []

    def count_tokens(self, text: str) -> int:
        return len(text.split())

    def summarize(
        self,
        text: str,
        *,
        on_progress: Callable[[dict[str, int]], None] | None = None,
    ) -> str:
        self.calls.append(text)
        if on_progress is not None:
            on_progress({"completed": 1, "total": 1})
        return "Summary: " + " ".join(text.split()[:8]) + "."


def test_pipeline_passes_short_text_directly_when_at_most_500_tokens() -> None:
    summarizer = FakeQwenSummarizer()
    short_text = "Spaced repetition improves memory retention over time. " * 10
    progress_events: list[dict[str, int]] = []

    result = run_summarization_pipeline(
        short_text.strip(),
        summarizer,
        extractive_threshold=500,
        on_progress=progress_events.append,
    )

    assert result.startswith("Summary:")
    assert len(summarizer.calls) == 1
    assert summarizer.calls[0] == short_text.strip()
    assert progress_events == [{"completed": 1, "total": 1}]


def test_pipeline_runs_extractive_selection_when_over_500_tokens() -> None:
    summarizer = FakeQwenSummarizer()
    sentences = [
        f"Study {i} shows active recall improves retention on complex exams." for i in range(60)
    ]
    long_text = " ".join(sentences)
    assert summarizer.count_tokens(long_text) > 500

    result = run_summarization_pipeline(
        long_text,
        summarizer,
        extractive_threshold=500,
        extractive_target_tokens=120,
    )

    assert result.startswith("Summary:")
    assert len(summarizer.calls) == 1
    assert summarizer.count_tokens(summarizer.calls[0]) <= 120
