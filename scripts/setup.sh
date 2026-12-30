#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Autumn setup"

check_cmd() {
  if command -v "$1" >/dev/null 2>&1; then
    echo "  [ok] $1 ($(command -v "$1"))"
    return 0
  else
    echo "  [missing] $1"
    return 1
  fi
}

echo "==> Checking required tools"
MISSING=0
check_cmd node || MISSING=1
check_cmd pnpm || MISSING=1
check_cmd uv || MISSING=1

if [ "$MISSING" -ne 0 ]; then
  echo ""
  echo "Please install the missing tools above and re-run this script:"
  echo "  - node: https://nodejs.org/"
  echo "  - pnpm: https://pnpm.io/installation"
  echo "  - uv:   https://docs.astral.sh/uv/getting-started/installation/"
  exit 1
fi

echo "==> Detecting hardware"
AI_EXTRA="local-ai"
if command -v nvidia-smi >/dev/null 2>&1 && nvidia-smi >/dev/null 2>&1; then
  echo "  [gpu] NVIDIA GPU detected -> installing '$AI_EXTRA-gpu' (onnxruntime-gpu)"
  AI_EXTRA="local-ai-gpu"
elif [ "$(uname -s)" = "Darwin" ] && [ "$(uname -m)" = "arm64" ]; then
  echo "  [gpu] Apple Silicon detected -> using '$AI_EXTRA' (CoreML available via onnxruntime)"
else
  echo "  [cpu] No NVIDIA GPU detected -> using '$AI_EXTRA' (CPU default)"
fi

echo "==> Installing web dependencies (pnpm install)"
pnpm install

echo "==> Installing API dependencies (uv sync --extra $AI_EXTRA)"
uv --directory apps/api sync --extra "$AI_EXTRA"

MODEL_DIR="$ROOT_DIR/apps/api/models/Qwen3-0.6B-Instruct"
BGE_MODEL_DIR="$ROOT_DIR/apps/api/models/bge-small-en-v1.5"
if [ -d "$MODEL_DIR" ] && [ -d "$BGE_MODEL_DIR" ]; then
  echo "  [ok] Model weights already present at $MODEL_DIR and $BGE_MODEL_DIR"
else
  echo "==> Downloading local model weights"
  pnpm download:models
fi

echo ""
echo "==> Setup complete! Start the app with: pnpm dev"
