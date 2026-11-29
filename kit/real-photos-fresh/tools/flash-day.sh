#!/bin/zsh
# OR18 flash plan for 2026-11-28 (replaces the OR15 plan). Waits until 2026-11-28 08:05 UTC (flash free tier: 20 requests a day, resets about 08:00 UTC), then 16 flash calls, no dev calls:
#  (1) G01-G12 (set 2, frozen keys) with the v1 route's request (blurred 2560 px photo + device OCR lines, prompt v2) on gemini-3.5-flash;
#  (2) F02 F06 F09 F12 (set 1, the k=9.5 escalation photos).
# Safe to start any time and to run twice (existing results are kept; only missing photos are called). Needs no shell: nohup + the loop survives sleep (it re-reads the clock). Dry run: ./flash-day.sh --dry  (checks paths, no wait, no call).
export PATH=/Users/matthewlee/.nvm/versions/node/v22.23.4/bin:$PATH
B=/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit
F=$B/real-photos-fresh; G=$B/real-photos-fresh2
GS="G01,G02,G03,G04,G05,G06,G07,G08,G09,G10,G11,G12"
if [ "$1" = "--dry" ]; then
  ok=1
  for p in $B/ocr-cache/tools/cloud2.mjs $G/tools/cloud2.mjs $G/runs/ocr-fresh2.json $G/prep/fresh2-blur2-2560 $G/keys.json $G/tools/vitest.config.ts $G/tools/score.run.ts $F/runs/ocr-fresh.json $B/ocr-cache/prep/fresh-blur2-2560 $F/keys-reconciled.json $F/tools/score.run.ts $B/../app/.env.local $B/../app/node_modules; do
    if [ -e "$p" ]; then echo "ok   $p"; else echo "MISSING $p"; ok=0; fi
  done
  for i in ${(s:,:)GS}; do [ -e $G/prep/fresh2-blur2-2560/$i.jpg ] || { echo "MISSING photo $i"; ok=0; }; done
  for i in F02 F06 F09 F12; do [ -e $B/ocr-cache/prep/fresh-blur2-2560/$i.jpg ] || { echo "MISSING photo $i"; ok=0; }; done
  echo "calls planned: 12 (G) + 4 (F) = 16 of 20; dry run ok=$ok"
  echo "G cmd: cd $G/tools && node cloud2.mjs both gemini-3.5-flash flash-fresh2 $G/prep/fresh2-blur2-2560 $G/runs/flash-fresh2.json $G/runs/ocr-fresh2.json $GS"
  echo "F cmd: cd $B/ocr-cache && node tools/cloud2.mjs both gemini-3.5-flash flash-fresh prep/fresh-blur2-2560 $F/runs/flash-fresh.json $F/runs/ocr-fresh.json F02,F06,F09,F12"
  exit 0
fi
LOG=$F/runs/flash-day.log
exec >> $LOG 2>&1
while [ "$(date -u +%Y%m%d%H%M)" -lt 202611280805 ]; do sleep 120; done
echo "start $(date -u)"
cd $G/tools && node cloud2.mjs both gemini-3.5-flash flash-fresh2 $G/prep/fresh2-blur2-2560 $G/runs/flash-fresh2.json $G/runs/ocr-fresh2.json $GS 2>&1 | grep -a -E "ERROR|retry|dishes"
cd $B/ocr-cache && node tools/cloud2.mjs both gemini-3.5-flash flash-fresh prep/fresh-blur2-2560 $F/runs/flash-fresh.json $F/runs/ocr-fresh.json F02,F06,F09,F12 2>&1 | grep -a -E "ERROR|retry|dishes"
cd $B/../app
PV_FILES=flash-fresh2=$G/runs/flash-fresh2.json=fresh=names PV_OUT=$G/runs/score-flash-fresh2.json npx vitest run --config ../kit/real-photos-fresh2/tools/vitest.config.ts score --reporter=verbose 2>&1 | grep -a -E '^flash-fresh2'
PV_KEYS=keys-reconciled.json PV_FILES=flash-fresh=$F/runs/flash-fresh.json=fresh=names PV_OUT=$F/runs/score-flash-fresh-reconciled.json npx vitest run --config ../kit/real-photos-fresh/tools/vitest.config.ts score --reporter=verbose 2>&1 | grep -a -E '^flash-fresh'
python3 -I $F/tools/flash-day-result.py
echo "done $(date -u)"
