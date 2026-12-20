# Loudest Moments: Claude Code Build Plan (Windows, listening mode)

Dec 2, 2026

Build a Windows desktop app that plays queued YouTube videos at normal speed, records the laptop's audio as they play, finds loud moments and keyword hits live, stores only timestamps, and lets you swipe the best moments. A later phase sends decks to an iPad swipe page. Scaffold the repo, then run tests 1 and 2 before any app code; if either fails, stop and report. Tests 3 and 4 follow later.

## Ground rules

These come from the [research report](https://claude.ai/artifact/Fe2BL5E9qTQeu5QY6rXfhR) and the owner's decisions. They override any convenient shortcut. If a task seems to need breaking one, stop and report instead.

1. **Nothing is fetched or saved.** Never download or request YouTube media. No yt-dlp, no ffmpeg on YouTube links, no caption or page scraping, no requests to YouTube other than the embedded player loading itself. Captured audio lives in memory only and is never written to disk. Test fixtures you generate yourself are the only audio files.
2. **It only ever watches.** One video at a time, at 1x speed, from start to finish, with no seeking and no speed-up. The player window stays visible on screen. A pause runs between videos and a daily playback cap applies (starting values 3 minutes and 6 hours, both untested).
3. **Signed out.** No Google sign-in, no cookies imported, no accounts of any kind.
4. **No evasion.** No spoofing, proxies, address rotation, hidden windows, or code that imitates human behavior. If YouTube blocks or interrupts playback, stop the queue, show a plain message and retry later; never loop.
5. **Local only.** The app makes no network calls except the embedded player. No telemetry or analytics. Test 2 records the hosts the embedded player itself loads; a test must fail the build if any other host is contacted.
6. **Store only derived data:** video id, title, loudness timelines, keyword hits, moments, decisions, settings. No transcripts, no audio, no video, no clip files.
7. **Scope for v1:** Windows 10 and 11, English only, one scan at a time. The analyzer is a pure TypeScript package with no Electron imports so it can move to other platforms.
8. **Report, don't work around.** If a Phase 0 test fails, write what happened and stop. The fallbacks listed under each test are the only approved alternatives.

## Stack and repo layout

Pick boring tools. Use the current stable version of each and pin it.

| Part | Choice | Notes |
| --- | --- | --- |
| Shell | Electron, TypeScript | Main process owns the window, audio capture grant, sleep prevention and the database |
| Interface | React with Vite | Served to the window from a local web address (`http://localhost`), not a file, so the YouTube player receives a Referer header |
| Database | SQLite through better-sqlite3 | One file in the app's data folder |
| Tests | vitest | Analyzer tests run without Electron |
| Installer | electron-builder, NSIS, unsigned | Expect a Windows SmartScreen warning on first run |
| Keyword model | Vosk small English model first; Whisper tiny as the fallback | Pick the binding after checking which is maintained; test 3 decides |
| Playback | YouTube IFrame Player API | Start and end times, current time, title from the player, error codes |

```text
/electron        main process: window, capture handler, power save, database
/src             renderer: queue screen, run screen, swipe deck, settings
/packages/analyzer   pure TS: K-weighting, blocks, baseline, picker, keyword scoring
/packages/shared     types, database schema, deck format
/fixtures        generated test audio and expected results
/phase2-swipe    static swipe page for iPad (later)
```

## Phase 0: four tests, two of them before app code

The owner supplies the test material: a test video of tones, five varied video links including one that blocks embedding, and three videos with a word list and hand-marked times. If something is missing when a test needs it, ask once and continue other work. Tests 1 and 2 gate everything. Test 3 can run alongside Phase 1. Test 4 runs once M2 exists. Write each result in `docs/phase0-results.md` with the date, the machine and the numbers.

| Test | What to build and do | Pass | If it fails |
| --- | --- | --- | --- |
| 1. Audio capture | Minimal Electron app. The main process grants system audio with `setDisplayMediaRequestHandler` and `audio: 'loopback'` (Electron documents this; loopback and loopbackWithMute were Windows-supported in its test notes). The renderer calls `getDisplayMedia`, takes the first screen source the callback requires, stops its video track at once, and reads the audio as chunks (ffmpeg is installed on the dev machine for this test only and is never bundled). Play a short test video the owner uploaded: tones at known levels with gaps. Measure each section with a simple loudness function and compare with the original file measured by ffmpeg `ebur128` on the owner's local copy. Repeat at system volume 100, 50 and 10, with output muted, and with `loopbackWithMute` | Differences between sections match the original within 1 dB in every setting, or one working setting is found and written down | Route the player to a virtual audio device (VB-Cable style) and capture that; if still unreliable, stop and report |
| 2. Embedded player | Page served from `http://localhost`, YouTube IFrame API with `enablejsapi` and an `origin`. Play 5 varied videos with start and end seconds. Read `getCurrentTime()` once a second, the title from the player, and state changes. Include one video that blocks embedding | Plays with no Error 153, time advances smoothly, title readable, the blocked video triggers the Open in YouTube fallback | If Error 153 appears, check the Referer header and add `referrerpolicy="strict-origin-when-cross-origin"` on the iframe; if it persists, report. Never fix it by fetching media |
| 3. Keywords | Compare Vosk small English with Whisper tiny on 3 of the owner's videos where the owner hand-marked the times of a chosen word list. Feed captured chunks at real speed. Count found, missed and false hits; record CPU use while loudness also runs | Most marked hits found within 2 seconds, playback never stalls, CPU leaves headroom | Switch model; if both are weak, ship loudness only and keep keywords off |
| 4. Real-time run | After M2, play a 3-hour video start to finish with capture, loudness and the keyword model running. Log player time against the capture clock each second, stalls, ads, CPU, memory, fan noise, battery, whether sleep prevention holds, and whether an "are you still watching" pause appears | Drift stays under 0.5 seconds, memory is flat, the run finishes or resumes cleanly after a forced stop | Add periodic resync, mark invalid seconds, and cap run length per video |

## Milestones

Start with M0, a scaffold: create the repo with the layout above, an Electron, Vite and TypeScript skeleton, vitest, and scripts for dev, test, build and dist. M0 is done when `npm run dev` opens a window served from localhost and `npm test` runs. Then run Phase 0 tests 1 and 2, then build M1 onward in this order. Each milestone ends with a passing test run and a short note in `docs/progress.md`. Do not start the next until the done-when is met.

| Milestone | Tasks | Done when |
| --- | --- | --- |
| M1 Analyzer | In `packages/analyzer`: K-weighting filters at 48 kHz, 100 ms block energies, momentary and short-term loudness, 120 s rolling-median baseline, score, edge mask, separated peak picker with merge and backfill. A script that generates fixture audio: quiet noise with loud bursts at known times, a flat control, constant loud music | Burst times recovered within 0.5 s; loudness matches ffmpeg `ebur128` on the same fixture within 0.5 dB; the flat control returns no moments; a 3-hour fixture streams in constant memory |
| M2 Capture session | Queue runner state machine: queued, loading, playing, finishing, done, skipped, error. Player controller on the IFrame API. Capture from test 1 feeds the analyzer in streaming chunks stamped with player time. Stall detection and a validity mask for ads, stalls and gaps. Pause between videos, daily cap, sleep prevention, resume after a crash | Test 4 passes; killing the app mid-run resumes at the next video with the finished videos intact |
| M3 Keywords | Bundle the model chosen in test 3. Keyword list in settings. Stream hits as phrase plus video time, nothing else. Add hits as candidates and the 0.15 agreement boost near loud peaks | Hand-marked hits found within 2 s on the test videos; no transcript text appears in the database or logs |
| M4 Swipe deck | Cards that play start to end through the IFrame API. Keep and Archive buttons, arrow keys, undo, replay, nudge start or end by a few seconds, Clips and Archive lists, move back, Open in YouTube fallback using `https://youtu.be/ID?t=SECONDS`, export of timestamp links as JSON and plain text | A full deck is swiped by keyboard only; archived items are recoverable; a non-embeddable video falls back cleanly |
| M5 Settings and shipping | SQLite schema and migrations, settings screen (X, seconds before and after, keyword list, pause length, daily cap), error messages in plain language, an allowlist test that fails on any other network host, NSIS installer, a one-page first-run guide for the SmartScreen warning | Clean install on a second Windows machine; the owner completes add, scan and swipe unassisted |
| M6 Tune | Scan the 15-video benchmark overnight. Compare random windows, plain RMS and the full scorer by keep rate (share of top moments kept). Tune the 0.4 and 0.6 weights, the 3 dB floor and the keyword boost from real swipes | The full scorer beats random windows clearly; weights recorded in the settings defaults |

## Specs to implement

Full reasoning is in the research report's algorithm section. Every number below is an untested starting value; M6 tunes them.

**Pipeline.** Captured audio, mono, 48 kHz floats in chunks, each stamped with the player's video time. Apply the two BS.1770 K-weighting filters. Take the mean square of each 100 ms block. Momentary loudness M uses the last 4 blocks (400 ms), short-term S the last 30 (3 s), both every 100 ms: `M = -0.691 + 10 log10(mean square)`. Baseline B is the rolling median of M over 120 s centred on each point. Excess is `E_m = M - B` and `E_s = S - B` in dB. Score is `0.4 * E_m + 0.6 * E_s`, clipped at zero. Mask the first and last 15 s and any seconds marked invalid.

**Picking.** Sort local maxima by score, take the highest, suppress everything within `pre + post + 10 s`, repeat until X moments exist or none clear the 3 dB floor. Clips run `[t - pre, t + post]`, clamped to the video; merge overlaps and backfill to keep X distinct clips. Start with X = 10, pre = 10 s, post = 10 s.

**Keywords.** Each hit is a candidate at its time, scored at the median of the loud candidates so quiet punchlines can still make the deck. A hit within 20 s of a loud peak adds 0.15 to that moment. Store phrase, time and confidence only.

**Caching.** Store M and S at 10 Hz as Int16 (0.01 dB) with a validity mask, about 144 KB an hour. Changing X, pre, post, weights or the floor re-runs only the picker on stored data. Only a change to the K-weighting step needs a new scan.

| Table | Fields |
| --- | --- |
| video | id, youtube id, title (from the player), duration, status (queued, playing, done, skipped, error), scanned at |
| series | video id, kind (momentary or short-term), hop ms, values (binary), validity mask, algorithm version |
| keyword_hit | video id, phrase, video time, confidence |
| run | id, video id, X, pre, post, weights, created at |
| moment | run id, video id, start, end, peak time, score, reasons (loud, keyword phrase), rank |
| decision | moment id, state (keep, archive, favorite), decided at; latest wins, history kept for undo |
| setting | key, value (including keyword list, pause length, daily cap) |
| capture_log | video id, second, player time minus capture time, flags (stall, ad, gap) |

When X, pre or post change, keep earlier decisions on moments whose peak time matches within a few seconds.

## Phase 2: send decks to an iPad swipe page

This starts only after M6. The owner runs every scan on the Windows laptop. The other person installs nothing: she opens a web page on her iPad and swipes a deck of moments the owner sends. If she wants a video added, she texts the owner the link and the owner queues it.

1. **Export a deck.** In the desktop app, choose moments and press Share deck. The app writes a small JSON file: deck name, and for each moment the video id, start, end, title, and why it was picked (loud, or the keyword). No media, no audio.
2. **Send it.** Two ways, both with no server: attach the file (Messages, AirDrop, email), or send a link whose address ends in the deck data after a `#`. Browsers do not send that part to the host. The link route is for small decks; fall back to the file when a deck is too long for a message (my estimate: a few hundred moments).
3. **Swipe.** A static page, one HTML file plus script, no framework needed, hosted free on GitHub Pages (hosting only, nothing runs there). It loads the deck, plays each moment through the YouTube IFrame player with start and end times, and supports touch swipes, Keep and Archive buttons, undo, replay and an Open in YouTube button.
4. **Send back.** A Share my keeps button produces a plain list of `youtu.be/ID?t=SECONDS` links she can message to the owner. Decisions are also saved on her iPad, but browser storage can be cleared, so the list is the real record.

**What to check first (not yet tested).** Embedded playback works in Safari on an iPad; the research found reports that it works there but fails inside some in-app web views, and I did not test the installed home-screen version, so test both. Confirm there is no Error 153 when the page is served from GitHub Pages. Keep the page free of tracking and of any request other than the YouTube player.

**Done when:** the owner sends a 20-moment deck, she swipes it on an iPad with no help, and her keeps arrive back as a link list.

## CLAUDE.md for the repo

A ready-to-paste copy is also provided as a separate file, `CLAUDE.md`.

```markdown
# Loudest Moments

Windows Electron app (TypeScript). Plays queued YouTube videos at 1x in the embedded player, records system audio as they play, finds loud moments and keyword hits, stores timestamps only, and lets the owner swipe the best moments.

## Never do
- Download, fetch or save YouTube media. No yt-dlp. No caption or page scraping.
- Write captured audio to disk (generated test fixtures are fine).
- Seek, speed up, hide or minimize the player, run more than one video at once.
- Sign in, import cookies, spoof, proxy, rotate addresses, or imitate human behavior.
- Add telemetry or any network call except the YouTube player.
- Store transcripts. Keep keyword hits as phrase plus time only.

## Always do
- Keep packages/analyzer pure TypeScript with no Electron imports.
- Run `npm test` before finishing a task; the allowlist test must pass.
- Write results of Phase 0 tests to docs/phase0-results.md; log progress in docs/progress.md.
- If a test fails or a task seems to need a Never item, stop and report.

## Commands
- npm run dev, npm test, npm run build, npm run dist (unsigned NSIS installer)

## Plan
Follow the build plan: Phase 0 tests 1 and 2 gate all app work, then M1 to M6 in order.
```

## Risks and fallbacks

Nothing here has been run. These are the known unknowns, with the approved response to each.

| Risk | Likelihood | Response |
| --- | --- | --- |
| System audio capture is unreliable or changes with volume or mute | Medium | Test 1 settings; then a virtual audio device; otherwise stop and report |
| YouTube embed shows Error 153 | Medium | Serve from a local web address so a Referer is sent; set the iframe referrer policy; report if it persists |
| Ads inside the embed disturb loudness | High | Mark seconds invalid when player time stalls or does not match; keep ads out of the timeline |
| Playback paused by an "are you still watching" prompt | Unknown | Detect no time progress, resume once, then skip and log; test 4 shows how often it happens |
| Keyword model misses or false-hits | High | Tune the word list from swipes; try Whisper tiny; keep keywords optional |
| Other sounds on the laptop get captured | Medium | Ask for no other audio during runs; turn off notification sounds; virtual device if needed |
| Windows SmartScreen or antivirus warns about the installer | Medium | One-page first-run guide; test on a second machine |
| Run is real time, so a long queue takes many hours | Certain | Overnight queue, daily cap, per-video resume |
| Playback and capture are arguably automated access under the terms | Medium | Posture and rules above; one video at a time at 1x; not a clearance and not legal advice |
| Scanning several videos at once | Not in v1 | Only after a test proves isolated capture per player; cap of 2, default 1 |

## Sources

Accessed 2026-12-02. Items marked unverified are from memory or forum reports and need the Phase 0 tests.

- [Research report: Loudest Moments feasibility](https://claude.ai/artifact/Fe2BL5E9qTQeu5QY6rXfhR), the basis for the rules, algorithm and risks.
- [Electron desktopCapturer docs](https://www.electronjs.org/docs/latest/api/desktop-capturer): `setDisplayMediaRequestHandler` with `audio: 'loopback'`. Windows support of loopback and loopbackWithMute comes from Electron's test notes, so test 1 confirms it.
- [Simon Willison on YouTube Error 153](https://simonwillison.net/2025/Dec/1/youtube-embed-153-error/): IFrame API clients must identify themselves through the Referer header.
- [Vosk models](https://alphacephei.com/vosk/models): small English model about 40 to 50 MB, Apache 2.0.
- Whisper tiny size and memory: from a whisper.cpp fork's README (secondary source); Electron bindings for Vosk and Whisper were not evaluated for maintenance.
- Not verified: Safari and home-screen behavior of the embedded player on iPad; whether the embed shows an "are you still watching" prompt; per-player audio capture.
