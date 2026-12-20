/**
 * S13 Seating Board (design 6.13): tables with avatars, unseated tray, "Bitha Do!" →
 * O3 solving show → plan or clash toast; drag & drop (dnd-kit) with allowed/forbidden
 * glow; guest popovers; lock and pakka; stale banner for late RSVP arrivals.
 * Also hosts the route for S14 Late Arrivals and S15 Diff (via nested outlet-free
 * approach: they render over this screen as overlays).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  DndContext, DragOverlay, PointerSensor, useSensor, useSensors, useDraggable,
  type DragStartEvent, type DragEndEvent,
} from "@dnd-kit/core";
import { motion, AnimatePresence } from "motion/react";
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { useWeddingParams } from "@/app/useWeddingParams";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";
import { getJson, rawRequest, isApiError } from "@/api/client";
import { mutate } from "@/api/queue";
import { useShaadiStore } from "@/store/shaadiStore";
import { cacheSnapshot } from "@/store/loaders";
import { toast } from "@/ui/toastStore";
import { TableCard } from "./seating/TableCard";
import { GuestPopover } from "./seating/GuestPopover";
import { SolvingShow } from "./seating/SolvingShow";
import type { SeatPlan } from "@/features/seatPlan";
import LateArrivals from "./LateArrivals";
import { FloorBoard } from "./seating/FloorBoard";
import { SEAT_COPY } from "./seating/copy";
import { useUiStore } from "@/store/uiStore";
import { DiffView } from "./DiffView";

export type { SeatPlan };

function usePlan(wid: string | undefined, eventId: string | undefined) {
  const snap = useShaadiStore((s) => (wid ? s.snapshots[wid] : undefined));
  const event = snap?.events.find((e) => e.id === eventId);
  const [plan, setPlan] = useState<SeatPlan | null>(null);
  useEffect(() => {
    if (!wid || !eventId) return;
    if (event?.currentPlanId) {
      void getJson<{ plan: SeatPlan }>(`/weddings/${wid}/events/${eventId}/plans/current`)
        .then((r) => setPlan(r.plan))
        .catch(() => undefined);
    } else {
      setPlan(null);
    }
  }, [wid, eventId, event?.currentPlanId]);
  return { plan, setPlan };
}

export function Seating() {
  const t = useT();
  const navigate = useNavigate();
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const showLate = params.has("late");
  const diffPid = params.get("diff");

  const { wid, eventId, snapshot } = useWeddingParams();
  const { plan, setPlan } = usePlan(wid, eventId);
  const event = snapshot?.events.find((e) => e.id === eventId);
  const layout = snapshot?.layouts[eventId ?? ""] as unknown as { tables: { id: string; label: string; capacity: number; warmth: number; noise: number; accessible: boolean }[]; features: unknown[] } | undefined;
  const patchSnapshot = useShaadiStore((s) => s.patchSnapshot);

  const [jobId, setJobId] = useState<string | null>(null);
  const [jobProgress, setJobProgress] = useState(0);
  const [jobStage, setJobStage] = useState("validating");
  const [solving, setSolving] = useState(false);
  const [staleBanner, setStaleBanner] = useState(false);
  const [draggingGuest, setDraggingGuest] = useState<string | null>(null);
  const [popoverGuest, setPopoverGuest] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);
  const [view, setView] = useState<"floor" | "cards">("floor");
  const [trayQuery, setTrayQuery] = useState("");
  const lang = useUiStore((st) => st.prefs.lang);
  const c = SEAT_COPY[lang] ?? SEAT_COPY.en;

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const attending = snapshot
    ? snapshot.guests.filter((g) => snapshot.rsvps[eventId ?? ""]?.[g.id] === "yes")
    : [];

  const unseatedIds = plan
    ? attending.filter((g) => !plan.assignments[g.id]).map((g) => g.id)
    : attending.map((g) => g.id);

  const violatingGuests = new Set(plan?.violations.flatMap((v) => v.guestIds) ?? []);

  /* ------------------------------------------------------------------ poll job */
  const pollJob = useCallback((jid: string) => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(async () => {
      try {
        const r = await getJson<{ job: { id: string; status: string; stage: string; progress: number; planId: string | null; clashIds: string[]; message?: string } }>(`/jobs/${jid}`);
        const j = r.job;
        setJobProgress(j.progress);
        setJobStage(j.stage);
        if (j.status === "succeeded" || j.status === "infeasible" || j.status === "failed") {
          if (pollRef.current) window.clearInterval(pollRef.current);
          pollRef.current = null;
          setSolving(false);
          setJobId(null);
          if (j.status === "succeeded" && j.planId && wid && eventId) {
            const pr = await getJson<{ plan: SeatPlan }>(`/weddings/${wid}/events/${eventId}/plans/current`);
            setPlan(pr.plan);
            patchSnapshot(wid, (s) => ({
              ...s,
              events: s.events.map((e) => e.id === eventId ? { ...e, currentPlanId: j.planId! } : e),
            }));
            cacheSnapshot(wid);
            if (j.message) toast({ kind: "success", title: (useUiStore.getState().prefs.lang === "en" && (j as { messageEn?: string }).messageEn) || j.message, avatar: "ladki", avatarName: "Didi" });
            // Repairs carry a diff: open S15 automatically (design 5.3 step 7).
            if (pr.plan.diff) navigate(`/shaadi/${wid}/${eventId}/seating?diff=${pr.plan.id}`);
          }
          if (j.status === "infeasible") {
            for (const clid of j.clashIds ?? []) {
              try {
                const cr = await getJson<{ clash: { headline: string; guestIds: string[] } }>(`/weddings/${wid}/clashes/${clid}`);
                const firstGid = cr.clash.guestIds[0];
                const g = snapshot?.guests.find((x) => x.id === firstGid);
                toast({
                  kind: "clash",
                  title: cr.clash.headline,
                  avatar: g?.avatar ?? "papa",
                  avatarName: g?.name ?? "Guest",
                  href: `/shaadi/${wid}/clashes/${clid}`,
                });
              } catch { /* noop */ }
            }
          }
        }
      } catch { /* keep polling */ }
    }, 1500);
  }, [wid, eventId, snapshot, patchSnapshot, setPlan]);

  /* ------------------------------------------------------------------ solve */
  const solve = async (mode: "fresh" | "repair" = "fresh") => {
    if (!wid || !eventId) return;
    setSolving(true);
    setJobProgress(0);
    setJobStage("validating");
    try {
      const r = await rawRequest<{ job: { id: string } }>(
        "POST",
        `/weddings/${wid}/events/${eventId}/solve`,
        {
          mode,
          ...(mode === "repair" && plan ? { basePlanId: plan.id } : {}),
          timeLimitSec: 20,
          options: { respectLocks: true, moveCostNotified: 1000, moveCostUnnotified: 10, allowSplitFamilies: false },
        },
      );
      setJobId(r.job.id);
      pollJob(r.job.id);
    } catch (e) {
      setSolving(false);
      if (isApiError(e)) toast({ kind: "error", title: e.messageHi, avatar: "papa", avatarName: "Papa" });
    }
  };

  useEffect(() => () => { if (pollRef.current) window.clearInterval(pollRef.current); }, []);

  /* Opening Late Arrivals with a live plan raises the stale banner (design 6.13). */
  useEffect(() => {
    if (showLate && plan) setStaleBanner(true);
  }, [showLate, plan]);

  /* ------------------------------------------------------------------ drag & drop */
  const onDragStart = ({ active }: DragStartEvent) => setDraggingGuest(String(active.id));
  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    setDraggingGuest(null);
    if (!over || !wid || !eventId || !plan) return;
    const gid = String(active.id);
    const toTableId = String(over.id);
    const tableInfo = layout?.tables.find((tb) => tb.id === toTableId);
    if (!tableInfo) return;
    const fromTableId = plan.assignments[gid]?.tableId ?? null;
    if (fromTableId === toTableId) return;
    const seatedThere = Object.entries(plan.assignments).filter(([, a]) => a.tableId === toTableId);
    // Full table: swap with someone there who isn't locked (only when the dragged guest already has a seat).
    let swapWith: string | null = null;
    if (seatedThere.length >= tableInfo.capacity) {
      const candidate = fromTableId ? [...seatedThere].reverse().find(([, a]) => !a.locked) : undefined;
      if (!candidate) {
        toast({ kind: "error", title: t("error.TABLE_FULL"), avatar: "papa", avatarName: "Papa" });
        return;
      }
      swapWith = candidate[0];
    }
    // optimistic
    const prevAssignments = plan.assignments;
    setPlan((prev) => prev ? { ...prev, assignments: {
      ...prev.assignments,
      [gid]: { tableId: toTableId, seat: null, locked: false, notified: prev.assignments[gid]?.notified ?? false, notifiedAt: null },
      ...(swapWith && fromTableId ? { [swapWith]: { ...prev.assignments[swapWith], tableId: fromTableId } } : {}),
    } } : prev);
    try {
      const r = await rawRequest<{
        plan: SeatPlan;
        newViolations: { ruleId: string; strength: string; guestIds: string[]; headline: string }[];
        newClashIds: string[];
      }>("POST", `/weddings/${wid}/events/${eventId}/plans/${plan.id}/moves`, {
        version: plan.id ? undefined : 1,
        moves: [
          { guestId: gid, toTableId, seat: null },
          ...(swapWith && fromTableId ? [{ guestId: swapWith, toTableId: fromTableId, seat: null }] : []),
        ],
      });
      setPlan(r.plan);
      for (const cv of r.newViolations ?? []) {
        if (cv.strength === "hard") {
          const firstGid = cv.guestIds[0];
          const g = snapshot?.guests.find((x) => x.id === firstGid);
          toast({ kind: "clash", title: cv.headline, avatar: g?.avatar ?? "papa", avatarName: g?.name ?? "Guest", href: r.newClashIds[0] ? `/shaadi/${wid}/clashes/${r.newClashIds[0]}` : undefined });
        }
      }
    } catch (e) {
      setPlan((prev) => prev ? { ...prev, assignments: prevAssignments } : prev);
      if (isApiError(e)) toast({ kind: "error", title: e.messageHi, avatar: "papa", avatarName: "Papa" });
    }
  };

  /* ------------------------------------------------------------------ lock / notify */
  const toggleLock = (gid: string) => {
    if (!wid || !eventId || !plan) return;
    const locked = !plan.assignments[gid]?.locked;
    setPlan((prev) => prev ? { ...prev, assignments: { ...prev.assignments, [gid]: { ...prev.assignments[gid], locked } } } : prev);
    mutate({ method: "POST", path: `/weddings/${wid}/events/${eventId}/plans/${plan.id}/lock`, body: { guestIds: [gid], locked }, weddingId: wid });
  };
  const toggleNotify = (gid: string) => {
    if (!wid || !eventId || !plan) return;
    const notified = !plan.assignments[gid]?.notified;
    setPlan((prev) => prev ? { ...prev, assignments: { ...prev.assignments, [gid]: { ...prev.assignments[gid], notified } } } : prev);
    mutate({ method: "POST", path: `/weddings/${wid}/events/${eventId}/plans/${plan.id}/notify`, body: { guestIds: [gid] }, weddingId: wid });
  };

  if (!wid || !eventId || !snapshot) return null;

  /* ------------------------------------------------------------------ layout guard */
  const noHall = !layout?.tables?.length;
  if (noHall) {
    return (
      <>
        <Header title={c.title} titleHi="कौन कहाँ बैठेगा?" />
        <EventTabs />
        <div className="kkb-card relative mx-auto mt-16 max-w-md p-8 text-center">
          <MandalaCorner pos="tl" />
          <Avatar avatar="dada" name="Dada" size={88} />
          <p className="mt-3 text-md text-ink-900">{c.noHall}</p>
          <Button quirky className="mt-4" onClick={() => navigate(`/shaadi/${wid}/${eventId}/hall`)}>{c.goHall}</Button>
        </div>
        {showLate && <LateArrivals wid={wid} eventId={eventId} plan={plan} onRepair={() => { void solve("repair"); }} onClose={() => navigate(`/shaadi/${wid}/${eventId}/seating`)} />}
      </>
    );
  }

  const tables = layout.tables;
  const seatedCount = attending.length - unseatedIds.length;
  const breaks = plan?.violations.length ?? 0;
  const q = trayQuery.trim().toLowerCase();
  const trayGuests = unseatedIds
    .map((gid) => snapshot.guests.find((x) => x.id === gid))
    .filter((g): g is (typeof snapshot.guests)[number] => !!g && (!q || g.name.toLowerCase().includes(q)));

  const seatedAt = (tableId: string) =>
    Object.entries(plan?.assignments ?? {})
      .filter(([, a]) => a.tableId === tableId)
      .map(([gid]) => snapshot.guests.find((g) => g.id === gid))
      .filter(Boolean) as typeof snapshot.guests;

  const popover = popoverGuest && (() => {
    const g = snapshot.guests.find((x) => x.id === popoverGuest);
    if (!g) return null;
    return (
      <GuestPopover guestId={g.id} name={g.name} avatar={g.avatar} side={g.side}
        locked={plan?.assignments[g.id]?.locked ?? false} notified={plan?.assignments[g.id]?.notified ?? false}
        onLock={() => toggleLock(g.id)} onNotify={() => toggleNotify(g.id)} onClose={() => setPopoverGuest(null)} />
    );
  })();

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={(e) => { void onDragEnd(e); }}>
      <Header title={c.title} titleHi="कौन कहाँ बैठेगा?" />
      <EventTabs />

      <div className="space-y-3 px-4 pb-6 md:px-8">
        {/* Toolbar */}
        <div className="kkb-card-flat flex flex-wrap items-center gap-3 px-4 py-3">
          <Button quirky className="px-6" onClick={() => void solve("fresh")} disabled={solving}>
            🪄 {plan ? c.seatAgain : c.seatAll}
          </Button>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Stat label={c.seated} value={`${seatedCount}/${attending.length}`} />
            {plan && <Stat label={c.happy} value={`${plan.score.total}%`} tone="text-mehendi-600" />}
            {plan && <Stat label={c.breaks} value={String(breaks)} tone={breaks ? "text-clash-500" : "text-mehendi-600"} />}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded-full border border-gold-700" role="radiogroup" aria-label={c.view}>
              {(["floor", "cards"] as const).map((v) => (
                <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setView(v)}
                  className={`kkb-focus px-3 py-1.5 text-xs font-semibold ${view === v ? "bg-gold-500 text-ink-900" : "text-ink-600 hover:bg-cream-100"}`}>
                  {v === "floor" ? "🗺 " + c.floor : "▦ " + c.cards}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => navigate(`/shaadi/${wid}/${eventId}/seating?late`)}
              className="kkb-focus rounded-full border border-gold-700 px-3 py-1.5 text-xs font-semibold text-ink-900 hover:bg-cream-100">
              ⏰ {c.late}
            </button>
            {plan && (
              <button type="button" onClick={() => navigate(`/shaadi/${wid}/${eventId}/export`)}
                className="kkb-focus rounded-full bg-gold-500 px-4 py-1.5 text-xs font-bold text-ink-900 shadow-pill hover:bg-gold-300">
                📲 {c.share}
              </button>
            )}
            {plan?.diff && (
              <button type="button" onClick={() => navigate(`/shaadi/${wid}/${eventId}/seating?diff=${plan.id}`)}
                className="kkb-focus rounded-full border border-gold-700 px-3 py-1.5 text-xs font-semibold text-ink-900 hover:bg-cream-100">
                🔀 {c.changes}
              </button>
            )}
          </div>
        </div>

        {/* Stale banner */}
        <AnimatePresence>
          {staleBanner && (
            <motion.div initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }}
              className="kkb-card-flat flex flex-wrap items-center gap-3 border-l-4 border-marigold-500 px-4 py-2.5 text-ink-900">
              <span aria-hidden="true">📯</span>
              <p className="flex-1 text-sm">{c.stale}</p>
              <Button quirky onClick={() => { setStaleBanner(false); void solve("repair"); }}>{c.repair}</Button>
              <Button variant="onCream" onClick={() => setStaleBanner(false)}>{c.later}</Button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex h-[calc(100vh-330px)] min-h-[460px] gap-3">
          {/* Unseated tray */}
          <aside className="kkb-card-flat flex w-64 shrink-0 flex-col p-3">
            <h2 className="font-display text-md text-ink-900">
              {unseatedIds.length ? c.notSeated(unseatedIds.length) : c.allSeated}
            </h2>
            <p className="mt-0.5 text-xs text-ink-600">{plan ? c.dragHint : c.firstHint}</p>
            {unseatedIds.length > 6 && (
              <input value={trayQuery} onChange={(e) => setTrayQuery(e.target.value)} placeholder={c.search}
                className="kkb-paper kkb-focus mt-2 w-full px-3 py-1.5 text-sm text-ink-900" />
            )}
            <div className="mt-2 flex-1 space-y-1 overflow-y-auto pr-1">
              {unseatedIds.length === 0 && (
                <div className="pt-8 text-center">
                  <Avatar avatar="ladki" name="Didi" size={64} expression="happy" />
                  <p className="mt-2 text-sm text-ink-600">{c.allSeatedBody}</p>
                </div>
              )}
              {trayGuests.map((g) => (
                <DraggableGuest key={g.id} guestId={g.id} avatar={g.avatar} name={g.name} side={g.side} disabled={!plan} />
              ))}
            </div>
          </aside>

          {/* Board */}
          <div className="relative flex-1 overflow-hidden rounded-card border border-gold-500/50 bg-velvet-900/60">
            <AnimatePresence>
              {solving && <SolvingShow progress={jobProgress} stage={jobStage} />}
            </AnimatePresence>
            {view === "floor" ? (
              <FloorBoard wid={wid} eventId={eventId} hall={(layout as unknown as { hall: { widthM: number; heightM: number } }).hall}
                tables={tables} features={(layout.features ?? []) as { id: string; type: string; x: number; y: number; label: string | null }[]}
                seatedAt={seatedAt} violating={violatingGuests} assignments={plan?.assignments ?? {}}
                popoverGuest={popoverGuest} popover={popover}
                onGuestClick={(gid) => setPopoverGuest(gid === popoverGuest ? null : gid)} onBlank={() => setPopoverGuest(null)} />
            ) : (
              <div className="h-full overflow-auto p-4" onClick={() => setPopoverGuest(null)}>
                <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))" }}>
                  {tables.map((tb) => {
                    const seated = seatedAt(tb.id);
                    const hasViolation = seated.some((g) => violatingGuests.has(g.id));
                    return (
                      <div key={tb.id} className="relative">
                        {popoverGuest && seated.some((g) => g.id === popoverGuest) && <div className="absolute left-2 top-10 z-30">{popover}</div>}
                        <TableCard tableId={tb.id} label={tb.label} capacity={tb.capacity} warmth={tb.warmth} noise={tb.noise}
                          accessible={tb.accessible} guests={seated} assignments={plan?.assignments ?? {}} hasViolation={hasViolation}
                          onGuestClick={(gid) => setPopoverGuest(gid === popoverGuest ? null : gid)} onTableClick={() => setPopoverGuest(null)} forbidden={false} />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <DragOverlay>
        {draggingGuest && (() => {
          const g = snapshot.guests.find((x) => x.id === draggingGuest);
          return g ? <Avatar avatar={g.avatar as "mummy"} name={g.name} size={44} ring={g.side as "ladkewale"} className="scale-110 shadow-red" /> : null;
        })()}
      </DragOverlay>

      {showLate && (
        <LateArrivals wid={wid} eventId={eventId} plan={plan as SeatPlan | null}
          onRepair={() => { setStaleBanner(false); void solve("repair"); }}
          onClose={() => navigate(`/shaadi/${wid}/${eventId}/seating`)} />
      )}
      {diffPid && plan && (
        <DiffView wid={wid} eventId={eventId} planId={diffPid} currentPlan={plan as SeatPlan}
          onClose={() => navigate(`/shaadi/${wid}/${eventId}/seating`)} />
      )}
    </DndContext>
  );
}

function Stat({ label, value, tone = "text-ink-900" }: { label: string; value: string; tone?: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5 rounded-full bg-cream-100 px-3 py-1">
      <b className={`kkb-num font-display text-md ${tone}`}>{value}</b>
      <span className="text-xs text-ink-600">{label}</span>
    </span>
  );
}

function DraggableGuest({ guestId, avatar, name, side, disabled }: { guestId: string; avatar: string; name: string; side: string; disabled?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: guestId, disabled });
  const sideLabel = side === "ladkewale" ? "Groom's side" : side === "ladkiwale" ? "Bride's side" : "Both sides";
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`flex items-center gap-2 rounded-input border border-transparent px-2 py-1 ${disabled ? "" : "cursor-grab"} ${isDragging ? "opacity-40" : "hover:border-gold-500 hover:bg-cream-100"}`}
      style={transform ? { transform: `translate(${transform.x}px,${transform.y}px)` } : undefined}
    >
      <Avatar avatar={avatar as "mummy"} name={name} size={34} ring={side as "ladkewale"} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-ink-900">{name}</span>
        <span className="block text-[11px] text-ink-600">{sideLabel}</span>
      </span>
    </div>
  );
}
