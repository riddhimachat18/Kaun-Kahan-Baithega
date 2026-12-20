/**
 * Warmth and noise formulas for the hall designer (spec 6.1). Must match the seed
 * generator and the backend exactly: warmth = clamp(base + ΣwarmDecay - ΣcoldDecay),
 * noise = clamp(noiseBase + ΣloudDecay); thresholds imported from constants.json.
 */
import constantsJson from "@kkb/contract/constants.json";

const FEATURES = constantsJson.features as Record<string, { group: string; strength: number; reachM: number }>;
const THR = constantsJson.scoreThresholds;
const exitFeatures: string[] = constantsJson.exitFeatures;
const WARMTH = constantsJson.warmth;
const NOISE_BASE: number = constantsJson.noiseBase;

export interface Point { x: number; y: number; }

export interface FeatureInput extends Point {
  type: string;
  radiusM?: number | null;
}

export interface TableWithScores<T> {
  table: T;
  warmth: number;
  noise: number;
  distanceToExit: number | null;
}

export function computeTableScores<T extends Point>(
  hall: { indoor: boolean },
  tables: T[],
  features: FeatureInput[],
): (T & { warmth: number; noise: number; distanceToExit: number | null })[] {
  const base = hall.indoor ? WARMTH.baseIndoor : WARMTH.baseOutdoor;
  const exits = features.filter((f) => exitFeatures.includes(f.type));
  return tables.map((t) => {
    let warmth = base;
    let noise = NOISE_BASE;
    for (const f of features) {
      const cfg = FEATURES[f.type];
      if (!cfg) continue;
      const d = Math.max(Math.hypot(t.x - f.x, t.y - f.y), 0.01);
      const decay = Math.exp(-d / cfg.reachM);
      const s = f.radiusM ? cfg.strength * (f.radiusM / cfg.reachM) : cfg.strength;
      if (cfg.group === "warm") warmth += s * decay;
      if (cfg.group === "cold") warmth -= s * decay;
      if (cfg.group === "loud") noise += s * decay;
    }
    return {
      ...t,
      warmth: clamp(warmth),
      noise: clamp(noise),
      distanceToExit: exits.length
        ? Math.round(Math.min(...exits.map((f) => Math.hypot(t.x - f.x, t.y - f.y))) * 10) / 10
        : null,
    };
  });
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export const SCORE_THRESHOLDS = THR;

export function tableFlags(t: { warmth: number; noise: number; accessible?: boolean }): string[] {
  const f: string[] = [];
  if (t.warmth >= THR.warmWarmth) f.push("warm");
  if (t.noise <= THR.quietNoise) f.push("quiet");
  if (t.accessible) f.push("accessible");
  return f;
}

/** Heatmap colour for a warmth value: frost-blue → cream → marigold → deep orange. */
export function warmthColor(warmth: number): string {
  if (warmth < 30) return `rgba(158,216,245,${0.1 + (30 - warmth) / 30 * 0.5})`; // frost-blue
  if (warmth < 50) return `rgba(246,227,188,0.15)`;                                // cream ~neutral
  if (warmth < 70) return `rgba(244,163,0,${0.1 + (warmth - 50) / 20 * 0.4})`;    // marigold
  return `rgba(220,80,20,${0.25 + (warmth - 70) / 30 * 0.5})`;                    // deep orange
}

/** Heatmap colour for a noise value: soft purple rings. */
export function noiseColor(noise: number): string {
  return `rgba(140,60,200,${0.05 + noise / 100 * 0.45})`;
}

/** Grid snap: round metres to nearest 0.5 m. */
export function snap(val: number): number {
  return Math.round(val * 2) / 2;
}
