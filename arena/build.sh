#!/bin/sh
# Builds the Rust game into arena/web/arena.wasm. Needs Rust with the wasm32-unknown-unknown target:
#   rustup target add wasm32-unknown-unknown
set -e
cd "$(dirname "$0")/rust"
cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/arena.wasm ../web/arena.wasm
ls -l ../web/arena.wasm
