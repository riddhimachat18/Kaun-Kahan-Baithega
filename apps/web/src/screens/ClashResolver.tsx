/**
 * S17 Clash Resolver (design 6.17): jharokha frame, faceoff with stressed avatars and
 * mirchi lightning, "Kyun hua?" rule cards, option cards with recommended ribbon, "Yeh
 * karo" + thenRepair checkbox → route 49 → resolve animation → back to board.
 */
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Header } from "@/app/Header";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { Diya, GotaBorder, MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";
import { getJson, rawRequest, isApiError } from "@/api/client";
import { useShaadiStore } from "@/store/shaadiStore";
import { toast } from "@/ui/toastStore";
import { loadSnapshot } from "@/store/loaders";
import type { components } from "@kkb/contract/types";

type Clash = components["schemas"]["Clash"];
type Option = components["schemas"]["ClashOption"];

export function ClashResolver() {
  const t = useT();
  const navigate = useNavigate();
  const { wid, clid } = useParams<{ wid: string; clid: string }>();
  const snapshot = useShaadiStore((s) => (wid ? s.snapshots[wid] : undefined));
  const patchSnapshot = useShaadiStore((s) => s.patchSnapshot);

  const [clash, setClash] = useState<Clash | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [thenRepair, setThenRepair] = useState(true);
  const [busy, setBusy] = useState(false);
  const [resolved, setResolved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!wid || !clid) return;
    void getJson<{ clash: Clash }>(`/weddings/${wid}/clashes/${clid}`)
      .then((r) => setClash(r.clash))
      .catch(() => undefined);
  }, [wid, clid]);

  if (!wid || !clid || !snapshot) return null;

  const guestOf = (gid: string) => snapshot.guests.find((g) => g.id === gid);
  const ruleOf = (rid: string) => snapshot.rules.find((r) => r.id === rid);
  const eventLabel = clash ? (snapshot.events.find((e) => e.id === clash.eventId)?.label ?? "") : "";

  const apply = async () => {
    if (!selected || !clash) return;
    setBusy(true);
    setError(null);
    try {
      const r = await rawRequest<{ clash: Clash; cascadeResolved: string[]; jobId?: string }>(
        "POST",
        `/weddings/${wid}/clashes/${clid}/resolve`,
        { optionId: selected, thenRepair },
      );
      // Update open clashes in store
      patchSnapshot(wid, (s) => ({
        ...s,
        openClashes: s.openClashes.filter((c) => c.id !== clid && !r.cascadeResolved.includes(c.id)),
      }));
      await loadSnapshot(wid);
      setResolved(true);
      window.setTimeout(() => {
        const eventId = clash.eventId;
        if (thenRepair && r.jobId) {
          navigate(`/shaadi/${wid}/${eventId}/seating`);
        } else {
          navigate(`/shaadi/${wid}/${eventId}/seating`);
        }
      }, 1400);
    } catch (e) {
      setBusy(false);
      setError(isApiError(e) ? e.messageHi : t("error.page"));
    }
  };

  const isSoftClash = clash
    ? (clash.ruleIds ?? []).every((rid) => {
        const r = ruleOf(rid);
        return !r || r.strength === "soft";
      })
    : false;

  const faceoffGuests = (clash?.guestIds ?? []).slice(0, 3).map((gid) => guestOf(gid)).filter(Boolean) as NonNullable<ReturnType<typeof guestOf>>[];

  return (
    <>
      <Header title={t("resolver.title")} titleHi="पंगा सुलझाओ" />
      <main className="mx-auto max-w-3xl space-y-6 px-4 pb-12 md:px-8">
        {/* Jharokha faceoff */}
        <section className="kkb-card relative overflow-hidden pt-6">
          <MandalaCorner pos="tl" size={80} />
          <MandalaCorner pos="tr" size={80} />
          <div className="relative flex items-center justify-center gap-4 pb-6">
            {faceoffGuests.map((g, i) => (
              <motion.span
                key={g.id}
                initial={{ x: i === 0 ? -40 : 40, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: i * 0.15, duration: 0.4 }}
                className="relative"
              >
                <Avatar avatar={g.avatar} name={g.name} size={resolved ? 80 : 96} expression={resolved ? "happy" : "stressed"} />
                {!resolved && (
                  <span className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-clash-500 font-bold text-cream-50">!</span>
                )}
              </motion.span>
            ))}
            {faceoffGuests.length >= 2 && !resolved && (
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-3xl" aria-hidden="true">
                <motion.span animate={{ opacity: [1, 0.3, 1] }} transition={{ repeat: Infinity, duration: 1.2 }}>⚡</motion.span>
              </span>
            )}
            {resolved && (
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-2xl" aria-hidden="true">❤️</span>
            )}
          </div>
          {clash && (
            <div className="border-t border-gold-500/30 px-6 py-4">
              <p className="font-quirky text-q2 text-ink-900">{clash.headline}</p>
              <p className="mt-1 text-sm text-ink-600">{clash.explanation}</p>
              {eventLabel && <span className="mt-2 inline-block rounded-full border border-gold-500/40 px-2 py-0.5 text-xs text-ink-600">{eventLabel}</span>}
            </div>
          )}
          <AnimatePresence>
            {resolved && (
              <motion.div
                className="absolute inset-0 flex items-center justify-center bg-cream-50/80"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                <motion.div
                  initial={{ scale: 1.6, rotate: -8, opacity: 0 }}
                  animate={{ scale: [1.6, 0.95, 1], rotate: [-8, -4, 0], opacity: 1 }}
                  transition={{ duration: 0.35 }}
                  className="rounded-input border-4 border-mehendi-600 px-6 py-2 font-quirky text-h2 text-mehendi-600"
                  lang="hi"
                >
                  सुलझ गया
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Why section */}
        {(clash?.ruleIds ?? []).length > 0 && (
          <section className="space-y-3">
            <h2 className="font-quirky text-md text-ink-900">{t("resolver.why")}</h2>
            {(clash!.ruleIds ?? []).map((rid) => {
              const r = ruleOf(rid);
              return (
                <div key={rid} className="kkb-card-flat relative p-4">
                  <GotaBorder edge="bottom" />
                  <p className="text-sm font-semibold text-ink-900">{r?.reasonText ?? rid}</p>
                  {r?.source?.quote && (
                    <p className="mt-1 border-l-2 border-gold-500 pl-2 font-hand text-sm text-ink-600">"{r.source.quote}"</p>
                  )}
                  <div className="mt-2 flex gap-2 text-xs text-ink-600">
                    <span className={`rounded-full border px-2 ${r?.strength === "hard" ? "border-clash-500 text-clash-500" : "border-marigold-500 text-marigold-500"}`}>
                      {r?.strength === "hard" ? t("rules.hard") : t("rules.soft")}
                    </span>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* Options */}
        {(clash?.options ?? []).length > 0 && !resolved && (
          <section className="space-y-3">
            <h2 className="font-quirky text-md text-ink-900">{t("resolver.how")}</h2>
            {(clash!.options as Option[]).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={selected === opt.id}
                onClick={() => setSelected(opt.id)}
                className={`kkb-focus relative w-full rounded-card border-2 p-4 text-left transition ${selected === opt.id ? "border-gold-500 bg-cream-100" : "border-cream-200 bg-cream-50 hover:border-gold-500/60"}`}
              >
                {opt.recommended && (
                  <span className="absolute right-3 top-3 rounded-full bg-gold-500 px-2 py-0.5 text-xs text-ink-900">
                    {t("resolver.recommended")}
                  </span>
                )}
                <p className="font-quirky text-md text-ink-900">{opt.label}</p>
                <p className="mt-1 text-sm text-ink-600">{opt.effect}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-ink-600">
                  {t("resolver.cost")}:
                  {Array.from({ length: opt.cost === "low" ? 1 : opt.cost === "medium" ? 2 : 3 }).map((_, i) => (
                    <Diya key={i} size={14} />
                  ))}
                </p>
              </button>
            ))}
          </section>
        )}

        {!resolved && (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-ink-900">
              <input type="checkbox" checked={thenRepair} onChange={(e) => setThenRepair(e.target.checked)}
                className="kkb-focus h-4 w-4 accent-mehendi-600" />
              {t("resolver.thenRepair")}
            </label>
            {error && <p role="alert" className="text-sm text-clash-500">{error}</p>}
            <div className="flex flex-wrap gap-3">
              <Button quirky busy={busy} disabled={!selected} onClick={() => void apply()}>{t("cta.applyFix")}</Button>
              {isSoftClash && (
                <Button variant="onCream" onClick={async () => {
                  if (!wid || !clid) return;
                  try {
                    await rawRequest("POST", `/weddings/${wid}/clashes/${clid}/ignore`);
                    patchSnapshot(wid, (s) => ({ ...s, openClashes: s.openClashes.filter((c) => c.id !== clid) }));
                    navigate(-1);
                  } catch (e) {
                    if (isApiError(e)) toast({ kind: "error", title: e.messageHi, avatar: "papa", avatarName: "Papa" });
                  }
                }}>
                  {t("resolver.ignore")}
                </Button>
              )}
              <Button variant="ghost" onClick={() => navigate(-1)}>{t("resolver.goBoard")}</Button>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
