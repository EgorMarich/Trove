#!/usr/bin/env bash
# Called only by the gated Actions steps. Tag names never contain user input.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REF:-}" == refs/heads/master && "${GITHUB_SHA:-}" =~ ^[0-9a-f]{40}$ ]]
images=("ghcr.io/egormarich/trove-backend:$GITHUB_SHA" "ghcr.io/egormarich/trove-frontend:$GITHUB_SHA")
case "$1" in
  pack)
    docker save "${images[@]}" | gzip -1 > "$RUNNER_TEMP/trove.tar.gz"
    (cd "$RUNNER_TEMP" && sha256sum trove.tar.gz > trove.sha256)
    ;;
  publish)
    (cd "$RUNNER_TEMP" && sha256sum -c trove.sha256)
    docker load -i "$RUNNER_TEMP/trove.tar.gz"
    for image in "${images[@]}"; do docker image inspect "$image" >/dev/null; done
    for image in "${images[@]}"; do docker push "$image"; done
    printf 'TROVE_RELEASE=%s\n' "$GITHUB_SHA" >> "$GITHUB_STEP_SUMMARY"
    for image in "${images[@]}"; do
      docker image inspect --format '{{index .RepoDigests 0}}' "$image" >> "$GITHUB_STEP_SUMMARY"
    done
    ;;
  *) exit 2 ;;
esac
