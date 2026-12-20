# Handoff: One command runs the whole thing

Job dc9b38c1ee · epic emxv6mm40 · task t13

## What changed
Added scripts/serve-swipe.mjs, which serves the root index.html on http://localhost:5180/ and prints `[swipe] http://localhost:5180/`. Added root scripts `dev` (concurrently -k -s first runs the swipe server and `npm run dev -w apps/desktop`) and `build` (`node scripts/serve-swipe.mjs --check && npm run build -w apps/desktop`). Updated README.md and docs/VERIFY.md.

## Why
So one command at the repo root starts the desktop app and the swipe page. The build also fails early if index.html is missing.

## Done when
- From a fresh clone, `npm install` then `npm run dev` opens the desktop window and prints `http://localhost:5180/`.
- Opening `http://localhost:5180/` in a browser while `npm run dev` runs shows the swipe page.
- Pressing Ctrl+C in `npm run dev` closes the Electron window and the swipe server, and port 5180 is free afterwards.
- `npm test` exits 0 from the root.
- `npm run build` exits 0 from the root.
- Temporarily renaming index.html makes `npm run build` exit non-zero (check it, then rename it back).

## Decisions
- Brief: scripts/serve-swipe.mjs and package.json are in scope, and index.html is left alone.
- Shton said yes to editing package.json and to running `node scripts/serve-swipe.mjs --check`.
- Shton said yes to running `npm install`. It left package-lock.json unchanged.
- Me: the server serves only index.html and .nojekyll, and returns 404 for everything else, so the repo's other files aren't exposed.
- Me: the `-k -s first` flags make concurrently stop both processes when either one exits or on Ctrl+C. The server also exits on SIGINT and SIGTERM.
- Me: the missing-index.html check is the `--check` flag, which exits 1 with a message. The root `build` runs it before the desktop build.

## Evidence
- `npm test`: 8 test files and 40 tests passed (the `npm test` exits 0 item).
- `npm run build`: exited 0 (typecheck, vite build and electron build ran). This covers the `npm run build` exits 0 item.
- `node scripts/serve-swipe.mjs --check` exited 0 with index.html present.
- `git status` shows only README.md, docs/VERIFY.md and package.json modified, plus the new scripts/serve-swipe.mjs. index.html is unchanged.

## Docs updated
- README.md
- docs/VERIFY.md

## Left open
- Not run: `npm run dev`, opening http://localhost:5180/ in a browser, Ctrl+C freeing port 5180, and the renamed-index.html check. Starting the server and the `mv` were refused by the permission settings. The tester should run them using the docs/VERIFY.md lines.
- No automated test was added. The brief's file lane did not include tests/, and the dev and Ctrl+C items need a running app.
- The root `dev` script relies on `concurrently` being hoisted from apps/desktop. It isn't declared in the root package.json.

## For the next task
Run `npm run dev` from the root and confirm the window opens, `[swipe] http://localhost:5180/` prints and the swipe page loads in a browser. Press Ctrl+C and confirm port 5180 is free. Then rename index.html, confirm `npm run build` exits non-zero, and rename it back. A later task could add a test for the server in tests/.
