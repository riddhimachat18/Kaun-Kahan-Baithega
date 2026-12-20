/**
 * Section 6.1 table score computation for the MSW mocks, kept numerically identical
 * to seed/generate-seed.mjs and to kkb-api: warmth/noise are clamped 0-100 sums of
 * strength * exp(-distance / reach) per warm/cold/loud feature; distanceToExit is the
 * distance to the nearest door or ramp.
 */
import { constants } from "../index";

export interface Point {
  x: number;
  y: number;
}

export interface ScoredTable extends Point {
  id: string;
  warmth: number;
  noise: number;
  distanceToExit: number | null;
}

export interface ScoredFeature extends Point {
  id?: string;
  type: string;
  radiusM?: number | null;
}

export function computeTableScores<
  T extends Point & { id: string; warmth?: number; noise?: number; distanceToExit?: number | null },
>(hall: { indoor: boolean }, tables: T[], features: ScoredFeature[]): T[] {
  const base = hall.indoor ? constants.warmth.baseIndoor : constants.warmth.baseOutdoor;
  const exits = features.filter((f) => constants.exitFeatures.includes(f.type));
  for (const t of tables) {
    let warmth = base;
    let noise = constants.noiseBase;
    for (const f of features) {
      const cfg = constants.features[f.type];
      if (!cfg) continue;
      const d = Math.max(Math.hypot(t.x - f.x, t.y - f.y), 0.01);
      const decay = Math.exp(-d / cfg.reachM);
      const strength = f.radiusM ? cfg.strength * (f.radiusM / cfg.reachM) : cfg.strength;
      if (cfg.group === "warm") warmth += strength * decay;
      if (cfg.group === "cold") warmth -= strength * decay;
      if (cfg.group === "loud") noise += strength * decay;
    }
    t.warmth = clamp100(warmth);
    t.noise = clamp100(noise);
    t.distanceToExit = exits.length
      ? Math.round(Math.min(...exits.map((f) => Math.hypot(t.x - f.x, t.y - f.y))) * 10) / 10
      : null;
  }
  return tables;
}

export function tableFlags(t: { warmth: number; noise: number; accessible?: boolean }): string[] {
  const flags: string[] = [];
  if (t.warmth >= constants.scoreThresholds.warmWarmth) flags.push("warm");
  if (t.noise <= constants.scoreThresholds.quietNoise) flags.push("quiet");
  if (t.accessible) flags.push("accessible");
  return flags;
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}
