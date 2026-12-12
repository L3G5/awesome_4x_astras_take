#!/bin/sh
set -eu
cd "$(dirname "$0")"
linker="${WASM_LD:-$(command -v wasm-ld || true)}"
if [ -z "$linker" ]; then
    echo 'Set WASM_LD to the absolute path to wasm-ld or put it on PATH.' >&2
    exit 1
fi
"${CXX:-clang++}" --target=wasm32 -std=c++17 -Os -Wall -Wextra -Werror \
    -ffp-contract=off -fno-exceptions -fno-rtti -fno-builtin -nostdlib \
    -fuse-ld="$linker" -Wl,--no-entry,--export-memory,--strip-all \
    helm.cpp -o helm.wasm
chmod 0644 helm.wasm
