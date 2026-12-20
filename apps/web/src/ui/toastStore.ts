/** Toast queue (design 5.2 O1/O2/O9). Clash toasts never auto-dismiss; success ones go after 4 s. */
import { create } from "zustand";
import type { AvatarKey } from "./Avatar";

export type ToastKind = "clash" | "success" | "info" | "conflict" | "error";

export interface Toast {
  id: string;
  kind: ToastKind;
  title: string;
  body?: string;
  avatar?: AvatarKey;
  avatarName?: string;
  /** For clash toasts: where "Suljhao →" goes. */
  href?: string;
}

interface ToastStore {
  toasts: Toast[];
  push: (t: Omit<Toast, "id">) => string;
  dismiss: (id: string) => void;
}

export const useToasts = create<ToastStore>((set, get) => ({
  toasts: [],
  push: (t) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }));
    if (t.kind !== "clash") window.setTimeout(() => get().dismiss(id), t.kind === "error" ? 6000 : 4000);
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

export const toast = (t: Omit<Toast, "id">) => useToasts.getState().push(t);
