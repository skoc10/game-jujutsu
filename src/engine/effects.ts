import { getStatus, getUnitDef } from '../data';
import type { BattleEvent, StatusId, UnitState } from './types';

export interface ApplyOptions {
  duration: number;
  stacks?: number;
  /** True when applied during the bearer's own turn. */
  fresh: boolean;
}

/** Adds a status or stacks/refreshes an existing one. Mutates `unit`. */
export function applyStatus(unit: UnitState, id: StatusId, opts: ApplyOptions, events: BattleEvent[]): void {
  const def = getStatus(id);
  const add = opts.stacks ?? 1;
  const existing = unit.statuses.find((s) => s.id === id);
  if (existing) {
    existing.stacks = Math.min(def.maxStacks, existing.stacks + add);
    existing.duration = Math.max(existing.duration, opts.duration);
    existing.fresh = opts.fresh;
  } else {
    unit.statuses.push({ id, stacks: Math.min(def.maxStacks, add), duration: opts.duration, fresh: opts.fresh });
  }
  recomputeMaxHp(unit);
  events.push({ type: 'statusApplied', uid: unit.uid, statusId: id, stacks: unit.statuses.find((s) => s.id === id)!.stacks });
}

/** Removes a status. Returns whether it was present. */
export function removeStatus(unit: UnitState, id: StatusId): boolean {
  const before = unit.statuses.length;
  unit.statuses = unit.statuses.filter((s) => s.id !== id);
  recomputeMaxHp(unit);
  return unit.statuses.length !== before;
}

/** Max HP follows max-HP cuts; current HP is clamped but never restored. */
export function recomputeMaxHp(unit: UnitState): void {
  const base = getUnitDef(unit.defId).stats.maxHp;
  let cut = 0;
  for (const s of unit.statuses) {
    for (const e of getStatus(s.id).effects) {
      if (e.kind === 'maxHpCut') cut += e.pct * s.stacks;
    }
  }
  unit.maxHp = Math.max(1, Math.round(base * (1 - Math.min(0.9, cut))));
  unit.hp = Math.min(unit.hp, unit.maxHp);
}

/** Damage-over-time at the start of the bearer's turn. */
export function tickTurnStart(unit: UnitState, events: BattleEvent[]): void {
  const base = getUnitDef(unit.defId).stats.maxHp;
  for (const s of unit.statuses) {
    for (const e of getStatus(s.id).effects) {
      if (e.kind !== 'dot' || unit.hp <= 0) continue;
      const amount = Math.max(1, Math.round(base * e.pctMaxHp * s.stacks));
      unit.hp = Math.max(0, unit.hp - amount);
      events.push({ type: 'dot', uid: unit.uid, statusId: s.id, amount });
    }
  }
}

/** Durations count down at the end of the bearer's turn; expired statuses are removed. */
export function tickTurnEnd(unit: UnitState, events: BattleEvent[]): void {
  for (const s of unit.statuses) {
    if (s.fresh) s.fresh = false;
    else s.duration -= 1;
  }
  const expired = unit.statuses.filter((s) => s.duration <= 0);
  if (expired.length === 0) return;
  unit.statuses = unit.statuses.filter((s) => s.duration > 0);
  recomputeMaxHp(unit);
  for (const s of expired) events.push({ type: 'statusExpired', uid: unit.uid, statusId: s.id });
}

/** If the unit bears a mark, consumes it and reports true. */
export function consumeMark(unit: UnitState): boolean {
  const marked = unit.statuses.find((s) => getStatus(s.id).effects.some((e) => e.kind === 'mark'));
  if (!marked) return false;
  removeStatus(unit, marked.id);
  return true;
}
