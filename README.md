# Moments

A single-page swipe deck. Open a deck link you were sent, swipe through the clips, and share your keeps. After each Keep or Archive it offers an optional tap to say why: Funny, Hype, Crazy play, Chill or Good talk for a keep, and Boring, Too loud, Cut off, No context or Seen it for an archive. The done screen has a "Save feedback" button that downloads `moments-feedback-<deck name>-<date>.json` (kind `moments-feedback`, one entry per decided clip) for the scanner to learn from.

The page loads nothing from the internet except the YouTube player. Decks travel in the link itself (after the `#`), are never sent to this host, and choices are stored only on your own device.

Moments stores timestamps only, never clip files, audio or video.

## Repo layout

Top-level pieces:

- `index.html` (repo root): the swipe page itself, a single file that opens in a browser or on GitHub Pages.
- `apps/desktop`: the Electron desktop app that watches videos and finds the loud moments.
- `packages/analyzer`: the loudness analysis and moment-picking code, plain TypeScript.
- `packages/shared`: types and the deck link format used by both the app and the scripts.
- `fixtures`: generated test audio.
- `scripts`: small command-line tools such as the share-link maker.
- `tests`: the repo-wide tests (allowlist, analyzer purity, deck format against the root `index.html`, ffmpeg loudness check, phase 0 level helpers). `npm test` at the root runs them and every `*.test.ts` in `packages/analyzer/src` through `vitest.config.mts`. The ffmpeg loudness test is skipped when ffmpeg is not installed.
- `docs`: the build plan (`BUILD_PLAN.md`), progress log, Phase 0 results, `VERIFY.md` and the task handoffs.

Details:

The repo is an npm-workspaces monorepo. Run `npm install` at the root. Workspaces live in `apps/*` and `packages/*`. The swipe page stays at the root as `index.html`.

- Root commands: `npm run dev` serves the swipe page on http://localhost:5180/ (scripts/serve-swipe.mjs) and opens the desktop app; `npm run build` fails if index.html is missing.
- `apps/desktop`: the Electron desktop app (copied from the old loudest-moments repo). Run from the repo root: `npm run dev -w apps/desktop` opens the window; `npm run phase0:player -w apps/desktop` opens the player test screen (other tests: `phase0:capture`, `phase0:scan`, `phase0:keywords`); `npm run typecheck -w apps/desktop` and `npm run build -w apps/desktop` check and build it (output in `apps/desktop/dist` and `apps/desktop/dist-electron/main.cjs`). It has its own `index.html`; the Whisper and Vosk models go in `apps/desktop/public/models/` (not kept in git).
- `packages/analyzer` (`@loudest/analyzer`): loudness analysis and moment picking.
- `packages/shared` (`@loudest/shared`): shared types and the deck link format.
- `fixtures/synth.mts`: synthesised test audio. `npm run fixtures` writes the wav files and `expected.json` (not kept in git).
- `scripts/`: `npm run deck` prints a share link for `scripts/sample-deck.json` (or `npm run deck -- <deck.json> <page url>`); `npm run repick` and the other scripts are described at the top of each file.
