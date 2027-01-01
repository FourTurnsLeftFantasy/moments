# Progress

## M0 Scaffold — done 2026-12-02

- Repo layout per BUILD_PLAN.md: `electron/`, `src/`, `packages/analyzer`, `packages/shared`, `fixtures/`, `phase2-swipe/` (empty placeholder), plus `tests/` and `docs/`.
- Pinned: Electron 45.6.0, Vite 8.4.1, React 19.3.1, TypeScript 7.0.2, vitest 5.1.2, electron-builder 26.18.0, esbuild 0.28.2. Node 24.20.0, npm 9.4.0 on the dev machine.
- Done-when checked:
  - `npm run dev` opens a visible window loaded from `http://localhost:5173/` (main process log: `window loaded url=http://localhost:5173/ title="Loudest Moments" visible=true`).
  - `npm test` runs: 4 files, 8 tests, all passing.
  - Also checked: `npm run build` succeeds and the built app serves itself from `http://localhost:47615/` (a loopback static server in the main process, so the built app is never `file://`).
- Tests in place from the start: static network allowlist (no host in app source other than localhost and the YouTube player hosts; no downloader or ffmpeg references), analyzer purity (no Electron or Node imports).
- Not done yet, on purpose:
  - `npm run dist` is configured (unsigned NSIS) but has not been run; that belongs to M5.
  - better-sqlite3 is not installed yet. It is a native module that must be built for Electron; it goes in with the first database code (M2).
- Phase 0 harnesses for tests 1 and 2 are built (`npm run phase0:capture`, `phase0:capture:mute`, `phase0:player`) but have not been run. See `docs/phase0-results.md`.

