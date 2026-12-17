import { describe, expect, it } from 'vitest';
import { chooseEnemyAction } from '../../src/engine/ai';
import { getUnit } from '../../src/engine/rules';
import type { BattleState, StatusInstance } from '../../src/engine/types';
import { startBattle } from './helpers';

const REN = 'p0';
const VICTOR = 'p1';
const MIRA = 'p2';

const status = (id: string, stacks = 1): StatusInstance => ({ id, stacks, duration: 3, fresh: false });
const choose = (state: BattleState) => chooseEnemyAction(state, getUnit(state, 'e0')!);

describe('Pyre AI', () => {
  it('spreads Burn to the weakest unburned target with its basic attack when out of Essence', () => {
    const state = startBattle('pyre');
    getUnit(state, VICTOR)!.hp = 300;
    expect(choose(state)).toEqual({ skillId: 'pyre_cinder_claw', targetUid: VICTOR });
  });

  it('uses Magma Burst for a guaranteed burn when it can afford it', () => {
    const state = startBattle('pyre');
    getUnit(state, 'e0')!.essence = 50;
    getUnit(state, REN)!.statuses.push(status('burn'));
    getUnit(state, REN)!.hp = 100;
    const choice = choose(state);
    expect(choice.skillId).toBe('pyre_magma_burst');
    expect(choice.targetUid).not.toBe(REN);
  });

  it('rains Ashfall once two targets burn and it has the Essence', () => {
    const state = startBattle('pyre');
    getUnit(state, 'e0')!.essence = 60;
    getUnit(state, REN)!.statuses.push(status('burn'));
    getUnit(state, MIRA)!.statuses.push(status('burn'));
    expect(choose(state).skillId).toBe('pyre_ashfall');
  });

  it('saves Essence for Ashfall instead of spending it on Magma Burst', () => {
    const state = startBattle('pyre');
    getUnit(state, 'e0')!.essence = 50;
    getUnit(state, REN)!.statuses.push(status('burn'));
    getUnit(state, MIRA)!.statuses.push(status('burn'));
    getUnit(state, MIRA)!.hp = 200;
    expect(choose(state)).toEqual({ skillId: 'pyre_cinder_claw', targetUid: MIRA });
  });

  it('never targets the defeated', () => {
    const state = startBattle('pyre');
    getUnit(state, VICTOR)!.hp = 0;
    expect(choose(state).targetUid).not.toBe(VICTOR);
  });
});

describe('Vesper AI', () => {
  it('wounds the healer first', () => {
    const state = startBattle('vesper');
    expect(choose(state)).toEqual({ skillId: 'vesper_grasping_touch', targetUid: MIRA });
  });

  it('then stacks max-HP cuts on the hardest hitter, with Soul Rend when affordable', () => {
    const state = startBattle('vesper');
    getUnit(state, 'e0')!.essence = 40;
    getUnit(state, MIRA)!.statuses.push(status('soul_wound'));
    expect(choose(state)).toEqual({ skillId: 'vesper_soul_rend', targetUid: VICTOR });
  });

  it('reshapes below 40% HP when it can', () => {
    const state = startBattle('vesper');
    const vesper = getUnit(state, 'e0')!;
    vesper.hp = Math.floor(vesper.maxHp * 0.39);
    vesper.essence = 30;
    expect(choose(state)).toEqual({ skillId: 'vesper_reshape', targetUid: 'e0' });
  });

  it('keeps attacking when Reshape is on cooldown or unaffordable', () => {
    const state = startBattle('vesper');
    const vesper = getUnit(state, 'e0')!;
    vesper.hp = 100;
    vesper.essence = 30;
    vesper.cooldowns.vesper_reshape = 2;
    expect(choose(state).skillId).toBe('vesper_grasping_touch');
    vesper.cooldowns = {};
    vesper.essence = 10;
    expect(choose(state).skillId).toBe('vesper_grasping_touch');
  });

  it('falls back to the strongest target when the healer is down', () => {
    const state = startBattle('vesper');
    getUnit(state, MIRA)!.hp = 0;
    expect(choose(state).targetUid).toBe(VICTOR);
  });
});
