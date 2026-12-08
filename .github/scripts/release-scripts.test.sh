#!/usr/bin/env bash
set -euo pipefail

scripts="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@example.invalid
export GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@example.invalid

readonly BOT='github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>'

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

php_split() {
  local source="$1" remote="$2" version="$3"
  (
    cd "$source"
    unset GIT_AUTHOR_NAME GIT_AUTHOR_EMAIL GIT_COMMITTER_NAME GIT_COMMITTER_EMAIL
    GITHUB_REPOSITORY=Gn0m0-dei/lacre bash "$scripts/php-split.sh" "$remote" "$version"
  )
}

expect_split_matches() {
  local source="$1" remote="$2" ref="$3" expected actual
  expected="$(git -C "$source" ls-tree -r --name-only HEAD:ports/php)"
  actual="$(git -C "$remote" ls-tree -r --name-only "$ref")"
  if [[ "$actual" != "$expected" ]]; then
    fail "$ref of the split holds '$actual', expected '$expected'"
  fi
}

expect_equal() {
  local what="$1" actual="$2" expected="$3"
  if [[ "$actual" != "$expected" ]]; then
    fail "$what is '$actual', expected '$expected'"
  fi
}

test_php_split() {
  local source="$work/monorepo" remote="$work/lacre-php.git"
  git init -q --object-format=sha256 -b main "$source"
  commit_file "$source" ports/php/composer.json '{"name": "gn0m0-dei/lacre"}'
  commit_file "$source" ports/php/src/Old.php old
  commit_file "$source" ports/go/go.mod 'module example.com/go'
  git init -q --bare --object-format=sha1 -b main "$remote"

  if ! php_split "$source" "$remote" 0.1.0 >/dev/null 2>&1; then
    fail "php-split.sh failed on the first release into an empty split"
    return
  fi
  expect_equal "the split's object format" "$(git -C "$remote" rev-parse --show-object-format)" sha1
  expect_equal "the split's commit count after 0.1.0" "$(git -C "$remote" rev-list --count main)" 1
  expect_equal "the commit of v0.1.0" "$(git -C "$remote" rev-parse 'v0.1.0^{commit}')" "$(git -C "$remote" rev-parse main)"
  expect_equal "the message of v0.1.0" "$(git -C "$remote" log -1 --format=%s v0.1.0)" \
    "Release v0.1.0 from Gn0m0-dei/lacre@$(git -C "$source" rev-parse HEAD)"
  expect_equal "the author and committer of v0.1.0" "$(git -C "$remote" log -1 --format='%an <%ae> %cn <%ce>' v0.1.0)" \
    "$BOT $BOT"
  expect_split_matches "$source" "$remote" v0.1.0

  git -C "$source" rm -q ports/php/src/Old.php
  commit_file "$source" ports/php/src/New.php new

  if ! php_split "$source" "$remote" 0.1.1 >/dev/null 2>&1; then
    fail "php-split.sh failed on a release into a split that already holds one"
    return
  fi
  expect_equal "the split's commit count after 0.1.1" "$(git -C "$remote" rev-list --count main)" 2
  expect_equal "the parent of v0.1.1" "$(git -C "$remote" rev-parse 'v0.1.1^{commit}^')" "$(git -C "$remote" rev-parse 'v0.1.0^{commit}')"
  expect_split_matches "$source" "$remote" v0.1.1
}

test_release_tag
test_php_split

if ((failures)); then
  echo "$failures release script check(s) failed" >&2
  exit 1
fi
echo "release scripts: all checks passed"
