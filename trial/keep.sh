#!/bin/bash
# Leaves what a job made on a branch of its own, to be read from.
set -e
sudo chown -R "$(id -u)" trial-out; cd trial-out && rm -rf .git data*
git init -q -b out && git add -A
git -c user.name=trial -c user.email=trial@users.noreply.github.com commit -qm "What ${1} made"
git push -qf "https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git" "out:trial-19-${1}"
