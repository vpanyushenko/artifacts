#!/bin/bash
# Leaves what every job made on one branch, to be read from.
set -e
cd gathered
git init -q -b out && git add -A
git -c user.name=trial -c user.email=trial@users.noreply.github.com commit -qm "What run ${GITHUB_RUN_ID} made"
git push -qf "https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git" "out:trial-28-out${OUT}"
