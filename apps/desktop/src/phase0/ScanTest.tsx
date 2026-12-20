import { useRef, useState } from 'react';
import {
  DEFAULT_LAUGHTER,
  eventPeaks,
  findKeywordHits,
  findMoments,
  LoudnessStream,
  SeriesBuilder,
  type KeywordHit,
} from '@loudest/analyzer';
import { packDeck } from '@loudest/shared';
import { startCapture } from './capture';
import { KEYWORDS } from './keywordSpecs';
import { Decimator3 } from './resample';
import { createTwitchPlayer, openInTwitchUrl, parseTwitchVideoId } from './twitch';
import { createPlayer, openInYouTubeUrl, parseVideoId, report, STATE_NAMES, type YTPlayer } from './youtube';

// Trial scan: one video from the start at 1x in the visible player. Window
// audio is captured in memory and feeds three listeners as it plays:
// loudness, keyword spotting (Whisper tiny) and a laughter score. The result
// is one deck of moments labelled loud, keyword or funny. Only derived numbers
// leave this page: no audio and no recognised words are kept.

const PROGRESS_EVERY_SEC = 300;
const STALL_SEC = 120;
const STILL_CLOCK_MS = 2500;
const CHUNK_EVERY_SEC = 1800;
const SPEECH_WINDOW_SEC = 12;
const SPEECH_HOP_SEC = 10;
const LAUGH_WINDOW_SEC = DEFAULT_LAUGHTER.windowSec;
const LAUGH_HOP_SEC = DEFAULT_LAUGHTER.hopSec;
const RATE = 16000;

/** Collects 16 kHz audio and hands out fixed windows that overlap by window minus hop. */
class Windower {
  private buf = new Float32Array(0);
  private start = 0;
  constructor(
    private readonly windowSec: number,
    private readonly hopSec: number,
    private readonly emit: (audio: Float32Array, startSec: number) => void,
  ) {}
  push(samples: Float32Array): void {
    const joined = new Float32Array(this.buf.length + samples.length);
    joined.set(this.buf);
    joined.set(samples, this.buf.length);
    this.buf = joined;
    while (this.buf.length >= this.windowSec * RATE) {
      this.emit(this.buf.slice(0, this.windowSec * RATE), this.start);
      this.buf = this.buf.slice(this.hopSec * RATE);
      this.start += this.hopSec;
    }
  }
  /** Sends what is left at the end, if it is long enough to be worth scoring. */
  flush(minSec: number): void {
    if (this.buf.length >= minSec * RATE) this.emit(this.buf, this.start);
    this.buf = new Float32Array(0);
  }
}

interface Listener {
  status: string;
  sent: number;
  done: number;
  ms: number;
  maxBacklog: number;
  notes: string[];
  worker: Worker;
  /** True while the worker is loading its model; windows are not sent then. */
  loading: boolean;
  /** When the worker last answered, or was last given work while idle. */
  lastAt: number;
  restarts: number;
  restart: () => void;
}

// A listener that has work waiting but gives no result for this long is restarted. On the
// overnight run of 2026-12-10 the speech recogniser stopped answering twice, about 4 h 38 min in.
const STALLED_LISTENER_MS = 120_000;

