/**
 * Queue appliers for step-4 screens (guests, families, events). Appliers run both for a
 * live response and for items replayed after a reload, so the store converges either way.
 */
import { registerApplier } from "@/api/queue";
import { useShaadiStore, type Snapshot } from "@/store/shaadiStore";
import { withFreshStats, defaultLayout } from "@/store/derive";
import { cacheSnapshot } from "@/store/loaders";
import { loadSnapshot } from "@/store/loaders";

type Guest = Snapshot["guests"][number];
type Family = Snapshot["families"][number];
type Rule = Snapshot["rules"][number];
type Event = Snapshot["events"][number];

function applySnapshot(wid: string | null | undefined, fn: (s: Snapshot) => Snapshot): void {
  if (!wid) return;
  const store = useShaadiStore.getState();
  if (!store.snapshots[wid]) {
    void loadSnapshot(wid);
    return;
  }
  store.patchSnapshot(wid, (s) => withFreshStats(fn(s)));
  cacheSnapshot(wid);
}

registerApplier("guestsCreated", (data, item) => {
  const res = data as { guests?: Guest[]; defaultRulesCreated?: unknown };
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    guests: [...s.guests, ...(res.guests ?? [])],
    rules: [...s.rules, ...((res.defaultRulesCreated as Rule[] | undefined) ?? [])],
  }));
});

registerApplier("guestPatched", (data, item) => {
  const res = data as { guest?: Guest };
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    guests: res.guest ? s.guests.map((g) => (g.id === res.guest!.id ? res.guest! : g)) : s.guests,
  }));
});

registerApplier("guestDeleted", (_data, item) => {
  const gid = item.path.split("/").pop() ?? "";
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    guests: s.guests.filter((g) => g.id !== gid),
    rsvps: Object.fromEntries(
      Object.entries(s.rsvps).map(([eid, map]) => {
        const copy = { ...map };
        delete copy[gid];
        return [eid, copy];
      }),
    ),
    currentPlans: Object.fromEntries(
      Object.entries(s.currentPlans).map(([eid, plan]) => {
        if (!plan?.assignments?.[gid]) return [eid, plan];
        const assignments = { ...plan.assignments };
        delete assignments[gid];
        return [eid, { ...plan, assignments }];
      }),
    ),
  }));
});

registerApplier("rsvpBatched", (_data, item) => {
  // The optimistic store already holds the statuses; only stats need refreshing.
  applySnapshot(item.weddingId, (s) => s);
});

registerApplier("familyCreated", (data, item) => {
  const res = data as { family?: Family };
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    families: res.family ? [...s.families, res.family] : s.families,
  }));
});

registerApplier("familyPatched", (data, item) => {
  const res = data as { family?: Family };
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    families: res.family ? s.families.map((f) => (f.id === res.family!.id ? res.family! : f)) : s.families,
  }));
});

registerApplier("familyDeleted", (_data, item) => {
  const fid = item.path.split("/").pop() ?? "";
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    families: s.families.filter((f) => f.id !== fid),
    guests: s.guests.map((g) => (g.familyId === fid ? { ...g, familyId: null } : g)),
  }));
});

registerApplier("eventCreated", (data, item) => {
  const res = data as { event?: Event };
  const event = res.event;
  applySnapshot(item.weddingId, (s) =>
    event
      ? {
          ...s,
          events: [...s.events, event],
          rsvps: { ...s.rsvps, [event.id]: {} },
          layouts: { ...s.layouts, [event.id]: defaultLayout() },
        }
      : s,
  );
});

registerApplier("eventPatched", (data, item) => {
  const res = data as { event?: Event };
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    events: res.event ? s.events.map((e) => (e.id === res.event!.id ? res.event! : e)) : s.events,
  }));
});

registerApplier("eventDeleted", (_data, item) => {
  const eid = item.path.split("/").pop() ?? "";
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    events: s.events.filter((e) => e.id !== eid),
    layouts: Object.fromEntries(Object.entries(s.layouts).filter(([id]) => id !== eid)),
    rsvps: Object.fromEntries(Object.entries(s.rsvps).filter(([id]) => id !== eid)),
    currentPlans: Object.fromEntries(Object.entries(s.currentPlans).filter(([id]) => id !== eid)),
    openClashes: s.openClashes.filter((k) => k.eventId !== eid),
  }));
});

registerApplier("eventDuplicated", (data, item) => {
  const res = data as { event?: Event };
  const event = res.event;
  applySnapshot(item.weddingId, (s) => {
    if (!event) return s;
    const sourceId = (item.body?.sourceEventId as string | undefined) ?? undefined;
    const sourceRsvps = sourceId ? s.rsvps[sourceId] : undefined;
    const sourceLayout = sourceId ? s.layouts[sourceId] : undefined;
    return {
      ...s,
      events: [...s.events, event],
      rsvps: { ...s.rsvps, [event.id]: sourceRsvps ? { ...sourceRsvps } : {} },
      layouts: {
        ...s.layouts,
        [event.id]: sourceLayout
          ? { ...structuredClone(sourceLayout), version: 1 }
          : defaultLayout(),
      },
    };
  });
});

registerApplier("guestsImported", (data, item) => {
  const res = data as { guests?: Guest[] };
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    guests: [...s.guests, ...(res.guests ?? [])],
  }));
});

export {} // module side-effect registration

/* ------------------------------------------------------------- rules (step 5) */

registerApplier("ruleCreated", (data, item) => {
  const res = data as { rule?: Rule };
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    rules: res.rule ? [...s.rules, res.rule] : s.rules,
  }));
});

registerApplier("rulePatched", (data, item) => {
  const res = data as { rule?: Rule };
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    rules: res.rule ? s.rules.map((r) => (r.id === res.rule!.id ? res.rule! : r)) : s.rules,
  }));
});

registerApplier("ruleDeleted", (_data, item) => {
  const cid = item.path.split("/").pop() ?? "";
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    rules: s.rules.filter((r) => r.id !== cid),
  }));
});

registerApplier("rulesConfirmed", (data, item) => {
  const res = data as { confirmed?: string[]; rejected?: string[] };
  applySnapshot(item.weddingId, (s) => ({
    ...s,
    rules: s.rules
      .filter((r) => !(res.rejected ?? []).includes(r.id))
      .map((r) => ((res.confirmed ?? []).includes(r.id) ? { ...r, status: "active", blockedBy: undefined } : r)),
  }));
});
