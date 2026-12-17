import { canUseSkill, livingUnits } from '../rules';
import { hasStatus } from '../stats';
import type { UnitState } from '../types';
import type { AiPolicy } from './index';

const lowestHp = (units: UnitState[]): UnitState => units.reduce((low, u) => (u.hp < low.hp ? u : low), units[0]!);

/**
 * Pyre: aggressive, burn-focused.
 * 1. While fewer than two targets burn, spread Burn: hit the weakest unburned target,
 *    with Magma Burst (guaranteed burn) when affordable, else Cinder Claw.
 * 2. Once two or more burn, save Essence for Ashfall and rain it on the party;
 *    until it is affordable, claw the weakest target.
 */
export const pyreAi: AiPolicy = (state, actor) => {
  const targets = livingUnits(state, 'player');
  const burned = targets.filter((u) => hasStatus(u, 'burn'));
  const unburned = targets.filter((u) => !hasStatus(u, 'burn'));

  if (burned.length >= 2 || unburned.length === 0) {
    const skillId = canUseSkill(actor, 'pyre_ashfall') ? 'pyre_ashfall' : 'pyre_cinder_claw';
    return { skillId, targetUid: lowestHp(targets).uid };
  }

  const skillId = canUseSkill(actor, 'pyre_magma_burst') ? 'pyre_magma_burst' : 'pyre_cinder_claw';
  return { skillId, targetUid: lowestHp(unburned).uid };
};
