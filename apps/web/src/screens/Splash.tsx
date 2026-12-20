/** S0 Splash (design 6.0): spinning record, toran drop, rotating loading lines. */
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Toran } from "@/ui/motifs";
import { t, type TKey } from "@/i18n/useT";

const LINES: TKey[] = ["splash.1", "splash.2", "splash.3", "splash.4"];

export function Splash() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % LINES.length), 1200);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="kkb-carpet flex min-h-screen flex-col">
      <motion.div initial={{ y: -60 }} animate={{ y: 0 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
        <Toran />
      </motion.div>
      <div className="flex flex-1 flex-col items-center justify-center gap-8">
        <svg viewBox="0 0 48 48" width="160" height="160" aria-hidden="true" className="kkb-record-spin">
          <circle cx="24" cy="24" r="23" fill="var(--kkb-velvet-900)" stroke="var(--kkb-gold-500)" strokeWidth="1" />
          {[19, 16, 13].map((r) => (
            <circle key={r} cx="24" cy="24" r={r} fill="none" stroke="var(--kkb-gold-700)" strokeWidth="0.5" />
          ))}
          <circle cx="24" cy="24" r="8" fill="var(--kkb-rani-500)" />
          <circle cx="24" cy="24" r="1.6" fill="var(--kkb-cream-50)" />
        </svg>
        <p role="status" className="font-quirky text-q1 text-gold-300">{t(LINES[i])}</p>
      </div>
    </div>
  );
}
