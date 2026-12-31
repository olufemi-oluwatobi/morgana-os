#!/bin/sh
# Builds the kernel to web/kernel.wasm. Needs a Rust with the wasm32-unknown-unknown target.
set -e
cd "$(dirname "$0")/kernel"
RUSTC="${RUSTC:-rustc}" "${CARGO:-cargo}" build --release --target wasm32-unknown-unknown
out=target/wasm32-unknown-unknown/release/morgana_kernel.wasm
if command -v wasm-opt >/dev/null; then wasm-opt -O3 --all-features "$out" -o ../web/kernel.wasm 2>/dev/null || cp "$out" ../web/kernel.wasm; else cp "$out" ../web/kernel.wasm; fi
ls -l ../web/kernel.wasm
