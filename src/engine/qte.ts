import { qteWindowScale } from './stats';
import type { QteGrade, QteSpec, SkillDef, UnitState } from './types';

export const QTE_MULTIPLIER: Record<QteGrade, number> = { perfect: 2.5, good: 1.2, miss: 1 };
/** Rewards for a perfect Breakpoint. */
export const PERFECT_ESSENCE = 20;
export const FLOW_STATUS = 'flow';
export const FLOW_DURATION = 2;

/**
 * Builds the timing challenge for `skill` used by `unit`.
 * `roll` (0..1) places the ideal moment in the later part of the bar so it cannot be memorised.
 */
export function buildQteSpec(unit: UnitState, skill: SkillDef, roll: number): QteSpec {
  if (!skill.qte) throw new Error(`Skill ${skill.id} has no Breakpoint`);
  const scale = qteWindowScale(unit);
  return {
    durationMs: skill.qte.durationMs,
    targetMs: Math.round(skill.qte.durationMs * (0.5 + roll * 0.3)),
    perfectMs: Math.round(skill.qte.perfectMs * scale),
    goodMs: Math.round(skill.qte.goodMs * scale),
  };
}

/** Grades a strike by its deviation from the ideal moment; null means the player never struck. */
export function gradeQte(spec: QteSpec, offsetMs: number | null): QteGrade {
  if (offsetMs === null || !Number.isFinite(offsetMs)) return 'miss';
  const deviation = Math.abs(offsetMs);
  if (deviation <= spec.perfectMs) return 'perfect';
  if (deviation <= spec.goodMs) return 'good';
  return 'miss';
}
