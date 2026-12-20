/**
 * Mutation queue (spec 9.3, design 9.3 item 2). Every write in the app goes through
 * mutate(): the change is applied to the store at once, the request is stored in
 * IndexedDB, and a single worker sends requests in order with debounce, coalescing,
 * Idempotency-Key, 409 field-merge, offline backoff and keepalive flush on leave.
 */
import { idbGet, idbSet, KEYS } from "@/store/persist";
import { useSaveStatus } from "@/store/saveStatus";
import { broadcast, onBroadcast } from "@/store/broadcast";
import { rawRequest, newUuid, isApiError, type ApiError } from "./client";

export type Method = "POST" | "PUT" | "PATCH" | "DELETE";

export interface QueueItem {
  id: string;
  method: Method;
  path: string;
  body?: Record<string, unknown>;
  weddingId?: string | null;
  /** Items with the same key are merged into one request (latest body wins, fields merged). */
  coalesceKey?: string;
  /** Name of a registered applier that writes the response into the store (survives reloads). */
  apply?: string;
  createdAt: number;
  dueAt: number;
  attempts: number;
  mergedOnce?: boolean;
}

export interface MutateOptions {
  method: Method;
  path: string;
  body?: Record<string, unknown>;
  weddingId?: string | null;
  coalesceKey?: string;
  apply?: string;
  /** Debounce in ms (design 9.3: layout/forms 800, RSVP 400, deletes and solve 0). */
  debounceMs?: number;
  optimistic?: () => void;
  rollback?: () => void;
  onSuccess?: (data: unknown) => void;
  onError?: (err: ApiError) => void;
}

type Applier = (data: unknown, item: QueueItem) => void;
type ConflictHandler = (item: QueueItem, current: unknown) => void;

const appliers = new Map<string, Applier>();
const callbacks = new Map<string, Pick<MutateOptions, "onSuccess" | "onError" | "rollback">>();
/** Latest server version per coalesce key, so queued bodies carry a fresh `version`. */
const latestVersion = new Map<string, number>();
let conflictHandler: ConflictHandler = () => {};
let errorHandler: (err: ApiError, item: QueueItem) => void = () => {};

let items: QueueItem[] = [];
const inflight = new Set<string>();
let leader = false;
let draining = false;
let timer: number | undefined;

export function registerApplier(name: string, fn: Applier): void {
  appliers.set(name, fn);
}
export function onConflict(fn: ConflictHandler): void {
  conflictHandler = fn;
}
export function onQueueError(fn: (err: ApiError, item: QueueItem) => void): void {
  errorHandler = fn;
}
export function noteVersion(key: string, version: number | undefined): void {
  if (typeof version === "number") latestVersion.set(key, version);
}

function persist(): void {
  void idbSet(KEYS.queue, items);
  broadcast({ type: "queue" });
  updateStatus();
}

function updateStatus(): void {
  const online = typeof navigator === "undefined" ? true : navigator.onLine;
  const { set, state } = useSaveStatus.getState();
  if (items.length === 0) {
    set({ pending: 0, online, state: state === "cached" ? "cached" : "saved", lastError: null });
  } else if (!online) {
    set({ pending: items.length, online, state: "offline" });
  } else if (state !== "error") {
    set({ pending: items.length, online, state: "saving" });
  } else {
    set({ pending: items.length, online });
  }
}

function findVersion(data: unknown): number | undefined {
  if (!data || typeof data !== "object") return undefined;
  const d = data as Record<string, unknown>;
  if (typeof d.version === "number") return d.version;
  for (const v of Object.values(d)) {
    if (v && typeof v === "object" && typeof (v as { version?: unknown }).version === "number") {
      return (v as { version: number }).version;
    }
  }
  return undefined;
}

function schedule(): void {
  if (!leader) return;
  window.clearTimeout(timer);
  if (items.length === 0) return;
  const wait = Math.max(0, Math.min(...items.map((i) => i.dueAt)) - Date.now());
  timer = window.setTimeout(() => void drain(), wait);
}

/** Queue a write. Returns the item id. */
export function mutate(opts: MutateOptions): string {
  opts.optimistic?.();
  const debounce = opts.debounceMs ?? 0;
  const now = Date.now();
  const existing = opts.coalesceKey
    ? items.find((i) => i.coalesceKey === opts.coalesceKey && i.method === opts.method && i.attempts === 0)
    : undefined;
  if (existing) {
    existing.body = { ...(existing.body ?? {}), ...(opts.body ?? {}) };
    existing.dueAt = now + debounce;
    const prev = callbacks.get(existing.id);
    callbacks.set(existing.id, {
      onSuccess: (d) => {
        prev?.onSuccess?.(d);
        opts.onSuccess?.(d);
      },
      onError: (e) => {
        prev?.onError?.(e);
        opts.onError?.(e);
      },
      rollback: () => {
        opts.rollback?.();
        prev?.rollback?.();
      },
    });
    persist();
    schedule();
    return existing.id;
  }
  const item: QueueItem = {
    id: newUuid(),
    method: opts.method,
    path: opts.path,
    body: opts.body,
    weddingId: opts.weddingId ?? null,
    coalesceKey: opts.coalesceKey,
    apply: opts.apply,
    createdAt: now,
    dueAt: now + debounce,
    attempts: 0,
  };
  callbacks.set(item.id, { onSuccess: opts.onSuccess, onError: opts.onError, rollback: opts.rollback });
  items.push(item);
  persist();
  schedule();
  return item.id;
}

