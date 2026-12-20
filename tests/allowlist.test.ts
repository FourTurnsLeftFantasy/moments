import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, sourceFiles } from './helpers';

// Rule 5: the app makes no network calls except the embedded YouTube player and,
// since the owner's decision of 2026-12-06, the embedded Twitch player.
// This is the static half of the allowlist test: any URL host written in app
// source must be on this list. Phase 0 test 2 records the hosts the player
// itself loads; a runtime check is added then.
const ALLOWED_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  'www.youtube.com',
  'www.youtube-nocookie.com',
  'youtu.be', // only ever written into "Open in YouTube" links, never requested
  'player.twitch.tv', // the Twitch embedded player script
  'www.twitch.tv', // only ever written into "open on Twitch" links, never requested
]);

const BANNED = [/yt-dlp/i, /youtube-dl/i, /ytdl/i, /\bffmpeg\b/i];

const files = [
  ...sourceFiles(['apps/desktop/electron', 'apps/desktop/src', 'packages']),
  path.join(ROOT, 'index.html'),
];

describe('network allowlist (static)', () => {
  it('finds app source to check', () => {
    expect(files.length).toBeGreaterThan(3);
  });

  it('app source names no host outside the allowlist', () => {
    const offenders: string[] = [];
    for (const file of files) {
      if (file.endsWith('.test.ts')) continue;
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(/\b(?:https?|wss?):\/\/([a-z0-9.-]+)/gi)) {
        const host = m[1]!.toLowerCase().replace(/\.+$/, ''); // drop sentence punctuation
        if (!ALLOWED_HOSTS.has(host)) offenders.push(`${path.relative(ROOT, file)}: ${host}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('app source never references a media downloader or ffmpeg', () => {
    const offenders: string[] = [];
    for (const file of files) {
      if (file.endsWith('.test.ts')) continue;
      const text = fs.readFileSync(file, 'utf8');
      for (const re of BANNED) if (re.test(text)) offenders.push(`${path.relative(ROOT, file)}: ${re}`);
    }
    expect(offenders).toEqual([]);
  });
});
