#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p dist/tmp
git -C ../.. archive 119aedd24f63a61b0250b051a6a5a6527fc22016 index.html package.json public src work/helm/helm.js work/helm/helm.wasm work/helm/legacy-v1.wasm work/helm/legacy-v2.wasm work/audio work/orders/waypoints.js work/patrol/patrol.js work/saves/check.js work/routes/travel.js work/drills/drills.js work/balance/style.mjs |tar -x -C dist
TMPDIR=$PWD/dist/tmp node build.mjs
