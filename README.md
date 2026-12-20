# Moments

A single-page swipe deck. Open a deck link you were sent, swipe through the clips, and share your keeps.

The page loads nothing from the internet except the YouTube player. Decks travel in the link itself (after the `#`), are never sent to this host, and choices are stored only on your own device.

## Repo layout

The repo is an npm-workspaces monorepo. Run `npm install` at the root. Workspaces live in `apps/*` and `packages/*` (none yet). The swipe page stays at the root as `index.html`.
