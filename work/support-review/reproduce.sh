#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -s dist/live ]; then sh live.sh; fi
node checks.mjs > checks.tap
node opening.mjs 32 >dist/opening.txt
node policy-check.mjs >dist/policy.txt
node stress.mjs >dist/stress.txt
batch(){
 node compare.mjs "$@" > "dist/$6.txt"
}
campaign(){
 batch stock plain,industry,assist,select,pair 32 0 standard thrust
 batch stock invest,voyage,escorted 32 0 standard quiet
 batch stock groupBare,convoyBare,groupBalanced,convoyBalanced,waitAll 32 0 standard controls
 batch stock group,convoy,wait 32 0 standard muster
 batch stock group,groupBare,convoy,convoyBare 32 100 standard holdout
 batch stock group,groupBare,convoy,convoyBare 32 0 fierce fierce
 for rule in visible war; do
   batch "$rule" group,groupBare,convoy,industry,escorted,invest 32 0 standard "$rule"
   batch "$rule" group,groupBare,convoy,industry,escorted,invest 32 100 standard "${rule}Hold"
 done
}
initial(){
 for measure in stock-admStock extended-admMuster proposal-exactOnce govern-admJobs both-admBoth visible-admVisible war-admWar recover-admRecover loss-admLoss; do
   batch "${measure%-*}" group,convoy,industry,escorted,invest 48 200 fierce "${measure#*-}"
 done
}
fresh(){
 for measure in stock-finalStock extended-finalMuster proposal-finalOnce recover-finalRecover workGuard-finalGuard; do
  batch "${measure%-*}" group,groupBare,convoy,industry,waitAll,escorted,invest 64 300 fierce "${measure#*-}"
 done
}
campaign & a=$!
initial & b=$!
fresh
wait "$a"
wait "$b"
node summarize.mjs
