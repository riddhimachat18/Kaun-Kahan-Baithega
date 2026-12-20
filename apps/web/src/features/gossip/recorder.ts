/**
 * MediaRecorder wrapper (spec 4.3 route 33 and 34, design 6.10).
 * - webm on Chrome/Firefox (audio/webm), mp4/aac on Safari (audio/mp4)
 * - Collects chunks into a single Blob on stop
 * - Drives a 32-band AnalyserNode for the waveform ring (design 7.2 #14)
 * - Hard cap: MAX_SECONDS = 300 (spec 4.1 TOO_LARGE)
 */

export const MAX_SECONDS = 300;

/** MIME type ordered by browser preference. */
function mimeType(): string {
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"]) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

export function mediaRecorderSupported(): boolean {
  return typeof MediaRecorder !== "undefined" && typeof navigator !== "undefined";
}

export interface RecordingHandle {
  stop: () => void;
  waveformLevels: () => number[];
}

export interface RecordingResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
}

export async function startRecording(opts: {
  onTimeUpdate: (seconds: number) => void;
  onWave: (levels: number[]) => void;
  onStop: (result: RecordingResult) => void;
  onError: (message: string) => void;
}): Promise<RecordingHandle | null> {
  if (!mediaRecorderSupported()) {
    opts.onError("MediaRecorder not supported");
    return null;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  } catch (e) {
    opts.onError(e instanceof Error ? e.message : "mic-denied");
    return null;
  }

  const ctx = new AudioContext();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  source.connect(analyser);

  const bins = new Uint8Array(analyser.frequencyBinCount);
  const levels = new Array<number>(32).fill(0.08);
  let animFrame: number;
  const tick = () => {
    analyser.getByteFrequencyData(bins);
    for (let i = 0; i < 32; i++) {
      const from = Math.floor((i / 32) * bins.length);
      const to = Math.max(from + 1, Math.floor(((i + 1) / 32) * bins.length));
      let sum = 0;
      for (let b = from; b < to; b++) sum += bins[b];
      levels[i] = Math.min(1, 0.08 + (sum / (to - from) / 255) * 1.6);
    }
    opts.onWave(levels.slice());
    animFrame = requestAnimationFrame(tick);
  };
  animFrame = requestAnimationFrame(tick);

  const type = mimeType();
  const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks: Blob[] = [];
  mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

  const startMs = Date.now();
  let stopped = false;
  const timer = window.setInterval(() => {
    const s = Math.floor((Date.now() - startMs) / 1000);
    opts.onTimeUpdate(s);
    if (s >= MAX_SECONDS) stopAll();
  }, 1000);

  mr.onerror = () => opts.onError("MediaRecorder error");
  mr.onstop = () => {
    const durationSec = Math.round((Date.now() - startMs) / 1000);
    const blob = new Blob(chunks, { type: mr.mimeType || type || "audio/webm" });
    opts.onStop({ blob, mimeType: mr.mimeType || type || "audio/webm", durationSec });
  };

  mr.start(250); // collect chunks every 250 ms so onstop fires promptly

  const stopAll = () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(timer);
    cancelAnimationFrame(animFrame);
    void ctx.close().catch(() => undefined);
    stream.getTracks().forEach((t) => t.stop());
    if (mr.state !== "inactive") mr.stop();
  };

  return { stop: stopAll, waveformLevels: () => levels.slice() };
}
