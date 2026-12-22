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
  expect_tag "$repo" v1.0.0 $'port=typescript\nversion=1.0.0'
  expect_tag "$repo" v0.10.2 $'port=typescript\nversion=0.10.2'

  local tag
  for tag in ports/node/v0.1.0 ports/python/0.1.0 ports/python/v0.1 ports/python/v01.0.0 \
    ports/python/v0.1.0-rc.1 ports/python/v0.1.0/extra ports/../v0.1.0 ports/python/../go/v0.1.0 \
    packages/lacre/v0.1.0 typescript/v1.0.0 ports/typescript/v1.0.0 v1.0 v01.0.0 v1.0.0-rc.1 vfoo \
    v1.0.0/extra vv1.0.0 1.0.0; do
    expect_rejected "$repo" "$tag"
  done

  git -C "$repo" switch -q -c side
  commit_file "$repo" side.txt side
  expect_rejected "$repo" ports/python/v0.1.0
  expect_rejected "$repo" v1.0.0
  git -C "$repo" switch -q main
}

vectors_guard() {
  local repo="$1"
  (cd "$repo" && bash "$scripts/vectors-guard.sh")
}

write_vectors() {
  local repo="$1" content="$2"
  printf '%s\n' "$content" >"$repo/spec/vectors/v2.json"
}

expect_vectors_pass() {
  local repo="$1" what="$2" content="$3" output
  write_vectors "$repo" "$content"
  if ! output="$(vectors_guard "$repo" 2>&1)"; then
    fail "vectors-guard.sh rejected $what: $output"
  fi
}

expect_vectors_fail() {
  local repo="$1" what="$2" content="$3"
  write_vectors "$repo" "$content"
  if vectors_guard "$repo" >/dev/null 2>&1; then
    fail "vectors-guard.sh accepted $what"
  fi
}

expect_broken_release() {
  local repo="$1" what="$2" content="$3" broken="$4" output
  write_vectors "$repo" "$content"
  if output="$(vectors_guard "$repo" 2>&1)"; then
    fail "vectors-guard.sh accepted $what"
  elif [[ "$output" != *"released in $broken;"* ]]; then
    fail "vectors-guard.sh printed '$output' for $what, expected it to name $broken"
  fi
}

expect_no_released_vectors() {
  local repo="$1" what="$2" expected="no release holds spec/vectors/v2.json yet" output
  if ! output="$(vectors_guard "$repo" 2>&1)"; then
    fail "vectors-guard.sh failed with $what: $output"
  elif [[ "$output" != *"$expected"* ]]; then
    fail "vectors-guard.sh printed '$output' with $what, expected it to say '$expected'"
  fi
}

