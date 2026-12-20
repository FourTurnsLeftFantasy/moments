# Handoff: Bring in the shared packages, fixtures and scripts

Job 9823752572 · epic emxv6mm40 · task t8

## What changed
Added packages/analyzer and packages/shared (src, tests and package.json files), fixtures/synth.mts and fixtures/README.md, and the scripts folder (make-deck, make-fixtures, find-ffmpeg, assemble, repick, scan-queue.sh, sample-deck.json). The root package.json gets `deck` and `fixtures` scripts. .gitignore now also ignores fixtures/*.mp4 and fixtures/expected.json. package-lock.json now records the two linked packages.

## Why
This is the move step for the shared packages, fixtures and scripts from loudest-moments into the one repo. Copy only; nothing in the old folder changed.

## Done when
- `npm ls @loudest/analyzer @loudest/shared` at the root lists both as linked workspaces.
- `npm run deck` with no arguments prints a link that starts with `https://fourturnsleftfantasy.github.io/moments/#d=`.
- `npm run fixtures` writes fixtures/bursts.wav, fixtures/flat.wav, fixtures/music.wav and fixtures/expected.json.
- After `npm run fixtures`, `git status` lists none of the generated .wav, .mp4 or expected.json files.
- There is no phase2-swipe folder in the repo.
- packages/analyzer/src and packages/shared/src match the source folders file for file.

## Decisions
- Moved the sample deck to scripts/sample-deck.json so no phase2-swipe folder exists (me, following the brief).
- make-deck.mts now defaults to scripts/sample-deck.json and https://fourturnsleftfantasy.github.io/moments/ so `npm run deck` prints the required link (me, following the brief).
- Added no new tests. The root has no test runner yet. The copied vitest tests are in place but not run (me).
- Edited the three package.json files, .gitignore and package-lock.json (Shton said yes to both scope questions).
- Added the two package names to the lock file because npm ls showed both as invalid without them (Shton approved).

## Evidence
- `npm ls @loudest/analyzer @loudest/shared` lists both as linked workspaces after the lock file fix. Before the fix it exited 1 with ELSPROBLEMS.
- `npm run deck` prints https://fourturnsleftfantasy.github.io/moments/#d=... and reports 10 moments.
- `npm run fixtures` writes bursts.wav, flat.wav, music.wav, tone-test.wav, expected.json and tone-test.mp4. `git status -uall` then lists none of them.
- `diff -r` on packages/analyzer/src, packages/shared/src, fixtures/synth.mts and scripts: no differences except make-deck.mts and the added sample-deck.json.

## Docs updated
- README.md
- docs/VERIFY.md
- fixtures/README.md

## Left open
- The copied vitest tests (analyzer, events, keywords) have not been run in this repo. The root has no vitest, and installing it needs the desktop package.json to come in.
- scripts/repick.ts, scan-queue.sh and assemble.mts refer to the old app's `npm run dev` and the dist-electron folder. They work only after the desktop move.

## For the next task
Move the desktop app into apps/desktop with its package.json and test setup. Then run the copied analyzer tests, which import ../../../fixtures/synth.mts, and add the repick script back to the root package.json if wanted.
