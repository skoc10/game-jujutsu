import { describe, expect, it } from 'vitest';
import { applyStatus, consumeMark, removeStatus, tickTurnEnd, tickTurnStart } from '../../src/engine/effects';
import { getUnit } from '../../src/engine/rules';
import { getStats, stacksOf } from '../../src/engine/stats';
import type { BattleEvent, UnitState } from '../../src/engine/types';
import { startBattle } from './helpers';

const ren = (): UnitState => getUnit(startBattle('pyre'), 'p0')!; // 1300 max HP

describe('status effects', () => {
  it('Burn deals 4% of base max HP per stack at turn start', () => {
    const unit = ren();
    const events: BattleEvent[] = [];
    applyStatus(unit, 'burn', { duration: 3, stacks: 2, fresh: false }, events);
    tickTurnStart(unit, events);
    expect(unit.hp).toBe(1300 - 104);
    expect(events.at(-1)).toEqual({ type: 'dot', uid: 'p0', statusId: 'burn', amount: 104 });
  });

  it('stacks up to the cap and refreshes duration', () => {
    const unit = ren();
    const events: BattleEvent[] = [];
    applyStatus(unit, 'burn', { duration: 1, fresh: false }, events);
    applyStatus(unit, 'burn', { duration: 3, stacks: 5, fresh: false }, events);
    expect(stacksOf(unit, 'burn')).toBe(3);
    expect(unit.statuses[0]!.duration).toBe(3);
  });

  it('expires after its duration, counted at the end of the bearer turn', () => {
    const unit = ren();
    const events: BattleEvent[] = [];
    applyStatus(unit, 'burn', { duration: 2, fresh: false }, events);
    tickTurnEnd(unit, events);
    expect(stacksOf(unit, 'burn')).toBe(1);
    tickTurnEnd(unit, events);
    expect(stacksOf(unit, 'burn')).toBe(0);
    expect(events.at(-1)).toEqual({ type: 'statusExpired', uid: 'p0', statusId: 'burn' });
  });

  it('does not count the turn a status was self-applied on', () => {
    const unit = ren();
    applyStatus(unit, 'flow', { duration: 1, fresh: true }, []);
    tickTurnEnd(unit, []);
    expect(stacksOf(unit, 'flow')).toBe(1);
    tickTurnEnd(unit, []);
    expect(stacksOf(unit, 'flow')).toBe(0);
  });

  it('Soul Wound cuts max HP, clamps current HP, and restores only the cap when removed', () => {
    const unit = ren();
    applyStatus(unit, 'soul_wound', { duration: 3, stacks: 2, fresh: false }, []);
    expect(unit.maxHp).toBe(Math.round(1300 * 0.84));
    expect(unit.hp).toBe(unit.maxHp);

    const woundedHp = unit.hp;
    expect(removeStatus(unit, 'soul_wound')).toBe(true);
    expect(unit.maxHp).toBe(1300);
    expect(unit.hp).toBe(woundedHp);
  });

  it('modifies stats while active', () => {
    const unit = ren();
    const baseCrit = getStats(unit).critRate;
    applyStatus(unit, 'flow', { duration: 2, fresh: true }, []);
    expect(getStats(unit).critRate).toBeCloseTo(baseCrit + 0.25);

    const baseDef = getStats(unit).def;
    applyStatus(unit, 'hardened', { duration: 2, fresh: true }, []);
    expect(getStats(unit).def).toBeCloseTo(baseDef * 1.6);
  });

  it('a mark is consumed exactly once', () => {
    const unit = ren();
    applyStatus(unit, 'marked', { duration: 2, fresh: false }, []);
    expect(consumeMark(unit)).toBe(true);
    expect(consumeMark(unit)).toBe(false);
  });
});
