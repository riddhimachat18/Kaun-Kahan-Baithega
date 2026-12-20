/** Proposed rule card (design 6.10): Pakka stamp, Nahi crumple, Badlo editor, 5-diya confidence. */
import { useState } from "react";
import { motion } from "motion/react";
import type { components } from "@kkb/contract/types";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { Diya } from "@/ui/motifs";
import { FeatureGlyph } from "@/ui/FeatureGlyph";
import { isPairRule } from "@/features/rules";
import { useT } from "@/i18n/useT";

type Rule = components["schemas"]["Rule"];
type Guest = components["schemas"]["Guest"];

export function RuleCard({ rule, guests, onPakka, onNahi, onBadlo, onAmbiguity, blockedMentions }: {
  rule: Rule;
  guests: Guest[];
  onPakka: () => void;
  onNahi: () => void;
  onBadlo: () => void;
  onAmbiguity?: () => void;
  blockedMentions?: string[];
}) {
  const t = useT();
  const [stamped, setStamped] = useState(false);
  const [crumpled, setCrumpled] = useState(false);
  const blocked = (rule.blockedBy ?? []).length > 0;
  const subjectGuests = (rule.subjects ?? [])
    .filter((s) => s.kind === "guest")
    .map((s) => guests.find((g) => g.id === s.id))
    .filter(Boolean) as Guest[];
  const featureType = rule.target?.featureType ?? null;
  const weight = rule.weight ?? 50;
  const diyas = Math.max(1, Math.round(((rule.confidence ?? 0.8) * 5)));

  const doPakka = () => {
    setStamped(true);
    window.setTimeout(onPakka, 650);
  };
  const doNahi = () => {
    setCrumpled(true);
    window.setTimeout(onNahi, 350);
  };

  return (
    <motion.article
      layout
      animate={crumpled ? { scale: 0.4, rotate: 30, opacity: 0 } : { scale: 1, rotate: 0, opacity: blocked ? 0.65 : 1 }}
      transition={{ duration: 0.35 }}
      className="kkb-card relative overflow-hidden p-4"
    >
      <div className="flex items-start gap-4">
        <div className="flex shrink-0 items-center gap-1">
          {isPairRule(rule) ? (
            <>
              {subjectGuests.slice(0, 2).map((g) => (
                <Avatar key={g.id} avatar={g.avatar} name={g.name} size={44} ring={g.side} />
              ))}
            </>
          ) : (
            <>
              {subjectGuests.slice(0, 1).map((g) => (
                <Avatar key={g.id} avatar={g.avatar} name={g.name} size={44} ring={g.side} />
              ))}
              <span className="flex flex-col items-center text-gold-700">
                <FeatureGlyph type={rule.type === "accessible_seat" ? rule.type : featureType} size={20} />
                <span className="text-[10px] uppercase tracking-wide">{featureType ?? rule.type}</span>
              </span>
            </>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-md text-ink-900">{rule.reasonText || rule.type}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-600">
            <span className={`rounded-full border px-2 ${rule.strength === "hard" ? "border-clash-500 text-clash-500" : "border-marigold-500 text-marigold-500"}`}>
              {rule.strength === "hard" ? t("rules.hard") : t("rules.soft")}
            </span>
            {rule.strength === "soft" && (
              <label className="flex items-center gap-1">
                {t("gossip.weight")}
                <input
                  type="range" min={1} max={100} value={weight}
                  onChange={() => undefined}
                  aria-readonly
                  className="accent-marigold-500"
                />
                <span className="kkb-num">{weight}</span>
              </label>
            )}
            <span className="flex items-center gap-0.5" aria-label={`${t("gossip.confidence")}: ${diyas}/5`}>
              {Array.from({ length: 5 }, (_, i) => (
                <span key={i} className={i < diyas ? "" : "opacity-25 grayscale"}><Diya size={14} flameOnly /></span>
              ))}
            </span>
          </p>
          {rule.source?.quote && (
            <p className="mt-2 border-l-2 border-gold-500 pl-2 font-hand text-sm text-ink-600">“{rule.source.quote}”</p>
          )}
        </div>
      </div>

      {blocked && (
        <button
          type="button"
          onClick={onAmbiguity}
          className="kkb-focus mt-3 w-full rounded-input border border-marigold-500 bg-cream-100 px-3 py-2 text-left text-sm text-marigold-500"
        >
          {t("gossip.blockedBy")} {blockedMentions?.length ? blockedMentions.join(", ") : ""} → {t("gossip.resolveWho")}
        </button>
      )}

      <div className="mt-3 flex justify-end gap-2">
        <Button variant="onCream" onClick={onBadlo} disabled={blocked}>{t("cta.editRule")}</Button>
        <Button variant="danger" onClick={doNahi} disabled={blocked}>{t("cta.rejectRule")}</Button>
        <Button quirky onClick={doPakka} disabled={blocked || stamped}>{stamped ? t("gossip.pakkaDone") : t("cta.confirmRule")}</Button>
      </div>

      {stamped && (
        <motion.div
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          initial={{ scale: 1.6, rotate: -8, opacity: 0 }}
          animate={{ scale: [1.6, 0.95, 1], rotate: [-8, -4, 0], opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          <span className="rounded-input border-4 border-mehendi-600 px-4 py-1 font-quirky text-q2 text-mehendi-600" lang="hi">पक्का</span>
        </motion.div>
      )}
    </motion.article>
  );
}
