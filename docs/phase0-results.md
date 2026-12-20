# Phase 0 results

Machine: Windows 11 Home 10.0.26200, Node 24.20.0, Electron 45.6.0.

## Test 1: audio capture — NOT RUN YET

Harness: `npm run phase0:capture` (`audio: 'loopback'`) and `npm run phase0:capture:mute` (`loopbackWithMute`). The page captures system audio in memory, measures unweighted mean-square level per 100 ms block, finds the tone sections automatically and reports each section's level relative to the first.

Waiting on:
- The owner's uploaded tone video (link) and the local copy of the same file.
- ffmpeg on the dev machine (not installed as of 2026-12-02) to measure the local copy with `ebur128`.
- The owner at the laptop: runs play sound out loud and need system volume set to 100, 50, 10 and muted.

Method note: the harness level is unweighted RMS; `ebur128` is K-weighted. Section-to-section differences agree only if all tones share one frequency. If the test video mixes frequencies, K-weighting must be added to the harness before comparing.

| Setting | Mode | Section differences, captured (dB) | Original (dB) | Max error (dB) | Pass |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

### Pre-check with generated tones, 2026-12-05 (not the real test)

Source: 1 kHz tones generated in the app window at -20, -30, -40, -50 dBFS (expected steps 0, -10, -20, -30 dB). No YouTube involved. System volume was **0 and muted** at the time (Realtek High Definition Audio, SST).

| Setting | Mode | Captured section levels (dBFS) | Captured steps (dB) | Expected steps (dB) | Max error (dB) | Result |
| --- | --- | --- | --- | --- | --- | --- |
| volume 0, muted | loopback | -81.77, -85.53, -92.09, -100.16 | 0, -3.76, -10.32, -18.39 | 0, -10, -20, -30 | 11.61 | Fail |
| volume 0, muted | loopbackWithMute | -80.79, -85.31, -88.53, -101.39 | 0, -4.52, -7.74, -20.59 | 0, -10, -20, -30 | 12.26 | Fail |

What this shows:
- Capture itself works: an audio track is granted (48 kHz, 2 channels, 16-bit, no gain control or echo cancellation), all four sections were detected at the right times, and nothing was written to disk.
- On this machine the captured level follows the system volume. At volume 0 and muted the tones arrive about 60 dB down, near the 16-bit floor, and level steps are not preserved. So "output muted" is a failing setting here.
- Not yet known: whether steps are preserved at volume 100, 50 and 10, and whether `loopbackWithMute` at a normal volume captures at full level while keeping the speakers silent. Those runs need the system volume changed, which needs the owner's go-ahead.

### Window-audio capture with generated tones, 2026-12-05 (proposed method, needs owner approval)

The owner asked for scans that do not need the laptop volume on. Electron's `setDisplayMediaRequestHandler` also accepts the app's own frame as the audio source, which captures the window's audio before it reaches the Windows mixer. This is not one of the fallbacks listed in the plan, so it is recorded here as a proposal. Same generated tones, system volume still 0 and muted, nothing audible.

| Setting | Mode | Captured section levels (dBFS) | Captured steps (dB) | Expected steps (dB) | Max error (dB) | Result |
| --- | --- | --- | --- | --- | --- | --- |
| volume 0, muted | window audio | -23.01, -33.01, -43.01, -53.01 | 0, -10, -20, -30 | 0, -10, -20, -30 | 0.00 | Pass |
| volume 0, muted, window output also muted | window audio | -23.01, -33.01, -43.01, -53.01 | 0, -10, -20, -30 | 0, -10, -20, -30 | 0.00 | Pass |

- Absolute levels are exact too: a sine at -20 dBFS peak is -23.01 dBFS RMS.
- The stream reports `local_echo=false`, meaning the window is not played through the speakers while it is being captured. Not confirmed by ear, since the laptop was muted.
- It only hears the app window, so other programs' sounds cannot leak into a scan.
- Not yet known: whether it includes audio from the embedded YouTube player, which runs in a separate cross-site frame. That needs a real video link. Run with `npm run phase0:capture:window`.
### Window-audio capture on a real video, 2026-12-05

Video `bnoCNzqpfgw` (supplied by the owner), first 60 s in the embedded player from `http://localhost:5173`, window-audio capture, system volume 0 and muted, signed out.

