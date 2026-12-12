#!/bin/sh
set -eu
cd "$(dirname "$0")"
# Use the shipped modules regardless of the version under active development.
mkdir -p scratch
git -C ../.. archive 119aedd -- package.json src work/helm/helm.js work/helm/helm.wasm work/orders/waypoints.js | tar -x -C scratch
node study.mjs
