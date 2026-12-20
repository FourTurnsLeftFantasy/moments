# Moments

A single-page swipe deck. Open a deck link you were sent, swipe through the clips, and share your keeps.

The page loads nothing from the internet except the YouTube player. Decks travel in the link itself (after the `#`), are never sent to this host, and choices are stored only on your own device.

## Repo layout

The repo is an npm-workspaces monorepo. Run `npm install` at the root. Workspaces live in `apps/*` and `packages/*`. The swipe page stays at the root as `index.html`.

- `packages/analyzer` (`@loudest/analyzer`): loudness analysis and moment picking.
- `packages/shared` (`@loudest/shared`): shared types and the deck link format.
- `fixtures/synth.mts`: synthesised test audio. `npm run fixtures` writes the wav files and `expected.json` (not kept in git).
- `scripts/`: `npm run deck` prints a share link for `scripts/sample-deck.json` (or `npm run deck -- <deck.json> <page url>`); `npm run repick` and the other scripts are described at the top of each file.
