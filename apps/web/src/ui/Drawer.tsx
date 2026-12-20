/** Right drawer on desktop, bottom sheet under 768 px (design 6.5, 6.7, 6.14). */
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { CloseIcon } from "./icons";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  titleHi?: string;
  width?: number;
  labelledBy?: string;
  children: ReactNode;
}

export function Drawer({ open, onClose, title, titleHi, width = 460, labelledBy = "kkb-drawer-title", children }: DrawerProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    window.setTimeout(() => ref.current?.querySelector<HTMLElement>("[data-autofocus], input, select, button")?.focus(), 60);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-40 bg-velvet-900/50 md:bg-velvet-900/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
        className="kkb-card fixed inset-x-0 bottom-0 max-h-[92dvh] w-full overflow-y-auto md:inset-y-0 md:right-0 md:left-auto md:h-full md:max-h-none md:rounded-none md:rounded-l-card"
        style={{ maxWidth: width }}
      >
        <div className="sticky top-0 z-10 border-b border-gold-500 bg-cream-50 px-5 pb-1 pt-4 md:px-6">
          <h2 id={labelledBy} className="flex flex-wrap items-baseline gap-2 pr-10 font-display text-q2 text-ink-900">
            {title}
            {titleHi && <span className="font-quirky text-q3 text-gold-700" lang="hi">{titleHi}</span>}
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="kkb-focus absolute right-2 top-2 rounded-full p-1.5 text-ink-600 hover:bg-cream-100">
            <CloseIcon size={20} />
          </button>
        </div>
        <div className="relative px-5 pb-8 md:px-6">
          <div className="mt-4">{children}</div>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
