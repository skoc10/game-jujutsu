import { describe, expect, it } from 'vitest';
import { reduce } from '../../src/engine/battle';
import { canUseSkill, getUnit } from '../../src/engine/rules';
import { hasStatus } from '../../src/engine/stats';
import { act, playOut, startBattle } from './helpers';

const REN = 'p0';
const VICTOR = 'p1';
const MIRA = 'p2';
const ENEMY = 'e0';

describe('battle flow', () => {
  it('opens with the fastest unit to act', () => {
    const state = startBattle('pyre');
    expect(state.activeUid).toBe(REN);
    expect(state.phase).toBe('awaitCommand');
    expect(state.turn).toBe(1);
  });

  it('resolves a basic attack: damage dealt, essence gained, turn passes', () => {
    const before = startBattle('pyre');
    const { state, events, error } = reduce(before, { type: 'USE_SKILL', skillId: 'ren_jab_rush', targetUid: ENEMY });
    expect(error).toBeUndefined();

    const pyre = getUnit(state, ENEMY)!;
    expect(pyre.hp).toBeLessThan(pyre.maxHp);
    expect(getUnit(state, REN)!.essence).toBe(getUnit(before, REN)!.essence + 20);
    expect(pyre.essence).toBeGreaterThan(0);
    expect(events.filter((e) => e.type === 'damage')).toHaveLength(2);
    expect(state.activeUid).not.toBe(REN);
  });

  it('does not mutate the previous state', () => {
    const before = startBattle('pyre');
    const snapshot = structuredClone(before);
    reduce(before, { type: 'USE_SKILL', skillId: 'ren_jab_rush', targetUid: ENEMY });
    expect(before).toEqual(snapshot);
  });

  it('rejects unaffordable skills, invalid targets and out-of-turn actions', () => {
    const before = startBattle('pyre');
    const broke = reduce(before, { type: 'USE_SKILL', skillId: 'ren_skybreaker', targetUid: ENEMY });
    expect(broke.error).toBe('Not enough Essence');
    expect(broke.state).toBe(before);
    expect(reduce(before, { type: 'USE_SKILL', skillId: 'ren_jab_rush', targetUid: REN }).error).toBe('Invalid target');
    expect(reduce(before, { type: 'USE_SKILL', skillId: 'victor_measured_cut', targetUid: ENEMY }).error).toBe('Unknown skill');
    expect(reduce(before, { type: 'ENEMY_ACT' }).error).toBe('Not the enemy turn');
    expect(reduce(before, { type: 'QTE_RESULT', offsetMs: 0 }).error).toBe('No Breakpoint in progress');
  });

  it('is deterministic for a given seed', () => {
    expect(playOut('pyre', 7).state).toEqual(playOut('pyre', 7).state);
  });

  it('refuses actions once the battle is over', () => {
    const { state } = playOut('pyre', 3);
    expect(state.phase).toBe('ended');
    expect(state.activeUid).toBeNull();
    expect(reduce(state, { type: 'ENEMY_ACT' }).error).toBe('Battle is over');
  });
});

describe('Breakpoint flow', () => {
  const armed = () => {
    const state = startBattle('pyre');
    getUnit(state, REN)!.essence = 100;
    return state;
  };

  it('pauses on a Breakpoint skill without spending anything yet', () => {
    const { state, events } = reduce(armed(), { type: 'USE_SKILL', skillId: 'ren_skybreaker', targetUid: ENEMY });
    expect(state.phase).toBe('qte');
    expect(state.pending?.skillId).toBe('ren_skybreaker');
    expect(state.activeUid).toBe(REN);
    expect(getUnit(state, REN)!.essence).toBe(100);
    expect(getUnit(state, ENEMY)!.hp).toBe(getUnit(state, ENEMY)!.maxHp);
    expect(events).toEqual([{ type: 'qteStart', uid: REN, skillId: 'ren_skybreaker' }]);
    expect(reduce(state, { type: 'USE_SKILL', skillId: 'ren_jab_rush', targetUid: ENEMY }).error).toBe('Not the player turn');
  });

  it('spends essence, sets the cooldown and passes the turn once resolved', () => {
    const paused = act(armed(), { type: 'USE_SKILL', skillId: 'ren_skybreaker', targetUid: ENEMY });
    const after = act(paused, { type: 'QTE_RESULT', offsetMs: null });
    const ren = getUnit(after, REN)!;
    expect(after.pending).toBeUndefined();
    expect(ren.essence).toBe(40);
    expect(canUseSkill(ren, 'ren_skybreaker')).toBe(false);
    expect(hasStatus(ren, 'flow')).toBe(false);
    expect(after.activeUid).not.toBe(REN);
  });

  it('rewards a perfect with 2.5x damage, bonus essence and Flow', () => {
    const paused = act(armed(), { type: 'USE_SKILL', skillId: 'ren_skybreaker', targetUid: ENEMY });
    const dealt = (offsetMs: number | null) => {
      const result = reduce(paused, { type: 'QTE_RESULT', offsetMs });
      const hit = result.events.find((e) => e.type === 'damage');
      return { state: result.state, amount: hit?.type === 'damage' ? hit.amount : 0, crit: hit?.type === 'damage' && hit.crit };
    };
    const miss = dealt(null);
    const good = dealt(100);
    const perfect = dealt(0);

    // Same RNG state for all three, so the rolls match and only the multiplier differs.
    expect(perfect.crit).toBe(miss.crit);
    expect(perfect.amount / miss.amount).toBeCloseTo(2.5, 1);
    expect(good.amount / miss.amount).toBeCloseTo(1.2, 1);

    const ren = getUnit(perfect.state, REN)!;
    expect(ren.essence).toBe(60);
    expect(hasStatus(ren, 'flow')).toBe(true);
  });

  it('keeps Flow through the next two of the unit own turns', () => {
    let state = act(armed(), { type: 'USE_SKILL', skillId: 'ren_skybreaker', targetUid: ENEMY });
    state = act(state, { type: 'QTE_RESULT', offsetMs: 0 });

    const flowOnRensTurns: boolean[] = [];
    while (flowOnRensTurns.length < 3) {
      if (state.phase === 'enemyTurn') {
        state = act(state, { type: 'ENEMY_ACT' });
        continue;
      }
      const basic = { p0: 'ren_jab_rush', p1: 'victor_measured_cut', p2: 'mira_spirit_dart' }[state.activeUid!]!;
      if (state.activeUid === REN) flowOnRensTurns.push(hasStatus(getUnit(state, REN)!, 'flow'));
      state = act(state, { type: 'USE_SKILL', skillId: basic, targetUid: ENEMY });
    }
    expect(flowOnRensTurns).toEqual([true, true, false]);
  });
});

