/** Multi-tab sync (spec 9.6): tells other tabs that the store or the queue changed. */
export type BroadcastMsg =
  | { type: "snapshot"; weddingId: string }
  | { type: "weddings" }
  | { type: "queue" }
  | { type: "job-done"; jobId: string };

const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("kkb") : null;
const listeners = new Set<(m: BroadcastMsg) => void>();

channel?.addEventListener("message", (e: MessageEvent<BroadcastMsg>) => {
  listeners.forEach((fn) => fn(e.data));
});

export function broadcast(msg: BroadcastMsg): void {
  channel?.postMessage(msg);
}

export function onBroadcast(fn: (m: BroadcastMsg) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
