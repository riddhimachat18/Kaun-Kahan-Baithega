/**
 * In-memory mock database for the MSW handlers, seeded from seed/riya-ki-shaadi.json
 * (backend spec section 4.4) and holding every runtime-created wedding. PUT/PATCH
 * version enforcement, ?mockFail=<code> forcing and the job/gossip progress clocks
 * all live here so every handler stays small.
 */
import seedJson from "../../../seed/riya-ki-shaadi.json";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export interface MockJob {
  id: string;
  weddingId: string;
  eventId: string;
  mode: "fresh" | "repair";
  basePlanId: string | null;
  startedAt: number;
  donePlanId?: string;
}

export interface MockGossip {
  id: string;
  kind: "voice" | "text";
  status: string;
  s3Key?: string | null;
  durationSec?: number | null;
  languageCode?: string | null;
  transcript?: string;
  transcriptLatin?: string;
  text?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  proposedRules?: Any[];
  proposedRuleIds?: string[];
  eventScope?: Any;
  ambiguities?: Any[];
  highlights?: Any[];
}

export interface MockExport {
  id: string;
  weddingId: string;
  eventId: string;
  format: string;
  status: string;
  url: string | null;
  createdAt: string;
}

export interface WeddingContent {
  events: Any[];
  guests: Any[];
  families: Any[];
  rules: Any[];
  rsvps: Record<string, Record<string, string>>;
  layouts: Record<string, Any>;
  plans: Record<string, Any[]>;
  currentPlans: Record<string, Any>;
  clashes: Any[];
  gossip: MockGossip[];
  jobs: MockJob[];
  exports: MockExport[];
}

export interface MockDb {
  uiState: Any;
  weddings: Any[];
  content: Record<string, WeddingContent>;
  idCounter: number;
}

const seed = seedJson as Any;

function cloneContent(): WeddingContent {
  const c = seed;
  return {
    events: structuredClone(c.events),
    guests: structuredClone(c.guests),
    families: structuredClone(c.families),
    rules: structuredClone(c.rules),
    rsvps: structuredClone(c.rsvps),
    layouts: structuredClone(c.layouts),
    plans: structuredClone(c.plans),
    currentPlans: structuredClone(c.currentPlans),
    clashes: structuredClone(c.openClashes),
    gossip: [],
    jobs: [],
    exports: [],
  };
}

export const SEED_WEDDING_ID = seed.wedding.id;

let db: MockDb = makeDb();

function makeDb(): MockDb {
  const content = cloneContent();
  return {
    uiState: {
      lastRoute: `/shaadi/${SEED_WEDDING_ID}/sangeet/seating`,
      lastWeddingId: SEED_WEDDING_ID,
      lastEventIdByWedding: {},
      jukebox: { trackId: "dhol-baraat", positionSec: 42, playing: false, volume: 0.6 },
      dismissedTips: ["guest-import-hint"],
      activeJobs: [],
      prefs: { sound: true, reducedMotion: false, lang: "hinglish" },
      version: 3,
      updatedAt: new Date().toISOString(),
    },
    weddings: [structuredClone(seed.wedding)],
    content: { [SEED_WEDDING_ID]: content },
    idCounter: 0,
  };
}

export function getDb(): MockDb {
  return db;
}

/** Re-clones the seed; used by Vitest between tests. */
export function resetMockDb(): void {
  db = makeDb();
}

/* ------------------------------------------------------------------ ids */

export function newId(prefix: string): string {
  db.idCounter += 1;
  const tail = String(db.idCounter).padStart(6, "0");
  return `${prefix}_MOCK${tail}KKBKKB`;
}

/* ------------------------------------------------------------------ accessors */

export function findWedding(wid: string): Any | undefined {
  return db.weddings.find((w) => w.id === wid);
}

export function contentOf(wid: string): WeddingContent | undefined {
  return db.content[wid];
}

export function findEvent(c: WeddingContent, eid: string): Any | undefined {
  return c.events.find((e: Any) => e.id === eid);
}

export function findGuest(c: WeddingContent, gid: string): Any | undefined {
  return c.guests.find((g: Any) => g.id === gid);
}

export function findFamily(c: WeddingContent, fid: string): Any | undefined {
  return c.families.find((f: Any) => f.id === fid);
}

export function findRule(c: WeddingContent, cid: string): Any | undefined {
  return c.rules.find((r: Any) => r.id === cid);
}

export function findClash(c: WeddingContent, clid: string): Any | undefined {
  return c.clashes.find((k: Any) => k.id === clid);
}

export function findGossip(c: WeddingContent, gsid: string): MockGossip | undefined {
  return c.gossip.find((g) => g.id === gsid);
}

export function findPlan(c: WeddingContent, eid: string, pid: string): Any | undefined {
  const plans = c.plans[eid] ?? [];
  if (pid === "current") {
    const currentId = findEvent(c, eid)?.currentPlanId;
    return plans.find((p: Any) => p.id === currentId);
  }
  return plans.find((p: Any) => p.id === pid);
}

