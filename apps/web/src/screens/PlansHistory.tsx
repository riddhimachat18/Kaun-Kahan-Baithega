/**
 * S18 Plan history (design 6.18): vertical timeline of plan versions with origin icon,
 * score, moved count; compare with current and make-current actions (routes 40, 43).
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { useWeddingParams } from "@/app/useWeddingParams";
import { Button } from "@/ui/Button";
import { ConfirmDialog } from "@/ui/ConfirmDialog";
import { MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";
import { getJson, rawRequest, isApiError } from "@/api/client";
import { useShaadiStore } from "@/store/shaadiStore";
import { toast } from "@/ui/toastStore";

interface PlanSummary {
  id: string; eventId: string; versionNo: number; basedOnPlanId: string | null;
  origin: string; scoreTotal?: number | null; notifiedCount?: number | null; createdAt?: string;
}

const ORIGIN_ICON: Record<string, string> = { solver: "🧮", repair: "🔧", manual: "✋" };

export function PlansHistory() {
  const t = useT();
  const navigate = useNavigate();
  const { wid, eventId, snapshot } = useWeddingParams();
  const patchSnapshot = useShaadiStore((s) => s.patchSnapshot);
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [activate, setActivate] = useState<PlanSummary | null>(null);

  useEffect(() => {
    if (!wid || !eventId) return;
    void getJson<{ items: PlanSummary[] }>(`/weddings/${wid}/events/${eventId}/plans`)
      .then((r) => setPlans((r.items ?? []).slice().reverse()))
      .catch(() => undefined);
  }, [wid, eventId]);

  if (!wid || !eventId || !snapshot) return null;
  const currentId = snapshot.events.find((e) => e.id === eventId)?.currentPlanId;

  const doActivate = async () => {
    if (!activate) return;
    const target = activate;
    setActivate(null);
    try {
      await rawRequest("POST", `/weddings/${wid}/events/${eventId}/plans/${target.id}/activate`);
      patchSnapshot(wid, (s) => ({
        ...s,
        events: s.events.map((e) => (e.id === eventId ? { ...e, currentPlanId: target.id } : e)),
      }));
      toast({ kind: "success", title: t("plans.activated"), avatar: "ladki", avatarName: "Didi" });
      navigate(`/shaadi/${wid}/${eventId}/seating`);
    } catch (e) {
      if (isApiError(e)) toast({ kind: "error", title: e.messageHi, avatar: "papa", avatarName: "Papa" });
    }
  };

  return (
    <>
      <Header title={t("plans.title")} titleHi="पुराने प्लान" />
      <EventTabs />
      <main className="mx-auto max-w-2xl px-4 pb-12 md:px-8">
        {plans.length === 0 ? (
          <div className="kkb-card relative mx-auto mt-10 max-w-md p-8 text-center">
            <MandalaCorner pos="tl" />
            <p className="text-md text-ink-900">{t("plans.empty")}</p>
          </div>
        ) : (
          <ol className="relative space-y-4 border-l-2 border-gold-500/40 pl-6 pt-2">
            {plans.map((p) => (
              <li key={p.id} className="relative">
                <span className="absolute -left-[31px] top-3 flex h-6 w-6 items-center justify-center rounded-full bg-cream-50 text-sm ring-2 ring-gold-500" aria-hidden="true">
                  {ORIGIN_ICON[p.origin] ?? "🧮"}
                </span>
                <div className="kkb-card-flat flex flex-wrap items-center gap-3 p-4">
                  <span className="font-display text-md text-ink-900">
                    Plan v{p.versionNo}
                    {p.id === currentId && <span title={t("plans.current")} className="ml-1" aria-label={t("plans.current")}>👑</span>}
                  </span>
                  {p.scoreTotal != null && <span className="kkb-num text-xs text-ink-600">{t("board.score")} {p.scoreTotal}%</span>}
                  {p.notifiedCount != null && <span className="kkb-num text-xs text-ink-600">✅ {p.notifiedCount}</span>}
                  {p.createdAt && <span className="text-xs text-ink-600">{new Date(p.createdAt).toLocaleString()}</span>}
                  <span className="ml-auto flex gap-2">
                    {p.id !== currentId && (
                      <>
                        <Button variant="onCream" className="px-3 py-1 text-xs"
                          onClick={() => navigate(`/shaadi/${wid}/${eventId}/seating?diff=${p.id}`)}>
                          {t("plans.compare")}
                        </Button>
                        <Button variant="onCream" className="px-3 py-1 text-xs" onClick={() => setActivate(p)}>
                          {t("plans.makeCurrent")}
                        </Button>
                      </>
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </main>
      <ConfirmDialog
        open={activate !== null}
        title={t("plans.activateTitle", { v: activate?.versionNo ?? "" })}
        body={t("plans.activateBody")}
        confirmLabel={t("plans.makeCurrent")}
        onConfirm={() => void doActivate()}
        onCancel={() => setActivate(null)}
      />
    </>
  );
}
