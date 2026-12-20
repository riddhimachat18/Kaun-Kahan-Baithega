/** Save pill (design 4.3, 7.2 #10): kalash tick when saved, spinning diya while saving. */
import { useEffect, useState } from "react";
import { useSaveStatus } from "@/store/saveStatus";
import { retryNow } from "@/api/queue";
import { useT } from "@/i18n/useT";
import { Kalash, Diya } from "@/ui/motifs";

export function SavePill() {
  const t = useT();
  const { state, pending } = useSaveStatus();
  const [showSaved, setShowSaved] = useState(true);

  useEffect(() => {
    if (state !== "saved") {
      setShowSaved(true);
      return;
    }
    const id = window.setTimeout(() => setShowSaved(false), 2000);
    return () => window.clearTimeout(id);
  }, [state]);

  const tone =
    state === "offline"
      ? "border-marigold-500 text-marigold-500"
      : state === "error"
        ? "border-clash-500 text-clash-500"
        : "border-gold-500 text-gold-300";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex h-9 items-center gap-2 rounded-full border bg-velvet-800/70 px-4 text-sm ${tone}`}
    >
      {state === "saved" && (
        <>
          <Kalash size={18} className="kkb-draw" />
          <span className={`transition-opacity duration-300 ${showSaved ? "opacity-100" : "opacity-0"}`}>
            {t("save.saved")}
          </span>
        </>
      )}
      {state === "saving" && (
        <>
          <Diya size={18} className="animate-spinRecord" />
          <span>{t("save.saving")}</span>
          {pending > 1 && <span className="kkb-num opacity-70">({pending})</span>}
        </>
      )}
      {state === "cached" && (
        <>
          <Diya size={18} className="animate-spinRecord" />
          <span>{t("save.cached")}</span>
        </>
      )}
      {state === "offline" && <span>{t("save.offline")}</span>}
      {state === "error" && (
        <>
          <span>{t("save.error")}</span>
          <button type="button" className="kkb-focus underline" onClick={retryNow}>
            {t("save.retry")}
          </button>
        </>
      )}
    </div>
  );
}

/** Thin marigold strip under the header while offline (design 6.21). */
export function OfflineStrip() {
  const t = useT();
  const state = useSaveStatus((s) => s.state);
  if (state !== "offline") return null;
  return <div className="bg-marigold-500 px-4 py-1 text-center text-sm text-ink-900">{t("offline.strip")}</div>;
}
