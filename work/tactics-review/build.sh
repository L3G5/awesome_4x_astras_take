#!/bin/sh
# Compile both variants in scratch. The tree may contain either revision.
set -eu
cd "$(dirname "$0")"
mkdir -p scratch/base
export TMPDIR="$PWD/scratch"
for file in helm.cpp helm.js native.cpp space.hpp test.mjs test.sh build.sh
do
    cp "../helm/$file" scratch/
done
(
    cd scratch
    if grep -q repairPlan helm.cpp; then patch -R -p0 < ../../placement-review/placement.patch; fi
    if grep -q needsDetour helm.cpp; then patch -R -p0 < ../../maneuver-review/detour.patch; fi
    cp helm.cpp space.hpp build.sh base/
    if grep -q 'u.relayWait = previousWait' helm.cpp; then
        (cd base && patch -R -p0 < ../../relay.patch)
    else
        patch -p0 < ../relay.patch
    fi
    sh base/build.sh
    sh build.sh
    sh test.sh
)
node --import ./preload.mjs ../patrol/patrol.test.mjs
