/**
 * Snapshot store (design 9.1): every wedding screen reads from here; every write goes
 * through mutate() in api/queue.ts, which updates this store optimistically.
 */
import { create } from "zustand";
import type { components } from "@kkb/contract/types";

export type Schemas = components["schemas"];
export type Wedding = Schemas["Wedding"];
export type Snapshot = Schemas["SnapshotResponse"];
export type ShaadiEvent = Schemas["Event"];

interface ShaadiStore {
  weddings: Wedding[];
  weddingsLoaded: boolean;
  snapshots: Record<string, Snapshot>;
  /** true while the snapshot shown came from IndexedDB and a fresh one is loading */
  stale: Record<string, boolean>;
  missing: Record<string, boolean>;
  setWeddings: (w: Wedding[]) => void;
  upsertWedding: (w: Wedding) => void;
  removeWedding: (wid: string) => void;
  setSnapshot: (wid: string, snap: Snapshot, stale?: boolean) => void;
  patchSnapshot: (wid: string, fn: (s: Snapshot) => Snapshot) => void;
  markMissing: (wid: string) => void;
}

export const useShaadiStore = create<ShaadiStore>((set) => ({
  weddings: [],
  weddingsLoaded: false,
  snapshots: {},
  stale: {},
  missing: {},
  setWeddings: (weddings) => set({ weddings, weddingsLoaded: true }),
  upsertWedding: (w) =>
    set((s) => {
      const rest = s.weddings.filter((x) => x.id !== w.id);
      const snapshots = s.snapshots[w.id]
        ? { ...s.snapshots, [w.id]: { ...s.snapshots[w.id], wedding: w } }
        : s.snapshots;
      return { weddings: [...rest, w], snapshots };
    }),
  removeWedding: (wid) => set((s) => ({ weddings: s.weddings.filter((w) => w.id !== wid) })),
  setSnapshot: (wid, snap, stale = false) =>
    set((s) => ({
      snapshots: { ...s.snapshots, [wid]: snap },
      stale: { ...s.stale, [wid]: stale },
      missing: { ...s.missing, [wid]: false },
    })),
  patchSnapshot: (wid, fn) =>
    set((s) => (s.snapshots[wid] ? { snapshots: { ...s.snapshots, [wid]: fn(s.snapshots[wid]) } } : {})),
  markMissing: (wid) => set((s) => ({ missing: { ...s.missing, [wid]: true } })),
}));

export function useSnapshot(wid: string | undefined): Snapshot | undefined {
  return useShaadiStore((s) => (wid ? s.snapshots[wid] : undefined));
}

/** Weddings sorted for the dashboard: upcoming date first, then recently edited (design 6.2). */
export function sortWeddings(list: Wedding[]): Wedding[] {
  const today = new Date().toISOString().slice(0, 10);
  return [...list].sort((a, b) => {
    const au = a.date && a.date >= today ? a.date : null;
    const bu = b.date && b.date >= today ? b.date : null;
    if (au && bu) return au.localeCompare(bu);
    if (au) return -1;
    if (bu) return 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}
