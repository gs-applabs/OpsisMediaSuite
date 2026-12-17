#!/usr/bin/env bash
set -euo pipefail
script="$(cd -- "$(dirname -- "$0")" && pwd)/backup-repository.sh"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
repo="$tmp/source"
bundle="$tmp/retained.bundle"
git init -b main "$repo"
git -C "$repo" config user.name 'Synthetic test'
git -C "$repo" config user.email 'fixture@example.invalid'
printf 'base\n' > "$repo/base.txt"
git -C "$repo" add base.txt
git -C "$repo" commit -m base
git -C "$repo" checkout -b prior
printf 'unique\n' > "$repo/prior.txt"
git -C "$repo" add prior.txt
git -C "$repo" commit -m prior
prior="$(git -C "$repo" rev-parse HEAD)"
bash "$script" "$bundle" "$repo"
git -C "$repo" checkout main
git -C "$repo" branch -D prior
bash "$script" "$bundle" "$repo"
git clone --mirror "$bundle" "$tmp/restore.git"
test "$(git -C "$tmp/restore.git" rev-parse "refs/archive/$prior")" = "$prior"
git -C "$tmp/restore.git" cat-file -e "$prior:prior.txt"
before="$(sha256sum "$bundle")"
if bash "$script" "$bundle" "$tmp/nonexistent"; then
  echo 'Expected failure for nonexistent source' >&2
  exit 1
fi
test "$before" = "$(sha256sum "$bundle")"
echo 'PASS cumulative history retention and atomic failure'
