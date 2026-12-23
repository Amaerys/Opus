#!/bin/sh
# tools/photo-net.c → docs/js/photo-wasm.js (needs clang with wasm-ld)
cd "$(dirname "$0")" || exit 1; T=$(mktemp -d)
clang --target=wasm32 -O3 -msimd128 -nostdlib -Wl,--no-entry -Wl,--export=pw -Wl,--export=conv -Wl,--import-memory -Wl,-z,stack-size=4096 -o "$T/net.wasm" photo-net.c || exit 1
{ echo "// Made by tools/photo-wasm.sh from tools/photo-net.c: the picture reader's layers in WebAssembly (base64). Do not edit."; printf "export const WASM = '%s';\n" "$(base64 -w0 "$T/net.wasm")"; } > ../docs/js/photo-wasm.js; wc -c ../docs/js/photo-wasm.js
