#!/bin/sh
# Hash the key and everything it came from. Run from kit/referee BEFORE the first scoring run; never edit the files afterwards.
cd "$(dirname "$0")/.." || exit 1
{
  echo "Referee key written $(date -u '+%Y-%m-%d %H:%M:%S') UTC. SHA-256 of each file, written before any scoring run."
  shasum -a 256 keys.json menus.json sources/SOURCES.json charts/*.json tools/build_charts.py tools/make_keys.py
} > KEYS-HASHES.txt
cat KEYS-HASHES.txt
