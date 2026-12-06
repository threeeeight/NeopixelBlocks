#!/usr/bin/env bash
# Builds the TinyJS host checker against NeopixelCommander's TinyJS sources.
# NEOPIXELCOMMANDER_DIR defaults to the Arduino libraries folder.
set -euo pipefail
LIB="${NEOPIXELCOMMANDER_DIR:-$HOME/Documents/Arduino/libraries/NeopixelCommander}/src"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${1:-$HERE/../../node_modules/.cache/tinyjs-check/tinyjs-check}"
mkdir -p "$(dirname "$OUT")"
c++ -std=c++17 -O1 -w -I"$LIB" "$HERE/main.cpp" "$LIB/TinyJS.cpp" "$LIB/TinyJS_Functions.cpp" \
  "$LIB/TinyJS_MathFunctions.cpp" -o "$OUT"
echo "$OUT"
