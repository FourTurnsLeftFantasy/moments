import { app, BrowserWindow, desktopCapturer, powerSaveBlocker, screen, session, shell } from 'electron';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

// The window always loads from http://localhost, never file://, so the
// embedded YouTube player receives a Referer header (BUILD_PLAN.md, stack).
// Dev: the Vite server. Built app: a static server for dist/ bound to loopback.
const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const PROD_PORT = 47615;
const SMOKE = process.env.LM_SMOKE === '1';

// Phase 0 harness selection: LM_PHASE0=capture|player, LM_LOOPBACK=loopback|loopbackWithMute.
const PHASE0 = process.env.LM_PHASE0;
// LM_AUTO=1 starts the generated-tone capture run without a click, then quits.
const AUTO = process.env.LM_AUTO === '1';
// 'frame' captures the app window's own audio instead of the system mix, so it does not
// depend on the Windows volume or mute state and cannot pick up other programs.
type CaptureMode = 'loopback' | 'loopbackWithMute' | 'frame';
const LOOPBACK: CaptureMode =
  process.env.LM_LOOPBACK === 'loopbackWithMute' || process.env.LM_LOOPBACK === 'frame'
    ? process.env.LM_LOOPBACK
    : 'loopback';
// LM_MUTE_WINDOW=1 silences the window's speaker output, to check capture still works.
const MUTE_WINDOW = process.env.LM_MUTE_WINDOW === '1';

// The queue plays unattended, so the app's own window may start playback
// without a click. This is a setting of this window only.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function serveDist(root: string, port: number): Promise<string> {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/');
    let file = path.normalize(path.join(root, urlPath));
    if (!file.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(root, 'index.html');
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream',
      });
      res.end(data);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(`http://localhost:${port}`));
  });
}

/** Grants system audio to the renderer's getDisplayMedia call (Phase 0 test 1). */
function grantSystemAudio(): void {
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer
      .getSources({ types: ['screen'] })
      .then((sources) => {
        // The callback requires a video source; the renderer stops that track at once.
        const audio = LOOPBACK === 'frame' ? (request.frame ?? undefined) : LOOPBACK;
        callback({ video: sources[0], audio });
      })
      .catch((err) => {
        console.error('[main] display media request failed', err);
        callback({});
      });
  });
}

/** Observes (does not alter) every host the window contacts, for the allowlist. */
function recordHosts(): void {
  const seen = new Set<string>();
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    try {
      const host = new URL(details.url).host;
      if (host && !seen.has(host)) {
        seen.add(host);
        console.log(`[hosts] ${host}`);
      }
    } catch {
      /* data: and blob: URLs have no host */
    }
    callback({});
  });
}

// LM_VIDEOS=link,link,... scans several videos side by side, each in its own window
// (owner decision, 2026-12-09: up to five at once). Each window captures only its own sound.
const VIDEOS = (process.env.LM_VIDEOS ?? '').split(',').map((v) => v.trim()).filter(Boolean);

// LM_PARALLEL caps how many play at once; the rest wait and take a window as one frees up.
// A 10-minute trial of four at once overloaded the laptop (laughter analysis ran at 1.6x
// real time), so the tested working value is 2.
const PARALLEL = Math.max(1, Math.min(5, Number(process.env.LM_PARALLEL) || 5));
const PAUSE_BETWEEN_MS = 180_000;
let nextVideo = 0;
let waitingToStart = 0;

let basePromise: Promise<string> | undefined;

