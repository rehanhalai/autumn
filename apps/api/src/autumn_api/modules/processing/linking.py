"""Source linking between summary sentences and original sentences."""

from autumn_api.modules.processing.scoring import cosine_similarity


def link_summary_sources(
    summary_embeddings: list[list[float]],
    source_embeddings: list[list[float]],
    *,
    threshold: float = 0.35,
    max_sources: int = 2,
) -> list[list[int]]:
    """Match each summary sentence to top 1-2 original sentence IDs with cosine sim >= threshold."""
    if not summary_embeddings or not source_embeddings:
        return [[] for _ in summary_embeddings]

    linked: list[list[int]] = []
    for sum_vec in summary_embeddings:
        scored_ids = [
            (idx, cosine_similarity(sum_vec, src_vec))
            for idx, src_vec in enumerate(source_embeddings)
        ]
        qualifying = [(idx, sim) for idx, sim in scored_ids if sim >= threshold]
        qualifying.sort(key=lambda item: item[1], reverse=True)
        linked.append([idx for idx, _ in qualifying[:max_sources]])

    return linked
