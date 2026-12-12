#!/bin/sh
set -eu
cd "$(dirname "$0")"
sh stage.sh
sed "s/resource:'work',rate:3/resource:'work',rate:2/" original.js > dist/two.js
node cases.mjs > cases.json
main(){
 node campaigns.mjs original.js main passive,balanced 16 opening
 node campaigns.mjs original.js main growth,science,ore 16 specialist
 node campaigns.mjs original.js main work,credits,district,manual 16 industrial
 node campaigns.mjs original.js main delayed 16 late
 node campaigns.mjs original.js main balanced 16 availability
 node campaigns.mjs dist/two.js main balanced,work,district,manual 16 two
}
holdout(){
 node campaigns.mjs original.js holdout passive,balanced,work,district 24 test
 node campaigns.mjs original.js holdout growth,science 24 testextra
 node campaigns.mjs original.js holdout ore,credits,manual 24 testmore
 node campaigns.mjs original.js holdout delayed 24 latehold
 node campaigns.mjs original.js holdout balanced 24 avhold
}
main & a=$!
holdout & b=$!
node campaigns.mjs dist/two.js holdout balanced,work,district 24 alt
node campaigns.mjs dist/two.js holdout growth,science,manual 24 altextra
wait "$a"
wait "$b"
node summarize.mjs
