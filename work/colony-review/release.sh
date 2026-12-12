#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p dist/tmp
git -C ../.. archive acc1c9fe21e61903b243671e6ccfd63e38b74853 index.html package.json public src work/helm/helm.js work/helm/helm.wasm work/helm/legacy-v1.wasm work/audio work/orders/waypoints.js work/patrol/patrol.js work/saves/check.js work/routes/travel.js work/balance/style.mjs |tar -x -C dist
TMPDIR=$PWD/dist/tmp node build.mjs
