# Verify

Start: `npm install` then `npm run dev` at the repo root. It prints `[swipe] http://localhost:5180/` and opens the Electron window "Moments" (served from `http://localhost:5173/`). Ctrl+C closes both and frees port 5180. `npm run build` at the root checks that `index.html` exists, then builds the desktop app.

- Swipe page: `http://localhost:5180/` in a browser while `npm run dev` runs shows the swipe page (the root `index.html`). Other paths return 404.

- Desktop app window: the window shows the heading "Moments", "Scaffold (M0)…" and "Served from http://localhost:5173 · analyzer v…". The terminal prints `[main] window loaded url=http://localhost:5173/`.
- Player test screen: `npm run phase0:player -w apps/desktop` opens a window headed "Phase 0 test 2: embedded player" with a text box, a "Start" button and a results table.
- Desktop checks: `npm run typecheck -w apps/desktop` exits 0; `npm run build -w apps/desktop` exits 0 and creates `apps/desktop/dist` and `apps/desktop/dist-electron/main.cjs`.
- Desktop files: `git ls-files apps/desktop` lists nothing under node_modules, dist, dist-electron or public/models.

- Tests: `npm test` at the root exits 0 and reports "Test Files  10 passed (10)" (tests/ allowlist, deck, reasons, ebur128, phase0-levels, purity, plus the 3 analyzer test files and packages/shared/src/feedback.test.ts). ebur128 shows as skipped if ffmpeg is not installed. Adding `fetch('https://example.com')` to `index.html` makes allowlist.test.ts fail; adding `import fs from 'node:fs'` to a file in `packages/analyzer/src` makes purity.test.ts fail (remove each after checking).
- Workspace root: run `npm install` at the repo root. It finishes with no error.
- Linked packages: `npm ls @loudest/analyzer @loudest/shared` lists both as `-> ./packages/...` (linked workspaces).
- Feedback format: `npx vitest run packages/shared/src/feedback.test.ts` passes 4 tests (round trip of a kept YouTube and a dropped `tw:` clip, rejects a deck or `{}` with "Not a Moments feedback file", cuts a reason to 200 characters, clip key `abc@13`).- Share link: `npm run deck` with no arguments prints one line starting `https://fourturnsleftfantasy.github.io/moments/#d=`. Paste it in a browser to see the sample deck (10 cards).
- Fixtures: `npm run fixtures` prints "wrote fixtures/..." for bursts.wav, flat.wav, music.wav, tone-test.wav and expected.json. Afterwards `git status` shows none of those files (nor tone-test.mp4).
- Ignore rules: `git check-ignore -v node_modules dist-electron logs/x.log fixtures/x.wav fixtures/x.mp4 fixtures/expected.json apps/desktop/public/models/x` prints a rule for each path.
- No `phase2-swipe` folder exists in the repo; the sample deck lives in `scripts/sample-deck.json`.
- Reason chips: open a deck (run `npm run deck` for the sample link) and press Archive or Keep →. Under the buttons a row appears reading `Archived "<title>". Why? (optional)` with chips good moment, too quiet, nothing happens, cut off, wrong label, duplicate, other. Tap one and it turns blue (tap again to clear). Pressing → without a chip moves on and leaves the reason empty. Taps work in Safari's iPad view.
- Save feedback: after the last clip the done screen shows "Share my keeps" and "Save feedback" side by side. "Save feedback" downloads `moments-feedback-<deck name>-<date>.json` with `kind` "moments-feedback" and one entry per decided clip (id, start, label, verdict keep or drop, reason). "Share my keeps" gives the same list as before.
- Swipe page name: with no deck the page heading and browser tab read "Moments"; a deck with no name shows "Moments" and Share my keeps starts with "Moments: my keeps". A deck opened earlier still shows its Keep and Archive choices (storage keys are unchanged).

- Docs: `docs/` holds BUILD_PLAN.md, progress.md and phase0-results.md (copies of the old repo files; progress.md ends with a 2026-12-20 entry about the move). `CLAUDE.md` at the root has Never do, Always do, Commands (`npm run dev`, `npm test`, `npm run build`, `npm run dist` from the repo root). README.md lists apps/desktop, packages/analyzer, packages/shared, fixtures, scripts, tests, docs and the root index.html.
