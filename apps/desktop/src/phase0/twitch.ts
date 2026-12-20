// Minimal loader and adapter for the Twitch embedded player (owner decision,
// 2026-12-06: Twitch past broadcasts are a second source next to YouTube).
// The adapter presents the same small surface as the YouTube player so the
// scan code is shared. Same rules: one video, 1x, visible, signed out, no seeking.
import type { YTPlayer, YTPlayerOptions } from './youtube';

interface TwitchPlayer {
  addEventListener(event: string, cb: () => void): void;
  getCurrentTime(): number;
  getDuration(): number;
  pause(): void;
  setVolume(v: number): void;
  setMuted(m: boolean): void;
}
interface TwitchNamespace {
  Player: (new (el: HTMLElement | string, opts: Record<string, unknown>) => TwitchPlayer) & Record<string, string>;
}
declare global {
  interface Window {
    Twitch?: TwitchNamespace;
  }
}

// The Twitch clock can update in coarse steps; only a longer standstill counts as not playing.
const STILL_MS = Number(new URLSearchParams(window.location.search).get("still") ?? 3000);

let loading: Promise<TwitchNamespace> | undefined;

function loadTwitchApi(): Promise<TwitchNamespace> {
  loading ??= new Promise((resolve, reject) => {
    if (window.Twitch?.Player) return resolve(window.Twitch);
    const s = document.createElement('script');
    s.src = 'https://player.twitch.tv/js/embed/v1.js';
    s.onload = () => (window.Twitch?.Player ? resolve(window.Twitch) : reject(new Error('Twitch player API did not load.')));
    s.onerror = () => reject(new Error('Could not load the Twitch player API.'));
    document.head.appendChild(s);
  });
  return loading;
}

const hms = (sec: number) => {
  const t = Math.max(0, Math.floor(sec));
  return `${Math.floor(t / 3600)}h${Math.floor((t % 3600) / 60)}m${t % 60}s`;
};

/**
 * Plays one past broadcast at 1x. The start is a player parameter. Twitch has
 * no end parameter, so the adapter pauses at `endSec` and reports "ended".
 * State 1 (playing) is reported only while the video clock is moving, so
 * buffering and any pre-roll advert are left out of the analysis.
 */
export async function createTwitchPlayer(
  el: HTMLElement,
  videoId: string,
  startSec: number | undefined,
  endSec: number | undefined,
  events: YTPlayerOptions['events'],
): Promise<YTPlayer> {
  const Twitch = await loadTwitchApi();
  el.id ||= 'twitch-player';
  const options: Record<string, unknown> = {
    width: 640,
    height: 360,
    video: videoId,
    parent: [window.location.hostname],
    autoplay: true,
    muted: false,
  };
  // Always given, and never zero: without a start time (or with 0) Twitch resumes where an
  // earlier viewing stopped. One second in is the earliest start it honours.
  options.time = hms(Math.max(1, startSec ?? 0));
  const tw = new Twitch.Player(el, options);
  const P = Twitch.Player;

  let state = -1;
  let lastT = -1;
  let lastMove = 0;
  let over = false;
  let steps = 0;
  let maxStepMs = 0;
  const time = () => {
    try {
      return tw.getCurrentTime() || 0;
    } catch {
      return 0;
    }
  };
  const player: YTPlayer = {
    getCurrentTime: time,
    getDuration: () => tw.getDuration() || 0,
    getPlayerState: () => {
      if (state !== 1) return state;
      const t = time();
      const now = performance.now();
      if (t !== lastT) {
        if (lastT >= 0) {
          steps++;
          maxStepMs = Math.max(maxStepMs, now - lastMove);
        }
        lastT = t;
        lastMove = now;
      }
      return now - lastMove < STILL_MS ? 1 : 3;
    },
    getVideoData: () => ({ title: `Twitch video ${videoId}`, video_id: videoId, clock: `${steps} clock updates, longest gap ${Math.round(maxStepMs)} ms` }),
    playVideo: () => undefined,
    destroy: () => {
      over = true;
      window.clearInterval(watch);
      el.replaceChildren();
    },
  };
  const set = (s: number) => {
    if (over || state === s) return;
    state = s;
    events?.onStateChange?.({ data: s, target: player });
  };
  tw.addEventListener(P.READY!, () => {
    tw.setMuted(false);
    tw.setVolume(1);
    events?.onReady?.({ target: player });
  });
  tw.addEventListener(P.PLAYING!, () => set(1));
  tw.addEventListener(P.PAUSE!, () => set(2));
  tw.addEventListener(P.ENDED!, () => set(0));
  if (P.PLAYBACK_BLOCKED) tw.addEventListener(P.PLAYBACK_BLOCKED, () => events?.onError?.({ data: -2, target: player }));
  const watch = window.setInterval(() => {
    if (endSec !== undefined && state === 1 && time() >= endSec) {
      tw.pause();
      set(0);
    }
  }, 200);
  return player;
}

export function openInTwitchUrl(videoId: string, seconds = 0): string {
  return `https://www.twitch.tv/videos/${videoId}?t=${hms(seconds)}`;
}

/** Accepts a Twitch past-broadcast link. Parsing only; nothing is requested. */
export function parseTwitchVideoId(input: string): string | undefined {
  return input.trim().match(/twitch\.tv\/videos\/(\d{6,12})/)?.[1];
}