Note for running from a VS Code terminal that has `ELECTRON_RUN_AS_NODE=1` set (the Claude Code extension's shell does): clear it first (`Remove-Item Env:ELECTRON_RUN_AS_NODE`) or Electron starts as plain Node.

## M1 Analyzer — code done 2026-12-05, built ahead of the Phase 0 gate

Built at the owner's direction ("build everything") before tests 1 and 2 have passed. It is pure TypeScript and does not depend on how capture or the player turn out, so nothing here is wasted if a fallback is needed.

- `packages/analyzer`: K-weighting at 48 kHz, 100 ms block energies, momentary (400 ms) and short-term (3 s) loudness, 120 s centred rolling-median baseline, score `0.4 * E_m + 0.6 * E_s` clipped at zero, 15 s edge mask and validity mask, separated peak picker with merge and backfill. Series stored as Int16 in 0.01 dB units with a validity mask.
- `npm run fixtures` generates the fixture audio (bursts, flat control, constant loud music, tone-test pattern) and, with ffmpeg present, `fixtures/tone-test.mp4` for the owner to upload for test 1.
- Done-when, all checked by `npm test` (19 tests passing):
  - Burst times recovered within 0.5 s: 6 of 6 bursts on the 5-minute fixture.
  - Loudness against ffmpeg `ebur128` (ffmpeg 9.1) on the same fixture: max difference 0.05 dB momentary, 0.05 dB short-term over 1165 frames (limit 0.5 dB).
  - Flat control and constant loud music return no moments.
  - A 3-hour stream runs with under 16 MB of memory growth, stores 540 KB, and all 10 planted bursts are found within 0.5 s.
- One design choice to know: stored loudness values are stamped at the end of their window; the scorer shifts them by half a window so a moment's peak time lands on the loud event rather than up to 1.5 s after it.
- ffmpeg 9.1 was installed on the dev machine with winget (Gyan.FFmpeg) for fixture checks only. The ffmpeg comparison test skips itself on machines without ffmpeg.

## Phase 2 swipe page — first build 2026-12-05, started at the owner's request ahead of M2 to M6

- `phase2-swipe/index.html`: one static file, no framework, no build step. Loads a deck from the link (`#d=...`) or from a deck file, plays each moment in the YouTube IFrame player with start and end times, Keep and Archive by swipe, button or arrow key, Undo, Replay, Open in YouTube, a Keeps and Archive list with move-back, and Share my keeps (a plain list of `youtu.be/ID?t=SECONDS` links through the iPad share sheet, with copy as the fallback). Choices are saved in the browser's local storage per deck.
- Deck format and link encoding live in `packages/shared/src/deck.ts`. `npm run deck -- <deck.json> <page url>` prints a share link. `phase2-swipe/sample-deck.json` holds the 10 moments from the 30-minute trial scan; its link is 705 characters.
- Checked on the laptop (Electron window, page served from localhost): deck loads from the link, the clip plays at the right position (player time 1166 s for the 19:20 clip), keep, archive, undo and the list view all behave. 23 tests pass, including: the page decodes links exactly as the shared encoder writes them, bad decks are rejected, and the page references no host other than the YouTube player.
- Not yet checked: anything on a real iPad. Touch swiping, whether clips after the first start without a tap, the share sheet, Safari versus the home-screen version, and Error 153 when served from the real host are all untested. The page is not hosted anywhere yet.
- Known limit: swiping works on the panel under the video, not on the video itself, because touches on the video belong to the YouTube player.

### Swipe page hosted, 2026-12-06

- Live at `https://fourturnsleftfantasy.github.io/moments/` (GitHub Pages, public repo `FourTurnsLeftFantasy/moments`, branch `main`). The repo holds only the swipe page, a README and `.nojekyll`; it is a separate folder, `C:\Users\adona\loudest-moments-swipe`, so nothing else from this project is published.
- Commits there use the account's GitHub no-reply address, set in that folder's git config only.
- Checked: the address returns 200 and the served file matches `phase2-swipe/index.html`. Not checked: playback from that address, and anything on an iPad.
- To update the page after a change: copy `phase2-swipe/index.html` to that folder, commit and push. Decks never need a push; they travel in the link. Make a link with `npm run deck -- <deck.json> https://fourturnsleftfantasy.github.io/moments/`.

### Swipe page layout and keyword matcher, 2026-12-06

- Swipe page now adapts to the screen: one row of five buttons on laptops and sideways tablets; two large buttons over three small ones on upright phones and tablets; video left and buttons right on a sideways phone. Previewed in the app window at 390x844, 844x390, 820x1180 and 1180x820 with nothing cut off or scrolling. Published to the live address. Not yet seen on a real iPhone or iPad.
- M3, first part only: `packages/analyzer/src/keywords.ts`. Sound-alike matching of recognised words against a keyword list with variants ("alright", "all right", "ball right", "ballrigh", "bull ride" all match one "alright" keyword; "already" does not), hits stored as phrase, time and confidence only, and the plan's scoring (a hit within 20 s of a loud peak adds 0.15 to it; otherwise the hit becomes a candidate at the median loud score). 31 tests pass.
- Not built: the speech recogniser that supplies the words. Phase 0 test 3 (Vosk small English against Whisper tiny) has not been run and no model is installed, so no keyword has been detected in real audio yet.
- Known gap in the starting rules: a keyword hit between 20 s and 30 s from a picked loud peak neither boosts it nor survives the 30 s spacing, so it is dropped. Left as is and covered by a test; a decision for M6 or the owner.

### Keyword recognisers compared, 2026-12-06

- Phase 0 test 3 run on 30 minutes of the owner's video; numbers in `docs/phase0-results.md`. Accuracy is not judged yet because no hand-marked times exist.
- Models live in `public/models/` (git-ignored, about 82 MB). They were downloaded once at development time from alphacephei.com and huggingface.co; the app itself does not fetch them.
- Whisper's runtime files are loaded from `node_modules` through the dev server. Packaging them for the installed app is M3 work and not done.
- `findMoments` now scores keyword hits against the picked loud deck. 33 tests pass.
- Proposed addition, not approved and not started: a laughter detector as a third "funny" signal, stored as a score timeline like loudness.

### Keywords and laughter in the trial scan, 2026-12-06

- `npm run phase0:scan` now runs loudness, Whisper tiny keyword spotting and a laughter score in one pass and reports one deck with reasons (loud, the keyword label, funny) plus a packed deck for the swipe page. It also prints the derived series so `npm run repick -- <series.json> [laughter threshold] [page url]` can rebuild the deck with other settings without re-watching.
- Analyzer additions: `events.ts` (peaks of a coarse score track as hits), tie ordering in the picker. 38 tests pass.
- Whisper tiny is the provisional keyword engine; the owner has not yet confirmed its hits. Vosk remains available in `npm run phase0:keywords` for comparison.
- The laughter detector is an owner-requested addition outside BUILD_PLAN.md. Its threshold (0.02) comes from one video's score distribution and is unverified.
- Still a test page: no queue, no database, no settings screen, models not packaged for the installer.

## 2026-12-06: swipe page, faster clip changes
- Next clip now starts loading the instant a card is swiped (was after the 230 ms card animation), and a clip from the same video is reached by jumping inside the loaded video instead of reloading the player. The page stops each clip at its end itself (150 ms timer).
- Measured in the app window on the laptop: swipe to playing 0.10 to 0.58 s (before: about 0.55 s every time). Clip end stop within 0.1 s; Replay works. Not yet measured on the iPad or phone, where the owner saw about 5 s.
- Clips from a different video still need a full player load.
- Built a review deck of all 13 keyword hits (10 cards after merging close ones) and 6 laughter candidates for the owner to check.
- Ran the owner's example short of the shout: exact keyword match found 1 of about 5, loose match 3. ScanTest now also reports loose-match hit times. Owner confirmed the laughter cards were good.
- 2026-12-06: owner decision: keyword list emptied for now (the recogniser cannot hear the stylised shout; plain-word hits were noise). The trial scan skips the speech recogniser when the list is empty. Loud and laughter cards confirmed good by the owner so far. Shout detection parked as a later experiment.
- 2026-12-06: owner decision: Twitch past broadcasts allowed as a second source. CLAUDE.md network rule and the allowlist test updated (player.twitch.tv; www.twitch.tv for links only). Added src/phase0/twitch.ts, an adapter for the Twitch embedded player that the trial scan uses when given a twitch.tv/videos link. Typecheck and tests pass; NOT yet run against a real broadcast (needs a specific video link from the owner; the channel listing page is not read by the app or by me). Open: whether Twitch embeds accept http localhost as parent, pre-roll adverts, muted sections, subscriber-only broadcasts, Twitch clips in the swipe page.
- 2026-12-06: Twitch trial scan of 30 minutes ran clean (see phase0-results). Swipe page and deck format now accept Twitch clips; published to the hosted page.
- 2026-12-09: owner set the keyword list: chat (also written chad), fuck (and fucking, fucked, fucks), ba right (also bah right, ball right, ballrigh, bull ride). Everyday words now match by spelling, not sound (new `exact` option, with a test). Not yet run on a video.
- 2026-12-09: owner decision: "chat" and "fuck" are loudOnly keywords. A hit only labels and boosts (+0.15) a picked loud moment when said within 5 s of its peak; it never makes a card. The 5 s window is an untested starting value (mine). "ba right" keeps the plan behaviour.
- 2026-12-09: prepared for full-length scans ahead of M2: whole-video option (LM_END=0), time anchors every 10 s (results are placed by player time, not by counting blocks), a still-clock guard that leaves adverts and stalls out, half-hourly checkpoints of the derived numbers to the log (scan-chunk), scripts/scan-queue.sh (one video after another, 3 min pause) and scripts/assemble.mts (rebuild a scan, even a crashed one, from its log). Checked on a 75 s run only; no multi-hour run yet. A web search did not find the owner's GTA 6 videos (the one candidate, XRo2L3077NI, is another channel), so the owner is asked for links.
- 2026-12-09: owner raised the limit to five videos at once (CLAUDE.md updated). Trial: four at once overloads the laptop, two at once keeps up. main.ts now tiles several scan windows and queues the rest (LM_VIDEOS, LM_PARALLEL). Full GTA 6 run started (four videos, two at a time). Do not edit files under src/ or packages/ while it runs: the dev server would reload the scan pages.
- 2026-12-09: swipe page gained a tab per video inside a deck (All plus one per title, with remaining counts; choice remembered). Edited and published from the loudest-moments-swipe copy because the scan run is using the dev server; copy index.html back into phase2-swipe/ after the run ends.
- 2026-12-10: Day 5 and Day 2 finished and are in the GTA6 deck (30 cards each; logs/gta6/). Day 2 lost keyword hits after 4 h 38 min (recogniser stalled); loudness and laughter complete. scripts/repick.ts now takes a card count, writes a deck file, and leaves silence out. Swipe page remembers choices per clip so adding a video to a deck keeps earlier choices (published from the swipe copy).
- 2026-12-10: GTA 6 run finished: Day 2 to Day 5 scanned in full, 120-card GTA6 deck built (logs/gta6/). Day 1 cannot be embedded. Swipe page copy brought back into phase2-swipe/. Listener watchdog added to the trial scan. Open: owner feedback on the cards, cause of the recogniser stall, M2.
- 2026-12-20: repo moved to one monorepo (this repo): desktop app in apps/desktop, analyzer in packages/analyzer, shared deck code in packages/shared, plus fixtures, scripts and the swipe page (root index.html). BUILD_PLAN.md, progress.md and phase0-results.md copied into docs/ unchanged; CLAUDE.md and README.md rewritten for the new layout. The old loudest-moments folder was only read, not changed.
- 2027-01-01: swipe page (job 12): the optional "why" words differ for Keep and Archive, and sit in room the page always keeps free, so the card is never squashed. Reasons saved earlier are kept as they were. Tested in real Chrome by tests/why-taps.test.ts. Not yet tried on a real iPad or phone.
