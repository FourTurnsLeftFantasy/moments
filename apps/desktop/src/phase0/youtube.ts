// Minimal loader and types for the YouTube IFrame Player API. The only network
// requests the app makes are the player loading itself.

export interface YTPlayer {
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getVideoData(): { title?: string; video_id?: string; clock?: string };
  playVideo(): void;
  destroy(): void;
}

export interface YTPlayerOptions {
  videoId: string;
  width?: number | string;
  height?: number | string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: (e: { target: YTPlayer }) => void;
    onStateChange?: (e: { data: number; target: YTPlayer }) => void;
    onError?: (e: { data: number; target: YTPlayer }) => void;
  };
}

interface YTNamespace {
  Player: new (el: string | HTMLElement, opts: YTPlayerOptions) => YTPlayer;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const STATE_NAMES: Record<number, string> = {
  [-1]: 'unstarted',
  0: 'ended',
  1: 'playing',
  2: 'paused',
  3: 'buffering',
  5: 'cued',
};

/** 101 and 150 mean the owner disabled embedding; 153 is the missing-Referer error. */
export const EMBED_BLOCKED = new Set([101, 150]);

let loading: Promise<YTNamespace> | undefined;

export function loadYouTubeApi(): Promise<YTNamespace> {
  loading ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => reject(new Error('Could not load the YouTube player API.'));
    document.head.appendChild(s);
  });
  return loading;
}

/** Plays one video from start to end at 1x. No seeking: start and end are player parameters. */
export async function createPlayer(
  el: HTMLElement,
  videoId: string,
  startSec: number | undefined,
  endSec: number | undefined,
  events: YTPlayerOptions['events'],
): Promise<YTPlayer> {
  const YT = await loadYouTubeApi();
  const playerVars: Record<string, string | number> = {
    enablejsapi: 1,
    origin: window.location.origin,
    autoplay: 1,
    rel: 0,
  };
  if (startSec !== undefined) playerVars.start = startSec;
  if (endSec !== undefined) playerVars.end = endSec;
  return new YT.Player(el, { videoId, width: 640, height: 360, playerVars, events });
}

export function openInYouTubeUrl(videoId: string, seconds = 0): string {
  return `https://youtu.be/${videoId}?t=${Math.max(0, Math.floor(seconds))}`;
}

/** Accepts a bare id or a common YouTube link. Parsing only; nothing is requested. */
export function parseVideoId(input: string): string | undefined {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/);
  return m?.[1];
}

export function report(kind: string, data: unknown): void {
  // The main process relays lines with this prefix to the terminal.
  console.log(`[phase0] ${JSON.stringify({ kind, ...((data as object) ?? {}) })}`);
}
