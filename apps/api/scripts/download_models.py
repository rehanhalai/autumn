"""Download ONNX local CPU models into apps/api/models/."""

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
    """Download ONNX all-MiniLM-L6-v2 and flan-t5-base into apps/api/models/."""
    api_dir = Path(__file__).resolve().parent.parent
    hf_hub = _ensure_local_ai_deps(api_dir)

    models_dir = api_dir / "models"
    embed_dir = models_dir / "all-MiniLM-L6-v2"
    summary_dir = models_dir / "distilbart-cnn-6-6"
    models_dir.mkdir(parents=True, exist_ok=True)

    print(f"Downloading ONNX all-MiniLM-L6-v2 to {embed_dir}...")
    hf_hub.snapshot_download(  # type: ignore[attr-defined]
        repo_id="Xenova/all-MiniLM-L6-v2",
        local_dir=str(embed_dir),
        allow_patterns=["onnx/model.onnx", "tokenizer.json", "config.json"],
    )

    print(f"Downloading ONNX distilbart-cnn-6-6 to {summary_dir}...")
    hf_hub.snapshot_download(  # type: ignore[attr-defined]
        repo_id="Xenova/distilbart-cnn-6-6",
        local_dir=str(summary_dir),
        allow_patterns=[
            "onnx/encoder_model.onnx",
            "onnx/decoder_model.onnx",
            "tokenizer.json",
            "config.json",
        ],
    )

    print("Done. ONNX models saved to apps/api/models/.")


if __name__ == "__main__":
    main()
