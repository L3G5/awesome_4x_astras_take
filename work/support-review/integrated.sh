#!/bin/sh
set -eu
cd "$(dirname "$0")"
sh live.sh
node compare.mjs proposal group,groupBare,convoy,industry,waitAll,escorted,invest 64 300 fierce latestHold > dist/latestHold.txt & a=$!
node compare.mjs proposal group,convoy,industry,escorted,invest 48 200 fierce latestInit > dist/latestInit.txt
wait "$a"
node audit.mjs
