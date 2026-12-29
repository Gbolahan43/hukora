/**
 * Rubric v1 (expert-set) + plan guardrails — PRD F4.2 / F7 / §12.
 * Every prediction written to the ledger stamps this version + weights so
 * calibration analysis (V2) can compare like with like.
 */

export const RUBRIC_VERSION = "v1.0-expert";

export const RUBRIC_WEIGHTS = {
  hookStrength: 0.25,
  standaloneComprehension: 0.2,
  informationDensity: 0.2,
  emotionalEnergy: 0.15,
  completeness: 0.1,
  topicDiversity: 0.1,
} as const;

export type RubricFactor = keyof typeof RUBRIC_WEIGHTS;

/** Per-video length caps in seconds (cost control, F1.2). Slice-1 defaults. */
export const PLAN_CAPS_SEC = {
  free: 3600, // 60 min — PRD §12
  creator: 7200, // 120 min
  growth: 10800, // 180 min
  dfy: 14400, // 240 min — operator-run, generous cap
} as const;

export const PLAN_LABELS: Record<keyof typeof PLAN_CAPS_SEC, string> = {
  free: "Free",
  creator: "Creator $19",
  growth: "Growth $39",
  dfy: "Done-For-You $300+",
};

import type { PlanId } from "./ledger-types";

export function planCapSec(plan: PlanId): number {
  return PLAN_CAPS_SEC[plan];
}

export function planCapLabel(plan: PlanId): string {
  const min = Math.round(PLAN_CAPS_SEC[plan] / 60);
  return `${min} min`;
}
