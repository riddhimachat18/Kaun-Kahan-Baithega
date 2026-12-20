/** Seating plan type shared by S13 Seating, S14 LateArrivals, S15 DiffView and S17 ClashResolver. */
export type SeatPlan = {
  id: string;
  eventId: string;
  versionNo: number;
  basedOnPlanId: string | null;
  assignments: Record<string, { tableId: string; seat: number | null; locked: boolean; notified: boolean; notifiedAt: string | null }>;
  unseated: string[];
  score: { total: number; softSatisfied: number; softTotal: number; warmthMet: number; warmthNeeded: number };
  violations: { ruleId: string; guestIds: string[] }[];
  diff: { moved: { guestId: string; fromTableId: string; toTableId: string }[]; tablesChanged: number; notifiedMoved: number; added: string[]; removed?: string[] } | null;
  origin: string;
  tablesView: { tableId: string; guestIds: string[]; fill: number; capacity: number; warmth: number; flags: string[] }[];
};
