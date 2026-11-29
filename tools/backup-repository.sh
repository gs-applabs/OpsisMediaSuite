#!/usr/bin/env bash
# One cumulative, verified Git bundle. Run from Git Bash on Windows or Linux.
# Never delete source, working tree, branches, tags, or an existing backup on failure.
set -euo pipefail
if [[ $# -lt 1 || $# -gt 2 ]]; then
  echo 'Usage: bash tools/backup-repository.sh OUTPUT.bundle [repo URL or local repo]' >&2
  exit 2
fi
dest="$1"
source_repo="${2:-https://github.com/gs-applabs/OpsisMediaSuite.git}"
mkdir -p -- "$(dirname -- "$dest")"
parent="$(cd -- "$(dirname -- "$dest")" && pwd)"
dest="$parent/$(basename -- "$dest")"
[[ ! -L "$dest" && ( ! -e "$dest" || -f "$dest" ) ]] || { echo 'Refusing non-regular output' >&2; exit 1; }
tmp="$(mktemp -d "$parent/.opsis-media-backup.XXXXXXXX")"
trap 'rm -rf -- "$tmp"' EXIT
mirror="$tmp/repo.git"
git clone --mirror -- "$source_repo" "$mirror"
if [[ -f "$dest" ]]; then
  git -C "$mirror" bundle verify "$dest"
  git -C "$mirror" fetch --no-tags "$dest" '+refs/*:refs/backup-import/*'
  git bundle list-heads "$dest" > "$tmp/prior-refs"
  while read -r sha name; do
    [[ "$name" == refs/* ]] || continue
    actual="$(git -C "$mirror" rev-parse --verify "$name" 2>/dev/null || true)"
    if [[ "$actual" != "$sha" ]]; then
      git -C "$mirror" update-ref "refs/archive/$sha" "$sha"
    fi
  done < "$tmp/prior-refs"
  git -C "$mirror" for-each-ref --format='delete %(refname)' refs/backup-import/ |
    git -C "$mirror" update-ref --stdin
fi
git -C "$mirror" fsck --full
git -C "$mirror" bundle create "$tmp/candidate.bundle" --all
git -C "$mirror" bundle verify "$tmp/candidate.bundle"
git clone --mirror -- "$tmp/candidate.bundle" "$tmp/restored.git"
git -C "$tmp/restored.git" fsck --full
git -C "$mirror" show-ref | LC_ALL=C sort > "$tmp/expected"
git -C "$tmp/restored.git" show-ref | LC_ALL=C sort > "$tmp/restored"
cmp "$tmp/expected" "$tmp/restored"
if [[ -f "$tmp/prior-refs" ]]; then
  while read -r sha name; do
    [[ "$name" == refs/* ]] || continue
    git -C "$tmp/restored.git" cat-file -e "$sha"
  done < "$tmp/prior-refs"
fi
mv -f -- "$tmp/candidate.bundle" "$dest"
printf 'PASS verified cumulative bundle: %s\n' "$dest"