function startListener(make: () => Worker, onResult: (m: Record<string, unknown>) => void): Promise<Listener> {
  const l: Listener = {
    status: 'loading',
    sent: 0,
    done: 0,
    ms: 0,
    maxBacklog: 0,
    notes: [],
    worker: make(),
    loading: true,
    lastAt: performance.now(),
    restarts: 0,
    restart: () => undefined,
  };
  return new Promise((resolve) => {
    const giveUp = setTimeout(() => {
      l.status = 'failed: did not load within 3 minutes';
      resolve(l);
    }, 180_000);
    const settle = (status: string) => {
      l.status = status;
      clearTimeout(giveUp);
      resolve(l);
    };
    const attach = (worker: Worker, first: boolean) => {
      worker.onmessage = (e) => {
        if (worker !== l.worker) return; // a late answer from a worker that was replaced
        const m = e.data as Record<string, unknown>;
        l.lastAt = performance.now();
        if (m.type === 'ready') {
          l.loading = false;
          if (first) settle(`ready in ${Math.round(m.loadMs as number)} ms`);
        } else if (m.type === 'failed') {
          if (first) settle(`failed: ${m.text}`);
          else l.notes.push(`restart failed: ${m.text}`);
        } else if (m.type === 'note') l.notes.push(String(m.text));
        else {
          l.done++;
          l.ms += m.ms as number;
          l.maxBacklog = Math.max(l.maxBacklog, m.backlog as number);
          onResult(m);
        }
      };
      worker.onerror = (e) => (first ? settle(`failed: ${e.message}`) : l.notes.push(`error: ${e.message}`));
      worker.postMessage({ type: 'init' });
    };
    // Stops the stuck worker and starts a fresh one. The windows it was holding are given up.
    l.restart = () => {
      l.worker.terminate();
      l.restarts++;
      l.done = l.sent;
      l.loading = true;
      l.lastAt = performance.now();
      l.worker = make();
      attach(l.worker, false);
    };
    attach(l.worker, true);
  });
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function mergeHits(hits: KeywordHit[]): KeywordHit[] {
  const out: KeywordHit[] = [];
  for (const h of [...hits].sort((a, b) => a.time - b.time)) {
    const last = out[out.length - 1];
    if (last && last.phrase === h.phrase && h.time - last.time <= 2.5) last.confidence = Math.max(last.confidence, h.confidence);
    else out.push({ ...h });
  }
  return out;
}

export function ScanTest() {
  const query = new URLSearchParams(window.location.search);
  const [video, setVideo] = useState(query.get('video') ?? '');
  const [minutes, setMinutes] = useState(query.get('end') ? Number(query.get('end')) / 60 : 30);
  const [status, setStatus] = useState('idle');
  const [log, setLog] = useState<string[]>([]);
  const playerEl = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  async function start() {
    if (started.current) return;
    const twitchId = parseTwitchVideoId(video);
    const id = twitchId ?? parseVideoId(video);
    if (!id) return setStatus('Enter a YouTube video id or link, or a Twitch past-broadcast link.');
    const linkTo = twitchId ? openInTwitchUrl : openInYouTubeUrl;
    started.current = true;
    // 0 minutes means the whole video.
    const endSec = minutes > 0 ? Math.round(minutes * 60) : undefined;
    const say = (kind: string, data: Record<string, unknown>, show = true) => {
      report(kind, data);
      if (show) setLog((l) => [...l, `${kind} ${JSON.stringify(data)}`]);
    };

    // Times inside the listeners are seconds of analysed audio, the same clock as the loudness series.
    const keywordHits: KeywordHit[] = [];
    const laughScores: number[] = [];
    let wordCount = 0;
    const looseHits: KeywordHit[] = [];
    const topLabels: Record<string, { windows: number; scoreSum: number }> = {};

    setStatus('loading the keyword and laughter models');
    const [speech, laugh] = await Promise.all([
      // No keywords configured: skip the speech recogniser entirely.
      KEYWORDS.length === 0
        ? Promise.resolve<Listener>({ status: 'off: no keywords set', sent: 0, done: 0, ms: 0, maxBacklog: 0, notes: [], loading: false, lastAt: 0, restarts: 0, restart: () => undefined, worker: { terminate() {}, postMessage() {} } as unknown as Worker })
        : startListener(() => new Worker(new URL('./whisperWorker.ts', import.meta.url), { type: 'module' }), (m) => {
        const words = m.words as Array<{ text: string; start: number }>;
        wordCount += words.length;
        // Near-misses (one sound off) are counted as times only, to judge whether the variant list is too narrow.
        looseHits.push(...findKeywordHits(words, KEYWORDS, { maxDistance: 1 }));
        keywordHits.push(...findKeywordHits(words, KEYWORDS)); // words are dropped here
      }),
      startListener(() => new Worker(new URL('./laughWorker.ts', import.meta.url), { type: 'module' }), (m) => {
        laughScores[Math.round((m.startSec as number) / LAUGH_HOP_SEC)] = m.score as number;
        const top = m.top as { label: string; score: number };
        const tally = (topLabels[top.label] ??= { windows: 0, scoreSum: 0 });
        tally.windows++;
        tally.scoreSum += top.score;
      }),
    ]);
    say('scan-listeners', { keywords: speech.status, laughter: laugh.status });
    const speechOn = speech.status.startsWith('ready');
    const laughOn = laugh.status.startsWith('ready');
    const send = (l: Listener) => (audio: Float32Array, startSec: number) => {
      if (l.loading) return; // restarting: this stretch goes unheard by this listener
      if (l.sent === l.done) l.lastAt = performance.now();
      l.worker.postMessage({ type: 'window', id: l.sent++, audio, startSec }, [audio.buffer]);
    };
    const speechWindows = new Windower(SPEECH_WINDOW_SEC, SPEECH_HOP_SEC, send(speech));
    const laughWindows = new Windower(LAUGH_WINDOW_SEC, LAUGH_HOP_SEC, send(laugh));

    const stream = new LoudnessStream();
    const builder = new SeriesBuilder();
    const decimator = new Decimator3();
    let player: YTPlayer | undefined;
    let done = false;
    let playingBlocks = 0;
    let skippedBlocks = 0;
    let firstTime: number | undefined;
    // Pairs of [seconds analysed, player time], one every 10 s. Results are placed on the video
    // by these, so skipped seconds (buffering, adverts) cannot shift later timestamps.
    const anchors: Array<[number, number]> = [];
    let clockT = -1;
    let clockMovedAt = 0;
    let lastTime = 0;
    let lastProgressWall = performance.now();
    let maxDrift = 0;
    let drift = 0;
    const states: string[] = [];
    const t0 = performance.now();
    const ready = () => player !== undefined && typeof player.getCurrentTime === 'function';

    setStatus('requesting window audio');
    const capture = await startCapture((block) => {
      if (done) return;
      // Only seconds where the video itself is playing count; ads, buffering and pauses are left out.
      if (!ready() || player!.getPlayerState() !== 1) {
        skippedBlocks++;
        return;
      }
      const t = player!.getCurrentTime();
      // "Playing" with a clock that stands still is an advert or a stall: leave it out.
      const nowMs = performance.now();
      if (t !== clockT) {
        clockT = t;
        clockMovedAt = nowMs;
      } else if (nowMs - clockMovedAt > STILL_CLOCK_MS) {
        skippedBlocks++;
        return;
      }
      firstTime ??= t;
      if (playingBlocks % 100 === 0) anchors.push([playingBlocks / 10, +t.toFixed(2)]);
      stream.push(block, (_i, m, s) => builder.push(m, s));
      const speechAudio = decimator.process(block);
      if (speechOn) speechWindows.push(speechAudio);
      if (laughOn) laughWindows.push(speechAudio);
      playingBlocks++;
      drift = t - (firstTime + playingBlocks / 10);
      if (playingBlocks > 50) maxDrift = Math.max(maxDrift, Math.abs(drift));
      if (t > lastTime) {
        lastTime = t;
        lastProgressWall = performance.now();
      }
    });

    const heapMb = () => {
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      return mem ? +(mem.usedJSHeapSize / 1048576).toFixed(1) : undefined;
    };
    const load = (l: Listener, hopSec: number) => ({
      windowsDone: l.done,
      windowsSent: l.sent,
      maxBacklog: l.maxBacklog,
      restarts: l.restarts,
      // Seconds of computing per second of audio; above 1 means it cannot keep up.
      realTimeFactor: l.done ? +(l.ms / l.done / (hopSec * 1000)).toFixed(2) : null,
    });
    const laughStats = () => {
      const v = laughScores.filter((x) => x !== undefined).sort((a, b) => a - b);
      const at = (q: number) => (v.length ? +v[Math.floor(q * (v.length - 1))]!.toFixed(3) : null);
      return { median: at(0.5), p90: at(0.9), p99: at(0.99), max: at(1), peaks: eventPeaks(laughScores).length };
    };
    const snapshot = () => ({
      wallSec: Math.round((performance.now() - t0) / 1000),
      playerTimeSec: +lastTime.toFixed(1),
      state: ready() ? (STATE_NAMES[player!.getPlayerState()] ?? 'unknown') : 'not ready',
      analysedSec: playingBlocks / 10,
      skippedSec: skippedBlocks / 10,
      driftSec: +drift.toFixed(2),
      maxDriftSec: +maxDrift.toFixed(2),
      heapMb: heapMb(),
    });

    // Every 30 minutes the numbers measured so far go to the log in pieces, so a crash late in
    // a long video loses at most the last half hour. Derived numbers only, never audio.
    let chunkFrom = 0;
    let chunkAnchors = 0;
    const emitChunk = (last: boolean) => {
      const sofar = builder.finish();
      const to = sofar.momentary.length;
      const part = (a: Int16Array) => toBase64(new Uint8Array(a.slice(chunkFrom, to).buffer));
      say(
        'scan-chunk',
        {
          videoId: id,
          source: twitchId ? 'twitch' : 'youtube',
          last,
          from: chunkFrom,
          to,
          hopMs: sofar.hopMs,
          momentary: part(sofar.momentary),
          shortTerm: part(sofar.shortTerm),
          anchors: anchors.slice(chunkAnchors),
          laughHopSec: LAUGH_HOP_SEC,
          laughWindowSec: LAUGH_WINDOW_SEC,
          laugh: Array.from(laughScores, (v) => +(v ?? 0).toFixed(3)),
          keywordHits: mergeHits(keywordHits).map((h) => ({ ...h, time: +h.time.toFixed(1), confidence: +h.confidence.toFixed(2) })),
        },
        false,
      );
      chunkFrom = to;
      chunkAnchors = anchors.length;
    };
    /** Seconds of analysed audio to video time. */
    const videoTime = (sec: number) => {
      let k = 0;
      for (let i = 0; i < anchors.length && anchors[i]![0] <= sec; i++) k = i;
      const a = anchors[k];
      return a ? a[1] + (sec - a[0]) : sec;
    };

    const finish = async (note?: string) => {
      if (done) return;
      done = true;
      window.clearInterval(timer);
      capture.stop();
      setStatus('finishing: waiting for the listeners to catch up');
      if (speechOn) speechWindows.flush(2);
      if (laughOn) laughWindows.flush(5);
      const waitFrom = performance.now();
      while ((speech.done < speech.sent || laugh.done < laugh.sent) && performance.now() - waitFrom < 300_000) {
        await new Promise((r) => setTimeout(r, 500));
      }
      speech.worker.terminate();
      laugh.worker.terminate();

      emitChunk(true);
      const series = builder.finish();
      const offset = firstTime ?? 0;
      for (let i = 0; i < laughScores.length; i++) laughScores[i] ??= 0;
      const keywords = mergeHits(keywordHits);
      const funny = eventPeaks(laughScores);
      const moments = findMoments(series, {}, [...keywords, ...funny]);
      let title = '';
      let clock: string | undefined;
      let channel: string | undefined;
      let durationSec = 0;
      try {
        title = player?.getVideoData().title ?? '';
        clock = player?.getVideoData().clock;
        channel = (player?.getVideoData() as { author?: string }).author;
        durationSec = Math.round(player?.getDuration() ?? 0);
        player?.destroy();
      } catch {
        /* player never became ready */
      }
      const stamp = (hits: KeywordHit[]) => hits.map((h) => ({ t: +videoTime(h.time).toFixed(1), p: h.phrase, score: +h.confidence.toFixed(2) }));
      // Derived data only, so the deck can be re-picked with other settings without re-watching.
      if (series.momentary.length <= 40_000) say(
        'scan-series',
        {
          videoId: id,
          offsetSec: offset,
          hopMs: series.hopMs,
          momentary: toBase64(new Uint8Array(series.momentary.buffer)),
          shortTerm: toBase64(new Uint8Array(series.shortTerm.buffer)),
          laughHopSec: LAUGH_HOP_SEC,
          laughWindowSec: LAUGH_WINDOW_SEC,
          laugh: laughScores.map((v) => +v.toFixed(3)),
          keywordHits: keywords.map((h) => ({ ...h, time: +h.time.toFixed(1), confidence: +h.confidence.toFixed(2) })),
        },
        false,
      );
      say('scan-result', {
        videoId: id,
        source: twitchId ? "twitch" : "youtube",
        title,
        channel,
        durationSec,
        note,
        clock,
        ...snapshot(),
        states: states.slice(-8),
        listeners: { keywords: speech.status, laughter: laugh.status },
        keywordLoad: { ...load(speech, SPEECH_HOP_SEC), words: wordCount, notes: speech.notes.slice(0, 3) },
        laughterLoad: { ...load(laugh, LAUGH_HOP_SEC), notes: laugh.notes.slice(0, 3) },
        keywordHits: stamp(keywords),
        looseKeywordHits: stamp(mergeHits(looseHits)),
        laughter: { ...laughStats(), threshold: DEFAULT_LAUGHTER.threshold, peakTimes: stamp(funny) },
        // What the sound model thought each 10 s window mostly was (label names only).
        strongestSoundLabels: Object.entries(topLabels)
          .sort((a, b) => b[1].windows - a[1].windows)
          .slice(0, 6)
          .map(([label, t]) => label + ' x' + t.windows + ' (avg ' + (t.scoreSum / t.windows).toFixed(2) + ')'),
        loudOnly: findMoments(series).map((m) => `${Math.round(videoTime(m.start))}s ${m.score.toFixed(1)}`),
        moments: moments.map((m) => ({
          rank: m.rank,
          startSec: +videoTime(m.start).toFixed(1),
          endSec: +videoTime(m.end).toFixed(1),
          score: +m.score.toFixed(2),
          why: m.reasons.join(' + '),
          link: linkTo(id, videoTime(m.start)),
        })),
        deck: packDeck({
          v: 1,
          name: `${title.slice(0, 40)}: ${Math.round(playingBlocks / 600)} min scanned`,
          moments: moments.map((m) => ({ id: twitchId ? `tw:${id}` : id, start: videoTime(m.start), end: videoTime(m.end), title, why: m.reasons.join(' + ') })),
        }),
      });
      setStatus(note ?? 'done');
    };

    let lastReport = 0;
    let lastChunk = 0;
    const timer = window.setInterval(() => {
      const wall = (performance.now() - t0) / 1000;
      // One early report at 60 s, then every 5 minutes.
      if ((lastReport === 0 && wall >= 60) || wall - lastReport >= PROGRESS_EVERY_SEC) {
        lastReport = wall;
        say('scan-progress', {
          ...snapshot(),
          keywords: { hits: mergeHits(keywordHits).length, ...load(speech, SPEECH_HOP_SEC) },
          laughter: { ...laughStats(), ...load(laugh, LAUGH_HOP_SEC) },
        });
      }
      for (const [name, l] of [['keywords', speech], ['laughter', laugh]] as const) {
        if (!l.loading && l.sent > l.done && performance.now() - l.lastAt > STALLED_LISTENER_MS) {
          say('scan-note', { text: `${name} listener stopped answering at ${Math.round(lastTime)} s; restarting it`, waiting: l.sent - l.done });
          l.restart();
        }
      }
      if (wall - lastChunk >= CHUNK_EVERY_SEC) {
        lastChunk = wall;
        emitChunk(false);
      }
      // Blocked, stalled or paused by a prompt: stop and report. No retry loop.
      if ((performance.now() - lastProgressWall) / 1000 > STALL_SEC) void finish('stopped: no playback progress for 2 minutes');
    }, 1000);

    setStatus('scanning');
    const holder = document.createElement('div');
    playerEl.current!.replaceChildren(holder);
    try {
      await (twitchId ? createTwitchPlayer : createPlayer)(holder, id, undefined, endSec, {
        onReady: (e) => {
          player = e.target;
        },
        onStateChange: (e) => {
          player = e.target;
          states.push(`${Math.round((performance.now() - t0) / 1000)}s:${STATE_NAMES[e.data] ?? e.data}`);
          if (e.data === 0) void finish();
        },
        onError: (e) => void finish(`player error ${e.data}`),
      });
    } catch (err) {
      void finish(`failed: ${(err as Error).message}`);
    }
  }

  (window as unknown as { __phase0Start?: () => void }).__phase0Start = () => void start();

  return (
    <main style={{ fontFamily: 'Segoe UI, system-ui, sans-serif', padding: 24 }}>
      <h1>Trial scan</h1>
      <p>
        Video: <input value={video} onChange={(e) => setVideo(e.target.value)} size={40} /> Minutes from the start:{' '}
        <input type="number" value={minutes} min={1} onChange={(e) => setMinutes(Number(e.target.value))} />{' '}
        <button onClick={start}>Start scan</button>
      </p>
      <p>Status: {status}. Keep this window visible while it runs.</p>
      <div ref={playerEl} style={{ minHeight: 360 }} />
      <pre style={{ whiteSpace: 'pre-wrap' }}>{log.join('\n')}</pre>
    </main>
  );
}
