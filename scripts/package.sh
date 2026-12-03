#!/bin/sh
# Builds the Chrome Web Store upload: dist/disable-ai-mode-google-<version>.zip
# Only the files the extension uses go in (no store images, sources or git files).
# When the extension starts using a new file, add it to FILES.
set -eu
cd "$(dirname "$0")/.."

FILES="manifest.json content.js content.css popup.html popup.css popup.js LICENSE.md
icons/icon16.png icons/icon32.png icons/icon48.png icons/icon128.png
images/ai-mode-info.png"

version=$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' manifest.json)
out="dist/disable-ai-mode-google-$version.zip"

mkdir -p dist
rm -f "$out"
# shellcheck disable=SC2086
zip -X -q "$out" $FILES
echo "$out"
