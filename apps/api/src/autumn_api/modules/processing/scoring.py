"""Re-exports of shared TF-IDF, Centroid + TextRank, and DPP scoring helpers."""

from autumn_api.core.sentence_extractor import (
    STOPWORDS,
    compute_tfidf_vectors,
    cosine_similarity,
    dot_product,
    score_sentences,
    select_dpp_sentences,
)

__all__ = [
    "STOPWORDS",
    "compute_tfidf_vectors",
    "cosine_similarity",
    "dot_product",
    "score_sentences",
    "select_dpp_sentences",
]
