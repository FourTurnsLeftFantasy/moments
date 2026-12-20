// System audio capture as specified in Phase 0 test 1. The main process grants
// loopback audio in setDisplayMediaRequestHandler; here we take the stream, stop
// its video track at once and read mono 100 ms blocks. Memory only.

export interface CaptureHandle {
  sampleRate: number;
  trackSettings: MediaTrackSettings;
  stop(): void;
}

export async function startCapture(onBlock: (block: Float32Array) => void): Promise<CaptureHandle> {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  stream.getVideoTracks().forEach((t) => t.stop());
  const track = stream.getAudioTracks()[0];
  if (!track) throw new Error('System audio was not granted (no audio track on the stream).');

  const ctx = new AudioContext({ sampleRate: 48_000 });
  await ctx.audioWorklet.addModule('/capture-worklet.js');
  const source = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'block-capture', { numberOfInputs: 1, numberOfOutputs: 0 });
  node.port.onmessage = (e) => onBlock(e.data as Float32Array);
  source.connect(node);

  return {
    sampleRate: ctx.sampleRate,
    trackSettings: track.getSettings(),
    stop() {
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
    },
  };
}
