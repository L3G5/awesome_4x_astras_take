#!/bin/sh
set -eu
cd "$(dirname "$0")"
sh live.sh
node cases.mjs live > dist/livecases.json
node campaigns.mjs live main balanced,district,manual 16 live & a=$!
node campaigns.mjs live holdout balanced,district,manual 24 livehold
wait "$a"
node compare.mjs
