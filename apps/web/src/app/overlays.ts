/** Overlay open/close state for sheet-style screens (S5 event sheet, S7 guest drawer). */
import { create } from "zustand";

export type EventSheetState = { mode: "closed" } | { mode: "create" } | { mode: "edit"; eventId: string };
export type GuestDrawerState = { mode: "closed" } | { mode: "create" } | { mode: "edit"; guestId: string };
export type RuleEditorState = { mode: "closed" } | { mode: "create" } | { mode: "edit"; ruleId: string };

interface OverlayStore {
  eventSheet: EventSheetState;
  guestDrawer: GuestDrawerState;
  ruleEditor: RuleEditorState;
  openEventCreate: () => void;
  openEventEdit: (eventId: string) => void;
  closeEventSheet: () => void;
  openGuestCreate: () => void;
  openGuestEdit: (guestId: string) => void;
  closeGuestDrawer: () => void;
  openRuleCreate: () => void;
  openRuleEdit: (ruleId: string) => void;
  closeRuleEditor: () => void;
}

export const useOverlays = create<OverlayStore>((set) => ({
  eventSheet: { mode: "closed" },
  guestDrawer: { mode: "closed" },
  ruleEditor: { mode: "closed" },
  openEventCreate: () => set({ eventSheet: { mode: "create" } }),
  openEventEdit: (eventId) => set({ eventSheet: { mode: "edit", eventId } }),
  closeEventSheet: () => set({ eventSheet: { mode: "closed" } }),
  openGuestCreate: () => set({ guestDrawer: { mode: "create" } }),
  openGuestEdit: (guestId) => set({ guestDrawer: { mode: "edit", guestId } }),
  closeGuestDrawer: () => set({ guestDrawer: { mode: "closed" } }),
  openRuleCreate: () => set({ ruleEditor: { mode: "create" } }),
  openRuleEdit: (ruleId) => set({ ruleEditor: { mode: "edit", ruleId } }),
  closeRuleEditor: () => set({ ruleEditor: { mode: "closed" } }),
}));
