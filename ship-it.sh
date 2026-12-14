#!/bin/bash

git pull --rebase || exit 1

if [ -n "$1" ]; then
  VERSION_TYPE=$1

  if [[ "$VERSION_TYPE" != "major" && "$VERSION_TYPE" != "minor" && "$VERSION_TYPE" != "patch" ]]; then
    echo "Error: version type must be major, minor, or patch"
    exit 1
  fi

  pnpm version "$VERSION_TYPE" --no-git-checks
  git push
fi

VERSION=$(jq -r '.version' package.json)
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)

gh pr create \
  --repo "$REPO" \
  --base main \
  --head develop \
  --title "Release $VERSION" \
  --label "release" \
  --body ""
