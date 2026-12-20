// Whisper tiny in a worker, fed 16 kHz windows from the page. Everything loads
// from this machine: model files from /models/, runtime files from /ort/.
import { env, pipeline } from '@huggingface/transformers';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = false;
(env as unknown as { useWasmCache: boolean }).useWasmCache = false;
// Dev server path. The packaged app (M3) will need these copied next to the build.
(env.backends.onnx as unknown as { wasm: { wasmPaths: string } }).wasm.wasmPaths = '/node_modules/onnxruntime-web/dist/';

interface Job {
  id: number;
  audio: Float32Array;
  startSec: number;
}
type Chunk = { text: string; timestamp: [number | null, number | null] };

const post = (message: unknown) => (self as unknown as { postMessage(m: unknown): void }).postMessage(message);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let asr: any;
let mode: 'word' | 'segment' = 'word';
const queue: Job[] = [];
let busy = false;

async function pump(): Promise<void> {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const job = queue.shift()!;
    const t0 = performance.now();
    let chunks: Chunk[] = [];
    try {
      const out = await asr(job.audio, { return_timestamps: mode === 'word' ? 'word' : true });
      chunks = (out.chunks ?? []) as Chunk[];
    } catch (err) {
      if (mode === 'word') {
        // Word timings unavailable: fall back to segment timings for the rest of the run.
        mode = 'segment';
        queue.unshift(job);
        post({ type: 'note', text: `word timings failed, using segments: ${String(err).slice(0, 160)}` });
        continue;
      }
      post({ type: 'note', text: `window failed: ${String(err).slice(0, 160)}` });
    }
    const words: Array<{ text: string; start: number }> = [];
    for (const c of chunks) {
      const start = job.startSec + (c.timestamp?.[0] ?? 0);
      // A segment is spread into words evenly; good enough to place a keyword within a second or two.
      const parts = c.text.trim().split(/\s+/).filter(Boolean);
      const span = Math.max(0, (c.timestamp?.[1] ?? c.timestamp?.[0] ?? 0) - (c.timestamp?.[0] ?? 0));
      parts.forEach((text, i) => words.push({ text, start: start + (parts.length > 1 ? (span * i) / parts.length : 0) }));
    }
    post({ type: 'words', id: job.id, startSec: job.startSec, endSec: job.startSec + job.audio.length / 16000, words, ms: performance.now() - t0, backlog: queue.length, mode });
  }
  busy = false;
}

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data as { type: 'init' } | ({ type: 'window' } & Job);
  if (msg.type === 'init') {
    try {
      const t0 = performance.now();
      asr = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-tiny.en_timestamped', {
        dtype: 'q8',
        device: 'wasm',
      });
      post({ type: 'ready', loadMs: performance.now() - t0 });
    } catch (err) {
      post({ type: 'failed', text: String(err).slice(0, 300) });
    }
  } else {
    queue.push({ id: msg.id, audio: msg.audio, startSec: msg.startSec });
    void pump();
  }
};
