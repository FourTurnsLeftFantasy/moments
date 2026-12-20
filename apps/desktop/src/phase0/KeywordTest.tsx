import { useRef, useState } from 'react';
import { createModel } from 'vosk-browser';
import {
  findKeywordHits,
  findMoments,
  LoudnessStream,
  SeriesBuilder,
  type HeardWord,
  type KeywordHit,
  type KeywordSpec,
} from '@loudest/analyzer';
import { startCapture } from './capture';
import { Decimator3 } from './resample';
import { createPlayer, openInYouTubeUrl, parseVideoId, report, STATE_NAMES, type YTPlayer } from './youtube';

// Phase 0 test 3: Vosk small English against Whisper tiny on the same live
// audio, at real speed, with loudness running too. Recognised words are
// matched in memory and dropped; only keyword hits (phrase, time, confidence)
// and counts are reported. No transcript is logged or stored.

const SPECS: KeywordSpec[] = [
  { label: 'alright', variants: ['alright', 'all right', 'ball right', 'ballrigh', 'bull ride'] },
];
const WINDOW_SEC = 12;
const HOP_SEC = 10;
const PROGRESS_EVERY_SEC = 300;
const STALL_SEC = 120;

interface EngineStats {
  status: string;
  words: number;
  exact: KeywordHit[];
  fuzzy: KeywordHit[];
  lagSum: number;
  lagMax: number;
  results: number;
}
const newStats = (): EngineStats => ({ status: 'loading', words: 0, exact: [], fuzzy: [], lagSum: 0, lagMax: 0, results: 0 });

function mergeHits(hits: KeywordHit[]): KeywordHit[] {
  const out: KeywordHit[] = [];
  for (const h of [...hits].sort((a, b) => a.time - b.time)) {
    const last = out[out.length - 1];
    if (last && last.phrase === h.phrase && h.time - last.time <= 2.5) last.confidence = Math.max(last.confidence, h.confidence);
    else out.push({ ...h });
  }
  return out;
}

