/** Save pill state (design 4.3): derived from the mutation queue and the network. */
import { create } from "zustand";

export type SaveState = "saved" | "saving" | "offline" | "error" | "cached";

interface SaveStore {
  state: SaveState;
  pending: number;
  lastError: string | null;
  online: boolean;
  set: (patch: Partial<Omit<SaveStore, "set">>) => void;
}

export const useSaveStatus = create<SaveStore>((set) => ({
  state: "saved",
  pending: 0,
  lastError: null,
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  set: (patch) => set(patch),
}));
