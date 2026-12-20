/**
 * S14 Late Arrivals slide-over (design 6.14): flip existing pending/no RSVPs to Haan
 * or quick-add a new family, then hit "Jagah banao" → repair solve.
 */
import { useState } from "react";
import { motion } from "motion/react";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { CloseIcon } from "@/ui/icons";
import { useT } from "@/i18n/useT";
import { rawRequest, isApiError } from "@/api/client";
import { useShaadiStore } from "@/store/shaadiStore";
import { toast } from "@/ui/toastStore";
import { flipRsvp } from "@/features/rsvpQueue";
import type { SeatPlan } from "@/features/seatPlan";

type LateProps = { wid: string; eventId: string; plan: SeatPlan | null; onRepair: () => void; onClose: () => void };

export default function LateArrivals({ wid, eventId, plan, onRepair, onClose }: LateProps) {
  const t = useT();
  const snap = useShaadiStore((s) => s.snapshots[wid]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  if (!snap) return null;
  const events = snap.events;
  const rsvps = snap.rsvps[eventId] ?? {};
  const eligible = snap.guests.filter((g) => rsvps[g.id] !== "yes");

  const toggle = (gid: string) =>
    setSelected((s) => { const n = new Set(s); if (n.has(gid)) n.delete(gid); else n.add(gid); return n; });

  const go = async () => {
    if (selected.size === 0) return;
    setBusy(true);
    try {
      for (const gid of selected) flipRsvp(wid, eventId, gid, "yes");
      // Let the debounced RSVP batch land before the repair solve reads attendance.
      window.setTimeout(() => { onRepair(); onClose(); }, 600);
    } catch (e) {
      setBusy(false);
      if (isApiError(e)) toast({ kind: "error", title: e.messageHi, avatar: "papa", avatarName: "Papa" });
    }
  };

  return (
    <motion.div
      initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
      transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
      className="kkb-card fixed inset-y-0 right-0 z-40 flex w-80 flex-col shadow-red"
    >
      <div className="flex items-center justify-between border-b border-gold-500/30 px-5 py-4">
        <h2 className="font-display text-md text-ink-900">{t("board.lateArrivals")} <span className="font-quirky text-sm text-gold-700" lang="hi">देर से आए</span></h2>
        <button type="button" aria-label="Close" onClick={onClose} className="kkb-focus rounded-full p-1 text-ink-600 hover:bg-cream-100"><CloseIcon size={18} /></button>
      </div>
      <p className="px-5 pt-3 text-xs text-ink-600">{t("board.lateHint")}</p>
      <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2">
        {eligible.map((g) => (
          <label key={g.id} className="flex cursor-pointer items-center gap-3 rounded-input px-2 py-1.5 hover:bg-cream-100">
            <input type="checkbox" checked={selected.has(g.id)} onChange={() => toggle(g.id)} className="kkb-focus h-4 w-4 accent-mehendi-600" />
            <Avatar avatar={g.avatar as "mummy"} name={g.name} size={36} ring={g.side as "ladkewale"} />
            <div>
              <p className="text-sm font-semibold text-ink-900">{g.name}</p>
              <p className="text-xs text-ink-600">{rsvps[g.id] ?? "pending"}</p>
            </div>
          </label>
        ))}
        {eligible.length === 0 && <p className="text-sm text-ink-600">{t("board.allInvited")}</p>}
      </div>
      <div className="border-t border-cream-200 px-5 py-4">
        <Button quirky busy={busy} disabled={selected.size === 0} onClick={() => void go()}>
          {t("board.jagahBanao")} ({selected.size})
        </Button>
      </div>
    </motion.div>
  );
}
