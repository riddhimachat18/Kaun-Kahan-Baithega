/** Client-side snapshot stat recomputation so cards and badges stay truthful between writes. */
import type { Snapshot, ShaadiEvent, Wedding } from "./shaadiStore";

export function attendingCount(snap: Snapshot, eventId: string): number {
  const statuses = snap.rsvps[eventId] ?? {};
  return Object.values(statuses).filter((s) => s === "yes").length;
}

export function seatedCount(snap: Snapshot, eventId: string): number {
  const plan = snap.currentPlans[eventId];
  return plan ? Object.keys(plan.assignments ?? {}).length : 0;
}

/** Returns a new snapshot with event and wedding stats recomputed from current data. */
export function withFreshStats(snap: Snapshot): Snapshot {
  const events: ShaadiEvent[] = snap.events.map((e) => ({
    ...e,
    stats: {
      invited: snap.guests.length,
      attending: attendingCount(snap, e.id),
      seated: seatedCount(snap, e.id),
      openClashes: snap.openClashes.filter((k) => k.eventId === e.id).length,
    },
  }));
  const primary = events.find((e) => e.currentPlanId) ?? events[0];
  const seated = primary ? seatedCount(snap, primary.id) : 0;
  const attending = primary ? attendingCount(snap, primary.id) : 0;
  const wedding: Wedding = {
    ...snap.wedding,
    stats: {
      guests: snap.guests.length,
      events: events.length,
      openClashes: snap.openClashes.length,
      seatedPct: attending ? Math.round((seated / attending) * 100) : 0,
    },
  };
  return { ...snap, events, wedding };
}

/** Default layout the backend gives a new event (spec 4.3 route 5): 30 x 20 m hall, one door, no tables. */
export function defaultLayout() {
  return {
    hall: { widthM: 30, heightM: 20, shape: "rect" as const, indoor: true },
    tables: [],
    features: [{ id: `ftr_new_${Date.now().toString(36)}`, type: "door" as const, x: 15, y: 20, radiusM: null, label: "Main door" }],
    computedAt: new Date().toISOString(),
    version: 1,
  };
}
