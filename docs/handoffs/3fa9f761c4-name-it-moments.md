# Handoff: Name it Moments

Job 3fa9f761c4 · epic emxv6mm40 · task t14

## What changed
Renamed 'Loudest Moments' to 'Moments' in index.html (tab title, default heading, deck-name fallback, and the first line of Share my keeps), apps/desktop/index.html (title), apps/desktop/electron/main.ts (window title), apps/desktop/src/App.tsx (heading), apps/desktop/package.json (author and productName) and the CLAUDE.md title. Updated docs/VERIFY.md.

## Why
The brief asks for the visible name to be 'Moments' everywhere outside the three docs that stay word for word.

## Done when
- Opening the swipe page with no deck shows the heading 'Moments', and the browser tab title reads 'Moments'.
- A deck with no name shows 'Moments' as its heading, and Share my keeps starts its list with 'Moments: my keeps'.
- After the change, a deck opened earlier on the same browser still shows its earlier Keep and Archive choices.
- `npm run dev` opens a desktop window titled 'Moments'.
- `git grep -n "Loudest Moments"` finds no matches outside docs/ (docs/BUILD_PLAN.md, docs/progress.md and docs/phase0-results.md stay word for word).
- `git diff index.html` shows only the four 'Loudest Moments' lines changed.
- `npm test` exits 0.

## Decisions
- Shton said yes to editing the package.json name lines and running npm install.
- I edited CLAUDE.md, which is outside the file lane, because it is a docs .md file and the grep check needs it changed. This was my call.
- I left the package name @loudest/desktop and appId local.loudestmoments.app unchanged. This was my call.

## Evidence
- `npm test`: 8 files passed, 40 tests passed.
- `git grep -n "Loudest Moments"` outside docs/BUILD_PLAN.md, docs/progress.md and docs/phase0-results.md: no matches.
- `git diff --stat` shows index.html with 4 lines changed, and none of the three protected docs touched.
- Saved Keep and Archive choices are stored under a key built from a hash of the deck contents ('lm:' plus a hash of the deck JSON, index.html line 318), not the deck name. Earlier decks therefore keep their choices. I read the code but did not run the page.
- I did not open the swipe page or run `npm run dev`, so the window title and tab title are untested.

## Docs updated
- docs/VERIFY.md
- CLAUDE.md

## Left open
- The tester should check by hand that `npm run dev` opens a window titled 'Moments' and that the swipe page tab reads 'Moments'.
- `npm install` reported 15 vulnerabilities. That is unrelated to this job and I changed no dependencies.

## For the next task
The remaining old names are @loudest/* package names and the local.loudestmoments.app appId. Renaming those would be a separate job.
