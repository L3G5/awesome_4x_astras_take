#!/bin/sh
# Build the already reviewed detour baseline and two independent variants.
set -eu
cd "$(dirname "$0")"
mkdir -p scratch/base scratch/local scratch/shift
export TMPDIR="$PWD/scratch"
cp ../helm/helm.cpp ../helm/space.hpp ../helm/build.sh scratch/base/
(
  cd scratch/base
  if grep -q repairPlan helm.cpp; then patch -R -p0 < ../../placement.patch; fi
  if ! grep -q needsDetour helm.cpp; then patch -p0 < ../../../maneuver-review/detour.patch; fi
  sh build.sh
)
for variant in local shift
do
  cp scratch/base/helm.cpp scratch/base/space.hpp scratch/base/build.sh "scratch/$variant/"
done
cp ../helm/helm.js ../helm/legacy-*.wasm ../helm/native.cpp ../helm/test.sh ../helm/test.mjs scratch/local/
(cd scratch/local && patch -p0 < ../../placement.patch && sh build.sh && sh test.sh)
(cd scratch/shift && patch -p0 < ../../shift.patch && sh build.sh)
node --import ./preload.mjs ../patrol/patrol.test.mjs
node --import ./preload.mjs ../orders/waypoints.test.js
node --import ./preload.mjs ../drills/drills.test.mjs
node placement.test.mjs
