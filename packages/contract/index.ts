/**
 * @kkb/contract public surface.
 *
 * openapi.yaml is the source of truth (backend spec section 4). types.ts is generated
 * from it with openapi-typescript and must never be hand-edited. constants.json holds
 * SCORE_THRESHOLDS and the feature strengths/reaches of section 6.1, shared by the API,
 * the solver and the mocks.
 */
import type { components, paths } from "./types";
import constantsJson from "./constants.json";

export type { components, paths };
export type OperationIds = keyof paths;

export const constants = constantsJson as {
  warmth: { baseIndoor: number; baseOutdoor: number };
  noiseBase: number;
  scoreThresholds: { warmWarmth: number; quietNoise: number; nearExitM: number };
  features: Record<string, { group: string; strength: number; reachM: number }>;
  unscoredFeatures: string[];
  exitFeatures: string[];
  ruleDefaults: { nearFeatureMaxDistM: number; awayFromFeatureMinDistM: number; softWeightDefault: number };
  implicitRuleWeights: Record<string, number | string>;
  solverDefaults: Record<string, number>;
  repairDefaults: Record<string, number | boolean>;
  limits: Record<string, number>;
};

/** SCORE_THRESHOLDS of section 6.1: warm / quiet / near-exit table classification. */
export const SCORE_THRESHOLDS = constants.scoreThresholds;
/** Feature strengths (s) and reaches (r, metres) of section 6.1. */
export const FEATURE_SCORES = constants.features;
export const AVATAR_KEYS = ["dada", "dadi", "papa", "mummy", "ladka", "ladki", "munna", "munni"] as const;
export const API_PREFIX = "/v1";
