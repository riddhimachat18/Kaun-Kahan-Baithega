/**
 * S4 Wedding Home (design 6.4): countdown hero, event timeline on a toran line, the
 * "Aage kya karna hai" to-do list generated from state, and the family strip.
 */
import { Link } from "react-router-dom";
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { useWeddingParams } from "@/app/useWeddingParams";
import { useOverlays } from "@/app/overlays";
import { EVENT_META } from "@/features/events";
import { Avatar } from "@/ui/Avatar";
import { GotaBorder, MandalaCorner } from "@/ui/motifs";
import { EditIcon } from "@/ui/icons";
import { useT } from "@/i18n/useT";

function daysTo(date?: string | null): number | null {
  if (!date) return null;
  const ms = new Date(`${date}T00:00:00`).getTime() - new Date(new Date().toDateString()).getTime();
  return Math.ceil(ms / 86_400_000);
}

export function WeddingHome() {
  const t = useT();
  const { wid, snapshot } = useWeddingParams();
  const openEventEdit = useOverlays((s) => s.openEventEdit);
  if (!snapshot || !wid) return null;
  const { wedding } = snapshot;
  const events = [...snapshot.events].sort((a, b) => a.order - b.order);
  const days = daysTo(wedding.date);

  const pendingRsvp = new Set<string>();
  for (const ev of events) for (const [gid, st] of Object.entries(snapshot.rsvps[ev.id] ?? {})) if (st === "pending") pendingRsvp.add(gid);
  const proposed = snapshot.rules.filter((r) => r.status === "proposed").length;
  const clashes = snapshot.openClashes.length;
  const emptyHall = events.find((ev) => !(snapshot.layouts[ev.id]?.tables?.length));
  const todos = [
    pendingRsvp.size > 0 && { text: t("home.todo.rsvp", { n: pendingRsvp.size }), to: `/shaadi/${wid}/guests` },
    proposed > 0 && { text: t("home.todo.rules", { n: proposed }), to: `/shaadi/${wid}/gossip` },
    emptyHall && { text: t("home.todo.hall", { event: emptyHall.label }), to: `/shaadi/${wid}/${emptyHall.id}/hall` },
    clashes > 0 && { text: t("home.todo.clashes", { n: clashes }), to: `/shaadi/${wid}/clashes` },
  ].filter(Boolean) as { text: string; to: string }[];

  const sideOf = (s: string) => (s === "ladkewale" ? "ladkewale" : s === "ladkiwale" ? "ladkiwale" : "both");
  const guests = [...snapshot.guests].sort((a, b) => a.side.localeCompare(b.side));

  return (
    <>
      <Header />
      <EventTabs />
      <main className="space-y-8 px-4 pb-12 md:px-8">
        <section className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
          {days !== null && days >= 0 && (
            <p className="font-display text-h2 text-gold-300">{t("home.countdown", { n: days })}</p>
          )}
          <p className="text-md">
            <span className="text-peacock-600 brightness-150">{wedding.sides.ladkewale.label}</span>
            <span className="mx-2 text-gold-500">♥</span>
            <span className="text-rani-500 brightness-125">{wedding.sides.ladkiwale.label}</span>
          </p>
        </section>

        <section aria-label="Functions" className="relative">
          <div aria-hidden="true" className="absolute left-0 right-0 top-1/2 hidden border-t-2 border-dashed border-gold-500/60 lg:block" />
          <div className="relative grid gap-4 sm:grid-cols-2 lg:flex lg:gap-6">
            {events.map((ev) => {
              const meta = EVENT_META[ev.type];
              const pct = ev.stats.attending ? Math.round((ev.stats.seated / ev.stats.attending) * 100) : 0;
              return (
                <Link
                  key={ev.id}
                  to={`/shaadi/${wid}/${ev.id}/seating`}
                  className="kkb-card kkb-shimmer kkb-focus relative block min-w-[200px] flex-1 overflow-hidden p-5 transition hover:-translate-y-1"
                >
                  <button
                    type="button"
                    aria-label={`${ev.label}: ${t("event.editTitle")}`}
                    onClick={(e) => { e.preventDefault(); openEventEdit(ev.id); }}
                    className="kkb-focus absolute right-2 top-2 rounded-full p-1 text-ink-600 hover:bg-cream-100"
                  >
                    <EditIcon size={16} />
                  </button>
                  <span className="absolute inset-x-0 top-0 h-2" style={{ background: meta.accent }} />
                  <p className="font-display text-q2 text-ink-900">{ev.label}</p>
                  <p className="font-quirky text-sm text-gold-700" lang="hi">{ev.labelHi}</p>
                  <p className="mt-1 text-xs text-ink-600">{ev.date ?? " "}</p>
                  <div className="mt-3 flex gap-4 text-sm text-ink-900">
                    <span><b className="kkb-num">{ev.stats.attending}</b> {t("home.attending")}</span>
                    <span><b className="kkb-num">{pct}%</b> {t("dash.seated")}</span>
                    {ev.stats.openClashes > 0 && <span className="text-clash-500"><b>{ev.stats.openClashes}</b> !</span>}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <div className="grid gap-8 lg:grid-cols-2">
          <section className="kkb-card relative p-6">
            <MandalaCorner pos="tr" size={64} />
            <h2 className="font-quirky text-q2 text-ink-900">{t("home.todo")}</h2>
            <ul className="mt-3 space-y-2">
              {todos.length === 0 && <li className="text-md text-mehendi-600">✓ {t("home.todo.none")}</li>}
              {todos.map((td) => (
                <li key={td.text}>
                  <Link to={td.to} className="kkb-focus flex items-center gap-3 rounded-input px-2 py-1.5 text-md text-ink-900 hover:bg-cream-100">
                    <span className="h-2.5 w-2.5 rounded-full bg-marigold-500" aria-hidden="true" />
                    {td.text}
                    <span className="ml-auto text-gold-700">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="kkb-card relative p-6">
            <GotaBorder edge="bottom" />
            <h2 className="font-quirky text-q2 text-ink-900">
              {t("home.family")} <span className="kkb-num font-display text-md text-ink-600">({guests.length})</span>
            </h2>
            <div className="mt-3 flex flex-wrap gap-1">
              {guests.slice(0, 60).map((g) => (
                <Avatar key={g.id} avatar={g.avatar} name={g.name} size={28} ring={sideOf(g.side)} />
              ))}
              {guests.length > 60 && (
                <span className="flex h-7 items-center rounded-full bg-cream-200 px-2 text-xs text-ink-900">+{guests.length - 60}</span>
              )}
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
