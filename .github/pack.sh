#!/bin/sh
# One file of a release: the program and its licence. sh .github/pack.sh <linux-x64 | …> <task-kit> <folder>
set -eu
cd "$(dirname "$0")/.."
dir=$(mktemp -d); trap 'rm -rf "$dir"' EXIT
mkdir -p "$dir/task-kit" "$3"; out=$(cd "$3" && pwd)
cp "$2" LICENSE THIRD_PARTY.md "$dir/task-kit/"
case "$1" in
  windows-*) name=task-kit-$1.zip; (cd "$dir" && 7z a -tzip -bso0 "$out/$name" task-kit) ;;
  # COPYFILE_DISABLE: no ._ files of macOS inside.
  *) name=task-kit-$1.tar.gz; chmod 755 "$dir/task-kit/task-kit"; COPYFILE_DISABLE=1 tar -czf "$out/$name" -C "$dir" task-kit ;;
esac
cd "$out"
if command -v sha256sum >/dev/null 2>&1; then sha256sum "$name"; else shasum -a 256 "$name"; fi >> SHA256SUMS
