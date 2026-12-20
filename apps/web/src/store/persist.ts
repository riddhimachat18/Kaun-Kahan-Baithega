/** IndexedDB cache (spec 9.1 layer 2): last snapshot per shaadi, the weddings list and the mutation queue. */
import { createStore, get, set, del } from "idb-keyval";

const store = typeof indexedDB !== "undefined" ? createStore("kkb-cache", "kv") : undefined;

export async function idbGet<T>(key: string): Promise<T | undefined> {
  if (!store) return undefined;
  try {
    return await get<T>(key, store);
  } catch {
    return undefined;
  }
}

export async function idbSet(key: string, value: unknown): Promise<void> {
  if (!store) return;
  try {
    await set(key, value, store);
  } catch {
    /* quota or private mode: the server stays the source of truth */
  }
}

export async function idbDel(key: string): Promise<void> {
  if (!store) return;
  try {
    await del(key, store);
  } catch {
    /* ignore */
  }
}

export const KEYS = {
  weddings: "weddings",
  snapshot: (wid: string) => `snapshot:${wid}`,
  queue: "queue",
};
