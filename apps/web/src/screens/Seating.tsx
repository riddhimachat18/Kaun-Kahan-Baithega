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
import { Rangoli, MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";
import { getJson, rawRequest, isApiError } from "@/api/client";
import { mutate } from "@/api/queue";
import { useShaadiStore } from "@/store/shaadiStore";
import { cacheSnapshot } from "@/store/loaders";
import { toast } from "@/ui/toastStore";
import { tableFlags } from "@/features/hallScores";
import { TableCard } from "./seating/TableCard";
import { GuestPopover } from "./seating/GuestPopover";
import { SolvingShow } from "./seating/SolvingShow";
import type { SeatPlan } from "@/features/seatPlan";
import LateArrivals from "./LateArrivals";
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
            if (j.message) toast({ kind: "success", title: j.message, avatar: "ladki", avatarName: "Didi" });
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
    const currentFill = Object.values(plan.assignments).filter((a) => a.tableId === toTableId).length;
    if (currentFill >= tableInfo.capacity) {
      toast({ kind: "error", title: t("error.TABLE_FULL"), avatar: "papa", avatarName: "Papa" });
      return;
    }
    // optimistic
    const prevAssignments = plan.assignments;
    setPlan((prev) => prev ? { ...prev, assignments: { ...prev.assignments, [gid]: { tableId: toTableId, seat: null, locked: false, notified: prev.assignments[gid]?.notified ?? false, notifiedAt: null } } } : prev);
    try {
      const r = await rawRequest<{
        plan: SeatPlan;
        newViolations: { ruleId: string; strength: string; guestIds: string[]; headline: string }[];
        newClashIds: string[];
      }>("POST", `/weddings/${wid}/events/${eventId}/plans/${plan.id}/moves`, {
        version: plan.id ? undefined : 1,
        moves: [{ guestId: gid, toTableId, seat: null }],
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
        <Header title="Kaun Kahan Baithega?" titleHi="कौन कहाँ बैठेगा?" />
        <EventTabs />
        <div className="kkb-card relative mx-auto mt-16 max-w-md p-8 text-center">
          <MandalaCorner pos="tl" />
          <Avatar avatar="dada" name="Dada" size={88} />
          <p className="mt-3 text-md text-ink-900">{t("board.noHall")}</p>
          <Button quirky className="mt-4" onClick={() => navigate(`/shaadi/${wid}/${eventId}/hall`)}>{t("board.goHall")}</Button>
        </div>
        {showLate && <LateArrivals wid={wid} eventId={eventId} plan={plan} onRepair={() => { void solve("repair"); }} onClose={() => navigate(`/shaadi/${wid}/${eventId}/seating`)} />}
      </>
    );
  }

  const tables = layout.tables;

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={(e) => { void onDragEnd(e); }}>
      <Header title="Kaun Kahan Baithega?" titleHi="कौन कहाँ बैठेगा?" />
      <EventTabs />

      {/* Top action bar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-gold-500/20 px-4 py-3 md:px-8">
        <div className="relative">
          <Rangoli size={44} spin={solving} className="opacity-80" />
          <Button quirky className="absolute inset-0 flex items-center justify-center whitespace-nowrap px-6 text-q3"
            onClick={() => void solve("fresh")} disabled={solving}>
            {t("cta.solve")}
          </Button>
        </div>
        {staleBanner && (
          <Button variant="secondary" onClick={() => void solve("repair")}>{t("cta.repair")}</Button>
        )}
        {plan && (
          <span className="rounded-full border border-gold-500/50 px-3 py-1 text-xs text-gold-300">
            Plan v{plan.versionNo} · {t("board.score")} {plan.score.total}%
          </span>
        )}
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" onClick={() => navigate(`/shaadi/${wid}/${eventId}/seating?late`)}>
            {t("board.lateArrivals")}
          </Button>
          {plan?.diff && (
            <Button variant="ghost" onClick={() => navigate(`/shaadi/${wid}/${eventId}/diff/${plan.id}`)}>
              {t("board.viewDiff")}
            </Button>
          )}
        </div>
      </div>

      {/* Stale banner */}
      <AnimatePresence>
        {staleBanner && (
          <motion.div initial={{ y: -32, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -32, opacity: 0 }}
            className="flex items-center gap-4 border-b border-marigold-500 bg-cream-50 px-6 py-3 text-ink-900">
            <span className="text-marigold-500">📯</span>
            <p className="flex-1 text-sm">{t("board.staleBanner")}</p>
            <Button quirky onClick={() => { setStaleBanner(false); void solve("repair"); }}>{t("cta.repair")}</Button>
            <Button variant="onCream" onClick={() => setStaleBanner(false)}>{t("common.cancel")}</Button>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="relative flex h-[calc(100vh-290px)] overflow-hidden">
        {/* Unseated tray */}
        <aside className="flex w-56 shrink-0 flex-col border-r border-gold-500/20 bg-velvet-900/70 overflow-y-auto p-3">
          <h2 className="mb-2 font-quirky text-sm text-gold-300">
            {unseatedIds.length > 0 ? `${unseatedIds.length} ${t("board.unseated")}` : t("board.allSeated")}
          </h2>
          {unseatedIds.length === 0 && (
            <div className="text-center pt-6">
              <Avatar avatar="munni" name="Munni" size={56} />
              <p className="mt-2 text-xs text-gold-300">{t("board.allSeated")}</p>
            </div>
          )}
          {unseatedIds.map((gid) => {
            const g = snapshot.guests.find((x) => x.id === gid);
            if (!g) return null;
            return (
              <DraggableGuest key={gid} guestId={gid} avatar={g.avatar} name={g.name} side={g.side} />
            );
          })}
        </aside>

        {/* Board */}
        <div className="relative flex-1 overflow-auto p-4">
          <AnimatePresence>
            {solving && <SolvingShow progress={jobProgress} stage={jobStage} />}
          </AnimatePresence>
          <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}>
            {tables.map((tb) => {
              const seated = Object.entries(plan?.assignments ?? {})
                .filter(([, a]) => a.tableId === tb.id)
                .map(([gid]) => snapshot.guests.find((g) => g.id === gid))
                .filter(Boolean) as typeof snapshot.guests;
              const hasViolation = plan?.violations.some((v) => seated.some((g) => v.guestIds.includes(g.id))) ?? false;
              return (
                <div key={tb.id} className="relative">
                  {popoverGuest && Object.entries(plan?.assignments ?? {}).some(([gid, a]) => gid === popoverGuest && a.tableId === tb.id) && (
                    <GuestPopover
                      guestId={popoverGuest}
                      name={snapshot.guests.find((g) => g.id === popoverGuest)?.name ?? ""}
                      avatar={snapshot.guests.find((g) => g.id === popoverGuest)?.avatar ?? "papa"}
                      side={snapshot.guests.find((g) => g.id === popoverGuest)?.side ?? "both"}
                      locked={plan?.assignments[popoverGuest]?.locked ?? false}
                      notified={plan?.assignments[popoverGuest]?.notified ?? false}
                      onLock={() => toggleLock(popoverGuest)}
                      onNotify={() => toggleNotify(popoverGuest)}
                      onClose={() => setPopoverGuest(null)}
                    />
                  )}
                  <TableCard
                    tableId={tb.id}
                    label={tb.label}
                    capacity={tb.capacity}
                    warmth={tb.warmth}
                    noise={tb.noise}
                    accessible={tb.accessible}
                    guests={seated}
                    assignments={plan?.assignments ?? {}}
                    hasViolation={hasViolation}
                    onGuestClick={(gid) => setPopoverGuest(gid === popoverGuest ? null : gid)}
                    onTableClick={() => setPopoverGuest(null)}
                    forbidden={false}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </main>

      <DragOverlay>
        {draggingGuest && (() => {
          const g = snapshot.guests.find((x) => x.id === draggingGuest);
          return g ? <Avatar avatar={g.avatar as "mummy"} name={g.name} size={44} ring={g.side as "ladkewale"} className="scale-110 shadow-red" /> : null;
        })()}
      </DragOverlay>

      {showLate && (
        <LateArrivals
          wid={wid}
          eventId={eventId}
          plan={plan as SeatPlan | null}
          onRepair={() => { setStaleBanner(false); void solve("repair"); }}
          onClose={() => navigate(`/shaadi/${wid}/${eventId}/seating`)}
        />
      )}
      {diffPid && plan && (
        <DiffView
          wid={wid}
          eventId={eventId}
          planId={diffPid}
          currentPlan={plan as SeatPlan}
          onClose={() => navigate(`/shaadi/${wid}/${eventId}/seating`)}
        />
      )}
    </DndContext>
  );
}

function DraggableGuest({ guestId, avatar, name, side }: { guestId: string; avatar: string; name: string; side: string }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: guestId });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`mb-1 flex cursor-grab items-center gap-2 rounded-full px-2 py-1 ${isDragging ? "opacity-40" : "hover:bg-velvet-600"}`}
      style={transform ? { transform: `translate(${transform.x}px,${transform.y}px)` } : undefined}
    >
      <Avatar avatar={avatar as "mummy"} name={name} size={36} ring={side as "ladkewale"} />
      <span className="text-xs text-gold-300 truncate">{name}</span>
    </div>
  );
}
