#!/usr/bin/env bash
set -euo pipefail

readonly vectors=spec/vectors/v2.json
readonly release_pattern='^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'

if [[ "$(git rev-parse --is-shallow-repository)" == true ]]; then
  echo "vectors-guard: the clone is shallow, so release tags can be missing; fetch the full history" >&2
  exit 1
fi

# Numbers are compared as jq prints them, because -0.0 == 0 in jq. Objects are
# wrapped too, so that none can look like a number.
keeps_vectors_of() {
  git show "refs/tags/$1:$vectors" | jq -e --slurpfile current "$vectors" '
    def exact: walk(
      if type == "number" then {number: tojson}
      elif type == "object" then {object: .}
      else . end
    );
    . as $released
    | $current[0] as $now
    | ($current | length) == 1
      and ($now.version | exact) == ($released.version | exact)
      and ($now.positive[0:($released.positive | length)] | exact) == ($released.positive | exact)
      and ($now.negative[0:($released.negative | length)] | exact) == ($released.negative | exact)
  ' >/dev/null
}

release_tags="$(git tag --list 'v*' --sort=v:refname)"
kept=''
while IFS= read -r tag; do
  if [[ ! "$tag" =~ $release_pattern ]]; then
    continue
  fi
  released_file="$(git ls-tree --full-tree --name-only "refs/tags/$tag" -- "$vectors")"
  if [[ -z "$released_file" ]]; then
    continue
  fi
  if ! keeps_vectors_of "$tag"; then
    echo "vectors-guard: $vectors changes or removes vectors released in $tag; add new vectors after the released ones" >&2
    exit 1
  fi
  kept+=" $tag"
done <<<"$release_tags"

if [[ -z "$kept" ]]; then
  echo "vectors-guard: no release holds $vectors yet, so there are no released vectors to compare with"
  exit 0
fi

echo "vectors-guard: $vectors keeps every vector released in$kept"
