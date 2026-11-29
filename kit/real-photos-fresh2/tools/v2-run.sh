#!/bin/zsh
# OR18: run lite variants on the three USED sets (R dev, F, G). usage: v2-run.sh <variant> ...   outputs v2runs/<variant>-<set>.json ; log v2runs/log.txt
export PATH=/Users/matthewlee/.nvm/versions/node/v22.23.4/bin:$PATH
B=/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit
T=$B/real-photos-fresh2/tools; O=$T/v2runs
for V in "$@"; do
  node $T/lite2.mjs $V $O/$V-R.json $B/ocr-cache/prep/dev-blur2-2560 $B/real-photos-private/runs/ocr-e1-dev.json 2>&1 | grep -a -E "ERROR|retry" >> $O/log.txt
  node $T/lite2.mjs $V $O/$V-F.json $B/ocr-cache/prep/fresh-blur2-2560 $B/real-photos-fresh/runs/ocr-fresh.json 2>&1 | grep -a -E "ERROR|retry" >> $O/log.txt
  node $T/lite2.mjs $V $O/$V-G.json $B/real-photos-fresh2/prep/fresh2-blur2-2560 $B/real-photos-fresh2/runs/ocr-fresh2.json 2>&1 | grep -a -E "ERROR|retry" >> $O/log.txt
  echo "done $V $(date -u)" >> $O/log.txt
done
