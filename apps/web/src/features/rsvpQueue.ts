/**
 * RSVP pill batching (design 6.6): flips cycle instantly in the store and drain as one
 * PUT per event after the 400 ms debounce. Pending statuses accumulate so consecutive
 * flips of different guests share one request body.
 */
import { mutate } from "@/api/queue";
import { useShaadiStore } from "@/store/shaadiStore";
import { withFreshStats } from "@/store/derive";
import { cacheSnapshot } from "@/store/loaders";
import type { RsvpStatus } from "./guests";

const pending = new Map<string, Record<string, RsvpStatus>>();

function keyOf(wid: string, eid: string) {
  return `rsvp:${wid}:${eid}`;
}

export function flipRsvp(wid: string, eid: string, guestId: string, status: RsvpStatus): void {
  // optimistic store write
  useShaadiStore.getState().patchSnapshot(wid, (s) => ({
    ...s,
    rsvps: { ...s.rsvps, [eid]: { ...(s.rsvps[eid] ?? {}), [guestId]: status } },
  }));
  const key = keyOf(wid, eid);
  const batch = pending.get(key) ?? {};
  batch[guestId] = status;
  pending.set(key, batch);
  mutate({
    method: "PUT",
    path: `/weddings/${wid}/events/${eid}/rsvps`,
    body: { updates: Object.entries(batch).map(([guestId, status]) => ({ guestId, status })) },
    weddingId: wid,
    coalesceKey: key,
    debounceMs: 400,
    apply: "rsvpBatched",
    onSuccess: () => pending.delete(key),
    onError: () => pending.delete(key),
  });
  const snap = useShaadiStore.getState().snapshots[wid];
  if (snap) {
    useShaadiStore.getState().patchSnapshot(wid, withFreshStats);
    cacheSnapshot(wid);
  }
}
