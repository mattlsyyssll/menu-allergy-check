#!/bin/bash
# Route hash of build/app at freeze time (build/app is not a git repository). Prints one sha256 over the sha256 of each route file, in sorted path order.
# Route files: src/** (all shipped code), public/ocr/ (the on-device text and person/face models and engine), remoteconfig.template.json, scripts/real-score.ts + zhfold.ts (the scorer), package.json, package-lock.json.
# Also writes the per-file list to the path given as $1 (optional), so a later check can show which file changed.
APP="$(cd "$(dirname "$0")/../../app" && pwd)"  # build/app in the build folder, app/ in the published repository (public/ocr is fetched there, so the hash equals the frozen value only where every route file is present)
cd "$APP" || exit 1
LIST=$(find src public/ocr remoteconfig.template.json scripts/real-score.ts scripts/zhfold.ts package.json package-lock.json -type f ! -name '.DS_Store' | LC_ALL=C sort | while read -r f; do shasum -a 256 "$f"; done)
[ -n "$1" ] && printf '%s\n' "$LIST" > "$1"
printf '%s\n' "$LIST" | shasum -a 256 | awk '{print $1}'
