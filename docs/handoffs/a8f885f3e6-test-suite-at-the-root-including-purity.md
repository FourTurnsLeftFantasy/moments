# Handoff: Test suite at the root, including purity and allowlist

Job a8f885f3e6 · epic emxv6mm40 · task t12

## What changed
Copied the 7 files from the old repo's tests/ into tests/. Added vitest.config.mts. Added the root script "test": "vitest run" to package.json. Updated README.md and docs/VERIFY.md.

## Why
So every test runs from the repo root with `npm test`, as the plan says.

## Done when
- `npm test` at the root exits 0 and its summary lists all 7 copied test files from tests/ plus every *.test.ts in packages/analyzer/src (ebur128 may report skipped when ffmpeg is not installed).
- Adding `fetch('https://example.com')` to index.html makes `npm test` fail in allowlist.test.ts (check it, then remove it).
- Adding `import fs from 'node:fs'` to a file in packages/analyzer/src makes `npm test` fail in purity.test.ts (check it, then remove it).
- deck.test.ts's 'is decoded identically by the swipe page' test passes and reads the root index.html.
- ALLOWED_HOSTS in tests/allowlist.test.ts is one visible list that includes www.youtube.com and player.twitch.tv.
- `git diff index.html` for this PR prints nothing.

## Decisions
- Brief: copy the tests and leave index.html alone.
- Me: fixed paths for the new layout. deck.test.ts now reads the root index.html. phase0-levels.test.ts imports from apps/desktop/src/phase0/levels. allowlist.test.ts scans apps/desktop/electron, apps/desktop/src, packages and the root index.html.
- Me: vitest.config.mts includes tests/**/*.test.ts and packages/*/src/**/*.test.ts, in the node environment.
- Shton said yes to adding the root test script to package.json and running `npm install`.
- Me: kept the one-line package-lock.json change that `npm install` made (it added the "name" for apps/desktop) rather than reverting it.

## Evidence
- `npm test`: 8 test files and 40 tests passed (proves the first and fourth done-when items; the deck.test.ts test 'is decoded identically by the swipe page' passed and reads the root index.html).
- Added `fetch('https://example.com')` to index.html: tests/allowlist.test.ts failed (and tests/deck.test.ts failed too, on its swipe-page check). Removed it again.
- Added `import fs from 'node:fs'` to packages/analyzer/src/index.ts: tests/purity.test.ts failed. Removed it again.
- `git diff --stat index.html` prints nothing.
- ALLOWED_HOSTS in tests/allowlist.test.ts is a single Set that includes www.youtube.com and player.twitch.tv.
- I added no new tests. The brief says to copy the existing ones, and they cover each done-when.

## Docs updated
- README.md
- docs/VERIFY.md

## Left open
- The default `vitest run` summary only prints a file count. The verbose reporter (`npm test -- --reporter=verbose`) lists every test file by name.
- tests/ebur128.test.ts writes fixtures/ebur-check.wav. That path is ignored by git, so it doesn't show up in `git status`.

## For the next task
The tests are wired to the new layout. Any new app source folder should be added to the list of folders scanned in tests/allowlist.test.ts.
