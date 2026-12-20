# Decisions: Text Pipeline & Summary

Technical choices for Feature 1, why each was selected, and why alternatives were skipped.

---

## 1. Extractive Sentence Scoring: Centroid + TextRank + MMR

| Choice                               | Why Selected                                                                    | Why Alternatives Were Not Selected                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Centroid**                         | Finds sentences closest to the overall main topic of the document.              | **Position / Length heuristics** are too brittle across different article formats.    |
| **TextRank**                         | Finds sentences that are central and well-connected to the rest of the text.    | **Pure TF-IDF** only counts rare words and misses how ideas connect across sentences. |
| **MMR (Maximal Marginal Relevance)** | Picks sentences that are both important and diverse, avoiding duplicate points. | **Top-K ranking alone** often picks multiple sentences that repeat the same idea.     |

---

## 2. Abstractive Summary: `flan-t5-base` (Local CPU)

| Choice | Why Selected | Why Alternatives Were Not Selected |
|---|---|---|
| **`flan-t5-base` (built-in)** | ~250M params, runs offline on CPU, small footprint, and handles instruction-based summarization well. | **Ollama / LM Studio** adds external setup and heavy RAM/VRAM requirements. **Cloud APIs** add cost, network dependency, and privacy concerns. |

---

## 3. Vectorization & Source Linking: `all-MiniLM-L6-v2` (Local CPU)

| Choice | Why Selected | Why Alternatives Were Not Selected |
|---|---|---|
| **`all-MiniLM-L6-v2` (built-in)** | Fast, lightweight (~22M params, ~90 MB), and accurate. Reusing one model for both scoring vectors (Centroid, TextRank, MMR) and Source Linking gives semantic accuracy with no extra model overhead. | **TF-IDF** only matches exact words and misses paraphrased summary links. **Larger embedding models** slow down CPU inference. |
