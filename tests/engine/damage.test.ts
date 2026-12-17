import { describe, expect, it } from 'vitest';
import { computeHit, essenceFromDamage } from '../../src/engine/damage';
import type { Rng } from '../../src/engine/rng';
import type { SkillDef, Stats } from '../../src/engine/types';

/** RNG that replays a fixed list of values. */
const fixedRng = (...values: number[]): Rng => {
  let i = 0;
  return { next: () => values[i++ % values.length]!, state: () => i };
};

const stats = (over: Partial<Stats> = {}): Stats => ({
  maxHp: 1000,
  atk: 100,
  def: 0,
  spd: 100,
  critRate: 0.2,
  critDmg: 1.5,
  domainPower: 0,
  ...over,
});

const skill = (over: Partial<SkillDef> = {}): SkillDef => ({
  id: 't',
  name: 'Test',
  description: '',
  kind: 'skill',
  cost: 0,
  essenceGain: 0,
  target: 'enemy',
  power: 2,
  hits: 1,
  tags: [],
  ...over,
});

// variance roll 0.5 -> exactly 1.0x; second value is the crit roll.
const NO_CRIT = [0.5, 0.99] as const;
const CRIT = [0.5, 0.0] as const;

describe('damage', () => {
  it('scales with attack and skill power', () => {
    expect(computeHit(stats(), stats(), skill(), fixedRng(...NO_CRIT))).toEqual({ amount: 200, crit: false });
  });

  it('is reduced by defense', () => {
    const hit = computeHit(stats(), stats({ def: 200 }), skill(), fixedRng(...NO_CRIT));
    expect(hit.amount).toBe(100);
  });

  it('applies crit damage when the crit roll succeeds', () => {
    expect(computeHit(stats(), stats(), skill(), fixedRng(...CRIT))).toEqual({ amount: 300, crit: true });
  });

  it('always crits with guaranteedCrit', () => {
    const hit = computeHit(stats({ critRate: 0 }), stats(), skill({ guaranteedCrit: true }), fixedRng(...NO_CRIT));
    expect(hit.crit).toBe(true);
  });

  it('splits power across hits', () => {
    const hit = computeHit(stats(), stats(), skill({ hits: 2 }), fixedRng(...NO_CRIT));
    expect(hit.amount).toBe(100);
  });

  it('applies an external multiplier', () => {
    expect(computeHit(stats(), stats(), skill(), fixedRng(...NO_CRIT), 2.5).amount).toBe(500);
  });

  it('never deals less than 1', () => {
    const hit = computeHit(stats({ atk: 0 }), stats(), skill(), fixedRng(...NO_CRIT));
    expect(hit.amount).toBe(1);
  });

  it('grants more essence for heavier hits', () => {
    expect(essenceFromDamage(300, 1000)).toBeGreaterThan(essenceFromDamage(50, 1000));
  });
});
