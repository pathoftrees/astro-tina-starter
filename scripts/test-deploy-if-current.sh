#!/bin/sh
# Tests scripts/deploy-if-current.sh against throwaway repositories, with
# `npx` replaced by a stub, so nothing is deployed. Run by `npm test`.
#
# Why it exists: an earlier version of the script compared the built commit with
# the tip of GITHUB_BRANCH. Workers Builds sets that to `content` (the CMS's
# branch) while the branch it builds is `main`, so any commit to `content`
# during a publish made the deploy skip itself, and nothing newer was coming.
#
# DEPLOY_SCRIPT=<path> tests another copy (used to show the old one failing).
set -e

SCRIPT="${DEPLOY_SCRIPT:-$(cd "$(dirname "$0")" && pwd)/deploy-if-current.sh}"
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
G="git -c user.name=test -c user.email=test@example.invalid -c init.defaultBranch=main"

# origin: main at A; content one commit ahead (an edit saved after a publish).
$G init -q --bare "$T/origin.git"
$G init -q "$T/work"
cd "$T/work"
$G remote add origin "$T/origin.git"
echo a > file && $G add file && $G commit -q -m A
$G push -q origin HEAD:refs/heads/main
$G checkout -q -b content
echo b > file && $G commit -q -m B -- file
$G push -q origin content

# The build's checkout: main's tip, as Workers Builds clones it.
$G clone -q --branch main "$T/origin.git" "$T/build"

mkdir "$T/bin"
printf '#!/bin/sh\necho "STUB-DEPLOY $*"\n' > "$T/bin/npx"
chmod +x "$T/bin/npx"

fail=0
# check <name> <deploys|skips> <env assignments...>
check() {
  name="$1"; want="$2"; shift 2
  out="$(cd "$T/build" && env -u GITHUB_BRANCH -u WORKERS_CI_BRANCH "$@" PATH="$T/bin:$PATH" sh "$SCRIPT" 2>&1)" || true
  case "$out" in *STUB-DEPLOY*) got=deploys ;; *) got=skips ;; esac
  if [ "$got" = "$want" ]; then
    echo "ok    $name ($got)"
  else
    echo "FAIL  $name: expected it $want, but it $got"
    echo "$out" | sed 's/^/      /'
    fail=1
  fi
}

check "a publish deploys although content has moved on" deploys GITHUB_BRANCH=content WORKERS_CI_BRANCH=main
check "the same without WORKERS_CI_BRANCH (falls back to main)" deploys GITHUB_BRANCH=content

# main moves on: this build is now the older of two publishes.
cd "$T/work"
$G checkout -q main
echo c > file && $G commit -q -m C -- file
$G push -q origin main
check "an older build does not overwrite a newer publish" skips GITHUB_BRANCH=content WORKERS_CI_BRANCH=main

if [ "$fail" = 0 ]; then echo "✓ deploy-if-current: 3 cases passed"; fi
exit "$fail"
