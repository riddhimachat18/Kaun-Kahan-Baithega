/**
 * S15 Diff view (design 6.15): summary card "Sirf 3 tables hile" with chips for new /
 * moved / notified-moved, and the moved-guest list with real names and table labels.
 */
import { motion } from "motion/react";
import { Button } from "@/ui/Button";
import { CloseIcon } from "@/ui/icons";
import { useT } from "@/i18n/useT";
import { useShaadiStore } from "@/store/shaadiStore";
import type { SeatPlan } from "@/features/seatPlan";

interface DiffProps {
  wid: string; eventId: string; planId: string;
  currentPlan: SeatPlan; onClose: () => void;
}

export function DiffView({ wid, eventId, currentPlan, onClose }: DiffProps) {
  const t = useT();
  const snapshot = useShaadiStore((s) => s.snapshots[wid]);
  const diff = currentPlan.diff;

  if (!diff) return null;

  const layout = snapshot?.layouts[eventId] as { tables?: { id: string; label: string }[] } | undefined;
  const guestName = (gid: string) => snapshot?.guests.find((g) => g.id === gid)?.name ?? gid;
  const tableLabel = (tid: string) => layout?.tables?.find((tb) => tb.id === tid)?.label ?? tid;

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-40 flex flex-col bg-velvet-900/80 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="kkb-card relative mx-auto mt-20 w-full max-w-2xl p-6">
        <button type="button" aria-label="Close" onClick={onClose} className="kkb-focus absolute right-4 top-4 rounded-full p-1 text-ink-600 hover:bg-cream-100"><CloseIcon size={20} /></button>
        <h2 className="font-display text-h2 text-ink-900">{t("diff.title")}</h2>
        <p className="mt-1 font-display text-q1 text-gold-700">
          {t("diff.tablesChanged", { n: diff.tablesChanged })}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          {diff.added.length > 0 && <span className="rounded-full bg-mehendi-600 px-3 py-1 text-xs text-cream-50">+{diff.added.length} {t("diff.new")}</span>}
          {diff.moved.length > 0 && <span className="rounded-full bg-marigold-500 px-3 py-1 text-xs text-ink-900">{diff.moved.length} {t("diff.moved")}</span>}
          <span className={`rounded-full px-3 py-1 text-xs ${diff.notifiedMoved > 0 ? "bg-clash-500 text-cream-50" : "bg-mehendi-600/80 text-cream-50"}`}>
            {diff.notifiedMoved} {t("diff.notifiedMoved")}
          </span>
        </div>
        {diff.moved.length > 0 && (
          <div className="mt-4 max-h-56 overflow-y-auto space-y-1">
            <h3 className="text-xs font-semibold text-ink-900">{t("diff.movedGuests")}</h3>
            {diff.moved.map((m) => (
              <div key={m.guestId} className="flex items-center gap-2 rounded-input bg-cream-100 px-2 py-1 text-xs text-ink-900">
                <span className="text-rani-500" aria-hidden="true">→</span>
                <span className="font-semibold">{guestName(m.guestId)}</span>
                <span className="text-ink-600">{tableLabel(m.fromTableId)} → {tableLabel(m.toTableId)}</span>
              </div>
            ))}
          </div>
        )}
        <div className="mt-6 flex gap-3">
          <Button quirky onClick={onClose}>{t("diff.ok")}</Button>
        </div>
      </div>
    </motion.div>
  );
}
