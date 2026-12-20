import { DoorIcon, EarIcon, FlameIcon, WheelchairIcon, StampIcon } from "./icons";
import type { FeatureType } from "@/features/rules";

/** Small icon for a rule target feature; falls back to a flame. Used in RuleCard, RishtaGraph, RuleEditor. */
export function FeatureGlyph({ type, size = 18 }: { type?: string | null; size?: number }) {
  const t = (type ?? "") as FeatureType | "accessible_seat" | "fixed_table" | "not_table";
  const Icon =
    t === "door" ? DoorIcon :
    t === "dj_speaker" || t === "stage" ? EarIcon :
    t === "accessible_seat" ? WheelchairIcon :
    t === "fixed_table" || t === "not_table" ? StampIcon :
    FlameIcon;
  return <Icon size={size} />;
}
