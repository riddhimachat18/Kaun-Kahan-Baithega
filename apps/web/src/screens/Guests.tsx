/**
 * S6 Mehmaan List (design 6.6): toolbar with filters and view toggle, rangoli counters
 * for the current event, the guest table with tri-state RSVP pills (route 24, debounced),
 * bulk select bar and the S7 drawer for add/edit.
 */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { useWeddingParams } from "@/app/useWeddingParams";
import { useOverlays } from "@/app/overlays";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { Rangoli, MandalaCorner } from "@/ui/motifs";
import { EarIcon, FlameIcon, DoorIcon, WheelchairIcon, PlusIcon } from "@/ui/icons";
import { useT } from "@/i18n/useT";
import { useShaadiStore } from "@/store/shaadiStore";
import { attendingCount } from "@/store/derive";
import { flipRsvp } from "@/features/rsvpQueue";
import { SIDE_LABEL, NEXT_RSVP, type RsvpStatus } from "@/features/guests";
import { GuestDrawer } from "./guests/GuestDrawer";

type View = "table" | "cards";

const NEED_ICON = { wheelchair: WheelchairIcon, warmSeat: FlameIcon, quietSeat: EarIcon, nearExit: DoorIcon } as const;
const NEEDS_OPTIONS = [
  { value: "wheelchair", label: "needs.wheelchair" },
  { value: "warmSeat", label: "needs.warm" },
  { value: "quietSeat", label: "needs.quiet" },
  { value: "nearExit", label: "needs.exit" },
] as const;

function CounterRing({ n, label }: { n: number; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <Rangoli size={34} />
      <span>
        <b className="kkb-num block font-display text-md text-ink-900">{n}</b>
        <span className="block text-xs text-ink-600">{label}</span>
      </span>
    </div>
  );
}

function RsvpPill({ status, onClick, label }: { status: RsvpStatus; onClick: () => void; label: string }) {
  const cls =
    status === "yes" ? "border-mehendi-600 text-mehendi-600" :
    status === "no" ? "border-clash-500 text-clash-500" :
    status === "maybe" ? "border-marigold-500 text-marigold-500" :
    "border-cream-200 text-ink-600";
  const glyph = status === "yes" ? "✓" : status === "no" ? "✗" : status === "maybe" ? "?" : "…";
  return (
    <motion.button
      key={status}
      type="button"
      aria-label={label}
      onClick={onClick}
      initial={{ rotateX: 180 }}
      animate={{ rotateX: 0 }}
      transition={{ duration: 0.2 }}
      className={`kkb-focus inline-block min-w-9 rounded-full border px-1.5 text-xs font-semibold ${cls}`}
    >
      {glyph}
    </motion.button>
  );
}

