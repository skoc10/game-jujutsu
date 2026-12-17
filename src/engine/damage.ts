import type { Rng } from './rng';
import type { SkillDef, Stats } from './types';

export const DEF_SCALE = 200;

export interface DamageRoll {
  amount: number;
  crit: boolean;
}

/** Damage of a single hit of `skill`. */
export function computeHit(
  attacker: Stats,
  defender: Stats,
  skill: SkillDef,
  rng: Rng,
  multiplier = 1,
  forceCrit = false,
): DamageRoll {
  const perHit = skill.power / Math.max(1, skill.hits);
  const mitigation = DEF_SCALE / (DEF_SCALE + Math.max(0, defender.def));
  const variance = 0.95 + rng.next() * 0.1;
  const crit = rng.next() < attacker.critRate || forceCrit || skill.guaranteedCrit === true;
  const raw = attacker.atk * perHit * mitigation * variance * (crit ? attacker.critDmg : 1) * multiplier;
  return { amount: Math.max(1, Math.round(raw)), crit };
}

/** Essence a unit gains from taking a hit: a flat amount plus a share scaled by how hard it was hit. */
export function essenceFromDamage(amount: number, maxHp: number): number {
  return Math.round(4 + (amount / maxHp) * 60);
}