export function KeywordTest() {
  const query = new URLSearchParams(window.location.search);
  const [video, setVideo] = useState(query.get('video') ?? '');
  const [minutes, setMinutes] = useState(query.get('end') ? Number(query.get('end')) / 60 : 30);
  const [status, setStatus] = useState('idle');
  const [log, setLog] = useState<string[]>([]);
  const playerEl = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  async function start() {
    if (started.current) return;
    const id = parseVideoId(video);
    if (!id) return setStatus('Enter a YouTube video id or link.');
    started.current = true;
    const endSec = Math.round(minutes * 60);
    const say = (kind: string, data: Record<string, unknown>) => {
      report(kind, data);
      setLog((l) => [...l, `${kind} ${JSON.stringify(data)}`]);
    };

    const vosk = newStats();
    const whisper = newStats();
    let firstTime: number | undefined;
    let fedSec = 0; // seconds of video audio handed to the recognisers
    const videoTime = (audioSec: number) => (firstTime ?? 0) + audioSec;
    const take = (stats: EngineStats, words: HeardWord[], heardUpToSec: number) => {
      stats.words += words.length;
      stats.exact.push(...findKeywordHits(words, SPECS));
      stats.fuzzy.push(...findKeywordHits(words, SPECS, { maxDistance: 1 }));
      const lag = Math.max(0, fedSec - heardUpToSec);
      stats.lagSum += lag;
      stats.lagMax = Math.max(stats.lagMax, lag);
      stats.results++;
    };

    // ---- Vosk --------------------------------------------------------------
    setStatus('loading Vosk model');
    let recognizer: { acceptWaveformFloat(b: Float32Array, rate: number): void; retrieveFinalResult(): void } | undefined;
    try {
      const t0 = performance.now();
      const model = await createModel('/models/vosk/vosk-model-small-en-us-0.15.tar.gz');
      const rec = new model.KaldiRecognizer(16000);
      rec.setWords(true);
      rec.on('result', (message) => {
        type VoskWord = { conf: number; start: number; end: number; word: string };
        const payload = (message as { result?: { result?: VoskWord[] } }).result;
        const words: VoskWord[] = payload?.result ?? [];
        if (!words.length) return;
        take(
          vosk,
          words.map((w) => ({ text: w.word, start: videoTime(w.start), conf: w.conf })),
          words[words.length - 1]!.end,
        );
      });
      recognizer = rec;
      vosk.status = `ready in ${Math.round(performance.now() - t0)} ms`;
    } catch (err) {
      vosk.status = `failed: ${String(err).slice(0, 200)}`;
    }

    // ---- Whisper -----------------------------------------------------------
    setStatus('loading Whisper model');
    const worker = new Worker(new URL('./whisperWorker.ts', import.meta.url), { type: 'module' });
    let whisperReady = false;
    let whisperMs = 0;
    let whisperWindows = 0;
    let whisperSent = 0;
    let whisperBacklogMax = 0;
    let whisperMode = 'word';
    const notes: string[] = [];
    await new Promise<void>((resolve) => {
      const giveUp = setTimeout(() => {
        whisper.status = 'failed: did not load within 3 minutes';
        resolve();
      }, 180_000);
      worker.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'ready') {
          whisperReady = true;
          whisper.status = `ready in ${Math.round(m.loadMs)} ms`;
          clearTimeout(giveUp);
          resolve();
        } else if (m.type === 'failed') {
          whisper.status = `failed: ${m.text}`;
          clearTimeout(giveUp);
          resolve();
        } else if (m.type === 'note') {
          notes.push(m.text);
        } else if (m.type === 'words') {
          whisperWindows++;
          whisperMs += m.ms;
          whisperMode = m.mode;
          whisperBacklogMax = Math.max(whisperBacklogMax, m.backlog);
          take(
            whisper,
            (m.words as Array<{ text: string; start: number }>).map((w) => ({ text: w.text, start: videoTime(w.start) })),
            m.endSec,
          );
        }
      };
      worker.onerror = (e) => {
        whisper.status = `failed: ${e.message}`;
        clearTimeout(giveUp);
        resolve();
      };
      worker.postMessage({ type: 'init' });
    });
    say('kw-engines', { vosk: vosk.status, whisper: whisper.status });

    // ---- capture, loudness, recognisers ------------------------------------
    const loudness = new LoudnessStream();
    const builder = new SeriesBuilder();
    const decimator = new Decimator3();
    let windowBuf = new Float32Array(0);
    let windowStart = 0;
    let player: YTPlayer | undefined;
    let done = false;
    let playingBlocks = 0;
    let skippedBlocks = 0;
    let lastTime = 0;
    let lastProgressWall = performance.now();
    let drift = 0;
    let maxDrift = 0;
    const states: string[] = [];
    const t0 = performance.now();
    const ready = () => player !== undefined && typeof player.getCurrentTime === 'function';

    setStatus('requesting window audio');
    const capture = await startCapture((block) => {
      if (done) return;
      if (!ready() || player!.getPlayerState() !== 1) {
        skippedBlocks++;
        return;
      }
      const t = player!.getCurrentTime();
      firstTime ??= t;
      loudness.push(block, (_i, m, s) => builder.push(m, s));
      const speech = decimator.process(block);
      recognizer?.acceptWaveformFloat(speech, 16000);
      if (whisperReady) {
        const joined = new Float32Array(windowBuf.length + speech.length);
        joined.set(windowBuf);
        joined.set(speech, windowBuf.length);
        windowBuf = joined;
        if (windowBuf.length >= WINDOW_SEC * 16000) {
          const audio = windowBuf.slice(0, WINDOW_SEC * 16000);
          worker.postMessage({ type: 'window', id: whisperSent++, audio, startSec: windowStart }, [audio.buffer]);
          windowBuf = windowBuf.slice(HOP_SEC * 16000);
          windowStart += HOP_SEC;
        }
      }
      playingBlocks++;
      fedSec = playingBlocks / 10;
      drift = t - (firstTime + fedSec);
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
    const engine = (s: EngineStats) => ({
      words: s.words,
      hitsExact: mergeHits(s.exact).length,
      hitsFuzzy: mergeHits(s.fuzzy).length,
      avgLagSec: s.results ? +(s.lagSum / s.results).toFixed(1) : null,
      maxLagSec: +s.lagMax.toFixed(1),
    });
    const whisperLoad = () => ({
      windowsDone: whisperWindows,
      windowsSent: whisperSent,
      maxBacklog: whisperBacklogMax,
      // Seconds of computing per second of audio; above 1 means it cannot keep up.
      realTimeFactor: whisperWindows ? +(whisperMs / whisperWindows / (HOP_SEC * 1000)).toFixed(2) : null,
      timings: whisperMode,
    });
    const snapshot = () => ({
      wallSec: Math.round((performance.now() - t0) / 1000),
      playerTimeSec: +lastTime.toFixed(1),
      state: ready() ? (STATE_NAMES[player!.getPlayerState()] ?? 'unknown') : 'not ready',
      analysedSec: fedSec,
      skippedSec: skippedBlocks / 10,
      driftSec: +drift.toFixed(2),
      maxDriftSec: +maxDrift.toFixed(2),
      heapMb: heapMb(),
    });

    const finish = async (note?: string) => {
      if (done) return;
      done = true;
      window.clearInterval(timer);
      capture.stop();
      setStatus('finishing: waiting for the recognisers to catch up');
      recognizer?.retrieveFinalResult();
      if (whisperReady && windowBuf.length >= 2 * 16000) {
        worker.postMessage({ type: 'window', id: whisperSent++, audio: windowBuf, startSec: windowStart }, [windowBuf.buffer]);
      }
      const waitFrom = performance.now();
      while (whisperReady && whisperWindows < whisperSent && performance.now() - waitFrom < 300_000) {
        await new Promise((r) => setTimeout(r, 500));
      }
      await new Promise((r) => setTimeout(r, 2000));
      worker.terminate();

      const series = builder.finish();
      const offset = firstTime ?? 0;
      const shift = (hits: KeywordHit[]) => hits.map((h) => ({ ...h, time: h.time - offset }));
      const list = (hits: KeywordHit[]) =>
        mergeHits(hits).map((h) => ({ t: +h.time.toFixed(1), conf: +h.confidence.toFixed(2), link: openInYouTubeUrl(id, h.time - 3) }));
      const deck = (hits: KeywordHit[]) =>
        findMoments(series, {}, shift(mergeHits(hits))).map((m) => `${Math.round(m.start + offset)}s ${m.score.toFixed(1)}dB ${m.reasons.join('+')}`);
      let title = '';
      try {
        title = player?.getVideoData().title ?? '';
        player?.destroy();
      } catch {
        /* player never became ready */
      }
      say('kw-result', {
        videoId: id,
        title,
        note,
        ...snapshot(),
        states: states.slice(-8),
        keywords: SPECS,
        vosk: { status: vosk.status, ...engine(vosk), exact: list(vosk.exact), fuzzy: list(vosk.fuzzy) },
        whisper: { status: whisper.status, ...engine(whisper), ...whisperLoad(), notes: notes.slice(0, 5), exact: list(whisper.exact), fuzzy: list(whisper.fuzzy) },
        decks: { loudOnly: deck([]), withVosk: deck(vosk.exact), withWhisper: deck(whisper.exact) },
      });
      setStatus(note ?? 'done');
    };

    let lastReport = 0;
    const timer = window.setInterval(() => {
      const wall = (performance.now() - t0) / 1000;
      if ((lastReport === 0 && wall >= 60) || wall - lastReport >= PROGRESS_EVERY_SEC) {
        lastReport = wall;
        say('kw-progress', { ...snapshot(), vosk: engine(vosk), whisper: { ...engine(whisper), ...whisperLoad() } });
      }
      if ((performance.now() - lastProgressWall) / 1000 > STALL_SEC) void finish('stopped: no playback progress for 2 minutes');
    }, 1000);

    setStatus('scanning');
    const holder = document.createElement('div');
    playerEl.current!.replaceChildren(holder);
    try {
      await createPlayer(holder, id, undefined, endSec, {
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
      <h1>Phase 0 test 3: keywords</h1>
      <p>
        Video: <input value={video} onChange={(e) => setVideo(e.target.value)} size={40} /> Minutes from the start:{' '}
        <input type="number" value={minutes} min={1} onChange={(e) => setMinutes(Number(e.target.value))} />{' '}
        <button onClick={start}>Start</button>
      </p>
      <p>Status: {status}. Keep this window visible while it runs.</p>
      <div ref={playerEl} style={{ minHeight: 360 }} />
      <pre style={{ whiteSpace: 'pre-wrap' }}>{log.join('\n')}</pre>
    </main>
  );
}
