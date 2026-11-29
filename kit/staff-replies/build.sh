#!/bin/sh
# Rebuild the runner's copy of the app's staff reader code. Needs Node 22 (export PATH=~/.nvm/versions/node/v22.23.4/bin:$PATH).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/../../app"
npx vite build --config "$HERE/vite.bundle.config.mjs"
echo "built $HERE/runner/staffReader.bundle.js"
