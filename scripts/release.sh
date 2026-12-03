#!/bin/sh
# Prepares a release on main:
#   scripts/release.sh <version> "<summary>" [notes.md]
# - sets "version" in manifest.json
# - commits "Release <version>: <summary>"
# - creates the annotated tag v<version>; its message (summary + notes.md) becomes
#   the GitHub release notes when the tag is pushed (see .github/workflows/release.yml)
# - builds the Chrome Web Store zip in dist/
# Nothing is pushed. When ready:  git push origin main v<version>
set -eu
cd "$(dirname "$0")/.."

usage='usage: scripts/release.sh <version> "<summary>" [notes.md]'
version=${1:?$usage}
summary=${2:?$usage}
notes=${3:-}

die() { echo "$1" >&2; exit 1; }

case $version in
	*[!0-9.]* | .* | *. | *..* | '') die "Version must look like 2.1.0" ;;
esac
[ "$(git branch --show-current)" = main ] || die "Run this on main"
[ -z "$(git status --porcelain)" ] || die "Commit or stash your changes first"
! git rev-parse -q --verify "refs/tags/v$version" >/dev/null || die "Tag v$version already exists"
[ -z "$notes" ] || [ -f "$notes" ] || die "Notes file not found: $notes"

current=$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' manifest.json)
[ "$current" != "$version" ] && [ "$(printf '%s\n%s\n' "$current" "$version" | sort -V | tail -n 1)" = "$version" ] ||
	die "Version $version must be higher than the current $current"

sed -i.bak "s/\"version\": \"$current\"/\"version\": \"$version\"/" manifest.json
rm manifest.json.bak
git add manifest.json
git commit -q -m "Release $version: $summary"

message=$(mktemp)
trap 'rm -f "$message"' EXIT
printf 'Release %s: %s\n' "$version" "$summary" > "$message"
if [ -n "$notes" ]; then
	printf '\n' >> "$message"
	cat "$notes" >> "$message"
fi
# verbatim keeps markdown headings (lines starting with #) in the notes
git tag -a "v$version" --cleanup=verbatim -F "$message"

zip=$(scripts/package.sh)
echo "Released $current -> $version"
echo "Store upload: $zip"
echo "Publish with: git push origin main v$version"
