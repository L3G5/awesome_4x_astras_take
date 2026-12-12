#!/bin/sh
# From the 0.7.0 source tree with the original production bundle in dist.
set -eu
cd "$(dirname "$0")"
mkdir -p local
for name in src public dist
do
    output="$name"
    if [ "$name" = dist ]; then output=original; fi
    mkdir -p "local/$output"
    cp -R "../../$name/." "local/$output/"
done
cp ../../package.json ../../index.html local/
for name in helm audio routes patrol orders saves
do
    mkdir -p "local/work/$name"
done
cp ../audio/*.js local/work/audio/
cp ../helm/helm.js ../helm/helm.wasm local/work/helm/
cp ../routes/travel.js local/work/routes/
cp ../patrol/patrol.js local/work/patrol/
cp ../orders/waypoints.js local/work/orders/
cp ../saves/check.js local/work/saves/
node build.mjs
js=$(grep -o 'assets/index-[[:alnum:]_-]*\.js' local/original/index.html)
cmp "local/original/$js" "local/candidate/$js"
(cd local/src/battle && patch -p0 < ../../../combat.patch)
node build.mjs
