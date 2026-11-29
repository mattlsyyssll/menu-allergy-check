#!/bin/zsh
# OR15. usage: run.sh <name> <set dev|fresh> <model> <imagedir under ocr-cache/prep> <ocr json> <outdir-json-name> [ids]  : blurred image + OCR lines -> cloud (prompt v2) -> score. Settings and keys are read from app/.env.local and never printed.
export PATH=/Users/matthewlee/.nvm/versions/node/v22.23.4/bin:$PATH
B=/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit
N=$1; S=$2; M=$3; IMG=$4; OCR=$5; ONLY=$6; R=$B/real-photos-fresh/runs
cd $B/ocr-cache && node tools/cloud2.mjs both $M $N-$S prep/$IMG $R/$N-$S.json $OCR $ONLY 2>&1 | grep -a -E "ERROR|retry|dishes" | head -40
cd $B/../app && PV_FILES=$N=$R/$N-$S.json=$S=names PV_OUT=$R/score-$N-$S.json npx vitest run --config ../kit/real-photos-fresh/tools/vitest.config.ts score --reporter=verbose 2>&1 | grep -a -E "^$N" | cut -c1-500