async function createWindow(video = process.env.LM_VIDEO, slot = 0, slots = 1): Promise<void> {
  basePromise ??= DEV_URL ? Promise.resolve(DEV_URL) : serveDist(path.join(__dirname, '..', 'dist'), PROD_PORT);
  const base = await basePromise;
  const tag = slots > 1 ? '[v' + (slot + 1) + '] ' : '';
  let url = PHASE0 ? `${base}/?phase0=${PHASE0}&loopback=${LOOPBACK}` : base;
  // Optional for the capture harness: a video id and an end time in seconds.
  if (PHASE0 && video) url += `&video=${encodeURIComponent(video)}`;
  if (PHASE0 && process.env.LM_END) url += `&end=${Number(process.env.LM_END)}`;

  const win = new BrowserWindow({
    width: 1200,
    height: 900,
    title: 'Loudest Moments',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Timers and audio processing keep full speed if another window covers this one.
      backgroundThrottling: false,
    },
  });

  // Side-by-side scans are tiled so every player stays on screen, scaled to fit its tile.
  if (slots > 1) {
    const area = screen.getPrimaryDisplay().workArea;
    const cols = slots <= 2 ? slots : 3;
    const rows = Math.ceil(slots / cols);
    const w = Math.floor(area.width / cols);
    const h = Math.floor(area.height / rows);
    win.setBounds({ x: area.x + (slot % cols) * w, y: area.y + Math.floor(slot / cols) * h, width: w, height: h });
    win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(Math.min(1, w / 720)));
  }

  // A scan runs for as long as the video; keep the laptop and its display awake meanwhile.
  if (slot === 0 && (PHASE0 === 'scan' || PHASE0 === 'keywords')) {
    const blocker = powerSaveBlocker.start('prevent-display-sleep');
    console.log(`[main] sleep prevention on=${powerSaveBlocker.isStarted(blocker)}`);
  }

  // When this window's scan is over, the next waiting video takes its place after a pause.
  if (slots > 1) {
    win.on('closed', () => {
      if (nextVideo >= VIDEOS.length) return;
      if (process.env.LM_SMOKE === '1') return;
      const v = VIDEOS[nextVideo++]!;
      waitingToStart++;
      console.log('[queue] next video ' + v + ' starts in ' + PAUSE_BETWEEN_MS / 1000 + ' s');
      setTimeout(() => {
        waitingToStart--;
        void createWindow(v, slot, slots);
      }, PAUSE_BETWEEN_MS);
    });
  }

  // "Open in YouTube" links go to the default browser; the app opens no other windows.
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (target.startsWith('https://youtu.be/')) void shell.openExternal(target);
    return { action: 'deny' };
  });

  // Phase 0 harness pages report results as console lines; relay them to the terminal.
  win.webContents.on('console-message', (event) => {
    // While a test page is open, page warnings and errors are shown too (dev aid).
    if (PHASE0 && (event.level === 'error' || event.level === 'warning')) {
      console.log(`${tag}[console:${event.level}] ${event.message.slice(0, 400)} (${event.sourceId.slice(-60)}:${event.lineNumber})`);
    }
    if (!/^\[(phase0|swipe)\]/.test(event.message)) return;
    console.log(tag + event.message);
    // With several windows each one closes when its own scan ends; the app quits after the last.
    if (AUTO && /"kind":"(capture|scan-result|kw-result)"/.test(event.message)) setTimeout(() => (slots > 1 ? win.close() : app.quit()), 500);
  });
  if (AUTO) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(() => void win.webContents.executeJavaScript('window.__phase0Start?.()', true), 1500);
    });
  }

  win.webContents.on('did-finish-load', () => {
    console.log(
      `[main] window loaded url=${win.webContents.getURL()} title="${win.webContents.getTitle()}" visible=${win.isVisible()}`,
    );
    // LM_SMOKE=1 is a scaffold check: load, report, quit.
    if (SMOKE) setTimeout(() => app.quit(), Number(process.env.LM_SMOKE_MS ?? 1500));
  });
  win.webContents.on('did-fail-load', (_e, code, desc, failedUrl) => {
    console.error(`[main] load failed ${code} ${desc} ${failedUrl}`);
    if (SMOKE) app.exit(1);
  });

  if (MUTE_WINDOW) win.webContents.setAudioMuted(true);
  // Dev checks only: open another locally served page (LM_PATH) and run a snippet in it (LM_EVAL).
  if (DEV_URL && process.env.LM_PATH) url = base + process.env.LM_PATH;
  const snippet = process.env.LM_EVAL;
  // LM_SIZE=WIDTHxHEIGHT previews a page at a phone or tablet size.
  const size = /^(\d+)x(\d+)$/.exec(process.env.LM_SIZE ?? '');
  if (DEV_URL && size) {
    const [w, h] = [Number(size[1]), Number(size[2])];
    const scale = Math.min(1, 700 / h, 1200 / w);
    win.setContentSize(Math.round(w * scale), Math.round(h * scale));
    win.webContents.once('did-finish-load', () =>
      win.webContents.enableDeviceEmulation({
        screenPosition: 'desktop',
        screenSize: { width: w, height: h },
        viewPosition: { x: 0, y: 0 },
        deviceScaleFactor: 0,
        viewSize: { width: w, height: h },
        scale,
      }),
    );
  }
  if (DEV_URL && snippet) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        win.webContents
          .executeJavaScript(snippet, true)
          .then(async (r) => {
            console.log('[eval] ' + JSON.stringify(r));
            // LM_SHOT saves a picture of the page layout for a design check. The snippet
            // must hide the player first; video frames are never saved.
            if (process.env.LM_SHOT) fs.writeFileSync(process.env.LM_SHOT, (await win.webContents.capturePage()).toPNG());
          })
          .catch((e) => console.log('[eval] failed ' + e));
      }, Number(process.env.LM_EVAL_MS ?? 8000));
    });
  }
  // Test 3 records CPU use: total processor time of every app process, as cores in use.
  if (slot === 0 && (PHASE0 === 'keywords' || PHASE0 === 'scan')) {
    const cpuSeconds = () => app.getAppMetrics().reduce((s, p) => s + (p.cpu.cumulativeCPUUsage ?? 0), 0);
    let last = cpuSeconds();
    let lastAt = Date.now();
    let peak = 0;
    const first = { cpu: last, at: lastAt };
    setInterval(() => {
      const now = cpuSeconds();
      const at = Date.now();
      const cores = (now - last) / ((at - lastAt) / 1000);
      peak = Math.max(peak, cores);
      last = now;
      lastAt = at;
      const avg = (now - first.cpu) / ((at - first.at) / 1000);
      console.log('[cpu] last minute ' + cores.toFixed(2) + ' cores, average ' + avg.toFixed(2) + ', peak ' + peak.toFixed(2) + ', machine has ' + os.cpus().length);
    }, 60_000);
  }
  await win.loadURL(url);
}

async function startApp(): Promise<void> {
  grantSystemAudio();
  recordHosts();
  if (PHASE0 === 'scan' && VIDEOS.length > 1) {
    const slots = Math.min(PARALLEL, VIDEOS.length);
    nextVideo = slots;
    await Promise.all(VIDEOS.slice(0, slots).map((v, i) => createWindow(v, i, slots)));
  } else {
    await createWindow();
  }
}

app.whenReady().then(startApp).catch((err) => {
  console.error('[main] failed to start', err);
  app.exit(1);
});

app.on('window-all-closed', () => {
  if (waitingToStart === 0) app.quit();
});
