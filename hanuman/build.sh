#!/usr/bin/env bash
# Rebuild everything: SVG art -> PNG parts (3x) -> rigged .blend -> preview frames
set -euo pipefail
cd "$(dirname "$0")/tools"
RAW="${TMPDIR:-/tmp}/hanuman_raw"
python3 gen_art.py
node render_parts.js parts "$RAW" 3
python3 crop_parts.py "$RAW" 3
python3 build_blend.py
echo "done -> hanuman_rig.blend"
