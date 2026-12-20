/**
 * S16 Pange Centre (design 6.16): open clashes first with stressed avatars, headline,
 * kind chip, "Suljhao →"; resolved section below with green stamp.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { useWeddingParams } from "@/app/useWeddingParams";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { GotaBorder, MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";
import { getJson } from "@/api/client";
import { useShaadiStore } from "@/store/shaadiStore";
import type { components } from "@kkb/contract/types";

type Clash = components["schemas"]["Clash"];

const KIND_LABEL: Record<string, string> = {
  contradiction: "Contradiction",
  group_too_big: "Group too big",
  feature_capacity: "Feature capacity",
  no_allowed_table: "No table",
  apart_overload: "Apart overload",
  capacity: "Capacity",
  solver_core: "Complex clash",
  manual_move: "Manual move",
  lock_broken: "Lock broken",
};

export function Clashes() {
  const t = useT();
  const { wid, snapshot } = useWeddingParams();
  const snap = useShaadiStore((s) => (wid ? s.snapshots[wid] : undefined));
  const [resolved, setResolved] = useState<Clash[]>([]);

  const open = (snap?.openClashes ?? []) as Clash[];

  useEffect(() => {
    if (!wid) return;
    void getJson<{ items: Clash[] }>(`/weddings/${wid}/clashes?status=resolved`)
      .then((r) => setResolved(r.items ?? []))
      .catch(() => undefined);
  }, [wid]);

  if (!wid || !snapshot) return null;

  const guestOf = (gid: string) => snapshot.guests.find((g) => g.id === gid);

  return (
    <>
      <Header title={t("clashes.title")} titleHi="पंगे" />
      <EventTabs />
      <main className="space-y-6 px-4 pb-12 md:px-8">
        {open.length === 0 ? (
          <div className="kkb-card relative mx-auto mt-12 max-w-md p-8 text-center">
            <MandalaCorner pos="tl" />
            <div className="flex justify-center gap-3">
              <Avatar avatar="ladka" name="Bhaiya" size={64} />
              <Avatar avatar="ladki" name="Didi" size={64} />
            </div>
            <p className="mt-4 text-md text-ink-900">{t("clashes.empty")}</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {open.map((c) => {
              const firstGid = c.guestIds[0];
              const g = firstGid ? guestOf(firstGid) : undefined;
              const ev = snapshot.events.find((e) => e.id === c.eventId);
              return (
                <motion.article key={c.id} layout className="kkb-card relative p-4">
                  <GotaBorder edge="bottom" />
                  <div className="relative flex items-start gap-3">
                    {g && (
                      <span className="relative shrink-0">
                        <Avatar avatar={g.avatar} name={g.name} size={56} expression="stressed" />
                        <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-clash-500 text-xs font-bold text-cream-50">!</span>
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-quirky text-md text-ink-900">{c.headline}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-600">
                        <span className="rounded-full border border-clash-500 px-2 text-clash-500">{KIND_LABEL[c.kind] ?? c.kind}</span>
                        {ev && <span className="rounded-full border border-gold-500/40 px-2">{ev.label}</span>}
                        <span>{c.detectedBy}</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Link to={`/shaadi/${wid}/clashes/${c.id}`}>
                      <Button quirky>{t("cta.resolve")}</Button>
                    </Link>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}

        {resolved.length > 0 && (
          <section>
            <h2 className="font-quirky text-md text-ink-900">{t("clashes.resolvedSection")}</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {resolved.map((c) => (
                <div key={c.id} className="kkb-card-flat relative p-3 opacity-70">
                  <span className="absolute right-3 top-3 rounded-full bg-mehendi-600 px-2 py-0.5 text-xs text-cream-50">{t("clashes.resolved")}</span>
                  <p className="text-sm text-ink-600">{c.headline}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
