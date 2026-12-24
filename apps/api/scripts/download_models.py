"""Download ONNX local CPU Qwen3-0.6B-Instruct model into apps/api/models/."""

import importlib
import subprocess
from pathlib import Path


def _ensure_local_ai_deps(api_dir: Path) -> object:
    """Import huggingface_hub, installing local-ai deps via uv if missing."""
    try:
        return importlib.import_module("huggingface_hub")
    except ImportError:
        print("Local AI dependencies not found. Installing via uv...")
        subprocess.run(
            ["uv", "sync", "--extra", "local-ai"],
            cwd=api_dir,
            check=True,
        )
        return importlib.import_module("huggingface_hub")


def main() -> None:
    """Download ONNX Qwen3-0.6B-Instruct into apps/api/models/Qwen3-0.6B-Instruct."""
    api_dir = Path(__file__).resolve().parent.parent
    hf_hub = _ensure_local_ai_deps(api_dir)

    models_dir = api_dir / "models"
    qwen_dir = models_dir / "Qwen3-0.6B-Instruct"
    models_dir.mkdir(parents=True, exist_ok=True)

    print(f"Downloading ONNX Qwen3-0.6B-Instruct to {qwen_dir}...")
    hf_hub.snapshot_download(  # type: ignore[attr-defined]
        repo_id="onnx-community/Qwen3-0.6B-ONNX",
        local_dir=str(qwen_dir),
        allow_patterns=[
            "onnx/model_q4.onnx",
            "onnx/model_q4.onnx_data",
            "tokenizer.json",
            "tokenizer_config.json",
            "config.json",
        ],
    )

    print("Done. Qwen3-0.6B-Instruct ONNX model saved to apps/api/models/Qwen3-0.6B-Instruct.")


if __name__ == "__main__":
    main()
