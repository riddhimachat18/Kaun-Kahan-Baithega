/**
 * Toast stack (design 7.3): bottom right, max 3 visible, older ones shrink behind.
 * The clash toast shows the stressed chibi with a red "!" bubble and a startled entry.
 */
import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link } from "react-router-dom";
import { useToasts, type Toast } from "./toastStore";
import { Avatar } from "./Avatar";
import { useT } from "@/i18n/useT";
import { useUiStore } from "@/store/uiStore";
import { CloseIcon } from "./icons";

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  const visible = toasts.slice(-3);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && toasts.length) dismiss(toasts[toasts.length - 1].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toasts, dismiss]);

  return (
    <div className="pointer-events-none fixed inset-x-4 top-4 z-50 flex flex-col items-end gap-3 md:inset-x-auto md:bottom-6 md:right-6 md:top-auto">
      <AnimatePresence initial={false}>
        {visible.map((t, i) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0, scale: 1 - (visible.length - 1 - i) * 0.03 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            className="pointer-events-auto w-full md:w-[380px]"
          >
            <ToastCard toast={t} onClose={() => dismiss(t.id)} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastCard({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const t = useT();
  const reduced = useUiStore((s) => s.prefs.reducedMotion);
  const isClash = toast.kind === "clash" || toast.kind === "conflict" || toast.kind === "error";
  const border =
    toast.kind === "success" ? "border-l-mehendi-600" : toast.kind === "info" ? "border-l-peacock-600" : "border-l-clash-500";

  return (
    <div
      role={isClash ? "alert" : "status"}
      tabIndex={-1}
      className={`kkb-card-flat relative flex gap-3 overflow-hidden border-l-[3px] ${border} p-4 pr-10 shadow-card`}
    >
      {toast.avatar && (
        <motion.div
          className="relative shrink-0"
          initial={reduced ? false : { y: 0 }}
          animate={reduced ? undefined : isClash ? { y: [0, -8, 0], scaleY: [1, 1, 0.9, 1] } : { y: [0, -6, 0] }}
          transition={{ duration: 0.42, delay: 0.2 }}
        >
          <Avatar
            avatar={toast.avatar}
            name={toast.avatarName ?? toast.avatar}
            size={56}
            expression={isClash ? "stressed" : "happy"}
          />
          {isClash && (
            <motion.span
              aria-hidden="true"
              className="absolute -right-1 -top-1 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-clash-500 font-body text-sm font-bold text-cream-50 animate-pulseDot"
              initial={reduced ? false : { scale: 0, rotate: -15 }}
              animate={{ scale: 1, rotate: [15, -10, 0] }}
              transition={{ type: "spring", stiffness: 500, damping: 18, delay: 0.35 }}
            >
              !
            </motion.span>
          )}
        </motion.div>
      )}
      <div className="min-w-0 flex-1">
        <p className="font-quirky text-q3 text-ink-900">{toast.title}</p>
        {toast.body && <p className="mt-1 text-sm text-ink-600">{toast.body}</p>}
        {toast.kind === "clash" && (
          <div className="mt-3 flex gap-2">
            {toast.href && (
              <Link
                to={toast.href}
                onClick={onClose}
                className="kkb-focus rounded-full bg-gold-500 px-4 py-1.5 font-quirky text-ink-900 shadow-pill"
              >
                {t("toast.resolve")}
              </Link>
            )}
            <button type="button" onClick={onClose} className="kkb-focus rounded-full border border-gold-700 px-4 py-1.5 text-sm text-ink-900">
              {t("toast.later")}
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("common.close")}
        className="kkb-focus absolute right-2 top-2 rounded-full p-1 text-ink-600 hover:bg-cream-100"
      >
        <CloseIcon size={18} />
      </button>
    </div>
  );
}
