#!/usr/bin/env bash
set -euo pipefail

readonly vectors=spec/vectors/v1.json
readonly release_pattern='^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'

if [[ "$(git rev-parse --is-shallow-repository)" == true ]]; then
  echo "vectors-guard: the clone is shallow, so release tags can be missing; fetch the full history" >&2
  exit 1
fi

release_tags="$(git tag --list 'v*' --sort=-v:refname)"
tag=''
while IFS= read -r candidate; do
  if [[ "$candidate" =~ $release_pattern ]]; then
    tag="$candidate"
    break
  fi
done <<<"$release_tags"

if [[ -z "$tag" ]]; then
  echo "vectors-guard: no release tag v<major>.<minor>.<patch> yet, so no released vectors to compare with"
  exit 0
fi

if ! git show "$tag:$vectors" | jq -e --slurpfile current "$vectors" '
  . as $released
  | $current[0] as $now
  | $now.version == $released.version
    and ($released.keys | to_entries | all(.key as $id | .value == $now.keys[$id]))
    and $now.positive[0:($released.positive | length)] == $released.positive
    and $now.negative[0:($released.negative | length)] == $released.negative
' >/dev/null 2>&1; then
  echo "vectors-guard: $vectors changes or removes vectors released in $tag; add new vectors after the released ones" >&2
  exit 1
fi

echo "vectors-guard: $vectors keeps every vector released in $tag"
