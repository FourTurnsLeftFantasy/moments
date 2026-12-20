# Handoff: Docs: build plan, progress, CLAUDE.md, README

Job e9d421dcdf · epic emxv6mm40 · task t10

## What changed
Added docs/BUILD_PLAN.md, docs/phase0-results.md and docs/progress.md as copies of the old repo's files. progress.md has one new 2026-12-20 entry about the move. Added CLAUDE.md. Updated README.md with the storage sentence and a list of every top-level folder plus the root index.html. Added a docs line to docs/VERIFY.md.

## Why
The monorepo needed the plan, progress log and rules to live next to the code, and a README that matches the new layout.

## Done when
- docs/BUILD_PLAN.md matches C:\Users\adona\loudest-moments\BUILD_PLAN.md word for word.
- docs/phase0-results.md matches its source word for word.
- docs/progress.md matches its source, plus one new dated entry at the end about the move.
- Comparing the 'Never do' and 'Always do' sections of CLAUDE.md with the same two sections of C:\Users\adona\loudest-moments\CLAUDE.md (for example with `git diff --no-index` on the copied lines) shows no differences.
- CLAUDE.md's Commands section names `npm run dev`, `npm test`, `npm run build` and `npm run dist` run from the repo root.
- README names each top-level folder (apps/desktop, packages/analyzer, packages/shared, fixtures, scripts, tests, docs) and the root index.html, and says what each one is.
- README contains the sentence 'Moments stores timestamps only, never clip files, audio or video.'
- README still contains the line 'The page loads nothing from the internet except the YouTube player.' from the current README.md.

## Decisions
- Brief: the three docs are straight copies. Only progress.md got an added dated entry.
- Brief: the Never do and Always do sections of CLAUDE.md are copied unchanged.
- Me: CLAUDE.md's Commands section lists the four npm run commands from the repo root.
- Me: README keeps the existing 'The page loads nothing from the internet except the YouTube player.' line unchanged.
- Me: README says tests is for repo-wide tests and is empty for now.

## Evidence
- git diff --no-index on BUILD_PLAN.md (source vs copy) showed only CRLF/LF warnings, no content differences. The other two docs were copied the same way with cp.
- I did not run the test suite: no root test script exists and this is a docs-only change.

## Docs updated
- docs/BUILD_PLAN.md
- docs/phase0-results.md
- docs/progress.md
- CLAUDE.md
- README.md
- docs/VERIFY.md

## Left open
- The root package.json lacks dev, test, build and dist scripts, so the commands in CLAUDE.md don't work from the root yet. That needs a package.json change.
- The tests folder doesn't exist yet.

## For the next task
Add the root scripts (dev, test, build, dist) and a tests folder if wanted, then check CLAUDE.md and README still match.
