/**
 * MSW 2 handlers for all 53 routes of backend spec section 4 (55 operations), backed
 * by the in-memory seed copy of seed/riya-ki-shaadi.json and the mock behaviour of
 * section 4.4:
 *   1. POST /solve walks queued -> running (25, 60, 90) -> succeeded over 4 s and
 *      then surfaces a plan from the seed; an event with an open hard clash ends
 *      infeasible instead.
 *   2. POST /gossip walks transcribing -> parsing -> ready over 3 s and returns two
 *      canned proposed rules plus one ambiguity ("Kaunse Gupta ji?").
 *   3. Every PUT/PATCH enforces `version` exactly like the real API (409 with the
 *      current item in details).
 *   4. `?mockFail=<CODE>` forces that error code on any route.
 */
import { http, HttpResponse } from "msw";
import { computeTableScores } from "./scores";
import { MOCK_TRACKS } from "./tracks";
import seedJson from "../../../seed/riya-ki-shaadi.json";
import {
  bumpVersion,
  contentOf,
  eventHasOpenHardClash,
  findClash,
  findEvent,
  findFamily,
  findGossip,
  findGuest,
  findPlan,
  findRule,
  findWedding,
  getDb,
  gossipStatus,
  jobMessage,
  jobProgress,
  newId,
  planSummaries,
  refreshStats,
  versionConflict,
  type MockGossip,
  type MockJob,
  type WeddingContent,
} from "./store";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const seed = seedJson as Any;
const seedGuestId = (name: string): string => seed.guests.find((g: Any) => g.name === name).id;
const SID = {
  nani: seedGuestId("Kamla Devi"),
  sharmaUncle: seedGuestId("Rakesh Sharma"),
  sureshGupta: seedGuestId("Suresh Gupta"),
  rameshGupta: seedGuestId("Ramesh Gupta"),
  pinky: seedGuestId("Priyanka Sharma"),
  bunty: seedGuestId("Abhishek Malhotra"),
};
const SEED_SANGEET = seed.events.find((e: Any) => e.type === "sangeet").id;

const ERROR_TEXT: Record<string, { message: string; messageHi: string }> = {
  VALIDATION_FAILED: { message: "Body fails the schema.", messageHi: "Form mein kuch galat hai. Dobara check karo." },
  UNAUTHENTICATED: { message: "Missing or expired token.", messageHi: "Login dobara kar lo." },
  NOT_FOUND: { message: "Unknown id or not your shaadi.", messageHi: "Yeh nahi mila." },
  VERSION_CONFLICT: { message: "This item changed since you loaded it.", messageHi: "Kisi aur ne pehle badal diya. Naya version dekh lo." },
  DUPLICATE: { message: "A shaadi with this title already exists for you.", messageHi: "Isi naam ki shaadi pehle se hai." },
  TOO_LARGE: { message: "Voice note over 5 minutes or 25 MB, or over 1,000 guests.", messageHi: "Bahut bada hai. Chhota karke bhejo." },
  RULE_INVALID: { message: "Rule refers to a guest, family or feature that does not exist.", messageHi: "Ye niyam ek aise mehmaan ka hai jo list mein nahi hai." },
  TABLE_FULL: { message: "That table is already full.", messageHi: "Ye table bhar gaya hai." },
  RATE_LIMITED: { message: "More than 3 solve jobs running for one user.", messageHi: "Pehle se seating ban rahi hai. Thoda ruko." },
  INTERNAL: { message: "Something broke on our side.", messageHi: "Server mein gadbad ho gayi. Thodi der baad try karo." },
};
const STATUS_FOR: Record<string, number> = {
  VALIDATION_FAILED: 400,
  UNAUTHENTICATED: 401,
  NOT_FOUND: 404,
  VERSION_CONFLICT: 409,
  DUPLICATE: 409,
  TOO_LARGE: 413,
  RULE_INVALID: 422,
  TABLE_FULL: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

const ok = (body: Any, status = 200) => HttpResponse.json(body, { status });
const fail = (code: string, details: Any = {}) =>
  HttpResponse.json(
    {
      error: {
        code,
        message: ERROR_TEXT[code]?.message ?? code,
        messageHi: ERROR_TEXT[code]?.messageHi ?? code,
        details,
      },
    },
    { status: STATUS_FOR[code] ?? 400 },
  );
const notFound = () => fail("NOT_FOUND");
type FailResponse = ReturnType<typeof fail>;
const nowIso = () => new Date().toISOString();

/** Section 4.4 mock rule 4: `?mockFail=<code>` forces that error. */
function forcedFail(request: Request): FailResponse | null {
  const code = new URL(request.url).searchParams.get("mockFail");
  if (!code) return null;
  return fail(code);
}

async function readBody(request: Request): Promise<Any> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function paginate(items: Any[], request: Request): { items: Any[]; nextCursor: string | null } {
  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 200) || 200, 1), 500);
  const cursor = url.searchParams.get("cursor");
  const start = cursor ? Number(cursor) || 0 : 0;
  const slice = items.slice(start, start + limit);
  return { items: slice, nextCursor: start + limit < items.length ? String(start + limit) : null };
}

const lockCheck = (item: Any | undefined, body: Any): FailResponse | null => {
  const conflict = versionConflict(item, body?.version);
  return conflict ? fail("VERSION_CONFLICT", conflict) : null;
};

const applyAndBump = (item: Any, patch: Any, fields: string[]) => {
  for (const f of fields) if (patch?.[f] !== undefined) item[f] = patch[f];
  bumpVersion(item);
};

const EVENT_LABELS: Record<string, [string, string]> = {
  haldi: ["Haldi", "हल्दी"],
  mehendi: ["Mehendi", "मेहंदी"],
  dholki: ["Dholki", "ढोलकी"],
  sangeet: ["Sangeet", "संगीत"],
  cocktail: ["Cocktail", "कॉकटेल"],
  shaadi: ["Shaadi", "शादी"],
  reception: ["Reception", "रिसेप्शन"],
  custom: ["Custom", "कस्टम"],
};

const avatarFor = (ageGroup = "adult", gender = "x") => ({
  elder: gender === "m" ? "dada" : "dadi",
  adult: gender === "m" ? "papa" : "mummy",
  young: gender === "m" ? "ladka" : "ladki",
  child: gender === "m" ? "munna" : "munni",
}[ageGroup] ?? "mummy");

function defaultLayout(): Any {
  return {
    hall: { widthM: 30, heightM: 20, shape: "rect", indoor: true },
    tables: [],
    features: [{ id: newId("ftr"), type: "door", x: 15, y: 20, radiusM: null, label: "Main door" }],
    computedAt: nowIso(),
    version: 1,
  };
}

function newEvent(type: string, order: number, patch: Any = {}): Any {
  const [label, labelHi] = EVENT_LABELS[type] ?? EVENT_LABELS.custom;
  return {
    id: newId("evt"), type, label: patch.label ?? label, labelHi: patch.labelHi ?? labelHi,
    date: patch.date ?? null, startTime: patch.startTime ?? null, order: patch.order ?? order,
    currentPlanId: null,
    stats: { invited: 0, attending: 0, seated: 0, openClashes: 0 },
    version: 1, createdAt: nowIso(), updatedAt: nowIso(),
  };
}

function emptyContent(): WeddingContent {
  return {
    events: [], guests: [], families: [], rules: [],
    rsvps: {}, layouts: {}, plans: {}, currentPlans: {}, clashes: [], gossip: [], jobs: [], exports: [],
  };
}

/* ================================================================== jobs & plans */

