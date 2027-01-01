#!/usr/bin/env bash
# No network or registry credentials are required for pack and verify.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_SHA:-}" =~ ^[0-9a-f]{40}$ ]]
images=("ghcr.io/egormarich/trove-backend:$GITHUB_SHA" "ghcr.io/egormarich/trove-frontend:$GITHUB_SHA")
load_images() {
  (cd "$RUNNER_TEMP" && sha256sum -c trove.sha256)
  docker load -i "$RUNNER_TEMP/trove.tar.gz"
  for image in "${images[@]}"; do docker image inspect "$image" >/dev/null; done
}
case "$1" in
  pack)
    docker save "${images[@]}" | gzip -1 > "$RUNNER_TEMP/trove.tar.gz"
    (cd "$RUNNER_TEMP" && sha256sum trove.tar.gz > trove.sha256)
    ;;
  verify)
    load_images
    ;;
  publish)
    [[ "${GITHUB_REF:-}" == refs/heads/master && "${TROVE_PUBLISH_IMAGES:-}" == true ]]
    load_images
    for image in "${images[@]}"; do docker push "$image"; done
    printf 'TROVE_RELEASE=%s\n' "$GITHUB_SHA" >> "$GITHUB_STEP_SUMMARY"
    for image in "${images[@]}"; do
      docker image inspect --format '{{index .RepoDigests 0}}' "$image" >> "$GITHUB_STEP_SUMMARY"
    done
    ;;
  *) exit 2 ;;
esac
