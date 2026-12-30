# ADR-0004: Local-first ONNX inference behind protocols

## Status

Accepted

## Context

Local inference needs to work on modest CPU-only machines as well as machines with GPU acceleration, without locking the business logic or tests to one concrete runtime.

## Decision

Define narrow Python `Protocol` interfaces for model providers:

- `Summarizer` in `apps/api/src/autumn_api/modules/processing/providers.py` (implemented by `LocalQwenSummarizer` using Qwen3-0.6B-Instruct ONNX).
- `Embedder` in `apps/api/src/autumn_api/modules/qa/qa_indexer.py` (implemented with a local BGE ONNX embedder).

Provider rules:

- Load dependencies and model weights lazily from `Settings.models_dir`.
- Resolve quantized ONNX weights in preference order (`model_q4.onnx`, `model_int8.onnx`, `model_uint8.onnx`, `model.onnx`).
- Prefer GPU execution providers (`CUDAExecutionProvider`, `ROCmExecutionProvider`, `CoreMLExecutionProvider`) when available, and always fall back to `CPUExecutionProvider`.
- Raise typed errors (`LocalAIUnavailableError`, `ModelUnavailableError`) when extras or weights are missing.

## Consequences

- Tests can inject lightweight fake implementations without downloading models.
- Swapping or adding a remote/alternative model provider only requires implementing the protocol.
- First inference call pays the lazy model-load cost instead of slowing down server startup.