function startJob(wid: string, eid: string, mode: "fresh" | "repair", basePlanId: string | null): MockJob {
  const c = contentOf(wid)!;
  const running = c.jobs.find((j) => j.eventId === eid && jobProgress(j).status !== "terminal");
  if (running) return running;
  const job: MockJob = {
    id: newId("job"), weddingId: wid, eventId: eid, mode, basePlanId, startedAt: Date.now(),
  };
  c.jobs.push(job);
  return job;
}

/** First plan for an event with no plan yet: attending guests, family by family, into this event's tables. */
function greedyAssignments(c: WeddingContent, eid: string): Record<string, Any> {
  const tables: Any[] = c.layouts[eid]?.tables ?? [];
  const rsvp: Record<string, string> = (c.rsvps as Any)[eid] ?? {};
  const guests: Any[] = [...c.guests].filter((g: Any) => rsvp[g.id] === "yes")
    .sort((a: Any, b: Any) => String(a.familyId ?? a.id).localeCompare(String(b.familyId ?? b.id)));
  const out: Record<string, Any> = {};
  const fill: Record<string, number> = {};
  let ti = 0;
  for (const g of guests) {
    while (ti < tables.length && (fill[tables[ti].id] ?? 0) >= tables[ti].capacity) ti++;
    if (ti >= tables.length) break;
    const t = tables[ti];
    out[g.id] = { tableId: t.id, seat: fill[t.id] ?? 0, locked: false, notified: false, notifiedAt: null };
    fill[t.id] = (fill[t.id] ?? 0) + 1;
  }
  return out;
}

function materializePlan(job: MockJob): string {
  const c = contentOf(job.weddingId)!;
  if (job.donePlanId) return job.donePlanId;
  const eid = job.eventId;
  const base = c.currentPlans[eid] ?? null;
  const plans = (c.plans[eid] ??= []);
  const maxVersionNo = plans.reduce((m: number, p: Any) => Math.max(m, p.versionNo ?? 0), 0);
  const plan = structuredClone(base ?? {
    id: newId("pln"), eventId: eid, assignments: greedyAssignments(c, eid), unseated: [],
    score: { total: 90, softSatisfied: 44, softTotal: 47, warmthMet: 14, warmthNeeded: 14 },
    violations: [], tablesView: [], origin: "solver",
  });
  if (!base) plan.tablesView = rebuildTablesView(c, eid, plan);
  plan.id = newId("pln");
  plan.eventId = eid;
  plan.versionNo = maxVersionNo + 1;
  plan.basedOnPlanId = base?.id ?? null;
  plan.origin = job.mode === "repair" ? "repair" : "solver";
  plan.version = 1;
  plan.createdAt = nowIso();
  plan.updatedAt = nowIso();
  plan.diff = job.mode === "repair" ? buildRepairDiff(c, eid, plan) : null;
  plans.push(plan);
  c.currentPlans[eid] = plan;
  const event = findEvent(c, eid);
  if (event) event.currentPlanId = plan.id;
  job.donePlanId = plan.id;
  refreshStats(job.weddingId);
  return plan.id;
}

/** The demo repair story: 3 tables change, 0 notified guests move (section 7.3/7.4). */
function buildRepairDiff(c: WeddingContent, eid: string, plan: Any): Any {
  const assignments = plan.assignments ?? {};
  const movable = Object.entries(assignments).filter(([, a]: Any) => !a.notified && !a.locked);
  const tableIds = (c.layouts[eid]?.tables ?? []).map((t: Any) => t.id);
  const moved = movable.slice(0, 3).map(([gid, a]: Any) => {
    const toTableId = tableIds.find((t: string) => t !== a.tableId) ?? a.tableId;
    a.tableId = toTableId;
    return { guestId: gid, fromTableId: assignments[gid]?.tableId ?? toTableId, toTableId };
  });
  const touched = new Set<string>();
  for (const m of moved) { touched.add(m.fromTableId); touched.add(m.toTableId); }
  plan.tablesView = rebuildTablesView(c, eid, plan);
  return {
    moved,
    added: Object.keys(assignments).length > 0 ? [] : [],
    removed: [],
    tablesChanged: Math.max(touched.size, moved.length ? 3 : 0),
    notifiedMoved: moved.filter((m: Any) => assignments[m.guestId]?.notified).length,
  };
}

function rebuildTablesView(c: WeddingContent, eid: string, plan: Any): Any[] {
  const layout = c.layouts[eid];
  if (!layout) return [];
  return layout.tables.map((t: Any) => {
    const guestIds = Object.entries(plan.assignments ?? {})
      .filter(([, a]: Any) => a.tableId === t.id)
      .map(([gid]) => gid);
    return {
      tableId: t.id, guestIds,
      fill: guestIds.length, capacity: t.capacity, warmth: t.warmth,
      flags: [t.warmth >= 70 ? "warm" : null, t.noise <= 35 ? "quiet" : null, t.accessible ? "accessible" : null].filter(Boolean),
    };
  });
}

function jobPayload(job: MockJob): Any {
  const c = contentOf(job.weddingId)!;
  const p = jobProgress(job);
  if (p.status !== "terminal") {
    return { id: job.id, weddingId: job.weddingId, eventId: job.eventId, mode: job.mode, status: p.status, stage: p.stage, progress: p.progress, planId: null, clashIds: [] };
  }
  if (eventHasOpenHardClash(c, job.eventId)) {
    const openIds = c.clashes.filter((k) => k.eventId === job.eventId && k.status === "open").map((k) => k.id);
    return {
      id: job.id, weddingId: job.weddingId, eventId: job.eventId, mode: job.mode,
      status: "infeasible", stage: "saving", progress: 100, planId: null, clashIds: openIds,
      message: "Kuch niyam aapas mein takra rahe hain. Pehle clash theek karo!",
      messageEn: "Some rules conflict with each other; clear the clash first.",
    };
  }
  const planId = materializePlan(job);
  const plan = c.currentPlans[job.eventId];
  const msg = jobMessage(job.mode, plan?.diff?.tablesChanged ?? 3, plan?.diff?.notifiedMoved ?? 0);
  return {
    id: job.id, weddingId: job.weddingId, eventId: job.eventId, mode: job.mode,
    status: "succeeded", stage: "saving", progress: 100, planId, clashIds: [],
    stats: {
      solveMs: 3820, objective: 1840,
      moves: plan?.diff?.moved?.length ?? 0,
      tablesChanged: plan?.diff?.tablesChanged ?? 3,
      softSatisfied: plan?.score?.softSatisfied ?? 44, softTotal: plan?.score?.softTotal ?? 47,
    },
    message: msg.message, messageEn: msg.messageEn,
  };
}

/* ================================================================== gossip */