describe('skills', () => {
  /** Advances with basic attacks until `uid` is to act. */
  const skipTo = (uid: string, enemy = 'pyre') => {
    let state = startBattle(enemy);
    while (state.activeUid !== uid) {
      if (state.phase === 'enemyTurn') state = act(state, { type: 'ENEMY_ACT' });
      else {
        const basic = { p0: 'ren_jab_rush', p1: 'victor_measured_cut', p2: 'mira_spirit_dart' }[state.activeUid!]!;
        state = act(state, { type: 'USE_SKILL', skillId: basic, targetUid: ENEMY });
      }
    }
    return state;
  };

  it('Fault Line marks the target and the next hit is a guaranteed crit that consumes the mark', () => {
    let state = skipTo(VICTOR);
    getUnit(state, VICTOR)!.essence = 100;
    state = act(state, { type: 'USE_SKILL', skillId: 'victor_fault_line', targetUid: ENEMY });
    expect(hasStatus(getUnit(state, ENEMY)!, 'marked')).toBe(true);

    while (state.phase !== 'awaitCommand') state = act(state, { type: 'ENEMY_ACT' });
    const basic = { p0: 'ren_jab_rush', p1: 'victor_measured_cut', p2: 'mira_spirit_dart' }[state.activeUid!]!;
    const { state: after, events } = reduce(state, { type: 'USE_SKILL', skillId: basic, targetUid: ENEMY });
    const firstHit = events.find((e) => e.type === 'damage');
    expect(firstHit?.type === 'damage' && firstHit.crit).toBe(true);
    expect(hasStatus(getUnit(after, ENEMY)!, 'marked')).toBe(false);
  });

  it('Mending Thread heals one ally and cleanses Burn and Soul Wound', () => {
    const state = skipTo(MIRA);
    const ren = getUnit(state, REN)!;
    ren.hp = 400;
    ren.statuses = [
      { id: 'burn', stacks: 2, duration: 3, fresh: false },
      { id: 'flow', stacks: 1, duration: 2, fresh: false },
    ];
    getUnit(state, MIRA)!.essence = 100;

    const after = act(state, { type: 'USE_SKILL', skillId: 'mira_mending_thread', targetUid: REN });
    const healed = getUnit(after, REN)!;
    expect(healed.hp).toBe(400 + Math.round(1300 * 0.3));
    expect(hasStatus(healed, 'burn')).toBe(false);
    expect(hasStatus(healed, 'flow')).toBe(true);
    expect(getUnit(after, MIRA)!.essence).toBe(75);
  });

  it('Reverse Flow heals every living ally without overhealing', () => {
    const state = skipTo(MIRA);
    getUnit(state, REN)!.hp = 500;
    getUnit(state, VICTOR)!.hp = 1440;
    getUnit(state, MIRA)!.hp = 300;
    getUnit(state, MIRA)!.essence = 100;

    const { state: after, events } = reduce(state, { type: 'USE_SKILL', skillId: 'mira_reverse_flow', targetUid: MIRA });
    expect(getUnit(after, REN)!.hp).toBe(500 + Math.round(1300 * 0.22));
    expect(getUnit(after, VICTOR)!.hp).toBe(1450);
    expect(getUnit(after, MIRA)!.hp).toBe(300 + Math.round(1150 * 0.22));
    expect(events.filter((e) => e.type === 'heal')).toHaveLength(3);
  });
});

describe('balance', () => {
  const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  for (const enemy of ['pyre', 'vesper']) {
    it(`${enemy}: every battle ends, and decent timing wins most of them`, () => {
      const good = SEEDS.map((seed) => playOut(enemy, seed, 100).state);
      for (const state of good) expect(state.result).toBeDefined();
      const wins = good.filter((s) => s.result === 'victory').length;
      expect(wins).toBeGreaterThanOrEqual(8);
    });

    it(`${enemy}: perfect timing ends fights faster than missing every Breakpoint`, () => {
      const turns = (offset: number | null) =>
        SEEDS.map((seed) => playOut(enemy, seed, offset)).reduce((sum, r) => sum + r.state.turn, 0);
      expect(turns(0)).toBeLessThan(turns(null));
    });
  }
});
