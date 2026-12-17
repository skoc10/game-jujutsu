import { getStatus, getUnitDef } from '../data';
import type { Stats, StatusId, UnitState } from './types';

/** Effective stats of a unit: base stats modified by its active statuses. */
export function getStats(unit: UnitState): Stats {
  const base = getUnitDef(unit.defId).stats;
  let { atk, def, spd, critRate } = base;
  for (const s of unit.statuses) {
    for (const e of getStatus(s.id).effects) {
      if (e.kind === 'statAdd') critRate += e.value;
      else if (e.kind === 'statMult') {
        if (e.stat === 'atk') atk *= e.value;
        else if (e.stat === 'def') def *= e.value;
        else spd *= e.value;
      }
    }
  }
  return { ...base, atk, def, spd, critRate: Math.min(1, Math.max(0, critRate)), maxHp: unit.maxHp };
}

/** Multiplier on Breakpoint timing windows from passives and statuses. */
export function qteWindowScale(unit: UnitState): number {
  let scale = 1;
  for (const p of getUnitDef(unit.defId).passives ?? []) {
    if (p.kind === 'qteWindowBonus') scale += p.value;
  }
  for (const s of unit.statuses) {
    for (const e of getStatus(s.id).effects) {
      if (e.kind === 'qteWindow') scale += e.bonus;
    }
  }
  return scale;
}

export function isAlive(unit: UnitState): boolean {
  return unit.hp > 0;
}

export function hasStatus(unit: UnitState, id: StatusId): boolean {
  return unit.statuses.some((s) => s.id === id);
}

export function stacksOf(unit: UnitState, id: StatusId): number {
  return unit.statuses.find((s) => s.id === id)?.stacks ?? 0;
}
