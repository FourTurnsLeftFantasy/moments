# Loudest Moments

Windows Electron app (TypeScript). Plays queued YouTube videos at 1x in the embedded player, records system audio as they play, finds loud moments and keyword hits, stores timestamps only, and lets the owner swipe the best moments.

## Never do
- Download, fetch or save YouTube media. No yt-dlp. No caption or page scraping.
- Write captured audio to disk (generated test fixtures are fine).
- Seek, speed up, hide or minimize the player, run more than five videos at once (raised from one by the owner, 2026-12-09; each still plays at 1x in its own visible window).
- Sign in, import cookies, spoof, proxy, rotate addresses, or imitate human behavior.
- Add telemetry or any network call except the YouTube player and the Twitch player (Twitch past broadcasts added as a second source by the owner, 2026-12-06; every other rule here applies to Twitch the same way).
- Store transcripts. Keep keyword hits as phrase plus time only.

## Always do
- Keep packages/analyzer pure TypeScript with no Electron imports.
- Run `npm test` before finishing a task; the allowlist test must pass.
- Write results of Phase 0 tests to docs/phase0-results.md; log progress in docs/progress.md.
- If a test fails or a task seems to need a Never item, stop and report.

## Commands
Run all of these from the repo root (after `npm install` at the root):
- `npm run dev`: start the desktop app
- `npm test`: run the tests
- `npm run build`: build the app
- `npm run dist`: build the unsigned NSIS installer

## Layout
npm-workspaces monorepo: apps/desktop (Electron app), packages/analyzer, packages/shared, fixtures, scripts, tests, docs. The swipe page is the root index.html.

## Plan
Follow docs/BUILD_PLAN.md: Phase 0 tests 1 and 2 gate all app work, then M1 to M6 in order. Progress is logged in docs/progress.md.
