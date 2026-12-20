/**
 * Venue fixtures for the Mandap floor plan. Each type has a fixed real-world footprint
 * (metres) so a heater stays heater-sized and a stage stays stage-sized on any plan.
 * Types are the contract's FeatureType enum; their warmth/noise effect comes from
 * packages/contract/constants.json via features/hallScores.ts.
 */
export type FixtureShape = { kind: "rect"; w: number; h: number } | { kind: "circle"; r: number };

export interface FixtureDef {
  type: string;
  icon: string;
  color: string;
  shape: FixtureShape;
  name: { en: string; hinglish: string };
  effect: { en: string; hinglish: string };
}

export const FIXTURES: FixtureDef[] = [
  { type: "stage", icon: "🎭", color: "#A3449B", shape: { kind: "rect", w: 6, h: 3 },
    name: { en: "Stage", hinglish: "Stage" },
    effect: { en: "Loud within 8 m", hinglish: "8 m tak shor" } },
  { type: "mandap", icon: "🪔", color: "#D4A64A", shape: { kind: "rect", w: 4, h: 4 },
    name: { en: "Mandap", hinglish: "Mandap" },
    effect: { en: "Ceremony area", hinglish: "Pheron ki jagah" } },
  { type: "dj_speaker", icon: "🔊", color: "#2D3E8C", shape: { kind: "rect", w: 2, h: 1.2 },
    name: { en: "DJ booth", hinglish: "DJ" },
    effect: { en: "Very loud within 6 m", hinglish: "6 m tak bahut shor" } },
  { type: "heater", icon: "🔥", color: "#E0561B", shape: { kind: "circle", r: 0.45 },
    name: { en: "Heater", hinglish: "Heater / Angithi" },
    effect: { en: "Warms tables within 4 m", hinglish: "4 m tak garmi" } },
  { type: "bonfire", icon: "🪵", color: "#F08A00", shape: { kind: "circle", r: 0.9 },
    name: { en: "Bonfire", hinglish: "Alaav" },
    effect: { en: "Warms tables within 6 m", hinglish: "6 m tak garmi" } },
  { type: "buffet", icon: "🍽", color: "#C98500", shape: { kind: "rect", w: 5, h: 1.5 },
    name: { en: "Buffet", hinglish: "Khana / Buffet" },
    effect: { en: "A little busy within 4 m", hinglish: "4 m tak thoda shor" } },
  { type: "door", icon: "🚪", color: "#16807A", shape: { kind: "rect", w: 1.8, h: 0.35 },
    name: { en: "Door", hinglish: "Darwaza" },
    effect: { en: "Cold draught within 5 m", hinglish: "5 m tak thandi hawa" } },
  { type: "open_side", icon: "🌬", color: "#5BA8CF", shape: { kind: "rect", w: 5, h: 0.35 },
    name: { en: "Open side", hinglish: "Khula hissa" },
    effect: { en: "Cold within 6 m", hinglish: "6 m tak thand" } },
  { type: "ac_vent", icon: "❄️", color: "#5BA8CF", shape: { kind: "rect", w: 1.2, h: 0.35 },
    name: { en: "AC vent", hinglish: "AC" },
    effect: { en: "Cold within 4 m", hinglish: "4 m tak thand" } },
  { type: "ramp", icon: "♿", color: "#4F7D3A", shape: { kind: "rect", w: 1.5, h: 2 },
    name: { en: "Ramp", hinglish: "Ramp" },
    effect: { en: "Step-free entry", hinglish: "Wheelchair ke liye raasta" } },
  { type: "washroom", icon: "🚻", color: "#16807A", shape: { kind: "rect", w: 3, h: 3 },
    name: { en: "Washroom", hinglish: "Washroom" },
    effect: { en: "Marks the washrooms", hinglish: "Washroom kahan hai" } },
];

export const FIXTURE_BY_TYPE: Record<string, FixtureDef> = Object.fromEntries(FIXTURES.map((f) => [f.type, f]));

/** Half-extents in metres, used to keep tables off fixtures. */
export function fixtureHalf(type: string): { hw: number; hh: number } {
  const d = FIXTURE_BY_TYPE[type];
  if (!d) return { hw: 0.5, hh: 0.5 };
  return d.shape.kind === "rect" ? { hw: d.shape.w / 2, hh: d.shape.h / 2 } : { hw: d.shape.r, hh: d.shape.r };
}

/** Table radius in metres for a round table of this many seats (chairs sit just outside). */
export function tableRadiusM(capacity: number): number {
  return 0.45 + capacity * 0.055;
}
