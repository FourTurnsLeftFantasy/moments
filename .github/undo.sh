#!/usr/bin/env bash
# Puts a branch's files back to the last version that passed. Nothing is erased: the failed work
# stays in the history, under a new commit that undoes it.
#   undo.sh <branch> <failed commit> <last good commit or "">
# The last line printed is the outcome: undone <commit> | newer-work | no-good-version | could-not
set -uo pipefail
branch=$1 bad=$2 good=${3:-}
git fetch -q origin "+refs/heads/$branch:refs/remotes/origin/$branch" || { echo could-not; exit 0; }
# Newer work landed while this was testing. Its own run decides, so leave it alone.
[ "$(git rev-parse "origin/$branch")" = "$bad" ] || { echo newer-work; exit 0; }
if [ -z "$good" ] || [ "$good" = "$bad" ] || ! git merge-base --is-ancestor "$good" "$bad" 2>/dev/null; then
  echo no-good-version; exit 0
fi
new=$(git -c user.name="Safety alarm" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
  commit-tree "$good^{tree}" -p "$bad" \
  -m "Undo failed work" -m "The tests failed at $bad, so the files are back to $good.") || { echo could-not; exit 0; }
# A plain push: GitHub refuses it if anything landed in the meantime.
if git push -q origin "$new:refs/heads/$branch"; then echo "undone $new"; else echo could-not; fi
