#!/bin/sh
# Deploy only if this build is still building the newest commit of the branch
# it was started for.
#
# THE PROBLEM: two publishes in quick succession start two builds, and Workers
# Builds runs them CONCURRENTLY (three were observed in progress at once). It
# skips superseded builds only while they are QUEUED, not once running.
#
# Whichever finishes LAST wins the deploy. If that is the older build, the site
# silently reverts to older content until something else triggers a build.
#
# There is no Cloudflare setting for this: Workers Builds exposes no concurrency
# limit, no serialisation, and no watch paths. So the guard lives here.
#
# Before deploying, compare the commit this build checked out against the
# current tip of the branch being built. If we are behind, a newer build exists
# (or has already deployed) and this one must not overwrite it.
#
# WHICH BRANCH: the one this build was started for. Workers Builds sets
# WORKERS_CI_BRANCH to "the branch name from the push event"
# (https://developers.cloudflare.com/workers/ci-cd/builds/configuration/);
# production builds `main`, the fallback. NOT GITHUB_BRANCH: that is the CMS's
# branch (`content`, needed by the index step). Comparing with it, as an
# earlier version of this script did, made every publish skip its own deploy whenever
# an edit was saved to `content` while it was building, and nothing newer was
# coming, because `content` does not build. scripts/test-deploy-if-current.sh
# holds that case.
set -e

BRANCH="${WORKERS_CI_BRANCH:-main}"
HEAD_SHA="$(git rev-parse HEAD)"
REMOTE_SHA="$(git ls-remote origin "refs/heads/$BRANCH" | cut -f1)"

echo "branch: $BRANCH"
echo "built:  $HEAD_SHA"
echo "remote: $REMOTE_SHA"

if [ -n "$REMOTE_SHA" ] && [ "$HEAD_SHA" != "$REMOTE_SHA" ]; then
  echo "Superseded by a newer commit — skipping deploy so an older build cannot"
  echo "overwrite a newer one. The newest build will deploy this content."
  exit 0
fi

exec npx wrangler deploy -c dist/server/wrangler.json
