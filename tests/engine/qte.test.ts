import { describe, expect, it } from 'vitest';
import { getSkill } from '../../src/data';
import { buildQteSpec, gradeQte } from '../../src/engine/qte';
import { getUnit } from '../../src/engine/rules';
import type { QteSpec } from '../../src/engine/types';
import { startBattle } from './helpers';

const spec: QteSpec = { durationMs: 1500, targetMs: 900, perfectMs: 45, goodMs: 130 };

describe('Breakpoint grading', () => {
  it('grades by absolute deviation from the ideal moment', () => {
    expect(gradeQte(spec, 0)).toBe('perfect');
    expect(gradeQte(spec, 45)).toBe('perfect');
    expect(gradeQte(spec, -45)).toBe('perfect');
    expect(gradeQte(spec, 46)).toBe('good');
    expect(gradeQte(spec, -130)).toBe('good');
    expect(gradeQte(spec, 131)).toBe('miss');
    expect(gradeQte(spec, -400)).toBe('miss');
  });

  it('treats no strike at all as a miss', () => {
    expect(gradeQte(spec, null)).toBe('miss');
    expect(gradeQte(spec, Number.NaN)).toBe('miss');
  });
});

describe('Breakpoint spec', () => {
  const state = startBattle('pyre');
  const ren = getUnit(state, 'p0')!;
  const victor = getUnit(state, 'p1')!;
  const hook = getSkill('ren_rending_hook');
  const severance = getSkill('victor_severance');

  it('gives Ren 40% wider windows than the base timing', () => {
    const base = buildQteSpec(victor, severance, 0.5);
    const wide = buildQteSpec(ren, hook, 0.5);
    expect(base.perfectMs).toBe(45);
    expect(wide.perfectMs).toBe(63);
    expect(wide.goodMs).toBe(182);
  });

  it('widens the windows further while in Flow', () => {
    const flowing = structuredClone(ren);
    flowing.statuses.push({ id: 'flow', stacks: 1, duration: 2, fresh: false });
    expect(buildQteSpec(flowing, hook, 0.5).perfectMs).toBeGreaterThan(buildQteSpec(ren, hook, 0.5).perfectMs);
  });

  it('keeps the whole good window inside the bar for any roll', () => {
    for (const roll of [0, 0.25, 0.5, 0.75, 0.999]) {
      const s = buildQteSpec(ren, hook, roll);
      expect(s.targetMs - s.goodMs).toBeGreaterThan(0);
      expect(s.targetMs + s.goodMs).toBeLessThan(s.durationMs);
    }
  });

  it('refuses skills without a Breakpoint', () => {
    expect(() => buildQteSpec(ren, getSkill('ren_jab_rush'), 0.5)).toThrow();
  });
});
