/**
 * Load sequence (spec 9.2): render instantly from IndexedDB, fetch fresh data in
 * parallel, then replay queued writes on top so pending edits never flicker away.
 */
import { getJson, isApiError } from "@/api/client";
import { pendingFor } from "@/api/queue";
import { idbGet, idbSet, KEYS } from "./persist";
import { useShaadiStore, type Snapshot, type Wedding } from "./shaadiStore";
import { useSaveStatus } from "./saveStatus";
import { onBroadcast } from "./broadcast";

export async function loadWeddings(): Promise<void> {
  const store = useShaadiStore.getState();
  if (!store.weddingsLoaded) {
    const cached = await idbGet<Wedding[]>(KEYS.weddings);
    if (cached) store.setWeddings(cached);
  }
  try {
    const res = await getJson<{ items: Wedding[] }>("/weddings");
    useShaadiStore.getState().setWeddings(res.items);
    void idbSet(KEYS.weddings, res.items);
  } catch {
    if (!useShaadiStore.getState().weddingsLoaded) useShaadiStore.getState().setWeddings([]);
  }
}

export function cacheWeddings(): void {
  void idbSet(KEYS.weddings, useShaadiStore.getState().weddings);
}

export async function loadSnapshot(wid: string): Promise<void> {
  const store = useShaadiStore.getState();
  if (!store.snapshots[wid]) {
    const cached = await idbGet<Snapshot>(KEYS.snapshot(wid));
    if (cached) {
      store.setSnapshot(wid, cached, true);
      useSaveStatus.getState().set({ state: "cached" });
    }
  }
  try {
    const fresh = await getJson<Snapshot>(`/weddings/${wid}/snapshot`);
    // Pending writes for this shaadi were applied optimistically to the old copy; keep
    // that copy's edited objects until the queue drains (replay = do not overwrite).
    const pending = pendingFor(wid);
    const current = useShaadiStore.getState().snapshots[wid];
    const merged = pending.length && current ? current : fresh;
    useShaadiStore.getState().setSnapshot(wid, merged, false);
    void idbSet(KEYS.snapshot(wid), merged);
    if (useSaveStatus.getState().state === "cached") {
      useSaveStatus.getState().set({ state: pending.length ? "saving" : "saved" });
    }
  } catch (e) {
    if (isApiError(e) && e.status === 404) useShaadiStore.getState().markMissing(wid);
    else if (useSaveStatus.getState().state === "cached") useSaveStatus.getState().set({ state: "offline" });
  }
}

/** Persist the current snapshot after a local edit. */
export function cacheSnapshot(wid: string): void {
  const snap = useShaadiStore.getState().snapshots[wid];
  if (snap) void idbSet(KEYS.snapshot(wid), snap);
}

/** Other tabs: re-read from IndexedDB when a tab changes a shaadi (spec 9.6). */
export function wireCrossTabRefresh(): void {
  onBroadcast(async (m) => {
    if (m.type === "snapshot") {
      const snap = await idbGet<Snapshot>(KEYS.snapshot(m.weddingId));
      if (snap) useShaadiStore.getState().setSnapshot(m.weddingId, snap, false);
    } else if (m.type === "weddings") {
      const list = await idbGet<Wedding[]>(KEYS.weddings);
      if (list) useShaadiStore.getState().setWeddings(list);
    }
  });
}
