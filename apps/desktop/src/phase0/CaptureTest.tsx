import { useRef, useState } from 'react';
import { startCapture, type CaptureHandle } from './capture';
import { findSections, meanSquare, relativeLevels, toDb } from './levels';
import { createPlayer, parseVideoId, report, type YTPlayer } from './youtube';

// Phase 0 test 1: does loopback capture preserve level differences?
// Source is either the owner's uploaded tone video in the embedded player, or a
// locally generated tone sequence (a pre-check that needs no test material).

const SELFTEST_DB = [-20, -30, -40, -50];
const TONE_SEC = 2;
const GAP_SEC = 1;

function playSelfTestTones(): Promise<void> {
  const ctx = new AudioContext({ sampleRate: 48_000 });
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 1000;
  gain.gain.value = 0;
  osc.connect(gain).connect(ctx.destination);
  let t = ctx.currentTime + GAP_SEC;
  for (const db of SELFTEST_DB) {
    gain.gain.setValueAtTime(10 ** (db / 20), t);
    gain.gain.setValueAtTime(0, t + TONE_SEC);
    t += TONE_SEC + GAP_SEC;
  }
  osc.start();
  const totalMs = (t - ctx.currentTime) * 1000;
  return new Promise((resolve) =>
    setTimeout(() => {
      osc.stop();
      void ctx.close();
      resolve();
    }, totalMs),
  );
}

export function CaptureTest() {
  const query = new URLSearchParams(window.location.search);
  const loopback = query.get('loopback') ?? 'loopback';
  const endSec = query.get('end') ? Number(query.get('end')) : undefined;
  const [source, setSource] = useState<'selftest' | 'youtube'>(query.get('video') ? 'youtube' : 'selftest');
  const [video, setVideo] = useState(query.get('video') ?? '');
  const [label, setLabel] = useState('volume 100');
  const [status, setStatus] = useState('idle');
  const [output, setOutput] = useState('');
  const playerEl = useRef<HTMLDivElement>(null);
  const run = useRef<{ capture?: CaptureHandle; player?: YTPlayer; blocks: number[]; done: boolean }>({
    blocks: [],
    done: true,
  });

  function finish(note?: string) {
    const r = run.current;
    if (r.done) return;
    r.done = true;
    r.capture?.stop();
    let player: Record<string, unknown> = {};
    try {
      if (r.player) {
        player = {
          playerTitle: r.player.getVideoData().title,
          playerTimeSec: +r.player.getCurrentTime().toFixed(1),
          playerDurationSec: r.player.getDuration(),
        };
      }
    } catch {
      /* player never became ready */
    }
    r.player?.destroy();
    const active = r.blocks.filter((ms) => toDb(ms) > -70);
    const overall = active.reduce((s, v) => s + v, 0) / Math.max(1, active.length);
    const sections = findSections(r.blocks);
    const relative = relativeLevels(sections);
    const expected = source === 'selftest' ? SELFTEST_DB.map((d) => d - SELFTEST_DB[0]!) : undefined;
    const maxAbsErrorDb =
      expected && relative.length === expected.length
        ? Math.max(...relative.map((v, i) => Math.abs(v - expected[i]!)))
        : undefined;
    const result = {
      label,
      loopback,
      source,
      note,
      sampleRate: r.capture?.sampleRate,
      trackSettings: r.capture?.trackSettings,
      capturedSec: r.blocks.length / 10,
      ...player,
      audibleFraction: +(active.length / Math.max(1, r.blocks.length)).toFixed(3),
      audibleLevelDbfs: +toDb(overall).toFixed(2),
      sectionCount: sections.length,
      sections: (source === 'youtube' ? sections.slice(0, 5) : sections).map((s) => ({
        startSec: +s.startSec.toFixed(1),
        endSec: +s.endSec.toFixed(1),
        dbfs: +s.db.toFixed(2),
      })),
      relativeDb: relative.map((v) => +v.toFixed(2)),
      expectedRelativeDb: expected,
      maxAbsErrorDb: maxAbsErrorDb === undefined ? undefined : +maxAbsErrorDb.toFixed(2),
    };
    report('capture', result);
    setOutput(JSON.stringify(result, null, 2));
    setStatus(note ?? 'done');
  }

  async function start() {
    const r = run.current;
    if (!r.done) return;
    run.current = { blocks: [], done: false };
    setOutput('');
    try {
      setStatus('requesting system audio');
      const capture = await startCapture((block) => run.current.blocks.push(meanSquare(block)));
      run.current.capture = capture;
      if (source === 'selftest') {
        setStatus('playing generated tones');
        await playSelfTestTones();
        setTimeout(() => finish(), 500);
      } else {
        const id = parseVideoId(video);
        if (!id) throw new Error('Enter a YouTube video id or link.');
        setStatus('playing test video');
        const holder = document.createElement('div');
        playerEl.current!.replaceChildren(holder);
        run.current.player = await createPlayer(holder, id, undefined, endSec, {
          onStateChange: (e) => {
            if (e.data === 0) setTimeout(() => finish(), 500);
          },
          onError: (e) => finish(`player error ${e.data}`),
        });
        // If playback never ends (blocked, stalled), report what was heard and stop. No retry.
        if (endSec) setTimeout(() => finish('timed out before the end'), (endSec + 45) * 1000);
      }
    } catch (err) {
      finish(`failed: ${(err as Error).message}`);
      setStatus(`failed: ${(err as Error).message}`);
      run.current.done = true;
    }
  }

  // LM_AUTO=1 lets the main process start a run without a click (generated tones only).
  (window as unknown as { __phase0Start?: () => void }).__phase0Start = () => void start();

  return (
    <main style={{ fontFamily: 'Segoe UI, system-ui, sans-serif', padding: 24 }}>
      <h1>Phase 0 test 1: audio capture</h1>
      <p>
        Loopback mode: <b>{loopback}</b>. Keep other sounds off while a run plays.
      </p>
      <p>
        <label>
          <input type="radio" checked={source === 'selftest'} onChange={() => setSource('selftest')} /> Generated
          tones (1 kHz at {SELFTEST_DB.join(', ')} dBFS)
        </label>
        <br />
        <label>
          <input type="radio" checked={source === 'youtube'} onChange={() => setSource('youtube')} /> Uploaded test
          video:{' '}
        </label>
        <input value={video} onChange={(e) => setVideo(e.target.value)} placeholder="video id or link" size={40} />
      </p>
      <p>
        Setting label: <input value={label} onChange={(e) => setLabel(e.target.value)} size={30} />{' '}
        <button onClick={start}>Start run</button> <button onClick={() => finish('stopped by hand')}>Stop</button>
      </p>
      <p>Status: {status}</p>
      <div ref={playerEl} />
      <pre>{output}</pre>
    </main>
  );
}
