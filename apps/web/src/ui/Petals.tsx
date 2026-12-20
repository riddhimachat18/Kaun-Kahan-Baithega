/** Marigold petal confetti (design 7.2 #6, #27): 40 petals over 1.5 s; nothing in reduced motion. */
import { useMemo } from "react";
import { motion } from "motion/react";
import { useUiStore } from "@/store/uiStore";

export function Petals({ count = 40 }: { count?: number }) {
  const reduced = useUiStore((s) => s.prefs.reducedMotion);
  const petals = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.4,
        rot: Math.random() * 360,
        drift: (Math.random() - 0.5) * 120,
        size: 8 + Math.random() * 8,
        tone: i % 3 === 0 ? "var(--kkb-marigold-500)" : i % 3 === 1 ? "var(--kkb-gold-300)" : "var(--kkb-rani-500)",
      })),
    [count],
  );
  if (reduced) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {petals.map((p) => (
        <motion.span
          key={p.id}
          className="absolute top-0 block rounded-[60%_10%]"
          style={{ left: `${p.left}%`, width: p.size, height: p.size * 1.4, background: p.tone }}
          initial={{ y: -40, x: 0, rotate: p.rot, opacity: 1 }}
          animate={{ y: "105vh", x: p.drift, rotate: p.rot + 540, opacity: [1, 1, 0] }}
          transition={{ duration: 1.5, delay: p.delay, ease: "easeIn" }}
        />
      ))}
    </div>
  );
}
