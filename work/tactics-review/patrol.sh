#!/bin/sh
set -eu
cd "$(dirname "$0")"
plans=delegate,line,wedge,flank,screen,wings,tack,focus,line/line/wings
HELM_BASELINE=1 node --import ./preload.mjs ../patrol/trials.mjs plans="$plans" > scratch/oldBell.json
node --import ./preload.mjs ../patrol/trials.mjs plans="$plans" > scratch/newBell.json
HELM_BASELINE=1 node --import ./preload.mjs ../patrol/trials.mjs n=64 prefix=Breakwater > scratch/oldBreakwater.json
node --import ./preload.mjs ../patrol/trials.mjs n=64 prefix=Breakwater > scratch/newBreakwater.json
node patrol.mjs
