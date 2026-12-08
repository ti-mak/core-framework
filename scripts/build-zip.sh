#!/usr/bin/env bash
# Writes dist/Core Framework-v<version>.zip: the project (no .env, no data) plus READ-ME-FIRST.txt.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(cat VERSION)
out="dist/Core Framework-v$version.zip"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
dest="$stage/Core Framework"
mkdir -p "$dest"
git ls-files | grep -v '^dist/' | grep -v '^READ-ME-FIRST.txt$' | while IFS= read -r f; do mkdir -p "$dest/$(dirname "$f")"; cp -p "$f" "$dest/$f"; done
sed "s/__VERSION__/$version/" READ-ME-FIRST.txt > "$dest/Read Me First.txt"
rm -f dist/*.zip
(cd "$stage" && zip -qrX - "Core Framework") > "$out"
echo "Wrote $out ($(du -h "$out" | cut -f1))"