function finish(item: QueueItem, data: unknown): void {
  items = items.filter((i) => i.id !== item.id);
  if (item.coalesceKey) noteVersion(item.coalesceKey, findVersion(data));
  if (item.apply) appliers.get(item.apply)?.(data, item);
  callbacks.get(item.id)?.onSuccess?.(data);
  callbacks.delete(item.id);
  if (item.weddingId) broadcast({ type: "snapshot", weddingId: item.weddingId });
}

async function send(item: QueueItem, keepalive = false): Promise<unknown> {
  let body = item.body;
  if (body && "version" in body && item.coalesceKey && latestVersion.has(item.coalesceKey)) {
    body = { ...body, version: latestVersion.get(item.coalesceKey) };
  }
  const headers: Record<string, string> = item.method === "POST" ? { "Idempotency-Key": item.id } : {};
  return rawRequest(item.method, item.path, item.method === "DELETE" ? undefined : body, headers, keepalive);
}

async function drain(): Promise<void> {
  if (draining || !leader) return;
  draining = true;
  try {
    while (items.length) {
      const now = Date.now();
      const next = items.filter((i) => i.dueAt <= now).sort((a, b) => a.createdAt - b.createdAt)[0];
      if (!next) break;
      if (typeof navigator !== "undefined" && !navigator.onLine) break;
      if (inflight.has(next.id)) break;
      inflight.add(next.id);
      try {
        const data = await send(next);
        finish(next, data);
        useSaveStatus.getState().set({ state: "saving", lastError: null });
      } catch (e) {
        const err = isApiError(e) ? e : ({ status: 0, code: "NETWORK", message: "", messageHi: "" } as ApiError);
        if (err.status === 0 || err.status >= 500) {
          next.attempts += 1;
          next.dueAt = Date.now() + Math.min(30_000, 1000 * 2 ** (next.attempts - 1));
          useSaveStatus.getState().set({ state: err.status === 0 ? "offline" : "error", lastError: err.messageHi });
          persist();
          break;
        }
        if (err.status === 409 && err.code === "VERSION_CONFLICT" && !next.mergedOnce) {
          const current = (err.details as { current?: Record<string, unknown> } | undefined)?.current;
          if (current && typeof current.version === "number") {
            // Field-level merge: fields this edit changed win; the rest take the server value.
            next.body = { ...(next.body ?? {}), version: current.version };
            if (next.coalesceKey) latestVersion.set(next.coalesceKey, current.version);
            next.mergedOnce = true;
            persist();
            continue;
          }
        }
        items = items.filter((i) => i.id !== next.id);
        const cb = callbacks.get(next.id);
        callbacks.delete(next.id);
        if (err.status === 409 && err.code === "VERSION_CONFLICT") {
          conflictHandler(next, (err.details as { current?: unknown } | undefined)?.current);
        } else {
          cb?.rollback?.();
          errorHandler(err, next);
        }
        cb?.onError?.(err);
        persist();
      } finally {
        inflight.delete(next.id);
      }
    }
  } finally {
    draining = false;
    updateStatus();
    schedule();
  }
}

/** Send everything now with keepalive (pagehide / tab hidden). Items stay stored until acknowledged. */
function flushKeepalive(): void {
  if (!leader) return;
  for (const item of items) {
    if (inflight.has(item.id)) continue;
    inflight.add(item.id);
    void send(item, true)
      .then((d) => finish(item, d))
      .then(persist)
      .catch(() => {
        /* replayed on next load; Idempotency-Key makes it safe */
      })
      .finally(() => inflight.delete(item.id));
  }
}

/** Start the queue: load stored items, elect a leader tab, wire online/leave events. */
export async function initQueue(): Promise<void> {
  items = (await idbGet<QueueItem[]>(KEYS.queue)) ?? [];
  items.forEach((i) => (i.dueAt = Date.now()));
  updateStatus();

  const becomeLeader = () => {
    leader = true;
    schedule();
  };
  if (typeof navigator !== "undefined" && "locks" in navigator) {
    void navigator.locks.request("kkb-queue", () => {
      becomeLeader();
      return new Promise<void>(() => {
        /* held for the life of the tab */
      });
    });
  } else {
    becomeLeader();
  }

  onBroadcast(async (m) => {
    if (m.type === "queue" && leader) {
      const stored = (await idbGet<QueueItem[]>(KEYS.queue)) ?? [];
      const known = new Set(items.map((i) => i.id));
      for (const s of stored) if (!known.has(s.id)) items.push(s);
      schedule();
    }
  });

  window.addEventListener("online", () => {
    items.forEach((i) => (i.dueAt = Date.now()));
    updateStatus();
    void drain();
  });
  window.addEventListener("offline", updateStatus);
  window.addEventListener("pagehide", flushKeepalive);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushKeepalive();
  });
  window.addEventListener("beforeunload", (e) => {
    if (items.length && !navigator.onLine) {
      e.preventDefault();
    }
  });
}

/** Retry everything now (save pill "Phir se"). */
export function retryNow(): void {
  items.forEach((i) => (i.dueAt = Date.now()));
  useSaveStatus.getState().set({ state: "saving", lastError: null });
  void drain();
}

export function pendingFor(weddingId: string): QueueItem[] {
  return items.filter((i) => i.weddingId === weddingId);
}
