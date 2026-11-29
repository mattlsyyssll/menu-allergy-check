#!/bin/zsh
# OR18 set 3 (P) lite runs. The free lite quota of 2026-11-27 was used up by the candidate runs on the used sets (HTTP 429 "exceeded your current quota", daily); it resets about 08:00 UTC on 2026-11-28.
# Waits until 2026-11-28 08:10 UTC, then ONE run of v1 (P01 and P02 already done on 2026-11-27, kept; only missing photos are called) and ONE run of the second read of v2 (image only) on P, scores both on the frozen P keys, writes P/runs/P-RESULT.md and P/runs/FINAL-LINE-OR18.txt. No change after the hash (V2-CHOICE-HASH.txt). Safe to run twice.
export PATH=/Users/matthewlee/.nvm/versions/node/v22.23.4/bin:$PATH
B=/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit
T=$B/real-photos-fresh2/tools; P=$B/real-photos-fresh3
if [ "$1" = "--dry" ]; then for x in $T/lite2.mjs $T/v2-score.py $P/prep/fresh3-blur2-2560 $P/runs/ocr-fresh3.json $P/keys.json $P/runs/v1-P.json $T/p-report.py; do [ -e $x ] && echo "ok $x" || echo "MISSING $x"; done; exit 0; fi
exec >> $P/runs/p-day.log 2>&1
while [ "$(date -u +%Y%m%d%H%M)" -lt 202611280810 ]; do sleep 120; done
echo "start $(date -u)"
for V in v1 img1; do
  for round in 1 2 3; do
    node $T/lite2.mjs $V $P/runs/$V-P.json $P/prep/fresh3-blur2-2560 $P/runs/ocr-fresh3.json 2>&1 | grep -a -E "ERROR|retry|dishes" | cut -c1-200
    n=$(python3 -I -c "import json;print(len(json.load(open('$P/runs/$V-P.json'))))"); [ "$n" -ge 12 ] && break; sleep 300
  done
done
CAND=v1orig,v1orig+img1 python3 -I $T/v2-score.py P
python3 -I $T/p-report.py
echo "done $(date -u)"
