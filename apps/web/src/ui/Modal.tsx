/** Jharokha-framed modal (design 5.2 O6 and S3). Focus is trapped loosely: Esc closes, focus returns. */
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { Jharokha, MandalaCorner } from "./motifs";
import { CloseIcon } from "./icons";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  width?: number;
  labelledBy?: string;
  children: ReactNode;
}

export function Modal({ open, onClose, width = 640, labelledBy, children }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    window.setTimeout(() => ref.current?.querySelector<HTMLElement>("[data-autofocus], input, button")?.focus(), 50);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-velvet-900/70 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative w-full"
        style={{ maxWidth: width }}
      >
        <Jharokha className="kkb-card">
          <MandalaCorner pos="bl" size={64} />
          <MandalaCorner pos="br" size={64} />
          {children}
        </Jharokha>
        <button type="button" aria-label="Close" onClick={onClose} className="kkb-focus absolute right-4 top-4 rounded-full p-1.5 text-ink-600 hover:bg-cream-100">
          <CloseIcon size={20} />
        </button>
      </motion.div>
    </div>,
    document.body,
  );
}
