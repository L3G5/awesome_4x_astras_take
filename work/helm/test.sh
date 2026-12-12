#!/bin/sh
set -eu
cd "$(dirname "$0")"
binary=$(mktemp ./native.XXXXXX)
trap 'rm -f "$binary"' EXIT
"${CXX:-clang++}" -std=c++17 -O2 -ffp-contract=off -Wall -Wextra -Werror native.cpp -o "$binary"
"$binary"
node test.mjs
