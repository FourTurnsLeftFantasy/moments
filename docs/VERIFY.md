# Verify

Start: there is no app to start yet. The swipe page is `index.html`; open it in a browser (or the GitHub Pages address).

- Workspace root: run `npm install` at the repo root. It finishes with no error (no workspaces exist yet, so nothing is installed).
- Ignore rules: `git check-ignore -v node_modules dist-electron logs/x.log fixtures/x.wav apps/desktop/public/models/x` prints a rule for each of the five paths.
- Swipe page: `index.html` and `.nojekyll` are unchanged by this job.
