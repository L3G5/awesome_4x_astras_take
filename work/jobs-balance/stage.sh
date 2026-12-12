#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p dist
tag=0889b7bff1eddff4521fca8fcf649c3ef93446b3
dir=$(mktemp -d dist/archive.XXXXXXXX)
git -C ../.. archive "$tag" src/campaign src/battle/scenarios.js src/battle/recording.js work/helm/helm.js work/helm/helm.wasm work/saves/check.js work/balance/style.mjs | tar -x -C "$dir"
for part in fees slots; do
 awk '/^--- a\// { display=($0 ~ /src\/campaign\//) } display' "../economy/$part.patch" | patch -s -p1 -d "$dir"
done
printf "%s\n" "$dir" > dist/root
