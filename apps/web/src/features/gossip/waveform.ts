/**
 * Mic-driven waveform ring (design 7.2 #14): 32 gold bars around the recorder circle,
 * sampled from an AnalyserNode so the ring moves with the speaker's voice.
 */
export interface WaveformHandle {
  levels: () => number[];
  stop: () => void;
}

export async function startWaveform(): Promise<WaveformHandle | null> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return null;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    return null;
  }
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  src.connect(analyser);
  const bins = new Uint8Array(analyser.frequencyBinCount);
  const levels = new Array<number>(32).fill(0);
  let running = true;
  const tick = () => {
    if (!running) return;
    analyser.getByteFrequencyData(bins);
    for (let i = 0; i < 32; i += 1) {
      const from = Math.floor((i / 32) * bins.length);
      const to = Math.max(from + 1, Math.floor(((i + 1) / 32) * bins.length));
      let sum = 0;
      for (let b = from; b < to; b += 1) sum += bins[b];
      const level = sum / (to - from) / 255;
      levels[i] = Math.min(1, 0.08 + level * 1.6);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return {
    levels: () => levels.slice(),
    stop: () => {
      running = false;
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close().catch(() => undefined);
    },
  };
}
