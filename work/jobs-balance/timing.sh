#!/bin/sh
set -eu
cd "$(dirname "$0")"
node timing.mjs > dist/timing-history.json
cp dist/timing-history.json timing.json
old=$(cat dist/live)
new=$(cat dist/patched)
for path in src/campaign/state.js src/campaign/employment.js; do
 diff -U2 --label "a/$path" --label "b/$path" "$old/$path" "$new/$path" || test "$?" = 1
done > timing.patch
