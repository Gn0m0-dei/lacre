#!/usr/bin/env bash
set -euo pipefail

readonly semver='((0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*))'
readonly port_tag_pattern="^ports/(python|go|dotnet|rust|java|php)/v${semver}$"
readonly package_tag_pattern="^v${semver}$"

if [[ "${GITHUB_REF_NAME:?}" =~ $port_tag_pattern ]]; then
  port="${BASH_REMATCH[1]}"
  version="${BASH_REMATCH[2]}"
elif [[ "$GITHUB_REF_NAME" =~ $package_tag_pattern ]]; then
  port=typescript
  version="${BASH_REMATCH[1]}"
else
  echo "release-tag: ${GITHUB_REF_NAME} is not ports/<python|go|dotnet|rust|java|php>/v<major>.<minor>.<patch> or v<major>.<minor>.<patch>" >&2
  exit 1
fi

if ! git merge-base --is-ancestor HEAD "${RELEASE_BASE:?}"; then
  echo "release-tag: the tagged commit is not on ${RELEASE_BASE}" >&2
  exit 1
fi

printf 'port=%s\nversion=%s\n' "$port" "$version"
