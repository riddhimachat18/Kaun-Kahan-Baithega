/** Rule-side shared metadata: type groups, plain-English previews and feature icons. */
import type { components } from "@kkb/contract/types";
import { DoorIcon, EarIcon, FlameIcon, WheelchairIcon, StampIcon } from "@/ui/icons";

export type Rule = components["schemas"]["Rule"];
export type RuleType = components["schemas"]["RuleType"];
export type FeatureType = components["schemas"]["FeatureType"];

export const RULE_TYPES: RuleType[] = [
  "apart", "together", "near_feature", "away_from_feature", "accessible_seat",
  "same_side_mix", "kids_with_family", "fixed_table", "not_table",
];

/** Ledger groups of design 6.11. */
export const RULE_GROUPS: { key: string; types: RuleType[] }[] = [
  { key: "rules.group.apart", types: ["apart", "not_table"] },
  { key: "rules.group.together", types: ["together", "kids_with_family", "same_side_mix"] },
  { key: "rules.group.feature", types: ["near_feature", "away_from_feature"] },
  { key: "rules.group.access", types: ["accessible_seat"] },
  { key: "rules.group.table", types: ["fixed_table"] },
];

export const FEATURE_LABEL: Partial<Record<FeatureType, string>> = {
  heater: "Heater",
  bonfire: "Bonfire",
  door: "Darwaza",
  open_side: "Khula side",
  ac_vent: "AC vent",
  stage: "Stage",
  dj_speaker: "DJ speaker",
  buffet: "Buffet",
  ramp: "Ramp",
  washroom: "Washroom",
  mandap: "Mandap",
};

/** Small icon per feature rule target; falls back to the flame. Supply to JSX callers. */
export const FEATURE_ICON_MAP = {
  door: "DoorIcon",
  dj_speaker: "EarIcon",
  stage: "EarIcon",
  accessible_seat: "WheelchairIcon",
  fixed_table: "StampIcon",
  not_table: "StampIcon",
} as const;

export function isFeatureRule(r: Rule): boolean {
  return r.type === "near_feature" || r.type === "away_from_feature";
}

export function isPairRule(r: Rule): boolean {
  return r.type === "apart" || r.type === "together";
}

/** Live plain-English preview line for the O5 sentence builder. */
export function rulePreview(opts: {
  subjects: { name: string }[];
  type: RuleType;
  strength?: string;
  featureType?: string | null;
  tableLabel?: string | null;
  scopeLabel: string;
}): string {
  const names = opts.subjects.map((s) => s.name).join(", ");
  const hard = opts.strength !== "soft";
  const verb =
    opts.type === "apart" ? "seat apart from" :
    opts.type === "together" ? "seat together with" :
    opts.type === "near_feature" ? "seat near the" :
    opts.type === "away_from_feature" ? "seat away from the" :
    opts.type === "accessible_seat" ? "give an accessible table to" :
    opts.type === "kids_with_family" ? "seat the children with" :
    opts.type === "fixed_table" ? "fix the table for" :
    opts.type === "not_table" ? "keep away from the table for" :
    "mix both sides for";
  const tail = isFeaturePair(opts.type) ? `${opts.featureType ?? "feature"}` :
    opts.type === "fixed_table" || opts.type === "not_table" ? (opts.tableLabel ?? "table") : "";
  return `${hard ? "Must" : "If possible"}: ${names} — ${verb} ${tail}`.replace(/\s+/g, " ").replace(/ :/, ":").concat(` · ${opts.scopeLabel}`);
}

function isFeaturePair(t: RuleType): boolean {
  return t === "near_feature" || t === "away_from_feature";
}

/** Scope chip label ("Sab functions" / event labels). */
export function scopeLabelOf(scope: Rule["scope"], eventLabels: Record<string, string>): string {
  if (scope?.allEvents) return "Sab functions";
  const labels = (scope?.eventIds ?? []).map((id) => eventLabels[id] ?? id);
  return labels.length ? labels.join(", ") : "Sab functions";
}
