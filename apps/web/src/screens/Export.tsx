/**
 * S19 Export and share (design 6.19): four cards — WhatsApp texts first (client-side
 * strings with copy buttons), then PDF chart / table cards / CSV via route 51 with a
 * route-52 poll that surfaces the download link, plus the bulk "Inko bata diya" notify
 * action (route 44).
 */
import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { useWeddingParams } from "@/app/useWeddingParams";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { GotaBorder, MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";
import { rawRequest, getJson, isApiError } from "@/api/client";
import { useShaadiStore } from "@/store/shaadiStore";
import { toast } from "@/ui/toastStore";
import type { SeatPlan } from "@/features/seatPlan";

type ExportFormat = "pdf_chart" | "pdf_cards" | "csv" | "whatsapp_text";

export function Export() {
  const t = useT();
  const { wid, eventId, snapshot } = useWeddingParams();
  const patchSnapshot = useShaadiStore((s) => s.patchSnapshot);
  const [busy, setBusy] = useState<string | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);

  const event = snapshot?.events.find((e) => e.id === eventId);
  const layout = snapshot?.layouts[eventId ?? ""] as
    | { tables: { id: string; label: string; warmth: number }[] }
    | undefined;
  const plan = snapshot?.currentPlans[eventId ?? ""] as SeatPlan | undefined;

  const weddingTitle = snapshot?.wedding.title ?? "";
  const whatsappMessages = useMemo(() => {
    if (!snapshot || !plan || !layout) return [] as { guestId: string; name: string; avatar: string; text: string }[];
    const tableLabel = new Map(layout.tables.map((tb) => [tb.id, tb.label]));
    const tableWarm = new Map(layout.tables.map((tb) => [tb.id, tb.warmth]));
    return Object.entries(plan.assignments ?? {})
      .map(([gid, a]) => {
        const g = snapshot.guests.find((x) => x.id === gid);
        if (!g) return null;
        const warm = g.needs?.warmSeat || (tableWarm.get(a.tableId) ?? 0) >= 70;
        const firstName = g.name.split(" ")[0];
        const table = tableLabel.get(a.tableId) ?? "?";
        const text = `Namaste ${firstName} ji! ${weddingTitle} ke ${event?.label ?? "function"} mein aapki jagah Table ${table} par hai.${warm ? " Heater ke paas!" : ""} 🙂`;
        return { guestId: gid, name: g.name, avatar: g.avatar, text };
      })
      .filter(Boolean) as { guestId: string; name: string; avatar: string; text: string }[];
  }, [snapshot, plan, layout, event, weddingTitle]);

  const notNotified = useMemo(() => {
    if (!snapshot || !plan) return [] as { id: string; avatar: string; name: string }[];
    return snapshot.guests
      .filter((g) => plan.assignments?.[g.id] && !plan.assignments[g.id].notified)
      .map((g) => ({ id: g.id, avatar: g.avatar, name: g.name }));
  }, [snapshot, plan]);

  useEffect(() => {
    if (!busy || !wid) return;
    const id = window.setInterval(async () => {
      try {
        const r = await getJson<{ export: { id: string; status: string; url: string | null } }>(`/weddings/${wid}/exports/${busy}`);
        if (r.export.status === "succeeded" && r.export.url) {
          setLinks((l) => ({ ...l, [busy]: r.export.url! }));
          setBusy(null);
          window.clearInterval(id);
        }
        if (r.export.status === "failed") {
          setBusy(null);
          window.clearInterval(id);
          toast({ kind: "error", title: t("error.page"), avatar: "papa", avatarName: "Papa" });
        }
      } catch { /* keep polling */ }
    }, 1500);
    return () => window.clearInterval(id);
  }, [busy, wid, t]);

  const startExport = async (format: ExportFormat) => {
    if (!wid || !eventId) return;
    setBusy(format);
    try {
      const r = await rawRequest<{ export: { id: string } }>("POST", `/weddings/${wid}/events/${eventId}/exports`, { format });
      setBusy(`job:${r.export.id}`); // poll marker
      setBusy(r.export.id);    } catch (e) {
      setBusy(null);
      if (isApiError(e)) toast({ kind: "error", title: e.messageHi, avatar: "papa", avatarName: "Papa" });
    }
  };

  const notifyAll = async () => {
    if (!wid || !eventId || !plan) return;
    try {
      await rawRequest("POST", `/weddings/${wid}/events/${eventId}/plans/${plan.id}/notify`, { all: true });
      patchSnapshot(wid, (s) => {
        const p = s.currentPlans[eventId!] as SeatPlan | undefined;
        if (!p) return s;
        const assignments = Object.fromEntries(
          Object.entries(p.assignments).map(([gid, a]) => [gid, { ...a, notified: true }]),
        ) as typeof p.assignments;
        return { ...s, currentPlans: { ...s.currentPlans, [eventId!]: { ...p, assignments } } } as typeof s;
      });
      toast({ kind: "success", title: t("export.notifiedToast"), avatar: "ladki", avatarName: "Didi" });
    } catch (e) {
      if (isApiError(e)) toast({ kind: "error", title: e.messageHi, avatar: "papa", avatarName: "Papa" });
    }
  };

  const copyOne = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(id);
    window.setTimeout(() => setCopied(null), 1500);
  };
  const copyAll = async () => {
    await navigator.clipboard.writeText(whatsappMessages.map((m) => m.text).join("\n\n"));
    toast({ kind: "success", title: t("export.copiedAll"), avatar: "ladki", avatarName: "Didi" });
  };

  if (!wid || !eventId || !snapshot) return null;

  return (
    <>
      <Header title={t("export.title")} titleHi="भेजो" />
      <EventTabs />
      <main className="space-y-6 px-4 pb-12 md:px-8">

        {/* Notify strip */}
        <section className="kkb-card relative flex flex-wrap items-center gap-4 p-4">
          <MandalaCorner pos="tr" size={64} />
          <div>
            <h2 className="font-quirky text-md text-ink-900">{t("export.notifyTitle")}</h2>
            <p className="text-xs text-ink-600">{t("export.notifyHint")}</p>
          </div>
          <span className="kkb-num font-display text-h2 text-ink-900">{notNotified.length}</span>
          <Button quirky className="ml-auto" disabled={notNotified.length === 0} onClick={() => void notifyAll()}>
            {t("export.notifyAll")}
          </Button>
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          {/* WhatsApp messages */}
          <section className="kkb-card relative p-5 md:row-span-2">
            <GotaBorder edge="bottom" />
            <div className="flex items-center justify-between">
              <h2 className="font-display text-q3 text-ink-900">{t("export.whatsapp")}</h2>
              <Button variant="onCream" className="px-3 py-1 text-sm" onClick={() => void copyAll()} disabled={whatsappMessages.length === 0}>
                {t("export.copyAll")}
              </Button>
            </div>
            <div className="mt-3 max-h-96 space-y-2 overflow-y-auto pr-1">
              {whatsappMessages.map((m) => (
                <div key={m.guestId} className="flex items-start gap-2 rounded-input bg-cream-100 p-2">
                  <Avatar avatar={m.avatar as "mummy"} name={m.name} size={32} />
                  <p className="flex-1 font-hand text-sm text-ink-900">{m.text}</p>
                  <button type="button" onClick={() => void copyOne(m.text, m.guestId)}
                    className="kkb-focus shrink-0 rounded-full border border-gold-700 px-2 py-0.5 text-xs text-ink-600 hover:bg-cream-200">
                    {copied === m.guestId ? "✓" : t("export.copy")}
                  </button>
                </div>
              ))}
              {whatsappMessages.length === 0 && <p className="text-sm text-ink-600">{t("export.noPlan")}</p>}
            </div>
          </section>

          {/* PDF chart */}
          <ExportCard
            title={t("export.chartPdf")}
            body={t("export.chartHint")}
            busy={busy === "pdf_chart"}
            link={links["pdf_chart"]}
            onClick={() => void startExport("pdf_chart")}
          />
          {/* Table cards */}
          <ExportCard
            title={t("export.tableCards")}
            body={t("export.cardsHint")}
            busy={busy === "pdf_cards"}
            link={links["pdf_cards"]}
            onClick={() => void startExport("pdf_cards")}
          />
          {/* CSV */}
          <ExportCard
            title={t("export.csv")}
            body={t("export.csvHint")}
            busy={busy === "csv"}
            link={links["csv"]}
            onClick={() => void startExport("csv")}
          />
        </div>
      </main>
    </>
  );
}

function ExportCard({ title, body, busy, link, onClick }: {
  title: string; body: string; busy: boolean; link?: string; onClick: () => void;
}) {
  return (
    <motion.section layout className="kkb-card relative flex flex-col p-5">
      <h2 className="font-display text-q3 text-ink-900">{title}</h2>
      <p className="mt-1 flex-1 text-sm text-ink-600">{body}</p>
      {link ? (
        <a href={link} className="kkb-focus mt-3 inline-flex justify-center rounded-full bg-gold-500 px-4 py-1.5 font-quirky text-sm text-ink-900" download>
          {title} ↓
        </a>
      ) : (
        <Button quirky busy={busy} className="mt-3 self-start" onClick={onClick}>
          {busy ? "…" : title}
        </Button>
      )}
    </motion.section>
  );
}