function ensureGossipReady(note: MockGossip, c: WeddingContent): void {
  if (note.proposedRules) return;
  const ruleAId = newId("con");
  const ruleBId = newId("con");
  const cannedLatin =
    note.kind === "text" && note.text
      ? note.text
      : "Sharma uncle ko Gupta ji se door rakhna, aur Nani ko heater ke paas.";
  note.transcriptLatin = cannedLatin;
  note.transcript = "शर्मा अंकल को गुप्ता जी से दूर रखना, और नानी को हीटर के पास।";
  note.languageCode = "hi-IN";
  note.highlights = [{ start: 0, end: 12, guestId: SID.sharmaUncle }];
  const ruleA = {
    id: ruleAId, type: "apart", strength: "hard", weight: 100,
    subjects: [{ kind: "guest", id: SID.sharmaUncle }, { kind: "guest", id: null }],
    target: null, scope: note.eventScope ?? { allEvents: true },
    source: { kind: "gossip", gossipId: note.id, quote: "Sharma uncle ko Gupta ji se door rakhna" },
    status: "proposed", confidence: 0.92,
    reasonText: "Sharma uncle aur Gupta ji alag tables par",
    reasonTextEn: "Keep Sharma uncle and Gupta ji at different tables",
    blockedBy: ["amb_1"], createdAt: nowIso(), updatedAt: nowIso(), version: 1,
  };
  const ruleB = {
    id: ruleBId, type: "near_feature", strength: "soft", weight: 60,
    subjects: [{ kind: "guest", id: SID.nani }],
    target: { featureType: "heater" }, scope: note.eventScope ?? { allEvents: true },
    source: { kind: "gossip", gossipId: note.id, quote: "Nani ko heater ke paas" },
    status: "proposed", confidence: 0.9,
    reasonText: "Nani ke ghutne kharab hain, heater ke paas",
    reasonTextEn: "Nani's knees are bad; keep her near the heater",
    createdAt: nowIso(), updatedAt: nowIso(), version: 1,
  };
  note.proposedRules = [ruleA, ruleB];
  note.ambiguities = [{
    id: "amb_1", mention: "Gupta ji", quote: "Gupta ji se door",
    candidates: [
      { guestId: SID.sureshGupta, name: "Suresh Gupta", score: 0.81 },
      { guestId: SID.rameshGupta, name: "Ramesh Gupta", score: 0.79 },
    ],
    blocksRuleIds: [ruleAId], allowCreateGuest: false,
  }];
  note.proposedRuleIds = [ruleAId, ruleBId];
  c.rules.push(ruleA, ruleB);
}

function gossipPayload(note: MockGossip, c: WeddingContent): Any {
  const status = gossipStatus(note);
  if (status === "ready") ensureGossipReady(note, c);
  const storedRules = note.proposedRuleIds?.map((id) => findRule(c, id)).filter(Boolean) ?? [];
  return {
    id: note.id, kind: note.kind, status, languageCode: status === "ready" ? note.languageCode : null,
    s3Key: note.s3Key ?? null, durationSec: note.durationSec ?? null,
    transcript: status === "ready" ? note.transcript : null,
    transcriptLatin: status === "ready" ? note.transcriptLatin : null,
    text: note.text ?? null,
    highlights: status === "ready" ? note.highlights : [],
    proposedRuleIds: note.proposedRuleIds ?? [],
    proposedRules: status === "ready" ? storedRules : [],
    ambiguities: status === "ready" ? note.ambiguities : [],
    eventScope: note.eventScope ?? null,
    version: note.version, createdAt: note.createdAt, updatedAt: note.updatedAt,
  };
}

/* ================================================================== clash options */

function applyClashOption(wid: string, clash: Any, optionId: string): void {
  const c = contentOf(wid)!;
  const layout = c.layouts[clash.eventId];
  if (optionId === "opt_add_heater" && layout) {
    const chameli = layout.tables.find((t: Any) => t.label === "Chameli") ?? layout.tables[0];
    layout.features.push({
      id: newId("ftr"), type: "heater",
      x: (chameli?.x ?? 10) + 1, y: (chameli?.y ?? 7) + 1, radiusM: null, label: "Angithi (mock)",
    });
    computeTableScores(layout.hall, layout.tables, layout.features);
    bumpVersion(layout);
  }
  if (optionId === "opt_soften") {
    const rule = findRule(c, clash.ruleIds?.[0]);
    if (rule) { rule.strength = "soft"; rule.weight = 60; bumpVersion(rule); }
  }
  if (optionId === "opt_bigger_table" && layout) {
    const gulab = layout.tables.find((t: Any) => t.label === "Gulab") ?? layout.tables[0];
    if (gulab) { gulab.capacity = 14; gulab.shape = "rect"; }
    bumpVersion(layout);
  }
  clash.status = "resolved";
  clash.resolvedOptionId = optionId;
  bumpVersion(clash);
  refreshStats(wid);
}

function clashIsSoft(c: WeddingContent, clash: Any): boolean {
  return !(clash.ruleIds ?? []).some((cid: string) => {
    const r = findRule(c, cid);
    return !!r && r.status === "active" && r.strength === "hard";
  });
}

/* ================================================================== handlers */

