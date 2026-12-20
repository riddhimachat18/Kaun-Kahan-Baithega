/** Event accents, Devanagari labels and default order (design 2.1 event accents). */
import type { components } from "@kkb/contract/types";

export type EventType = components["schemas"]["EventType"];

export const EVENT_META: Record<EventType, { label: string; labelHi: string; accent: string }> = {
  haldi: { label: "Haldi", labelHi: "हल्दी", accent: "var(--kkb-acc-haldi)" },
  mehendi: { label: "Mehendi", labelHi: "मेहंदी", accent: "var(--kkb-acc-mehendi)" },
  dholki: { label: "Dholki", labelHi: "ढोलकी", accent: "var(--kkb-acc-dholki)" },
  sangeet: { label: "Sangeet", labelHi: "संगीत", accent: "var(--kkb-acc-sangeet)" },
  cocktail: { label: "Cocktail", labelHi: "कॉकटेल", accent: "var(--kkb-acc-cocktail)" },
  shaadi: { label: "Shaadi", labelHi: "शादी", accent: "var(--kkb-acc-shaadi)" },
  reception: { label: "Reception", labelHi: "रिसेप्शन", accent: "var(--kkb-acc-reception)" },
  custom: { label: "Custom", labelHi: "समारोह", accent: "var(--kkb-acc-custom)" },
};

/** Event accents dark enough to need cream text when used as a fill. */
export const DARK_ACCENTS: EventType[] = ["sangeet", "reception", "mehendi", "cocktail"];
export function accentText(type: EventType): string {
  return DARK_ACCENTS.includes(type) ? "var(--kkb-cream-50)" : "var(--kkb-ink-900)";
}

export const EVENT_ORDER: EventType[] = ["haldi", "mehendi", "dholki", "sangeet", "cocktail", "shaadi", "reception", "custom"];
export const DEFAULT_EVENTS: EventType[] = ["haldi", "mehendi", "sangeet", "shaadi", "reception"];
