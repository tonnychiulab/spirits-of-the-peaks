#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
OUT_DIR="${ROOT_DIR}/web/src/wasm"

# 自動載入使用者家目錄的 emsdk（若尚未加入 PATH）
if ! command -v em++ >/dev/null 2>&1; then
  if [ -f "${HOME}/.emsdk/emsdk_env.sh" ]; then
    # shellcheck disable=SC1091
    source "${HOME}/.emsdk/emsdk_env.sh" >/dev/null 2>&1
  fi
fi

if ! command -v em++ >/dev/null 2>&1; then
  echo "[ERROR] 找不到 Emscripten (em++)，請先安裝並啟用 emsdk。" >&2
  exit 1
fi

mkdir -p "${OUT_DIR}"

echo "[spirits-core] Compiling C++20 WebAssembly core with $(em++ --version | head -n 1)..."

em++ -std=c++20 -O3 \
  -I"${SCRIPT_DIR}/include" \
  "${SCRIPT_DIR}/src/terrain_gen.cpp" \
  "${SCRIPT_DIR}/src/bopomofo_trie.cpp" \
  "${SCRIPT_DIR}/src/bindings.cpp" \
  --bind \
  -sMODULARIZE=1 \
  -sEXPORT_ES6=1 \
  -sEXPORT_NAME="createSpiritsCore" \
  -sENVIRONMENT="web,node" \
  -sALLOW_MEMORY_GROWTH=1 \
  -sFILESYSTEM=0 \
  -o "${OUT_DIR}/spirits_core.js"

echo "[spirits-core] Built successfully:"
ls -lh "${OUT_DIR}/spirits_core.js" "${OUT_DIR}/spirits_core.wasm"
