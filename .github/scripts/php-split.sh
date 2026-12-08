#!/usr/bin/env bash
set -euo pipefail

readonly usage='usage: php-split.sh <split remote> <version>'
readonly remote="${1:?$usage}"
readonly version="${2:?$usage}"
source_commit="$(git rev-parse HEAD)"
split="$(mktemp -d)"
trap 'rm -rf "$split"' EXIT

git init -q --object-format=sha1 -b main "$split"
git -C "$split" remote add origin "$remote"

remote_main="$(git -C "$split" ls-remote --heads origin main)"
if [[ -n "$remote_main" ]]; then
  git -C "$split" fetch -q --depth 1 origin main
  git -C "$split" reset -q --soft FETCH_HEAD
fi

git archive --format=tar HEAD:ports/php | tar -x -C "$split"
git -C "$split" add -A
git -C "$split" \
  -c user.name='github-actions[bot]' \
  -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
  commit -q --allow-empty -m "Release v${version} from ${GITHUB_REPOSITORY:?}@${source_commit}"
git -C "$split" tag "v${version}"
git -C "$split" push -q --atomic origin main "refs/tags/v${version}"