export const handlers = [
  /* ---------------------------------------------------- 1. health */
  http.get("/v1/health", () => ok({ status: "ok", time: nowIso() })),

  /* ---------------------------------------------------- 2-3. ui state */
  http.get("/v1/me/ui-state", ({ request }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    return ok({ uiState: getDb().uiState });
  }),
  http.put("/v1/me/ui-state", async ({ request }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const body = await readBody(request);
    const state = getDb().uiState;
    const conflict = lockCheck(state, body);
    if (conflict) return conflict;
    for (const key of ["lastRoute", "lastWeddingId", "lastEventIdByWedding", "jukebox", "dismissedTips", "activeJobs", "prefs"]) {
      if (body[key] !== undefined) state[key] = body[key];
    }
    bumpVersion(state);
    return ok({ uiState: state });
  }),

  /* ---------------------------------------------------- 4-10. weddings */
  http.get("/v1/weddings", ({ request }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    return ok(paginate(getDb().weddings, request));
  }),
  http.post("/v1/weddings", async ({ request }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const body = await readBody(request);
    const blank = String(body?.blank ?? "").trim().replace(/\s*ki\s+Shaadi$/i, "");
    if (!blank) return fail("VALIDATION_FAILED", { fields: [{ path: "blank", issue: "must be 1-40 characters" }] });
    const title = `${blank} ki Shaadi`;
    if (getDb().weddings.some((w) => w.title === title)) return fail("DUPLICATE");
    const wid = newId("wed");
    const wedding = {
      id: wid, blank, title,
      date: body.date ?? null, city: body.city ?? null,
      sides: body.sides ?? { ladkewale: { label: "Ladkewale" }, ladkiwale: { label: "Ladkiwale" } },
      coverAvatar: body.coverAvatar ?? null, ownerId: "mock-user",
      stats: { guests: 0, events: (body.events ?? []).length, openClashes: 0, seatedPct: 0 },
      version: 1, createdAt: nowIso(), updatedAt: nowIso(),
    };
    const content = emptyContent();
    (body.events ?? []).forEach((type: string, i: number) => {
      const event = newEvent(type, i);
      content.events.push(event);
      content.rsvps[event.id] = {};
      content.layouts[event.id] = defaultLayout();
    });
    getDb().weddings.push(wedding);
    getDb().content[wid] = content;
    return ok({ wedding, events: content.events }, 201);
  }),
  http.get("/v1/weddings/:wid", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const wedding = findWedding(wid);
    const c = contentOf(wid);
    if (!wedding || !c) return notFound();
    return ok({ wedding, events: c.events });
  }),
  http.patch("/v1/weddings/:wid", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const wedding = findWedding(wid);
    const c = contentOf(wid);
    if (!wedding || !c) return notFound();
    const body = await readBody(request);
    const conflict = lockCheck(wedding, body);
    if (conflict) return conflict;
    applyAndBump(wedding, body, ["blank", "date", "city", "sides", "coverAvatar"]);
    wedding.blank = String(wedding.blank).replace(/\s*ki\s+Shaadi$/i, "");
    wedding.title = `${wedding.blank} ki Shaadi`;
    refreshStats(wid);
    return ok({ wedding, events: c.events });
  }),
  http.delete("/v1/weddings/:wid", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const db = getDb();
    const idx = db.weddings.findIndex((w) => w.id === wid);
    if (idx < 0) return notFound();
    db.weddings.splice(idx, 1);
    delete db.content[wid];
    return ok({ ok: true, purgeAfter: new Date(Date.now() + 7 * 86400_000).toISOString() });
  }),
  http.post("/v1/weddings/:wid/duplicate", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const wedding = findWedding(wid);
    const c = contentOf(wid);
    if (!wedding || !c) return notFound();
    const newWid = newId("wed");
    const copy = structuredClone(wedding);
    copy.id = newWid;
    copy.blank = `${wedding.blank} (copy)`;
    copy.title = `${copy.blank} ki Shaadi`;
    copy.version = 1;
    copy.createdAt = nowIso();
    copy.updatedAt = nowIso();
    const content = emptyContent();
    const eventIdMap: Record<string, string> = {};
    const guestIdMap: Record<string, string> = {};
    const familyIdMap: Record<string, string> = {};
    const tableIdMap: Record<string, string> = {};
    for (const f of c.families) { familyIdMap[f.id] = newId("fam"); }
    for (const g of c.guests) { guestIdMap[g.id] = newId("gst"); }
    for (const e of c.events) { eventIdMap[e.id] = newId("evt"); }
    for (const layout of Object.values(c.layouts)) {
      for (const t of layout.tables) tableIdMap[t.id] = newId("tbl");
    }
    for (const e of c.events) {
      const ev = structuredClone(e);
      ev.id = eventIdMap[e.id];
      ev.currentPlanId = null;
      ev.version = 1;
      content.events.push(ev);
      content.rsvps[ev.id] = Object.fromEntries(
        Object.entries(c.rsvps[e.id] ?? {}).map(([gid, st]) => [guestIdMap[gid] ?? gid, st as string]),
      );
      const layout = structuredClone(c.layouts[e.id]);
      for (const t of layout.tables) t.id = tableIdMap[t.id];
      for (const f of layout.features) f.id = newId("ftr");
      layout.version = 1;
      content.layouts[ev.id] = layout;
    }
    for (const f of c.families) {
      const fam = structuredClone(f);
      fam.id = familyIdMap[f.id];
      fam.headGuestId = f.headGuestId ? guestIdMap[f.headGuestId] : null;
      fam.version = 1;
      content.families.push(fam);
    }
    for (const g of c.guests) {
      const gst = structuredClone(g);
      gst.id = guestIdMap[g.id];
      gst.familyId = g.familyId ? familyIdMap[g.familyId] : null;
      gst.version = 1;
      content.guests.push(gst);
    }
    for (const r of c.rules) {
      const rule = structuredClone(r);
      rule.id = newId("con");
      rule.subjects = (r.subjects ?? []).map((s: Any) => ({
        kind: s.kind,
        id: s.kind === "guest" ? guestIdMap[s.id] ?? s.id : familyIdMap[s.id] ?? s.id,
      }));
      if (rule.target?.tableId) rule.target.tableId = tableIdMap[rule.target.tableId] ?? rule.target.tableId;
      if (rule.scope?.eventIds) rule.scope = { eventIds: rule.scope.eventIds.map((id: string) => eventIdMap[id] ?? id) };
      rule.version = 1;
      content.rules.push(rule);
    }
    getDb().weddings.push(copy);
    getDb().content[newWid] = content;
    refreshStats(newWid);
    return ok({
      wedding: copy,
      copied: { guests: content.guests.length, families: content.families.length, rules: content.rules.length, layouts: Object.keys(content.layouts).length, plans: 0 },
    }, 201);
  }),
  http.get("/v1/weddings/:wid/snapshot", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const wedding = findWedding(wid);
    const c = contentOf(wid);
    if (!wedding || !c) return notFound();
    return ok({
      wedding,
      events: c.events,
      guests: c.guests,
      families: c.families,
      rules: c.rules,
      rsvps: c.rsvps,
      layouts: c.layouts,
      currentPlans: c.currentPlans,
      openClashes: c.clashes.filter((k) => k.status === "open"),
      serverTime: nowIso(),
    });
  }),

  /* ---------------------------------------------------- 11-14. events */
  http.post("/v1/weddings/:wid/events", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const body = await readBody(request);
    const event = newEvent(body?.type ?? "custom", c.events.length, body);
    c.events.push(event);
    c.rsvps[event.id] = {};
    c.layouts[event.id] = defaultLayout();
    refreshStats(wid);
    return ok({ event }, 201);
  }),
  http.patch("/v1/weddings/:wid/events/:eid", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    const event = c && findEvent(c, String(params.eid));
    if (!c || !event) return notFound();
    const body = await readBody(request);
    const conflict = lockCheck(event, body);
    if (conflict) return conflict;
    applyAndBump(event, body, ["label", "labelHi", "date", "startTime", "order"]);
    c.events.sort((a: Any, b: Any) => (a.order ?? 0) - (b.order ?? 0));
    refreshStats(wid);
    return ok({ event });
  }),
  http.delete("/v1/weddings/:wid/events/:eid", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const eid = String(params.eid);
    const idx = c.events.findIndex((e) => e.id === eid);
    if (idx < 0) return notFound();
    c.events.splice(idx, 1);
    delete c.layouts[eid];
    delete c.rsvps[eid];
    delete c.plans[eid];
    delete c.currentPlans[eid];
    c.clashes = c.clashes.filter((k) => k.eventId !== eid);
    refreshStats(wid);
    return ok({ ok: true });
  }),
  http.post("/v1/weddings/:wid/events/:eid/duplicate", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const eid = String(params.eid);
    const source = findEvent(c, eid);
    if (!source) return notFound();
    const copy = newEvent(source.type, c.events.length, {
      label: `${source.label} (copy)`, labelHi: source.labelHi, date: source.date, startTime: source.startTime,
    });
    c.events.push(copy);
    const layout = structuredClone(c.layouts[eid]);
    for (const t of layout.tables) t.id = newId("tbl");
    for (const f of layout.features) f.id = newId("ftr");
    layout.version = 1;
    c.layouts[copy.id] = layout;
    c.rsvps[copy.id] = structuredClone(c.rsvps[eid] ?? {});
    refreshStats(wid);
    return ok({ event: copy }, 201);
  }),

  /* ---------------------------------------------------- 15-20. guests */
  http.get("/v1/weddings/:wid/guests", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const url = new URL(request.url);
    let items = c.guests;
    const familyId = url.searchParams.get("familyId");
    const side = url.searchParams.get("side");
    const q = url.searchParams.get("q")?.toLowerCase();
    if (familyId) items = items.filter((g) => g.familyId === familyId);
    if (side) items = items.filter((g) => g.side === side);
    if (q) items = items.filter((g) => g.name.toLowerCase().includes(q) || (g.aliases ?? []).some((a: string) => a.toLowerCase().includes(q)));
    return ok(paginate(items, request));
  }),
  http.post("/v1/weddings/:wid/guests", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const body = await readBody(request);
    const inputs = body?.guests ?? [];
    if (!Array.isArray(inputs) || inputs.length === 0 || inputs.length > 200) return fail("VALIDATION_FAILED");
    if (c.guests.length + inputs.length > 1000) return fail("TOO_LARGE");
    const created: Any[] = [];
    const defaultRulesCreated: string[] = [];
    for (const input of inputs) {
      const ageGroup = input.ageGroup ?? "adult";
      const gender = input.gender ?? "x";
      const guest = {
        id: newId("gst"), name: input.name, aliases: input.aliases ?? [], relation: input.relation ?? null,
        side: input.side ?? "both", familyId: input.familyId ?? null,
        avatar: input.avatar ?? avatarFor(ageGroup, gender),
        ageGroup, gender,
        needs: {
          wheelchair: !!input.needs?.wheelchair,
          warmSeat: ageGroup === "elder" || !!input.needs?.warmSeat,
          quietSeat: ageGroup === "elder" || !!input.needs?.quietSeat,
          nearExit: !!input.needs?.nearExit,
        },
        diet: input.diet ?? null, phone: input.phone ?? null, notes: input.notes ?? null,
        version: 1, createdAt: nowIso(), updatedAt: nowIso(),
      };
      c.guests.push(guest);
      created.push(guest);
      for (const [eid, status] of Object.entries(input.rsvp ?? {})) {
        (c.rsvps[eid] ??= {})[guest.id] = status as string;
      }
      if (ageGroup === "child") {
        const rule = {
          id: newId("con"), type: "kids_with_family", strength: "soft", weight: 50,
          subjects: input.familyId ? [{ kind: "family", id: input.familyId }] : [{ kind: "guest", id: guest.id }],
          target: null, scope: { allEvents: true }, source: { kind: "manual" }, status: "active",
          reasonText: "Bacche apne parivaar ke saath", reasonTextEn: "Children sit with their family",
          createdAt: nowIso(), updatedAt: nowIso(), version: 1,
        };
        c.rules.push(rule);
        defaultRulesCreated.push(rule.id);
      }
    }
    refreshStats(wid);
    return ok({ guests: created, defaultRulesCreated }, 201);
  }),
  http.post("/v1/weddings/:wid/guests/import-url", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    if (!contentOf(wid)) return notFound();
    const body = await readBody(request);
    if ((body?.sizeBytes ?? 0) > 25 * 1024 * 1024) return fail("TOO_LARGE");
    const key = `guests/${wid}/import-${newId("upl")}.csv`;
    return ok({
      uploadUrl: `https://kkb-media-mock.s3.ap-south-1.amazonaws.com/${key}?X-Amz-Signature=mock`,
      s3Key: key, expiresIn: 300,
    });
  }),
  http.post("/v1/weddings/:wid/guests/import", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const body = await readBody(request);
    const rows = [
      { name: "Tara Singh", aliases: ["Tara bua"], side: "ladkiwale", ageGroup: "elder", gender: "f", wheelchair: false, phone: null, rsvp: {} },
      { name: "Vikram Bose", aliases: [], side: "ladkewale", ageGroup: "adult", gender: "m", wheelchair: false, phone: null, rsvp: {} },
      { name: "", aliases: [], side: "ladkewale", ageGroup: "adult", gender: "m", wheelchair: false, phone: null, rsvp: {} },
    ];
    const preview = rows.map((row, i) => ({
      row: i + 2, guest: row, errors: row.name ? [] : [`row ${i + 2}: name is missing`],
    }));
    const columnsDetected = {
      name: "Full Name", aliases: "Known As", side: "Side", family: "Khandaan",
      age_group: "Age Group", gender: "Gender", wheelchair: "Wheelchair", phone: "Phone",
    };
    if (!body?.commit) return ok({ preview, columnsDetected });
    const created: Any[] = [];
    for (const row of preview.filter((p) => p.errors.length === 0)) {
      const guest = {
        id: newId("gst"), name: row.guest.name, aliases: row.guest.aliases, relation: null,
        side: row.guest.side, familyId: null, avatar: avatarFor(row.guest.ageGroup, row.guest.gender),
        ageGroup: row.guest.ageGroup, gender: row.guest.gender,
        needs: { wheelchair: row.guest.wheelchair, warmSeat: row.guest.ageGroup === "elder", quietSeat: row.guest.ageGroup === "elder", nearExit: false },
        diet: null, phone: row.guest.phone, notes: null, version: 1, createdAt: nowIso(), updatedAt: nowIso(),
      };
      c.guests.push(guest);
      created.push(guest);
    }
    refreshStats(wid);
    return ok({ guests: created, defaultRulesCreated: [], skipped: preview.filter((p) => p.errors.length > 0) });
  }),
  http.patch("/v1/weddings/:wid/guests/:gid", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    const guest = c && findGuest(c, String(params.gid));
    if (!c || !guest) return notFound();
    const body = await readBody(request);
    const conflict = lockCheck(guest, body);
    if (conflict) return conflict;
    applyAndBump(guest, body, ["name", "aliases", "relation", "side", "familyId", "avatar", "ageGroup", "needs", "diet", "phone", "notes"]);
    return ok({ guest });
  }),
  http.delete("/v1/weddings/:wid/guests/:gid", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const gid = String(params.gid);
    const idx = c.guests.findIndex((g) => g.id === gid);
    if (idx < 0) return notFound();
    c.guests.splice(idx, 1);
    for (const statuses of Object.values(c.rsvps)) delete statuses[gid];
    const removedFromPlans: string[] = [];
    for (const [eid, plan] of Object.entries(c.currentPlans)) {
      if (plan.assignments?.[gid]) {
        delete plan.assignments[gid];
        plan.tablesView = rebuildTablesView(c, eid, plan);
        bumpVersion(plan);
        removedFromPlans.push(plan.id);
      }
    }
    const flaggedRuleIds = c.rules
      .filter((r) => (r.subjects ?? []).some((s: Any) => s.kind === "guest" && s.id === gid))
      .map((r) => r.id);
    refreshStats(wid);
    return ok({ ok: true, removedFromPlans, flaggedRuleIds });
  }),

  /* ---------------------------------------------------- 21-22. families */
  http.get("/v1/weddings/:wid/families", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    return ok(paginate(c.families, request));
  }),
  http.post("/v1/weddings/:wid/families", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const body = await readBody(request);
    if (body?.headGuestId && !findGuest(c, body.headGuestId)) return fail("RULE_INVALID");
    const family = {
      id: newId("fam"), name: body?.name ?? "Naya khandaan", side: body?.side ?? "both",
      headGuestId: body?.headGuestId ?? null, keepTogether: body?.keepTogether ?? "prefer",
      version: 1, createdAt: nowIso(), updatedAt: nowIso(),
    };
    c.families.push(family);
    refreshStats(wid);
    return ok({ family }, 201);
  }),
  http.patch("/v1/weddings/:wid/families/:fid", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    const family = c && findFamily(c, String(params.fid));
    if (!c || !family) return notFound();
    const body = await readBody(request);
    const conflict = lockCheck(family, body);
    if (conflict) return conflict;
    applyAndBump(family, body, ["name", "side", "headGuestId", "keepTogether"]);
    return ok({ family });
  }),
  http.delete("/v1/weddings/:wid/families/:fid", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const fid = String(params.fid);
    const idx = c.families.findIndex((f) => f.id === fid);
    if (idx < 0) return notFound();
    c.families.splice(idx, 1);
    const guestsDetached = c.guests.filter((g) => g.familyId === fid).length;
    for (const g of c.guests) if (g.familyId === fid) g.familyId = null;
    refreshStats(wid);
    return ok({ ok: true, guestsDetached });
  }),

  /* ---------------------------------------------------- 23-24. rsvps */
  http.get("/v1/weddings/:wid/events/:eid/rsvps", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const eid = String(params.eid);
    if (!findEvent(c, eid)) return notFound();
    const statuses = c.rsvps[eid] ?? {};
    const statusFilter = new URL(request.url).searchParams.get("status");
    const items = Object.entries(statuses)
      .filter(([, st]) => !statusFilter || st === statusFilter)
      .map(([guestId, status]) => ({ guestId, status, respondedAt: status === "pending" ? null : nowIso(), lateAdd: false }));
    return ok(paginate(items, request));
  }),
  http.put("/v1/weddings/:wid/events/:eid/rsvps", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const eid = String(params.eid);
    const event = findEvent(c, eid);
    if (!event) return notFound();
    const body = await readBody(request);
    const statuses = (c.rsvps[eid] ??= {});
    let added = 0;
    let removed = 0;
    for (const u of body?.updates ?? []) {
      if (!findGuest(c, u.guestId)) return notFound();
      const before = statuses[u.guestId] ?? "pending";
      if (before !== "yes" && u.status === "yes") added += 1;
      if (before === "yes" && u.status !== "yes") removed += 1;
      statuses[u.guestId] = u.status;
    }
    const planExisted = !!event.currentPlanId;
    refreshStats(wid);
    return ok({
      ok: true, updated: (body?.updates ?? []).length,
      planStale: planExisted && (added > 0 || removed > 0),
      delta: { added, removed }, newClashIds: [],
    });
  }),

  /* ---------------------------------------------------- 25-27. layout */
  http.get("/v1/weddings/:wid/events/:eid/layout", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const layout = c.layouts[String(params.eid)];
    if (!layout) return notFound();
    return ok({ layout });
  }),
  http.put("/v1/weddings/:wid/events/:eid/layout", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const eid = String(params.eid);
    const layout = c.layouts[eid];
    if (!layout) return notFound();
    const body = await readBody(request);
    const conflict = lockCheck(layout, body);
    if (conflict) return conflict;
    const before = structuredClone(layout);
    layout.hall = body.hall ?? layout.hall;
    layout.tables = body.tables ?? layout.tables;
    layout.features = body.features ?? layout.features;
    computeTableScores(layout.hall, layout.tables, layout.features);
    layout.computedAt = nowIso();
    bumpVersion(layout);
    const affectedPlans: Any[] = [];
    const plan = c.currentPlans[eid];
    if (plan) {
      const validIds = new Set(layout.tables.map((t: Any) => t.id));
      const capacityById = new Map(layout.tables.map((t: Any) => [t.id, t.capacity]));
      const violating = Object.entries(plan.assignments ?? {}).filter(([, a]: Any) => {
        const table = before.tables.find((t: Any) => t.id === a.tableId);
        return !validIds.has(a.tableId) || (table && (capacityById.get(a.tableId) ?? 0) < table.capacity);
      });
      affectedPlans.push({ planId: plan.id, guestsNowViolating: violating.length });
    }
    return ok({ layout, affectedPlans });
  }),
  http.post("/v1/weddings/:wid/events/:eid/layout/preview-scores", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const body = await readBody(request);
    const tables = computeTableScores(body.hall ?? { indoor: true }, body.tables ?? [], body.features ?? []);
    return ok({ tables: tables.map((t: Any) => ({ id: t.id, warmth: t.warmth, noise: t.noise, distanceToExit: t.distanceToExit })) });
  }),

  /* ---------------------------------------------------- 28-32. rules */
  http.get("/v1/weddings/:wid/rules", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const url = new URL(request.url);
    const eid = url.searchParams.get("eventId");
    const status = url.searchParams.get("status");
    let items = c.rules;
    if (eid) {
      items = items.filter((r) => r.scope?.allEvents || (r.scope?.eventIds ?? []).includes(eid));
    }
    if (status) items = items.filter((r) => r.status === status);
    return ok(paginate(items, request));
  }),
  http.post("/v1/weddings/:wid/rules", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const body = await readBody(request);
    for (const s of body?.subjects ?? []) {
      const known = s.kind === "guest" ? !!findGuest(c, s.id) : !!findFamily(c, s.id);
      if (!known) return fail("RULE_INVALID");
    }
    if (body?.target?.tableId) {
      const layout = Object.values(c.layouts).find((l: Any) => l.tables.some((t: Any) => t.id === body.target.tableId));
      if (!layout) return fail("RULE_INVALID");
    }
    const rule = {
      id: newId("con"), type: body.type, strength: body.strength ?? "soft",
      weight: body.weight ?? (body.strength === "hard" ? 100 : 50),
      subjects: body.subjects ?? [], target: body.target ?? null,
      scope: body.scope ?? { allEvents: true }, source: body.source ?? { kind: "manual" },
      status: body.status === "proposed" ? "proposed" : "active",
      ...(typeof body.confidence === "number" ? { confidence: body.confidence } : {}),
      reasonText: body.reasonText ?? "", reasonTextEn: body.reasonTextEn ?? "",
      createdAt: nowIso(), updatedAt: nowIso(), version: 1,
    };
    c.rules.push(rule);
    return ok({ rule }, 201);
  }),
  http.post("/v1/weddings/:wid/rules/confirm", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const body = await readBody(request);
    const confirmed: string[] = [];
    const rejected: string[] = [];
    for (const id of body?.confirm ?? []) {
      const rule = findRule(c, id);
      if (rule) { rule.status = "active"; rule.blockedBy = undefined; bumpVersion(rule); confirmed.push(id); }
    }
    for (const id of body?.reject ?? []) {
      const idx = c.rules.findIndex((r) => r.id === id);
      if (idx >= 0) { c.rules.splice(idx, 1); rejected.push(id); }
    }
    return ok({ confirmed, rejected });
  }),
  http.patch("/v1/weddings/:wid/rules/:cid", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    const rule = c && findRule(c, String(params.cid));
    if (!c || !rule) return notFound();
    const body = await readBody(request);
    const conflict = lockCheck(rule, body);
    if (conflict) return conflict;
    applyAndBump(rule, body, ["type", "strength", "weight", "subjects", "target", "scope", "status", "reasonText", "reasonTextEn"]);
    return ok({ rule });
  }),
  http.delete("/v1/weddings/:wid/rules/:cid", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const cid = String(params.cid);
    const idx = c.rules.findIndex((r) => r.id === cid);
    if (idx < 0) return notFound();
    c.rules.splice(idx, 1);
    return ok({ ok: true });
  }),

  /* ---------------------------------------------------- 33-37. gossip */
  http.post("/v1/weddings/:wid/gossip/upload-url", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    if (!contentOf(wid)) return notFound();
    const body = await readBody(request);
    if ((body?.durationSec ?? 0) > 300) return fail("TOO_LARGE");
    const gossipId = newId("gsp");
    const ext = String(body?.contentType ?? "audio/webm").split("/")[1]?.replace("mpeg", "mp3") ?? "webm";
    const s3Key = `voice/${wid}/${gossipId}.${ext}`;
    return ok({
      uploadUrl: `https://kkb-media-mock.s3.ap-south-1.amazonaws.com/${s3Key}?X-Amz-Signature=mock`,
      s3Key, gossipId, expiresIn: 300,
    });
  }),
  http.get("/v1/weddings/:wid/gossip", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const items = [...c.gossip].reverse().map((g) => ({
      id: g.id, kind: g.kind, status: gossipStatus(g), languageCode: null,
      s3Key: g.s3Key ?? null, durationSec: g.durationSec ?? null,
      proposedRuleIds: gossipStatus(g) === "ready" ? (g.proposedRuleIds ?? []) : [],
      version: g.version, createdAt: g.createdAt, updatedAt: g.updatedAt,
    }));
    return ok(paginate(items, request));
  }),
  http.post("/v1/weddings/:wid/gossip", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const body = await readBody(request);
    if (body?.kind === "text" && String(body?.text ?? "").length > 4000) return fail("VALIDATION_FAILED");
    const note: MockGossip = {
      id: body?.gossipId ?? newId("gsp"),
      kind: body?.kind === "voice" ? "voice" : "text",
      status: body?.kind === "voice" ? "transcribing" : "parsing",
      s3Key: body?.s3Key ?? null,
      durationSec: null,
      text: body?.text ?? null,
      eventScope: body?.eventScope ?? { allEvents: true },
      createdAt: nowIso(), updatedAt: nowIso(), version: 1,
    };
    c.gossip.push(note);
    return ok({ gossip: { id: note.id, status: note.status } }, 202);
  }),
  http.get("/v1/weddings/:wid/gossip/:gsid", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    const note = c && findGossip(c, String(params.gsid));
    if (!c || !note) return notFound();
    return ok({ gossip: gossipPayload(note, c) });
  }),
  http.post("/v1/weddings/:wid/gossip/:gsid/resolve", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    const note = c && findGossip(c, String(params.gsid));
    if (!c || !note) return notFound();
    const body = await readBody(request);
    for (const answer of body?.answers ?? []) {
      const amb = (note.ambiguities ?? []).find((a: Any) => a.id === answer.ambiguityId);
      if (!amb) continue;
      let resolvedId: string | null = null;
      if (answer.guestId) {
        resolvedId = answer.guestId;
        const guest = findGuest(c, answer.guestId);
        if (guest && !guest.aliases.includes(amb.mention)) guest.aliases.push(amb.mention);
      } else if (answer.createGuest) {
        const guest = {
          id: newId("gst"), name: answer.createGuest.name ?? amb.mention, aliases: [amb.mention],
          relation: amb.mention, side: answer.createGuest.side ?? "both", familyId: null,
          avatar: /nani|dadi|aunty/i.test(amb.mention) ? "dadi" : "papa",
          ageGroup: "adult", gender: /nani|dadi|aunty/i.test(amb.mention) ? "f" : "m",
          needs: { wheelchair: false, warmSeat: false, quietSeat: false, nearExit: false },
          diet: null, phone: null, notes: null, version: 1, createdAt: nowIso(), updatedAt: nowIso(),
        };
        c.guests.push(guest);
        resolvedId = guest.id;
      }
      for (const rid of amb.blocksRuleIds ?? []) {
        const rule = findRule(c, rid);
        const mirror = (note.proposedRules ?? []).find((r: Any) => r.id === rid);
        if (resolvedId) {
          for (const target of [rule, mirror]) {
            if (!target) continue;
            target.subjects = (target.subjects ?? []).map((s: Any) => (s.id === null ? { kind: "guest", id: resolvedId } : s));
            target.blockedBy = undefined;
            if (target === mirror) target.status = "proposed";
          }
        } else {
          const idx = c.rules.findIndex((r) => r.id === rid);
          if (idx >= 0) c.rules.splice(idx, 1);
          note.proposedRules = (note.proposedRules ?? []).filter((r: Any) => r.id !== rid);
      note.proposedRuleIds = (note.proposedRuleIds ?? []).filter((id: string) => id !== rid);
        }
      }
      note.ambiguities = (note.ambiguities ?? []).filter((a: Any) => a.id !== amb.id);
    }
    note.updatedAt = nowIso();
    note.version += 1;
    refreshStats(wid);
    return ok({ gossip: gossipPayload(note, c) });
  }),

  /* ---------------------------------------------------- 38-39. solve */
  http.post("/v1/weddings/:wid/events/:eid/solve", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const eid = String(params.eid);
    const event = findEvent(c, eid);
    if (!event) return notFound();
    const body = await readBody(request);
    const runningJobs = Object.values(getDb().content).flatMap((wc) => wc.jobs)
      .filter((j) => jobProgress(j).status !== "terminal").length;
    if (runningJobs >= 3) return fail("RATE_LIMITED");
    const mode = body?.mode === "repair" ? "repair" : "fresh";
    const basePlanId = mode === "repair" ? (body?.basePlanId ?? event.currentPlanId ?? null) : null;
    const job = startJob(wid, eid, mode, basePlanId);
    return ok({ job: { id: job.id, status: "queued", progress: 0 } }, 202);
  }),
  http.get("/v1/jobs/:jobId", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const jobId = String(params.jobId);
    const job = Object.values(getDb().content).flatMap((wc) => wc.jobs).find((j) => j.id === jobId);
    if (!job) return notFound();
    return ok({ job: jobPayload(job) });
  }),

  /* ---------------------------------------------------- 40-46. plans */
  http.get("/v1/weddings/:wid/events/:eid/plans", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const eid = String(params.eid);
    if (!findEvent(c, eid)) return notFound();
    const summaries = [...planSummaries(c, eid)].reverse();
    return ok(paginate(summaries, request));
  }),
  http.get("/v1/weddings/:wid/events/:eid/plans/:pid", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const eid = String(params.eid);
    const plan = findPlan(c, eid, String(params.pid));
    if (!plan) return notFound();
    return ok({ plan });
  }),
  http.post("/v1/weddings/:wid/events/:eid/plans/:pid/moves", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const eid = String(params.eid);
    const plan = findPlan(c, eid, String(params.pid));
    if (!plan) return notFound();
    const body = await readBody(request);
    const conflict = lockCheck(plan, body);
    if (conflict) return conflict;
    const layout = c.layouts[eid];
    const fillByTable = new Map<string, number>(
      layout.tables.map((t: Any) => [t.id, Object.values(plan.assignments ?? {}).filter((a: Any) => a.tableId === t.id).length]),
    );
    const newViolations: Any[] = [];
    const newClashIds: string[] = [];
    // Check capacity after all moves together, so a swap between two full tables is allowed.
    {
      const finalFill = new Map(fillByTable);
      for (const move of body?.moves ?? []) {
        const prev = plan.assignments?.[move.guestId]?.tableId ?? null;
        if (prev) finalFill.set(prev, (finalFill.get(prev) ?? 1) - 1);
        finalFill.set(move.toTableId, (finalFill.get(move.toTableId) ?? 0) + 1);
      }
      for (const t of layout.tables) {
        if ((finalFill.get(t.id) ?? 0) > t.capacity) return fail("TABLE_FULL", { tableId: t.id, capacity: t.capacity });
      }
    }
    for (const move of body?.moves ?? []) {
      if (!findGuest(c, move.guestId)) return notFound();
      const table = layout.tables.find((t: Any) => t.id === move.toTableId);
      if (!table) return notFound();
      const fill = fillByTable.get(move.toTableId) ?? 0;
      const previous = plan.assignments?.[move.guestId]?.tableId ?? null;
      if (previous) fillByTable.set(previous, Math.max(0, (fillByTable.get(previous) ?? 1) - 1));
      fillByTable.set(move.toTableId, fill + 1);
      plan.assignments ??= {};
      plan.assignments[move.guestId] = {
        tableId: move.toTableId, seat: move.seat ?? null,
        locked: plan.assignments[move.guestId]?.locked ?? false,
        notified: plan.assignments[move.guestId]?.notified ?? false,
        notifiedAt: plan.assignments[move.guestId]?.notifiedAt ?? null,
      };
      // A hard apart rule broken by the drag becomes a manual_move clash (route 42 contract).
      // Check everyone already at the target table, not just the first person there.
      const tableMates = Object.entries(plan.assignments)
        .filter(([gid, a]: Any) => gid !== move.guestId && a.tableId === move.toTableId)
        .map(([gid]) => gid);
      let occupant: [string] | undefined;
      const apartRule = c.rules.find((r: Any) => {
        if (!(r.type === "apart" && r.strength === "hard" && r.status === "active")) return false;
        const ids = (r.subjects ?? []).filter((s: Any) => s.kind === "guest").map((s: Any) => s.id);
        if (!ids.includes(move.guestId)) return false;
        const mate = tableMates.find((gid) => ids.includes(gid));
        if (mate) occupant = [mate];
        return !!mate;
      });
      if (apartRule && occupant) {
        const nameOf = (gid: string) => {
          const g: Any = findGuest(c, gid);
          return (g?.aliases?.[0] as string | undefined) ?? g?.name ?? "Mehmaan";
        };
        const a1 = nameOf(move.guestId), a2 = nameOf(occupant[0]);
        newViolations.push({
          ruleId: apartRule.id, strength: "hard", guestIds: [move.guestId, occupant[0]],
          headline: `${a1} aur ${a2} ek hi table par!`,
          headlineEn: `${a1} and ${a2} are at the same table!`,
        });
        plan.violations = [...(plan.violations ?? []).filter((v: Any) => v.ruleId !== apartRule.id), { ruleId: apartRule.id, guestIds: [move.guestId, occupant[0]] }];
        const clash = {
          id: newId("clh"), eventId: eid, status: "open", kind: "manual_move",
          headline: `${a1} aur ${a2} ek hi table par!`,
          headlineEn: `${a1} and ${a2} are at the same table!`,
          explanation: "The move you made broke a hard apart rule.",
          explanationEn: "The move you made broke a hard apart rule.",
          ruleIds: [apartRule.id], guestIds: [move.guestId, occupant[0]],
          options: [
            { id: "opt_undo", label: "Move wapas kar do", labelEn: "Undo the move", effect: "Restores the previous table", effectEn: "Restores the previous table", cost: "low", recommended: true },
            { id: "opt_move_other", label: "Doosre vyakti ko hatao", labelEn: "Move the other person instead", effect: "Moves the other guest to the nearest free table", effectEn: "Moves the other guest to the nearest free table", cost: "medium" },
            { id: "opt_soften", label: "Niyam narm kar do", labelEn: "Soften the rule", effect: "Turns the apart rule soft with weight 80", effectEn: "Turns the apart rule soft with weight 80", cost: "medium" },
          ],
          resolvedOptionId: null, detectedBy: "manual_move",
          createdAt: nowIso(), updatedAt: nowIso(), version: 1,
        };
        c.clashes.push(clash);
        newClashIds.push(clash.id);
      }
    }
    plan.origin = "manual";
    plan.tablesView = rebuildTablesView(c, eid, plan);
    bumpVersion(plan);
    refreshStats(wid);
    return ok({ plan, newViolations, newClashIds });
  }),
  http.post("/v1/weddings/:wid/events/:eid/plans/:pid/activate", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const eid = String(params.eid);
    const plan = findPlan(c, eid, String(params.pid));
    const event = findEvent(c, eid);
    if (!plan || !event) return notFound();
    event.currentPlanId = plan.id;
    c.currentPlans[eid] = plan;
    bumpVersion(event);
    refreshStats(wid);
    return ok({ plan, currentPlanId: plan.id });
  }),
  http.post("/v1/weddings/:wid/events/:eid/plans/:pid/notify", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const eid = String(params.eid);
    const plan = findPlan(c, eid, String(params.pid));
    if (!plan) return notFound();
    const body = await readBody(request);
    const targets = body?.all
      ? Object.keys(plan.assignments ?? {})
      : (body?.guestIds ?? []).filter((gid: string) => plan.assignments?.[gid]);
    const notified: string[] = [];
    const stamp = nowIso();
    for (const gid of targets) {
      plan.assignments[gid].notified = true;
      plan.assignments[gid].notifiedAt = stamp;
      notified.push(gid);
    }
    bumpVersion(plan);
    refreshStats(wid);
    return ok({ plan, notified });
  }),
  http.post("/v1/weddings/:wid/events/:eid/plans/:pid/lock", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const eid = String(params.eid);
    const plan = findPlan(c, eid, String(params.pid));
    if (!plan) return notFound();
    const body = await readBody(request);
    for (const gid of body?.guestIds ?? []) {
      if (plan.assignments?.[gid]) plan.assignments[gid].locked = !!body?.locked;
    }
    bumpVersion(plan);
    return ok({ plan });
  }),
  http.get("/v1/weddings/:wid/events/:eid/plans/:pid/diff", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const eid = String(params.eid);
    const a = findPlan(c, eid, String(params.pid));
    const against = new URL(request.url).searchParams.get("against") ?? "current";
    const b = findPlan(c, eid, against);
    if (!a || !b) return notFound();
    const idsA = new Set(Object.keys(a.assignments ?? {}));
    const idsB = new Set(Object.keys(b.assignments ?? {}));
    const moved = [...idsA].filter((gid) => idsB.has(gid) && a.assignments[gid].tableId !== b.assignments[gid].tableId)
      .map((gid) => ({ guestId: gid, fromTableId: b.assignments[gid].tableId, toTableId: a.assignments[gid].tableId }));
    const touched = new Set<string>();
    for (const m of moved) { touched.add(m.fromTableId); touched.add(m.toTableId); }
    return ok({
      diff: {
        moved,
        added: [...idsA].filter((gid) => !idsB.has(gid)),
        removed: [...idsB].filter((gid) => !idsA.has(gid)),
        tablesChanged: touched.size,
        notifiedMoved: moved.filter((m) => a.assignments[m.guestId]?.notified).length,
      },
    });
  }),

  /* ---------------------------------------------------- 47-50. clashes */
  http.get("/v1/weddings/:wid/clashes", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const url = new URL(request.url);
    const eid = url.searchParams.get("eventId");
    const status = url.searchParams.get("status") ?? "open";
    let items = c.clashes.filter((k) => k.status === status);
    if (eid) items = items.filter((k) => k.eventId === eid);
    return ok(paginate(items, request));
  }),
  http.get("/v1/weddings/:wid/clashes/:clid", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    const clash = c && findClash(c, String(params.clid));
    if (!c || !clash) return notFound();
    return ok({ clash });
  }),
  http.post("/v1/weddings/:wid/clashes/:clid/resolve", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    const clash = c && findClash(c, String(params.clid));
    if (!c || !clash) return notFound();
    const body = await readBody(request);
    const option = (clash.options ?? []).find((o: Any) => o.id === body?.optionId);
    if (!option) return notFound();
    applyClashOption(wid, clash, option.id);
    let jobId: string | null = null;
    if (body?.thenRepair) {
      const job = startJob(wid, clash.eventId, "repair", findEvent(c, clash.eventId)?.currentPlanId ?? null);
      jobId = job.id;
    }
    return ok({ clash, cascadeResolved: [], ...(jobId ? { jobId } : {}) });
  }),
  http.post("/v1/weddings/:wid/clashes/:clid/ignore", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    const clash = c && findClash(c, String(params.clid));
    if (!c || !clash) return notFound();
    if (!clashIsSoft(c, clash)) return fail("RULE_INVALID");
    clash.status = "ignored";
    bumpVersion(clash);
    refreshStats(wid);
    return ok({ clash });
  }),

  /* ---------------------------------------------------- 51-52. exports */
  http.post("/v1/weddings/:wid/events/:eid/exports", async ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const wid = String(params.wid);
    const c = contentOf(wid);
    if (!c) return notFound();
    const eid = String(params.eid);
    if (!findEvent(c, eid)) return notFound();
    const body = await readBody(request);
    const exp = {
      id: newId("xpo"), weddingId: wid, eventId: eid,
      format: body?.format ?? "pdf_chart", status: "queued", url: null, createdAt: nowIso(),
    };
    c.exports.push(exp);
    return ok({ export: exp }, 202);
  }),
  http.get("/v1/weddings/:wid/exports/:xid", ({ request, params }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    const c = contentOf(String(params.wid));
    if (!c) return notFound();
    const exp = c.exports.find((e) => e.id === String(params.xid));
    if (!exp) return notFound();
    const elapsed = Date.now() - Date.parse(exp.createdAt);
    if (elapsed >= 2000) {
      exp.status = "succeeded";
      const ext = exp.format === "csv" ? "csv" : exp.format === "whatsapp_text" ? "txt" : "pdf";
      exp.url = `https://kkb-media-mock.s3.ap-south-1.amazonaws.com/exports/${exp.weddingId}/${exp.id}.${ext}?X-Amz-Signature=mock`;
    }
    return ok({ export: exp });
  }),

  /* ---------------------------------------------------- 53. tracks */
  http.get("/v1/tracks", ({ request }) => {
    const forced = forcedFail(request);
    if (forced) return forced;
    return ok({ tracks: MOCK_TRACKS });
  }),
];

/** The seeded demo wedding and its Sangeet id, exported for tests and fixtures. */
export const MOCK_SEED = {
  weddingId: seed.wedding.id,
  sangeetEventId: SEED_SANGEET,
  guestIds: SID,
};
