/**
 * O3 Solving show overlay (design 6.13): board dims, rangoli spinner with stage text
 * and percentage; avatars hop from tray to tables as progress climbs.
 */
import { motion } from "motion/react";
import { Rangoli } from "@/ui/motifs";
import { useT } from "@/i18n/useT";

const STAGES: Record<string, string> = {
  validating: "solving.validating",
  building: "solving.building",
  solving: "solving.solving",
  saving: "solving.saving",
};

export function SolvingShow({ progress, stage }: { progress: number; stage: string }) {
  const t = useT();
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-velvet-900/60"
    >
      <Rangoli size={120} spin />
      <p className="mt-4 font-quirky text-q2 text-gold-300">{t(STAGES[stage] ?? "solving.solving")}</p>
      <div className="mt-3 h-2 w-48 overflow-hidden rounded-full bg-velvet-600">
        <motion.div className="h-full bg-gold-500" animate={{ width: `${progress}%` }} transition={{ duration: 0.4 }} />
      </div>
      <p className="kkb-num mt-2 font-display text-md text-gold-300">{progress}%</p>
    </motion.div>
  );
}
