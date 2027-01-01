import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { ROOT } from './helpers';

// Opens the swipe page in the Chrome (or Edge) already on the machine and uses it
// with real clicks, so the tests need no extra package. The browser can reach only
// this test's own server, so no video player loads.

const win = [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env['LOCALAPPDATA']].filter(Boolean) as string[];
const CANDIDATES = [
  process.env.CHROME_BIN,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/opt/pw-browsers/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ...win.map((d) => path.join(d, 'Google/Chrome/Application/chrome.exe')),
  ...win.map((d) => path.join(d, 'Microsoft/Edge/Application/msedge.exe')),
];

/** Path of an installed browser, or undefined. */
export const CHROME = CANDIDATES.find((p): p is string => !!p && fs.existsSync(p));

export interface Box { left: number; top: number; right: number; bottom: number }

export interface Page {
  goto(hash: string, storage?: Record<string, string>): Promise<void>;
  reload(): Promise<void>;
  size(width: number, height: number): Promise<void>;
  /** Runs an expression in the page, to read what it shows. */
  read<T>(expression: string): Promise<T>;
  /** A real mouse click in the middle of the element. Fails if something else is on top. */
  click(element: string): Promise<void>;
  /** A real drag across the strip under the video. */
  swipe(direction: 'left' | 'right'): Promise<void>;
  close(): Promise<void>;
}

/** Expression for a visible button, found by the words on it. */
export const button = (text: string) =>
  `[...document.querySelectorAll('button')].find((b) => b.offsetParent && getComputedStyle(b).visibility === 'visible' && b.textContent.trim() === ${JSON.stringify(text)})`;

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function openBrowser(): Promise<Page> {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(path.join(ROOT, 'index.html')));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'moments-test-'));
  const chrome = spawn(CHROME!, [
    '--headless=new', '--no-sandbox', '--no-first-run', '--disable-gpu', '--disable-dev-shm-usage', '--no-proxy-server',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    `--user-data-dir=${profile}`, '--remote-debugging-pipe', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const exited = new Promise<void>((r) => chrome.once('exit', () => r()));

  // Chrome's own remote control: JSON messages separated by a zero byte.
  const toChrome = chrome.stdio[3] as Writable;
  const fromChrome = chrome.stdio[4] as Readable;
  const waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  let nextId = 0;
  let buffer = '';
  let sessionId: string | undefined;
  fromChrome.setEncoding('utf8').on('data', (chunk: string) => {
    const parts = (buffer + chunk).split('\0');
    buffer = parts.pop()!;
    for (const part of parts) {
      const msg = JSON.parse(part);
      const w = waiting.get(msg.id);
      if (!w) continue;
      waiting.delete(msg.id);
      if (msg.error) w.reject(new Error(msg.error.message));
      else w.resolve(msg.result);
    }
  });
  const send = (method: string, params: object = {}): Promise<any> =>
    new Promise((resolve, reject) => {
      waiting.set(++nextId, { resolve, reject });
      toChrome.write(JSON.stringify({ id: nextId, method, params, sessionId }) + '\0');
    });

  const { targetInfos } = await send('Target.getTargets');
  const target = targetInfos.find((t: { type: string }) => t.type === 'page');
  sessionId = (await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })).sessionId;

  const read = async <T>(expression: string): Promise<T> => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`${expression}: ${r.exceptionDetails.exception?.description}`);
    return r.result.value as T;
  };
  const go = async (url: string) => {
    await send('Page.navigate', { url: 'about:blank' });
    await send('Page.navigate', { url });
    for (let i = 0; i < 100; i++) {
      if (await read<boolean>(`location.href !== 'about:blank' && document.readyState !== 'loading' && !!document.querySelector('.view.on')`).catch(() => false)) return;
      await wait(50);
    }
    throw new Error('The page did not open');
  };
  const mouse = (type: string, x: number, y: number) =>
    send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  let url = base;

  return {
    async goto(hash, storage = {}) {
      url = base + hash;
      await go(base);
      await read(`localStorage.clear(); Object.entries(${JSON.stringify(storage)}).forEach(([k, v]) => localStorage.setItem(k, v))`);
      await go(url);
    },
    reload: () => go(url),
    async size(width, height) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await wait(100);
    },
    read,
    async click(element) {
      const at = await read<{ x: number; y: number } | null>(`(() => {
        const e = ${element}; if (!e) return null;
        const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        return e.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
      })()`);
      if (!at) throw new Error(`Nothing to click: ${element}`);
      await mouse('mousePressed', at.x, at.y);
      await mouse('mouseReleased', at.x, at.y);
    },
    async swipe(direction) {
      const r = await read<Box>(`document.getElementById('grip').getBoundingClientRect().toJSON()`);
      const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2, step = direction === 'right' ? 40 : -40;
      await mouse('mousePressed', x, y);
      for (let i = 1; i <= 4; i++) await mouse('mouseMoved', x + i * step, y);
      await mouse('mouseReleased', x + 4 * step, y);
    },
    async close() {
      await send('Browser.close').catch(() => {});
      await exited;
      server.closeAllConnections();
      server.close();
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}
