import { useRef, useState } from 'react';
import { createPlayer, EMBED_BLOCKED, openInYouTubeUrl, parseVideoId, report, STATE_NAMES, type YTPlayer } from './youtube';

// Phase 0 test 2: embedded player from http://localhost. One video at a time at
// 1x, start to end, with the pause between videos. If playback is blocked or
// stalls, the video is recorded and the queue moves on once; nothing retries.

interface VideoSpec {
  id: string;
  start?: number;
  end?: number;
}

interface VideoResult {
  id: string;
  start?: number;
  end?: number;
  title: string;
  states: string[];
  errors: number[];
  error153: boolean;
  embedBlocked: boolean;
  fallbackUrl?: string;
  stalled: boolean;
  playingSamples: number;
  firstTime?: number;
  lastTime?: number;
  /** Largest gap between player-time advance and wall-clock advance across 1 s samples. */
  maxStepErrorSec: number;
}

const STALL_MS = 30_000;

function playOne(holder: HTMLElement, spec: VideoSpec): Promise<VideoResult> {
  return new Promise((resolve) => {
    const res: VideoResult = {
      ...spec,
      title: '',
      states: [],
      errors: [],
      error153: false,
      embedBlocked: false,
      stalled: false,
      playingSamples: 0,
      maxStepErrorSec: 0,
    };
    let player: YTPlayer | undefined;
    let timer: number | undefined;
    let done = false;
    let prev: { wall: number; t: number } | undefined;
    let lastProgress = performance.now();

    const finish = () => {
      if (done) return;
      done = true;
      window.clearInterval(timer);
      try {
        res.title ||= player?.getVideoData().title ?? '';
        player?.destroy();
      } catch {
        /* player never became ready */
      }
      resolve(res);
    };

    timer = window.setInterval(() => {
      const now = performance.now();
      if (player && typeof player.getCurrentTime === 'function') {
        const t = player.getCurrentTime();
        const playing = player.getPlayerState() === 1;
        res.title ||= player.getVideoData().title ?? '';
        if (playing) {
          res.playingSamples++;
          res.firstTime ??= t;
          res.lastTime = t;
          if (prev) {
            const err = Math.abs(t - prev.t - (now - prev.wall) / 1000);
            res.maxStepErrorSec = Math.max(res.maxStepErrorSec, err);
            if (t > prev.t) lastProgress = now;
          }
          prev = { wall: now, t };
        } else {
          prev = undefined;
        }
      }
      if (now - lastProgress > STALL_MS) {
        res.stalled = true;
        finish();
      }
    }, 1000);

    createPlayer(holder, spec.id, spec.start, spec.end, {
      onReady: (e) => {
        player = e.target;
      },
      onStateChange: (e) => {
        player = e.target;
        res.states.push(STATE_NAMES[e.data] ?? String(e.data));
        if (e.data === 0) finish();
      },
      onError: (e) => {
        res.errors.push(e.data);
        if (e.data === 153) res.error153 = true;
        if (EMBED_BLOCKED.has(e.data)) {
          res.embedBlocked = true;
          res.fallbackUrl = openInYouTubeUrl(spec.id, spec.start);
        }
        finish();
      },
    }).catch(() => {
      res.errors.push(-1);
      finish();
    });
  });
}

export function PlayerTest() {
  const [input, setInput] = useState('');
  const [pauseSec, setPauseSec] = useState(180);
  const [status, setStatus] = useState('idle');
  const [results, setResults] = useState<VideoResult[]>([]);
  const playerEl = useRef<HTMLDivElement>(null);
  const running = useRef(false);

  async function start() {
    if (running.current) return;
    const specs: VideoSpec[] = [];
    for (const line of input.split('\n')) {
      const [link, s, e] = line.trim().split(/\s+/);
      const id = link ? parseVideoId(link) : undefined;
      if (id) specs.push({ id, start: s ? Number(s) : undefined, end: e ? Number(e) : undefined });
    }
    if (specs.length === 0) return setStatus('Enter one video per line: link start end');
    running.current = true;
    const all: VideoResult[] = [];
    setResults([]);
    for (const [i, spec] of specs.entries()) {
      setStatus(`playing ${i + 1} of ${specs.length}: ${spec.id}`);
      const holder = document.createElement('div');
      playerEl.current!.replaceChildren(holder);
      const r = await playOne(holder, spec);
      playerEl.current!.replaceChildren();
      all.push(r);
      setResults([...all]);
      report('player-video', r);
      if (i < specs.length - 1) {
        setStatus(`pause between videos (${pauseSec} s)`);
        await new Promise((res) => setTimeout(res, pauseSec * 1000));
      }
    }
    const played = all.filter((r) => !r.embedBlocked);
    report('player-summary', {
      origin: window.location.origin,
      videos: all.length,
      noError153: all.every((r) => !r.error153),
      timeSmooth: played.every((r) => r.playingSamples > 3 && r.maxStepErrorSec < 0.5 && !r.stalled),
      titlesReadable: played.every((r) => r.title.length > 0),
      blockedVideoFellBack: all.some((r) => r.embedBlocked && r.fallbackUrl),
    });
    setStatus('done');
    running.current = false;
  }

  return (
    <main style={{ fontFamily: 'Segoe UI, system-ui, sans-serif', padding: 24 }}>
      <h1>Phase 0 test 2: embedded player</h1>
      <p>One video per line: link or id, then start and end seconds. Include one that blocks embedding.</p>
      <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={6} cols={70} />
      <p>
        Pause between videos (s):{' '}
        <input type="number" value={pauseSec} min={0} onChange={(e) => setPauseSec(Number(e.target.value))} />{' '}
        <button onClick={start}>Start</button>
      </p>
      <p>Status: {status}</p>
      <div ref={playerEl} style={{ minHeight: 360 }} />
      <table cellPadding={4}>
        <thead>
          <tr>
            <th align="left">Video</th>
            <th align="left">Title</th>
            <th>Samples</th>
            <th>Max step error (s)</th>
            <th>Errors</th>
            <th align="left">Outcome</th>
          </tr>
        </thead>
        <tbody>
          {results.map((r, i) => (
            <tr key={i}>
              <td>{r.id}</td>
              <td>{r.title || '(none)'}</td>
              <td align="center">{r.playingSamples}</td>
              <td align="center">{r.maxStepErrorSec.toFixed(2)}</td>
              <td align="center">{r.errors.join(', ') || 'none'}</td>
              <td>
                {r.embedBlocked ? (
                  <a href={r.fallbackUrl} target="_blank" rel="noreferrer">
                    Embedding blocked: Open in YouTube
                  </a>
                ) : r.stalled ? (
                  'stalled, skipped'
                ) : (
                  'played'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
