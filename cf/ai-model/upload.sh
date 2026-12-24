#!/bin/sh
# Downloads the AI's model file, checks it, cuts it into 16 MB pieces and puts them on Cloudflare.
# Cloudflare runs this by itself (Workers Builds, project ls-arcade-ai) when this folder changes on main.
set -e
cd "$(dirname "$0")"
name=gemma-4-E2B-it-qat-UD-Q4_K_XL.gguf
[ -f "$name" ] || curl -fL --retry 5 --retry-all-errors -C - -o "$name" "https://huggingface.co/unsloth/gemma-4-E2B-it-qat-GGUF/resolve/66a399f68ddd113b06dff02fca9523e55465d11d/$name"
echo "e531007218dfab990486a5de7676a6932d6ea8dea233d1f698d7c21cf8a16889  $name" | sha256sum -c
rm -rf pieces && mkdir pieces
split -b 16M -d -a 3 "$name" "pieces/$name."
npx wrangler deploy
