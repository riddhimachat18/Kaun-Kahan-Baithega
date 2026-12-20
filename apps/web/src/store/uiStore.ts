/**
 * UI state (design 9.3 item 6, spec 9.1): written to localStorage on every change and
 * mirrored to PUT /me/ui-state (debounced 3 s) by uiSync.ts.
 */
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type Lang = "hinglish" | "en";
export type Mood = "all" | "baraat" | "sangeet" | "shehnai" | "mehendi";

export interface JukeboxState {
  trackId: string | null;
  positionSec: number;
  volume: number;
  mood: Mood;
  bandMode: boolean;
}

export interface ActiveJob {
  jobId: string;
  weddingId: string;
  eventId?: string;
  kind: "solve" | "gossip" | "export";
}

export interface Prefs {
  sound: boolean;
  reducedMotion: boolean;
  lang: Lang;
}

interface UiData {
  lastRoute: string | null;
  lastWeddingId: string | null;
  lastEventIdByWedding: Record<string, string>;
  jukebox: JukeboxState;
  activeJobs: ActiveJob[];
  dismissedTips: string[];
  prefs: Prefs;
  /** Unsaved drafts keyed by purpose, e.g. "newShaadi", "gossip:<wid>". */
  drafts: Record<string, unknown>;
  /** Hall canvas zoom/pan per event id. */
  hallView: Record<string, { zoom: number; x: number; y: number }>;
  serverVersion: number | null;
  updatedAt: string;
}

interface UiActions {
  setLastRoute: (route: string) => void;
  setLastWedding: (wid: string | null) => void;
  setLastEvent: (wid: string, eid: string) => void;
  setJukebox: (patch: Partial<JukeboxState>) => void;
  addJob: (job: ActiveJob) => void;
  removeJob: (jobId: string) => void;
  setPrefs: (patch: Partial<Prefs>) => void;
  setDraft: (key: string, value: unknown) => void;
  clearDraft: (key: string) => void;
  setHallView: (eid: string, view: { zoom: number; x: number; y: number }) => void;
  dismissTip: (id: string) => void;
  adoptServer: (s: Partial<UiData> & { version?: number; updatedAt?: string }) => void;
}

const now = () => new Date().toISOString();

const initial: UiData = {
  lastRoute: null,
  lastWeddingId: null,
  lastEventIdByWedding: {},
  jukebox: { trackId: null, positionSec: 0, volume: 0.4, mood: "all", bandMode: false },
  activeJobs: [],
  dismissedTips: [],
  prefs: {
    sound: true,
    reducedMotion:
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    lang: "hinglish",
  },
  drafts: {},
  hallView: {},
  serverVersion: null,
  updatedAt: now(),
};

export const useUiStore = create<UiData & UiActions>()(
  persist(
    (set) => ({
      ...initial,
      setLastRoute: (route) => set({ lastRoute: route, updatedAt: now() }),
      setLastWedding: (wid) => set({ lastWeddingId: wid, updatedAt: now() }),
      setLastEvent: (wid, eid) =>
        set((s) => ({ lastEventIdByWedding: { ...s.lastEventIdByWedding, [wid]: eid }, updatedAt: now() })),
      setJukebox: (patch) => set((s) => ({ jukebox: { ...s.jukebox, ...patch }, updatedAt: now() })),
      addJob: (job) =>
        set((s) => ({
          activeJobs: [...s.activeJobs.filter((j) => j.jobId !== job.jobId), job],
          updatedAt: now(),
        })),
      removeJob: (jobId) => set((s) => ({ activeJobs: s.activeJobs.filter((j) => j.jobId !== jobId), updatedAt: now() })),
      setPrefs: (patch) => set((s) => ({ prefs: { ...s.prefs, ...patch }, updatedAt: now() })),
      setDraft: (key, value) => set((s) => ({ drafts: { ...s.drafts, [key]: value }, updatedAt: now() })),
      clearDraft: (key) =>
        set((s) => {
          const drafts = { ...s.drafts };
          delete drafts[key];
          return { drafts, updatedAt: now() };
        }),
      setHallView: (eid, view) => set((s) => ({ hallView: { ...s.hallView, [eid]: view }, updatedAt: now() })),
      dismissTip: (id) => set((s) => ({ dismissedTips: [...new Set([...s.dismissedTips, id])], updatedAt: now() })),
      adoptServer: (srv) =>
        set((s) => ({
          lastWeddingId: srv.lastWeddingId ?? s.lastWeddingId,
          lastEventIdByWedding: srv.lastEventIdByWedding ?? s.lastEventIdByWedding,
          jukebox: srv.jukebox ? { ...s.jukebox, ...srv.jukebox } : s.jukebox,
          dismissedTips: srv.dismissedTips ?? s.dismissedTips,
          prefs: srv.prefs ? { ...s.prefs, ...srv.prefs } : s.prefs,
          serverVersion: srv.version ?? s.serverVersion,
        })),
    }),
    {
      name: "kkb.ui",
      storage: createJSONStorage(() => localStorage),
      version: 1,
    },
  ),
);