export function planSummaries(c: WeddingContent, eid: string): Any[] {
  return (c.plans[eid] ?? []).map((p: Any) => ({
    id: p.id,
    eventId: p.eventId,
    versionNo: p.versionNo,
    basedOnPlanId: p.basedOnPlanId,
    origin: p.origin,
    scoreTotal: p.score?.total ?? null,
    notifiedCount: Object.values(p.assignments ?? {}).filter((a: Any) => a.notified).length,
    createdAt: p.createdAt,
  }));
}

/* ------------------------------------------------------------------ stats */

export function refreshStats(wid: string): void {
  const w = findWedding(wid);
  const c = contentOf(wid);
  if (!w || !c) return;
  for (const e of c.events) {
    const statuses = c.rsvps[e.id] ?? {};
    const attending = Object.values(statuses).filter((s) => s === "yes").length;
    const seated = e.currentPlanId ? Object.keys(c.currentPlans[e.id]?.assignments ?? {}).length : 0;
    e.stats = {
      invited: c.guests.length,
      attending,
      seated,
      openClashes: c.clashes.filter((k) => k.eventId === e.id && k.status === "open").length,
    };
    e.updatedAt = new Date().toISOString();
  }
  const sangeetish = c.events.find((e: Any) => e.currentPlanId);
  const seatedAll = Object.keys(sangeetish ? c.currentPlans[sangeetish.id]?.assignments ?? {} : {}).length;
  const attendingAll = sangeetish
    ? Object.values(c.rsvps[sangeetish.id] ?? {}).filter((s) => s === "yes").length
    : 0;
  w.stats = {
    guests: c.guests.length,
    events: c.events.length,
    openClashes: c.clashes.filter((k) => k.status === "open").length,
    seatedPct: attendingAll ? Math.round((seatedAll / attendingAll) * 100) : 0,
  };
  w.updatedAt = new Date().toISOString();
}

/* ------------------------------------------------------------------ version locking */

export function bumpVersion(item: { version: number; updatedAt: string }): void {
  item.version = (item.version ?? 1) + 1;
  item.updatedAt = new Date().toISOString();
}

/**
 * Optimistic-lock check shared by every PUT/PATCH handler (section 4.4 mock rule 3).
 * Returns null when the body's version matches; otherwise the 409 payload builder.
 */
export function versionConflict(item: Any | undefined, bodyVersion: unknown): { current: Any } | null {
  if (!item || bodyVersion === undefined || bodyVersion === null) return null;
  if (Number(bodyVersion) === Number(item.version)) return null;
  return { current: item };
}

/* ------------------------------------------------------------------ job clock (mock rule 1) */

export function eventHasOpenHardClash(c: WeddingContent, eid: string): boolean {
  const open = c.clashes.filter((k) => k.eventId === eid && k.status === "open");
  return open.some((k) =>
    (k.ruleIds ?? []).some((cid: string) => {
      const r = findRule(c, cid);
      return !!r && r.status === "active" && r.strength === "hard";
    }),
  );
}

export interface JobProgress {
  status: string;
  stage: string;
  progress: number;
}

/** queued -> running (25, 60, 90) -> terminal, over 4 seconds. */
export function jobProgress(job: MockJob, now = Date.now()): JobProgress {
  const elapsed = now - job.startedAt;
  if (elapsed < 1000) return { status: "queued", stage: "validating", progress: 0 };
  if (elapsed < 2000) return { status: "running", stage: "validating", progress: 25 };
  if (elapsed < 3000) return { status: "running", stage: "building", progress: 60 };
  if (elapsed < 4000) return { status: "running", stage: "solving", progress: 90 };
  return { status: "terminal", stage: "saving", progress: 100 };
}

/** The repair template message of section 7.3 for the seeded demo numbers. */
export function jobMessage(mode: string, tablesChanged: number, notifiedMoved: number): { message: string; messageEn: string } {
  if (mode === "repair" && notifiedMoved === 0) {
    return {
      message: `Sirf ${tablesChanged} tables mein badlaav hua, baaki sab apni jagah par hain!`,
      messageEn: `Only ${tablesChanged} tables changed; everyone else kept their seat.`,
    };
  }
  if (notifiedMoved > 0) {
    return {
      message: `${notifiedMoved} aise mehmaanon ki seat badli jinhe pehle bata diya tha. Unhe phir se batana hoga!`,
      messageEn: `${notifiedMoved} notified guests had to move; tell them again!`,
    };
  }
  return {
    message: "Sab baith gaye! Har mehmaan ki seat pakki hai.",
    messageEn: "Everyone is seated; every guest has a place.",
  };
}

/* ------------------------------------------------------------------ gossip clock (mock rule 2) */

export function gossipStatus(note: MockGossip, now = Date.now()): string {
  const elapsed = now - Date.parse(note.createdAt);
  if (note.status === "failed") return "failed";
  if (elapsed < 1000) return note.kind === "voice" ? "transcribing" : "parsing";
  if (elapsed < 3000) return "parsing";
  return "ready";
}
