#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p dist
dir=$(mktemp -d dist/live.XXXXXXXX)
(cd ../.. && tar -c src/campaign src/battle/scenarios.js src/battle/recording.js work/helm/helm.js work/helm/helm.wasm work/saves/check.js work/balance/style.mjs) | tar -x -C "$dir"
printf "%s\n" "$dir" > dist/live
# If the optional rule is already installed, remove it only in this copy.
if grep -q 'On Admiral, prioritize an escort before launching another ark' "$dir/src/campaign/rivals.js"; then
 patch -s -R -p1 -d "$dir" < admiral.patch
fi
