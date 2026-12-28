"""Unit tests for ONNX execution provider selection with CPU fallback."""

from types import SimpleNamespace

from autumn_api.modules.processing.providers import _select_onnx_providers


def test_select_onnx_providers_falls_back_to_cpu_only() -> None:
    ort = SimpleNamespace(get_available_providers=lambda: ["CPUExecutionProvider"])
    assert _select_onnx_providers(ort) == ["CPUExecutionProvider"]


def test_select_onnx_providers_prefers_cuda_with_cpu_fallback() -> None:
    ort = SimpleNamespace(
        get_available_providers=lambda: ["CPUExecutionProvider", "CUDAExecutionProvider"]
    )
    assert _select_onnx_providers(ort) == ["CUDAExecutionProvider", "CPUExecutionProvider"]


def test_select_onnx_providers_prefers_coreml_on_mac_with_cpu_fallback() -> None:
    ort = SimpleNamespace(
        get_available_providers=lambda: ["CoreMLExecutionProvider", "CPUExecutionProvider"]
    )
    assert _select_onnx_providers(ort) == ["CoreMLExecutionProvider", "CPUExecutionProvider"]