| Measure | Result |
| --- | --- |
| Player error codes | none (no Error 153) |
| Title read from the player | yes |
| Duration read from the player | 10,294 s (2 h 51 min) |
| Player time at stop | 60.0 s, stopped by the `end` parameter |
| Audio captured | 63.3 s in memory, none written to disk |
| Share of 100 ms blocks with audible signal (above -70 dBFS) | 95.1% |
| Mean level of audible blocks | -21.82 dBFS |

So window-audio capture does include the embedded YouTube player's audio, with the laptop muted. Whether a pre-roll ad played during this minute was not checked.

Hosts the window contacted during this run (all loaded by the embedded player itself; the app requested only `localhost` and the player API on `www.youtube.com`):
`www.youtube.com`, `*.googlevideo.com` (one host, `rr7---sn-jvhj5nu-qufd`), `i.ytimg.com`, `yt3.ggpht.com`, `www.google.com`, `www.gstatic.com`, `fonts.gstatic.com`, `jnn-pa.googleapis.com`, `googleads.g.doubleclick.net`, `static.doubleclick.net`.

Still open for the formal tests: test 1 against the uploaded tone video (known levels through YouTube's audio encoding), and test 2 on five videos including one that blocks embedding.
### 30-minute trial scan, 2026-12-05

Video `bnoCNzqpfgw`, first 1800 s at 1x in the visible embedded player, window-audio capture feeding the M1 analyzer live, system volume 0 and muted, signed out. Run with `npm run phase0:scan`. This trial counts 100 ms audio blocks to place them in time; it does not yet stamp blocks with player time.

| Measure | Result |
| --- | --- |
| Outcome | Played to the 1800 s end point; process exited cleanly |
| Player state changes | playing at 15 s after launch, ended at 1815 s; no buffering, pause or error events |
| Audio analysed | 1799.6 s |
| Skipped (video not playing) | 14 s, all before playback began; cause not identified (pre-roll ad or slow start) |
| Drift, player time minus block count | -0.15 s at 30 s, -0.09 at 5 min, -0.02 at 10, 0.08 at 15, 0.19 at 20, 0.32 at 25, 0.33 at end; worst 0.36 s |
| JS heap | 8.9, 14.7, 15.4, 23.5, 13.6, 13.1, 18.5 MB across the reports; no steady growth |
| Stored series size | 89,980 bytes for 30 minutes |
| Momentary loudness (LUFS) | p10 -35.33, median -24.03, p90 -20.11, max -15.96 |
| Sleep prevention | on for the whole run |
| Moments found | 10 of 10, scores 4.7 to 6.9 dB over baseline |

Moments (start times): 18:25, 19:20, 17:55, 10:49, 9:46, 25:50, 14:39, 29:00, 24:50, 17:05, in rank order. Not yet reviewed by the owner.

Findings for M2:
- Drift moved about 0.5 s in one direction over 30 minutes (roughly 0.03%), so the player clock and the audio clock run at slightly different rates. Under the 0.5 s limit here, but it would reach several seconds over 3 hours. Blocks must be stamped with player time (the plan's "periodic resync") instead of counted.
- Additional host seen on the longer run: a second `*.googlevideo.com` server (`rr4---sn-vgqskndz`). The allowlist must match the `googlevideo.com` domain, not fixed host names.
## Test 2: embedded player — NOT RUN AS SPECIFIED (one video played without error; five-video and blocked-embed checks still open)

Harness: `npm run phase0:player`. Plays each video once, one at a time at 1x, with `enablejsapi` and `origin`, from `http://localhost:5173`. Logs `getCurrentTime()` every second, title, state changes, error codes and every host the window contacts.

Waiting on: five varied video links with start and end seconds, one of which blocks embedding.

| Video | Title read | Samples | Max step error (s) | Errors | Outcome |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

Hosts contacted by the player: (recorded during the run)

## Test 3: keywords — run 2026-12-06, accuracy NOT yet judged

Video `bnoCNzqpfgw`, first 1800 s at 1x, window-audio capture, system muted, loudness running alongside. Both recognisers were fed the same live audio at real speed, resampled to 16 kHz. Run with `npm run phase0:keywords`. Recognised words were matched in memory and discarded; nothing but hits and counts was logged.

- Vosk: `vosk-browser` 0.0.8 (WebAssembly, last released 2022) with `vosk-model-small-en-us-0.15`.
- Whisper: `@huggingface/transformers` 4.3.2 with `onnx-community/whisper-tiny.en_timestamped`, 8-bit quantised, single-threaded WebAssembly, 12 s windows every 10 s, word timings.
- Both models and the runtime files load from this machine. Hosts contacted during the run were the same YouTube player hosts as before and nothing else.
- Keyword: "alright" with variants alright, all right, ball right, ballrigh, bull ride.

| Measure | Vosk small | Whisper tiny |
| --- | --- | --- |
| Model load | 0.8 s | 1.6 s |
| Words recognised | 5,654 | 7,695 (overlapping windows count some twice) |
| Result delay behind the audio | 0.9 s average, 1.6 s worst | 4.0 s average, 23.9 s worst |
| Computing per second of audio | not measured (kept up throughout) | 0.37 s |
| Backlog | none | none |
| Exact sound-match hits | 0 | 9 |
| Loose hits (one edit away) | 59 | 62 |

Whisper's exact hits (video time): 5:45, 5:57, 13:47, 14:04, 15:42, 23:54, 25:30, 26:21, 29:09. Only one of these (25:30) had even a loose Vosk hit within 3 s.

Whole app during the run: 0.81 processor cores on average, 1.32 peak, on an 8-core machine. Playback never stalled (0.7 s skipped, all before playback began). Drift held at -0.14 s for the whole run, unlike the loudness-only run where it moved 0.5 s; the difference is unexplained. JS heap 36 to 44 MB.

Against the pass line:
- Playback never stalls: met by both.
- CPU leaves headroom: met with both running together.
- Most marked hits found within 2 seconds: cannot be judged. The owner has not marked any times, so it is unknown whether Whisper's 9 hits are real or how many were missed. Whisper's hits are reported 4 s late on average, so "found within 2 s" fails as a reporting delay even if the time stamps are right.

Observations:
- Vosk small never wrote any listed variant in 30 minutes. Either the phrase is rare and Whisper's hits are false, or Vosk writes the shout as something not on the list.
- Loose matching produced about two hits a minute on both engines, far more than plausible. It stays off by default.
- Whisper gives no per-word confidence through this route; its hits carry a placeholder confidence of 1.

Change made after the run: keyword hits are now scored against the picked loud deck (median of the picked moments, boost only for picked moments). Before, they were compared with every small loud peak, so no keyword could reach the deck. Rebuilt from this run's numbers, the 10-card deck becomes 6 loud and 4 "alright" cards (5:35, 13:37, 15:32, 23:44).

## Combined scan (loudness, keywords, laughter), 2026-12-06

Video `bnoCNzqpfgw`, first 1800 s at 1x, window-audio capture, system muted. Run with `npm run phase0:scan`. Listeners: loudness; Whisper tiny for keywords; `Xenova/ast-finetuned-audioset-10-10-0.4593` (8-bit quantised, about 91 MB, local files) for a laughter score on 10 s windows every 10 s, taking the strongest of its six laughter labels.

| Measure | Result |
| --- | --- |
| Outcome | Played to 1800 s, exited cleanly, no page errors |
| Skipped / drift | 1.1 s before playback began; drift -0.12 s, worst 0.13 s |
| Keywords (Whisper) | 0.36 s computing per second of audio, no backlog, 6,986 words |
| Laughter model | 0.64 s computing per second of audio, no backlog (1.36 at a 5 s hop, which could not keep up) |
| Whole app CPU | 1.19 cores average, 1.44 peak, of 8 |
| JS heap | 35 to 96 MB, no steady growth |

Keyword hits (13): 1:00, 1:37, 5:45, 5:57, 13:47, 14:04, 15:42, 23:40, 23:45, 23:52, 25:30, 26:21, 29:09. Eight of the previous run's nine reappear at the same times; 23:54 became three hits at 23:40 to 23:52, and 1:00 and 1:37 are new. Whisper is not exactly repeatable run to run. None verified by the owner yet.

Laughter scores over 180 windows: median 0.001, 90th percentile 0.006, 95th 0.015, 99th 0.041, maximum 0.077. Sanity check on a separate 90 s run: the model's strongest label was "Speech" in all 9 windows (average 0.55), so it is hearing the audio correctly; it simply scores laughter low. At the first threshold of 0.3 nothing fired. At 0.02 six peaks appear: 3:05, 5:05, 7:45, 16:15, 26:05, 27:25. Whether any of these is laughter is unverified.

Deck re-picked from the saved series with threshold 0.02 (no re-watch): 7 loud (one also labelled funny), 2 "alright", 1 funny. Equal-scored keyword and funny cards are now ordered by strength within their kind, and a measured loud moment wins a tie.

## Keyword check against the owner's example short (2026-12-06)
Video 4JSTfIO4g1U, "Top 5 Best Jynxzi Balright Variations", 63.7 s, played once at 1x in the embedded player with window-audio capture.
- Exact sound match (the current setting): 1 hit, at 55.8 s.
- Loose match (one sound off): 3 hits, at 17.8, 47.4 and 55.8 s.
- The title promises five shouts, so the current matcher finds about 1 in 5 and the loose one at most 3 in 5. Whisper tiny heard 141 words; what it wrote for the shouts is unknown because recognised words are not kept or shown.
- Consequence: the 13 "alright" hits in the 30-minute scan are probably mostly the ordinary word, not the shout.
- Laughter on this short: max 0.015, no peaks. Owner reports the laughter cards from the 30-minute scan were good (threshold 0.02 kept).
- Hosts: localhost and YouTube player hosts only.
- At the owner's request, the recognised words for the 64 s example short were shown once on the console (not saved; the temporary switch was removed afterwards). Finding: Whisper tiny does not write the stylised shouts as anything close to "alright"; each came out as a different unrelated word or nonsense. The single exact hit at 55.8 s was ordinary speech. Adding spellings will not fix this.

## Twitch trial scan (2026-12-06)
Past broadcast 2950537378, first 30 minutes, Twitch embedded player in the app window (parent localhost), signed out, 1x, window-audio capture, keywords off.
- Played without a stall or advert: analysed 1800.1 s, skipped 1.8 s (start-up only). Player states: playing at 3 s, stopped by the app at 1800 s.
- Timing: drift 0.02 to 0.47 s, max 0.6 s. The Twitch clock only updates about once a second (1693 updates, longest gap 1.2 s), so this figure is coarse.
- Load: laughter real-time factor 0.60, no backlog; app CPU 0.82 cores average, 0.92 peak of 8; heap about 40 MB.
- Loud peaks (score): 22:03 14.6, 29:34 12.2, 10:44 12.0, 8:25 11.6, 5:06 11.4, 29:01 11.2, 21:07 11.1, 3:42 10.8, 28:01 10.5, 1:14 9.6. Scores are about twice those of the YouTube video.
- Laughter scores are far higher than on the YouTube video: median 0.006, p90 0.126, max 0.523 (YouTube max was 0.077). 30 peaks clear the 0.02 threshold, so the threshold no longer selects; the deck takes the strongest ones. Unverified by the owner.
- Findings about the Twitch player: a start time of zero (or none) makes it resume where a previous viewing stopped, so the app always starts at 1 s; it has no end parameter, so the app pauses it at the end time; it reports buffering as playing, so the app counts a second as playing only while the clock moves.
- Hosts contacted by the Twitch player: player.twitch.tv, assets.twitch.tv, gql.twitch.tv, spade.twitch.tv, usher.ttvnw.net, static-cdn.jtvnw.net, k.twitchcdn.net, d2vi6trrdongqn.cloudfront.net, global.poe.live-video.net, player.stats.live-video.net, prod.ivs-device-config.live-video.net, reporting.cdndex.io, cloudflare.com, www.gstatic.com, plus advertising and audience-measurement hosts loaded by the player itself (aax-us-east.amazon-adsystem.com, s.amazon-adsystem.com, sb.scorecardresearch.com). The app itself requested only localhost and the player script.
- Swipe page: Twitch clips (deck ids written tw:NUMBER) play in the Twitch player; checked locally: first clip starts at its time, next clips start about 0.2 s after a swipe, clip stops within 1 s of its end.

## Side-by-side trial and the GTA 6 run (2026-12-09)
Owner raised the limit to five videos at once and asked for a trial on five links.
- k3esjgmbphQ (Day 1): player error 150, embedding not allowed. Cannot be scanned; no workaround attempted.
- The other four (Jynxzi, Day 2 to Day 5, 5.2 to 6.6 hours each) played together for 10 minutes: playback and timing fine (drift at most 0.69 s, one short buffering each), CPU 6.0 cores average of 8. Analysis did not keep up: laughter real-time factor 1.6 (2.1 mid-run), keywords 0.8 to 1.04. Five laughter windows per video were still unscored when the 300 s finishing wait ran out.
- Two at once keeps up: after 16 minutes, keywords 0.46, laughter 0.93, no backlog, CPU 3.1 cores average. Little headroom on laughter.
- Full run started 20:53 with LM_PARALLEL=2, order Day 2, Day 5, Day 4, Day 3; log in logs/gta6-run.log with half-hourly checkpoints.

## GTA 6 run: Day 5 complete (2026-12-10)
aOOi7njlTEc, 6 h 7 min, scanned alongside Day 2. Analysed 22017.4 s of 22017 s, skipped 2.8 s. Drift -0.17 s at the end, max 0.17 s. One interruption at 6 h 0 min (paused, then resumed by itself within a second). Keywords real-time factor 0.40, laughter 0.81, no backlog, 47,059 words heard (not kept). Hits: chat 89, fuck 194, ba right 27. Laughter: median 0.001, p99 0.023, max 0.141.
- Finding: the video has silent stretches (293 s in runs of 5 s or more, at about 1 h 36 min and 4 h 41 min) and a much quieter passage around 42 to 51 min. The plan's score put the "loudest" moments at the edges of the silences (scores of 55 to 69 dB). Re-picking now leaves out silence and the minute either side, and treats anything more than 12 dB under the video's usual level as being at that level. Done in scripts/repick.ts only; the analyzer package is unchanged while the run is on. Both numbers are untested starting values.
- On the other video (Day 2) the keyword recogniser stopped at window 1702 of the run (about 4 h 43 min) and never recovered; loudness and laughter continued.

## GTA 6 run complete (2026-12-10)
Four videos, two at a time, 20:39 to 08:47 (about 12 h for 23.8 h of video). All four played to the end.
| Video | Length | Analysed | Skipped | Drift at end (max) | Interruptions | Keyword hits (chat / fuck / ba right) |
| --- | --- | --- | --- | --- | --- | --- |
| Day 2 UgAvjzb6o2g | 23930 s | 23930.7 s | 3.1 s | -0.40 s (0.40) | paused and resumed itself at 21603 s | 67 / 160 / 21, none after 16680 s |
| Day 3 Q31GfI-kGB8 | 18723 s | 18722.6 s | 1.1 s | -0.15 s (0.15) | none | 85 / 128 / 7, none after 16680 s |
| Day 4 AHtPn8fmJ2Y | 21049 s | 21049.1 s | 1.1 s | -0.14 s (0.20) | none | 137 / 93 / 19 |
| Day 5 aOOi7njlTEc | 22017 s | 22017.4 s | 2.8 s | -0.17 s (0.17) | paused and resumed itself at 21603 s | 89 / 194 / 27 |
- Load with two at once: keywords real-time factor about 0.4, laughter about 0.8, CPU 2.3 to 2.9 cores of 8 (3.5 to 4 while a stalled recogniser was spinning).
- Fault: the keyword recogniser stopped answering on Day 2 and on Day 3, both in the first window slot and both with their last hit at 16680 s. Days 4 and 5 (second slot) ran past that point without trouble. Cause not found; the matching time suggests a bug, not the audio. Loudness and laughter were unaffected. A watchdog now restarts a listener that has work waiting and gives no answer for 2 minutes (checked only that a normal scan still runs; not checked against a real stall).
- Both videos that reached 6 h 0 min 3 s paused for a moment there and resumed without any action by the app.
- Silence found: Day 2 284 s, Day 3 774 s, Day 4 1422 s, Day 5 293 s.
- Laughter maxima: Day 2 0.116, Day 3 0.049, Day 4 0.178, Day 5 0.141 (p99 about 0.02 to 0.03 on all four).
- Results: logs/gta6/ holds each day's saved numbers (dayN-series.json), its 30-card deck, the combined 120-card GTA6 deck and its link.
