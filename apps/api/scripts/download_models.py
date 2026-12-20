"""Download local CPU models into apps/api/models/."""

import importlib
import subprocess
from pathlib import Path


def _ensure_local_ai_deps(api_dir: Path) -> tuple[object, object]:
    """Import local-ai packages, installing them via uv if missing."""
    try:
        st_module = importlib.import_module("sentence_transformers")
        transformers_module = importlib.import_module("transformers")
        return st_module, transformers_module
    except ImportError:
        print("Local AI dependencies not found. Installing via uv...")
        subprocess.run(
            ["uv", "sync", "--extra", "local-ai"],
            cwd=api_dir,
            check=True,
        )
        st_module = importlib.import_module("sentence_transformers")
        transformers_module = importlib.import_module("transformers")
        return st_module, transformers_module


def main() -> None:
    """Download all-MiniLM-L6-v2 and google/flan-t5-base into apps/api/models/."""
    api_dir = Path(__file__).resolve().parent.parent
    st_module, transformers_module = _ensure_local_ai_deps(api_dir)

    models_dir = api_dir / "models"
    embed_dir = models_dir / "all-MiniLM-L6-v2"
    summary_dir = models_dir / "flan-t5-base"

    models_dir.mkdir(parents=True, exist_ok=True)

    print(f"Downloading all-MiniLM-L6-v2 to {embed_dir}...")
    embed_model = st_module.SentenceTransformer("all-MiniLM-L6-v2", device="cpu")  # type: ignore[attr-defined]
    embed_model.save(str(embed_dir))

    print(f"Downloading google/flan-t5-base to {summary_dir}...")
    tokenizer = transformers_module.AutoTokenizer.from_pretrained("google/flan-t5-base")  # type: ignore[attr-defined]
    summary_model = transformers_module.AutoModelForSeq2SeqLM.from_pretrained(  # type: ignore[attr-defined]
        "google/flan-t5-base"
    )
    tokenizer.save_pretrained(str(summary_dir))
    summary_model.save_pretrained(str(summary_dir))

    print("Done. Models saved to apps/api/models/.")


if __name__ == "__main__":
    main()
