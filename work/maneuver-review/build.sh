#!/bin/sh
# Compile both revisions in disposable copies. The checked-in engine stays intact.
set -eu
cd "$(dirname "$0")"
mkdir -p scratch/base
export TMPDIR="$PWD/scratch"
for file in helm.cpp space.hpp helm.js native.cpp test.mjs test.sh build.sh
do
    cp "../helm/$file" scratch/
done
cp ../helm/legacy-*.wasm scratch/
(
    cd scratch
    if grep -q repairPlan helm.cpp; then patch -R -p0 < ../../placement-review/placement.patch; fi
    cp helm.cpp space.hpp build.sh base/
    if grep -q 'needsDetour' helm.cpp; then
        (cd base && patch -R -p0 < ../../detour.patch)
    else
        patch -p0 < ../detour.patch
    fi
    sh base/build.sh
    sh build.sh
    sh test.sh
    mkdir -p team
    cp helm.cpp space.hpp build.sh team/
    (cd team && patch -p0 < ../../separation.patch && sh build.sh)
)
node --import ./preload.mjs ../patrol/patrol.test.mjs
node --import ./preload.mjs ../orders/waypoints.test.js
node --import ./preload.mjs ../drills/drills.test.mjs
