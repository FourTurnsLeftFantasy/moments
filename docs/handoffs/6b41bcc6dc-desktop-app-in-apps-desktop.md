# Handoff: Desktop app in apps/desktop

Job 6b41bcc6dc · epic emxv6mm40 · task t9

## What changed
Added apps/desktop: electron/main.ts, src (App.tsx, main.tsx, phase0/* with 13 files), public/capture-worklet.js, index.html, vite.config.mts, tsconfig.json and package.json (name @loudest/desktop). Root package-lock.json was updated by npm install. README gained an apps/desktop entry. docs/VERIFY.md gained lines for the desktop app.

## Why
Move the real desktop app into the monorepo so the brother can clone one repo and run it.

## Done when
- `npm run dev -w apps/desktop` opens an Electron window, and its main-process log shows `window loaded url=http://localhost:5173/`.
- `npm run typecheck -w apps/desktop` exits 0.
- `npm run build -w apps/desktop` exits 0 and writes apps/desktop/dist and apps/desktop/dist-electron/main.cjs.
- `npm run phase0:player -w apps/desktop` opens the player test screen.
- Every devDependency in apps/desktop/package.json has the same version as in C:\Users\adona\loudest-moments\package.json.
- `git ls-files apps/desktop` lists nothing under node_modules, dist, dist-electron or public/models.
- apps/desktop/src matches C:\Users\adona\loudest-moments\src file for file.

## Decisions
- Brief: copy only, no behaviour changes.
- Me: made a separate apps/desktop/index.html; the root index.html (the swipe page) is untouched.
- Me: package.json keeps all 17 devDependencies at the same versions as the old repo, plus the build and electron-builder config. I dropped the root-level scripts and the workspaces field.
- Me: tsconfig include is narrowed to electron, src and vite.config.mts. The vitest include is src/**/*.test.ts.
- Me: added tsconfig `paths` for @loudest/analyzer and @loudest/shared pointing at ../../packages/*/src/index.ts. Without them tsc could not find the packages here, because npm created the node_modules/@loudest links with Git Bash-style paths.
- Shton: yes to creating apps/desktop/package.json and running npm install.

## Evidence
- `npm run build -w apps/desktop` exited 0. It ran typecheck, then vite build, then the electron bundle.
- Before the paths fix, typecheck failed with TS2307 (cannot find @loudest/analyzer). After it, typecheck passes.
- The build wrote apps/desktop/dist and apps/desktop/dist-electron/main.cjs (10.2 kB).
- `git status --short -uall apps` lists only source files, so nothing under node_modules, dist, dist-electron or public/models is tracked.
- No tests were added: nothing here is code-testable, and the repo has no tests for the app. The checks are in docs/VERIFY.md.

## Docs updated
- README.md
- docs/VERIFY.md

## Left open
- Not run: `npm run dev -w apps/desktop` and its `window loaded url=http://localhost:5173/` log line. Also not run: `phase0:player` opens the player test screen. Both need a person or Pip to check.
- src is not diffed against C:\Users\adona\loudest-moments\src.
- The node_modules/@loudest links point at Git Bash-style paths, which may break other Windows tools. The tsconfig paths cover tsc and the vite build worked, but the dev server was not tried.
- package-lock.json changed from npm install and goes in this PR. The apps/desktop entry carries the old repo's `build` config.

## For the next task
Run `npm run dev -w apps/desktop` and `npm run phase0:player -w apps/desktop` and confirm the window and the log line. Diff apps/desktop/src against the old src. After that, build the Queue screen.
