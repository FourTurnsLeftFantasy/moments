# Verify

Start: there is no app to start yet. The swipe page is `index.html`; open it in a browser (or the GitHub Pages address).

- Workspace root: run `npm install` at the repo root. It finishes with no error.
- Linked packages: `npm ls @loudest/analyzer @loudest/shared` lists both as `-> ./packages/...` (linked workspaces).
- Share link: `npm run deck` with no arguments prints one line starting `https://fourturnsleftfantasy.github.io/moments/#d=`. Paste it in a browser to see the sample deck (10 cards).
- Fixtures: `npm run fixtures` prints "wrote fixtures/..." for bursts.wav, flat.wav, music.wav, tone-test.wav and expected.json. Afterwards `git status` shows none of those files (nor tone-test.mp4).
- Ignore rules: `git check-ignore -v node_modules dist-electron logs/x.log fixtures/x.wav fixtures/x.mp4 fixtures/expected.json apps/desktop/public/models/x` prints a rule for each path.
- No `phase2-swipe` folder exists in the repo; the sample deck lives in `scripts/sample-deck.json`.
- Swipe page: `index.html` and `.nojekyll` are unchanged by this job.