test_vectors_guard() {
  local repo="$work/vectors" shallow="$work/vectors-shallow" output tag
  local -r released='{"version": 2, "positive": [{"name": "p1", "value": -0.0}, {"name": "p2"}], "negative": [{"name": "n1"}, {"name": "n2"}]}'
  local -r extended='{"version": 2, "positive": [{"name": "p1", "value": -0.0}, {"name": "p2"}, {"name": "p3"}], "negative": [{"name": "n1"}, {"name": "n2"}]}'
  local -r foreign='{"version": 2, "positive": [{"name": "p1", "value": 1}, {"name": "p2"}, {"name": "p3"}], "negative": [{"name": "n1"}, {"name": "n2"}]}'
  git init -q --object-format=sha256 -b main "$repo"
  commit_file "$repo" spec/vectors/v1.json '{"version": 1, "positive": [], "negative": []}'
  git -C "$repo" tag ports/python/v0.1.0
  git -C "$repo" rm -q spec/vectors/v1.json
  commit_file "$repo" spec/vectors/v2.json "$released"
  expect_no_released_vectors "$repo" "no release tag"

  git -C "$repo" tag v1.0.0 ports/python/v0.1.0
  expect_no_released_vectors "$repo" "a release that has only the vectors of v1"

  git -C "$repo" tag v2.0.0
  expect_vectors_pass "$repo" "the released vectors" "$released"
  expect_vectors_pass "$repo" "the released vectors with other spacing and member order" \
    '{"negative":[{"name":"n1"},{"name":"n2"}],"positive":[{"value":-0.0,"name":"p1"},{"name":"p2"}],"version":2}'
  expect_vectors_pass "$repo" "appended entries" \
    '{"version": 2, "positive": [{"name": "p1", "value": -0.0}, {"name": "p2"}, {"name": "p3"}], "negative": [{"name": "n1"}, {"name": "n2"}, {"name": "n3"}]}'
  expect_vectors_fail "$repo" "a changed version" \
    '{"version": 3, "positive": [{"name": "p1", "value": -0.0}, {"name": "p2"}], "negative": [{"name": "n1"}, {"name": "n2"}]}'
  expect_vectors_fail "$repo" "a changed positive entry" \
    '{"version": 2, "positive": [{"name": "p1", "value": -0.0}, {"name": "p2", "token": "x"}], "negative": [{"name": "n1"}, {"name": "n2"}]}'
  expect_vectors_fail "$repo" "a negative zero changed to zero" \
    '{"version": 2, "positive": [{"name": "p1", "value": 0}, {"name": "p2"}], "negative": [{"name": "n1"}, {"name": "n2"}]}'
  expect_vectors_fail "$repo" "a changed negative entry" \
    '{"version": 2, "positive": [{"name": "p1", "value": -0.0}, {"name": "p2"}], "negative": [{"name": "n1"}, {"name": "n2b"}]}'
  expect_vectors_fail "$repo" "reordered entries" \
    '{"version": 2, "positive": [{"name": "p2"}, {"name": "p1", "value": -0.0}], "negative": [{"name": "n1"}, {"name": "n2"}]}'
  expect_vectors_fail "$repo" "a removed entry" \
    '{"version": 2, "positive": [{"name": "p1", "value": -0.0}, {"name": "p2"}], "negative": [{"name": "n1"}]}'
  expect_vectors_fail "$repo" "an entry inserted before the released ones" \
    '{"version": 2, "positive": [{"name": "p0"}, {"name": "p1", "value": -0.0}, {"name": "p2"}], "negative": [{"name": "n1"}, {"name": "n2"}]}'
  expect_vectors_fail "$repo" "a file that is not JSON" 'not json'
  expect_vectors_fail "$repo" "a second JSON document" "$released {}"
  expect_vectors_fail "$repo" "a number changed to an object that spells it" \
    '{"version": 2, "positive": [{"name": "p1", "value": {"number": "-0.0"}}, {"name": "p2"}], "negative": [{"name": "n1"}, {"name": "n2"}]}'
  rm "$repo/spec/vectors/v2.json"
  if vectors_guard "$repo" >/dev/null 2>&1; then
    fail "vectors-guard.sh accepted a deleted vector file"
  fi

  commit_file "$repo" spec/vectors/v2.json "$extended"
  git -C "$repo" tag v2.10.0
  commit_file "$repo" spec/vectors/v2.json "$foreign"
  for tag in v3.0.0-rc.1 v4.0 v05.0.0 vfoo ports/python/v9.0.0; do
    git -C "$repo" tag "$tag"
  done
  expect_vectors_pass "$repo" "vectors that only tags of no release change" "$extended"
  expect_broken_release "$repo" "the vectors of the first release, without those of the second" "$released" v2.10.0

  git -C "$repo" tag v2.11.0
  expect_broken_release "$repo" "changed vectors that a later release holds too" "$foreign" v2.0.0

  git clone -q --depth 1 "file://$repo" "$shallow"
  if vectors_guard "$shallow" >/dev/null 2>&1; then
    fail "vectors-guard.sh passed in a shallow clone, where release tags can be missing"
  fi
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
test_vectors_guard

if ((failures)); then
  echo "$failures release script check(s) failed" >&2
  exit 1
fi
echo "release scripts: all checks passed"
