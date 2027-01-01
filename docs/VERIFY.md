# How to check Moments

Two parts: the **swipe page** (`index.html`, a web page) and the **desktop app** (`apps/desktop`, Windows, Electron). Run everything from the repo root. Keep photos outside the repo, here `/tmp/proof`.

**Can't be checked on the cloud machine (Linux, no YouTube or Twitch):** real playback, sound capture, scans, the Windows installer, a real iPad. Mark those `unchecked` and say why. They need Ashton's laptop or iPad.

## Start

1. `npm ci`
2. Swipe page: `node scripts/serve-swipe.mjs & echo $! > /tmp/swipe.pid`. Ready when it prints `[swipe] http://localhost:5180/`. For a second copy, put `SWIPE_PORT=5181` in front of this and of the photo command.
3. Desktop app: `npm run build`. Ready when it ends with `Done`. The built app uses port 47615, so run only one at a time.

Every browser run starts with empty data. For a deck to swipe, `npm run deck` prints a sample link with 10 clips. Use the part from `#` on, after `http://localhost:5180/`.

On Ashton's Windows laptop, `npm run dev` opens both parts at once.

## Is it healthy?

`npm test` ends with no failures (70 tests in 11 files on 2027-01-01). One file compares loudness with ffmpeg, and is skipped if ffmpeg is missing. `why-taps.test.ts` uses the swipe page in Chrome or Edge, and is skipped if neither is installed (never on GitHub). `CHROME_BIN` points it at another copy.

## Use it

Swipe page:

- **No deck:** says "No deck yet" and offers "Choose deck file".
- **Keep or archive:** press "Keep →" or "← Archive", the arrow keys, or drag the panel under the video. The count at the top goes up, and "Keeps" counts only the kept ones.
- **Say why:** after a choice, "Why? (optional)" shows 5 words under the buttons. Keep: Funny, Hype, Crazy play, Chill, Good talk. Archive: Boring, Too loud, Cut off, No context, Seen it. A tapped word turns blue. Tapping it again clears it. The video stays the same size, and the title, time and "Swipe here" strip stay in full view.
- **Undo:** the last clip comes back and the count drops.
- **Reload:** choices are still there.
- **Finish:** after the last clip the page lists Keeps and Archive, with "Share my keeps" and "Save feedback". Save feedback downloads `moments-feedback-<deck>-<date>.json`, one entry per clip.

Desktop app: today it only shows the heading "Moments" and "Scaffold (M0)". The scanning screens are test pages that need real video.

## Photograph it

- Swipe page: `node scripts/check-photos.cjs swipe /tmp/proof`. Does everything above except dragging, no-chip and chip clearing, and saves 7 photos and a video.
- Desktop app: `xvfb-run -a node scripts/check-photos.cjs desktop /tmp/proof`

Each line says `ok` or `WRONG`. Any `WRONG` is a failure. Look at the photos too. For a new feature, copy the script outside the repo and change the steps.

## Stop

`kill $(cat /tmp/swipe.pid)`. The desktop app closes itself. Photos stay.

## Traps

- A black video or "This clip can't play here" is normal on the cloud machine, because YouTube is blocked there. Everything else still works.
- `npm run dev` stops on the cloud machine, because Electron won't run as root without `--no-sandbox`. Use the commands above.
- Opening a deck link in a tab that already has the page open changes nothing until you reload.
- `ELECTRON_RUN_AS_NODE=1` (set in VS Code terminals) stops the window from opening. Clear it first.
- Two tests guard the rules: a new web address in the code fails `allowlist.test.ts`, and a Node or Electron import in `packages/analyzer` fails `purity.test.ts`.