export function Guests() {
  const t = useT();
  const { wid, snapshot } = useWeddingParams();
  const openGuestCreate = useOverlays((s) => s.openGuestCreate);
  const openGuestEdit = useOverlays((s) => s.openGuestEdit);
  const [q, setQ] = useState("");
  const [sideFilter, setSideFilter] = useState<string | null>(null);
  const [familyFilter, setFamilyFilter] = useState<string>("");
  const [needFilter, setNeedFilter] = useState<string>("");
  const [view, setView] = useState<View>("table");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  if (!wid || !snapshot) return null;
  const events = [...snapshot.events].sort((a, b) => a.order - b.order);
  const currentEvent = events[0];
  const statuses = currentEvent ? (snapshot.rsvps[currentEvent.id] ?? {}) : {};
  const rsvpCounter = (want: RsvpStatus) => Object.values(statuses).filter((s) => s === want).length;

  const guests = useMemo(() => {
    let list = [...snapshot.guests];
    if (q) {
      const needle = q.toLowerCase();
      list = list.filter(
        (g) => g.name.toLowerCase().includes(needle) || (g.aliases ?? []).some((a) => a.toLowerCase().includes(needle)),
      );
    }
    if (sideFilter) list = list.filter((g) => g.side === sideFilter);
    if (familyFilter) list = list.filter((g) => g.familyId === familyFilter);
    if (needFilter) list = list.filter((g) => Boolean(g.needs?.[needFilter as keyof typeof g.needs]));
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [snapshot.guests, q, sideFilter, familyFilter, needFilter]);

  const toggleAll = () =>
    setSelected(selected.size === guests.length ? new Set() : new Set(guests.map((g) => g.id)));

  const bulkRsvp = (status: RsvpStatus) => {
    if (!currentEvent) return;
    for (const gid of selected) flipRsvp(wid, currentEvent.id, gid, status);
    setSelected(new Set());
  };

  const bulkFamily = (fid: string) => {
    for (const gid of selected) {
      const guest = snapshot.guests.find((g) => g.id === gid);
      if (!guest) continue;
      mutateGuestPatchFamily(wid, guest, fid);
    }
    setSelected(new Set());
  };

  const bulkDelete = () => {
    for (const gid of selected) {
      import("@/api/queue").then(({ mutate }) =>
        mutate({
          method: "DELETE",
          path: `/weddings/${wid}/guests/${gid}`,
          weddingId: wid,
          apply: "guestDeleted",
        }),
      );
    }
    setSelected(new Set());
  };

  const tableCellSide = (side: string) =>
    side === "ladkewale" ? "border-peacock-600 text-peacock-600" : side === "ladkiwale" ? "border-rani-500 text-rani-500" : "border-gold-700 text-gold-700";

  return (
    <>
      <Header title={t("guests.title")} titleHi="मेहमान" />
      <EventTabs />
      <main className="space-y-6 px-4 pb-28 md:px-8">
        <div className="kkb-card flex flex-wrap items-end justify-between gap-4 p-4">
          <div className="flex flex-wrap items-center gap-4">
            <CounterRing n={snapshot.guests.length} label={t("guests.invited")} />
            <CounterRing n={rsvpCounter("yes")} label={t("guests.yes")} />
            <CounterRing n={rsvpCounter("no")} label={t("guests.no")} />
            <CounterRing n={rsvpCounter("pending")} label={t("guests.pending")} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm text-ink-600">
              <span className="sr-only">{t("guests.search")}</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("guests.search")} className="kkb-paper kkb-focus block w-56 px-3 py-2 text-sm text-ink-900" />
            </label>
            {(["ladkewale", "ladkiwale"] as const).map((s) => (
              <button key={s} type="button" aria-pressed={sideFilter === s} onClick={() => setSideFilter(sideFilter === s ? null : s)}
                className={`kkb-focus rounded-full border px-3 py-1 text-sm ${sideFilter === s ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>
                {SIDE_LABEL[s]}
              </button>
            ))}
            <select value={familyFilter} onChange={(e) => setFamilyFilter(e.target.value)} aria-label={t("guests.family")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm text-ink-900">
              <option value="">{t("guests.family")}</option>
              {snapshot.families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <select value={needFilter} onChange={(e) => setNeedFilter(e.target.value)} aria-label={t("guests.needs")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm text-ink-900">
              <option value="">{t("guests.needs")}</option>
              {NEEDS_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
            <div className="ml-2 inline-flex overflow-hidden rounded-full border border-gold-700" role="group" aria-label={t("guests.view")}>
              {(["table", "cards"] as View[]).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                  className={`kkb-focus px-3 py-1 text-sm ${view === v ? "bg-cream-200 text-ink-900" : "text-ink-600"}`}>
                  {v === "table" ? t("guests.viewTable") : t("guests.viewCards")}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button quirky onClick={openGuestCreate}><PlusIcon size={16} /> {t("guests.add")}</Button>
          <Link to={`/shaadi/${wid}/guests/import`} className="kkb-focus inline-flex items-center">
            <Button variant="secondary">{t("guests.bulk")}</Button>
          </Link>
        </div>

        {snapshot.guests.length === 0 ? (
          <div className="kkb-card relative mx-auto max-w-md p-8 text-center">
            <MandalaCorner pos="tl" />
            <Avatar avatar="munna" name="Munna" size={88} />
            <p className="mt-3 text-md text-ink-900">{t("guests.empty")}</p>
            <Button quirky className="mt-4" onClick={openGuestCreate}>{t("guests.add")}</Button>
          </div>
        ) : view === "table" ? (
          <div className="kkb-card overflow-x-auto p-0">
            <table className="w-full min-w-[860px] border-collapse text-sm text-ink-900">
              <thead>
                <tr className="sticky top-0 bg-cream-100 text-left text-xs uppercase tracking-wide text-ink-600">
                  <th className="px-3 py-2"><input type="checkbox" aria-label={t("guests.selectAll")} checked={selected.size === guests.length && guests.length > 0} onChange={toggleAll} className="kkb-focus h-4 w-4" /></th>
                  <th className="px-3 py-2">{t("guests.name")}</th>
                  <th className="px-3 py-2">{t("guests.side")}</th>
                  <th className="px-3 py-2">{t("guests.family")}</th>
                  <th className="px-3 py-2">{t("guests.needs")}</th>
                  {events.map((e) => <th key={e.id} className="px-3 py-2">{e.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {guests.map((g) => (
                  <tr key={g.id} className="border-t border-cream-200 transition hover:-translate-y-0.5 hover:bg-cream-100">
                    <td className="px-3 py-2">
                      <input type="checkbox" aria-label={g.name} checked={selected.has(g.id)}
                        onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; })}
                        className="kkb-focus h-4 w-4" />
                    </td>
                    <td className="px-3 py-2">
                      <button type="button" onClick={() => openGuestEdit(g.id)} className="kkb-focus flex items-center gap-3 rounded-input text-left">
                        <Avatar avatar={g.avatar} name={g.name} size={40} ring={g.side} />
                        <span>
                          <span className="block font-semibold">{g.name}</span>
                          <span className="block text-xs text-ink-600">{(g.aliases ?? []).slice(0, 3).join(", ")}</span>
                        </span>
                      </button>
                    </td>
                    <td className="px-3 py-2"><span className={`rounded-full border px-2 py-0.5 text-xs ${tableCellSide(g.side)}`}>{SIDE_LABEL[g.side] ?? g.side}</span></td>
                    <td className="px-3 py-2">{snapshot.families.find((f) => f.id === g.familyId)?.name ?? "—"}</td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2 text-gold-700">
                        {Object.entries(NEED_ICON).map(([need, Icon]) =>
                          g.needs?.[need as keyof typeof g.needs] ? <Icon key={need} size={16} /> : null,
                        )}
                      </span>
                    </td>
                    {events.map((e) => {
                      const status = (snapshot.rsvps[e.id]?.[g.id] ?? "pending") as RsvpStatus;
                      return (
                        <td key={e.id} className="px-3 py-2">
                          <RsvpPill
                            status={status}
                            label={`${g.name} ${e.label}: ${status}`}
                            onClick={() => flipRsvp(wid, e.id, g.id, NEXT_RSVP[status])}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {guests.map((g) => (
              <button key={g.id} type="button" onClick={() => openGuestEdit(g.id)} className="kkb-card kkb-focus relative p-4 text-left transition hover:-translate-y-1">
                <MandalaCorner pos="tr" size={56} />
                <Avatar avatar={g.avatar} name={g.name} size={72} ring={g.side} />
                <p className="mt-2 font-semibold text-ink-900">{g.name}</p>
                <p className="text-xs text-ink-600">{SIDE_LABEL[g.side] ?? g.side}</p>
              </button>
            ))}
          </div>
        )}
      </main>

      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div
            initial={{ y: 80 }} animate={{ y: 0 }} exit={{ y: 80 }} transition={{ duration: 0.25 }}
            className="kkb-card fixed inset-x-4 bottom-4 z-30 flex flex-wrap items-center gap-3 p-3 md:inset-x-8"
          >
            <span className="text-sm font-semibold text-ink-900">{selected.size} {t("guests.selected")}</span>
            {currentEvent && (
              <span className="flex gap-1">
                {(["yes", "no", "maybe"] as RsvpStatus[]).map((s) => (
                  <Button key={s} variant="onCream" className="px-3 py-1 text-sm" onClick={() => bulkRsvp(s)}>
                    {s === "yes" ? t("guests.yes") : s === "no" ? t("guests.no") : t("guests.maybe")}
                  </Button>
                ))}
              </span>
            )}
            <select defaultValue="" onChange={(e) => e.target.value && bulkFamily(e.target.value)} aria-label={t("guests.setFamily")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm text-ink-900">
              <option value="">{t("guests.setFamily")}</option>
              {snapshot.families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <Button variant="danger" className="px-3 py-1 text-sm" onClick={bulkDelete}>{t("guests.deleteSelected")}</Button>
            <Button variant="ghost" className="ml-auto px-3 py-1 text-sm" onClick={() => setSelected(new Set())}>{t("common.cancel")}</Button>
          </motion.div>
        )}
      </AnimatePresence>

      <GuestDrawer wid={wid} snapshot={snapshot} />
    </>
  );
}

/** Shared bulk family assignment: patch through the queue so version stays fresh. */
function mutateGuestPatchFamily(wid: string, guest: GuestsSnapshotGuest, fid: string) {
  void import("@/api/queue").then(({ mutate }) =>
    mutate({
      method: "PATCH",
      path: `/weddings/${wid}/guests/${guest.id}`,
      body: { version: guest.version, familyId: fid || null },
      weddingId: wid,
      coalesceKey: `guest:${wid}:${guest.id}`,
      debounceMs: 400,
      apply: "guestPatched",
    }),
  );
}

type GuestsSnapshotGuest = ReturnType<typeof useShaadiStore.getState>["snapshots"][string]["guests"][number];
