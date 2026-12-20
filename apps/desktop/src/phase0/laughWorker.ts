// Sound classifier in a worker: scores how strongly each 10 s window of audio
// sounds like laughter. Model files load from this machine only. The audio is
// dropped after scoring; only the score leaves the worker.
import { AutoModelForAudioClassification, AutoProcessor, env } from '@huggingface/transformers';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = false;
(env as unknown as { useWasmCache: boolean }).useWasmCache = false;
(env.backends.onnx as unknown as { wasm: { wasmPaths: string } }).wasm.wasmPaths = '/node_modules/onnxruntime-web/dist/';

const MODEL = 'Xenova/ast-finetuned-audioset-10-10-0.4593';
const LAUGH = /laugh|giggle|snicker|chuckle|chortle/i;

interface Job {
  id: number;
  audio: Float32Array;
  startSec: number;
}
const post = (message: unknown) => (self as unknown as { postMessage(m: unknown): void }).postMessage(message);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let processor: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let model: any;
let laughIds: number[] = [];
let labelNames: Record<string, string> = {};
const queue: Job[] = [];
let busy = false;

async function pump(): Promise<void> {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const job = queue.shift()!;
    const t0 = performance.now();
    let score = 0;
    let top = { label: '', score: 0 };
    try {
      const inputs = await processor(job.audio);
      const { logits } = await model(inputs);
      const data = logits.data as Float32Array;
      // AudioSet labels are independent, so each gets its own sigmoid; take the strongest laughter label.
      for (const i of laughIds) score = Math.max(score, 1 / (1 + Math.exp(-data[i]!)));
      // The strongest label overall is reported as a sanity check that the model hears the audio properly.
      let best = 0;
      for (let i = 1; i < data.length; i++) if (data[i]! > data[best]!) best = i;
      top = { label: labelNames[best] ?? String(best), score: 1 / (1 + Math.exp(-data[best]!)) };
    } catch (err) {
      post({ type: 'note', text: `window failed: ${String(err).slice(0, 160)}` });
    }
    post({ type: 'score', id: job.id, startSec: job.startSec, score, top, ms: performance.now() - t0, backlog: queue.length });
  }
  busy = false;
}

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data as { type: 'init' } | ({ type: 'window' } & Job);
  if (msg.type === 'init') {
    try {
      const t0 = performance.now();
      processor = await AutoProcessor.from_pretrained(MODEL);
      model = await AutoModelForAudioClassification.from_pretrained(MODEL, { dtype: 'q8', device: 'wasm' });
      const labels = model.config.id2label as Record<string, string>;
      labelNames = labels;
      laughIds = Object.entries(labels).filter(([, name]) => LAUGH.test(name)).map(([i]) => Number(i));
      post({ type: 'ready', loadMs: performance.now() - t0, labels: laughIds.map((i) => labels[i]) });
    } catch (err) {
      post({ type: 'failed', text: String(err).slice(0, 300) });
    }
  } else {
    queue.push({ id: msg.id, audio: msg.audio, startSec: msg.startSec });
    void pump();
  }
};
