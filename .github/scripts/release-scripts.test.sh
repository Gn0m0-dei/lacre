#!/usr/bin/env bash
set -euo pipefail

scripts="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@example.invalid
export GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@example.invalid

failures=0

fail() {
  echo "FAIL: $*" >&2
  failures=$((failures + 1))
}

commit_file() {
  local repo="$1" path="$2" content="$3"
  mkdir -p "$(dirname "$repo/$path")"
  printf '%s\n' "$content" >"$repo/$path"
  git -C "$repo" add -A
  git -C "$repo" commit -q -m "change $path"
}

release_tag() {
  local repo="$1" tag="$2"
  (cd "$repo" && GITHUB_REF_NAME="$tag" RELEASE_BASE=main bash "$scripts/release-tag.sh")
}

expect_tag() {
  local repo="$1" tag="$2" expected="$3" actual
  if ! actual="$(release_tag "$repo" "$tag" 2>/dev/null)"; then
    fail "release-tag.sh rejected $tag"
  elif [[ "$actual" != "$expected" ]]; then
    fail "release-tag.sh printed '$actual' for $tag, expected '$expected'"
  fi
}

expect_rejected() {
  local repo="$1" tag="$2"
  if release_tag "$repo" "$tag" >/dev/null 2>&1; then
    fail "release-tag.sh accepted $tag"
  fi
}

test_release_tag() {
  local repo="$work/tags"
  git init -q --object-format=sha256 -b main "$repo"
  commit_file "$repo" README.md main

  expect_tag "$repo" ports/python/v0.1.0 $'port=python\nversion=0.1.0'
  expect_tag "$repo" ports/go/v10.2.3 $'port=go\nversion=10.2.3'
  expect_tag "$repo" ports/dotnet/v1.0.0 $'port=dotnet\nversion=1.0.0'
  expect_tag "$repo" ports/rust/v0.1.0 $'port=rust\nversion=0.1.0'
  expect_tag "$repo" ports/java/v0.1.0 $'port=java\nversion=0.1.0'
  expect_tag "$repo" ports/php/v0.1.0 $'port=php\nversion=0.1.0'

  local tag
  for tag in ports/node/v0.1.0 ports/python/0.1.0 ports/python/v0.1 ports/python/v01.0.0 \
    ports/python/v0.1.0-rc.1 ports/python/v0.1.0/extra ports/../v0.1.0 ports/python/../go/v0.1.0 \
    v0.1.0 packages/lacre/v0.1.0; do
    expect_rejected "$repo" "$tag"
  done

  git -C "$repo" switch -q -c side
  commit_file "$repo" side.txt side
  expect_rejected "$repo" ports/python/v0.1.0
  git -C "$repo" switch -q main
}

test_release_tag

if ((failures)); then
  echo "$failures release script check(s) failed" >&2
  exit 1
fi
echo "release scripts: all checks passed"
