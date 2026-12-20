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

## 2. Abstractive Summary: ONNX `distilbart-cnn-6-6` (Local CPU, Chunked)

| Choice | Why Selected | Why Alternatives Were Not Selected |
|---|---|---|
| **ONNX `distilbart-cnn-6-6` (built-in, `onnxruntime`)** | ~230M params, trained specifically for article summarization, runs offline on CPU with `onnxruntime` + `tokenizers` (no `torch` needed), and produces smoother multi-sentence summaries than `flan-t5-base`. | **`flan-t5-base` / `flan-t5-large`** are general instruction models that are choppier or slower on CPU. **Ollama / LM Studio** adds external setup and heavy RAM/VRAM requirements. **Cloud APIs** add cost, network dependency, and privacy concerns. |

---

## 3. Vectorization & Source Linking: ONNX `all-MiniLM-L6-v2` (Local CPU)

| Choice | Why Selected | Why Alternatives Were Not Selected |
|---|---|---|
| **ONNX `all-MiniLM-L6-v2` (built-in, `onnxruntime`)** | Fast, lightweight (~22M params, ~90 MB), and accurate on CPU via `onnxruntime`. Reusing one model for both scoring vectors (Centroid, TextRank, MMR) and Source Linking gives semantic accuracy with no extra model overhead. | **TF-IDF** only matches exact words and misses paraphrased summary links. **Larger embedding models** slow down CPU inference. |
