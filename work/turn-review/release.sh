#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p dist/tmp
git -C ../.. archive e0fab63a231a21953fed74b1533fd4e4094b0f50 index.html package.json public src work/helm/helm.js work/helm/helm.wasm work/helm/legacy-v1.wasm work/helm/legacy-v2.wasm work/audio work/orders/waypoints.js work/patrol/patrol.js work/saves/check.js work/saves/autosave.js work/saves/slots.js tests/fixtures work/routes/travel.js work/drills/drills.js work/balance/style.mjs |tar -x -C dist
TMPDIR=$PWD/dist/tmp node build.mjs
