import { getUnitDef } from '../../data';
import { canUseSkill, livingUnits } from '../rules';
import { getStats, hasStatus } from '../stats';
import type { AiPolicy } from './index';

export const RESHAPE_THRESHOLD = 0.4;

/**
 * Vesper: tactical, attacks the soul.
 * 1. Below 40% HP and Reshape is ready -> reshape (heal + harden).
 * 2. A living healer without Soul Wound -> wound the healer first.
 * 3. Otherwise keep stacking Soul Wound on the party's hardest hitter.
 * Uses Soul Rend whenever it can afford it.
 */
export const vesperAi: AiPolicy = (state, actor) => {
  if (actor.hp / actor.maxHp < RESHAPE_THRESHOLD && canUseSkill(actor, 'vesper_reshape')) {
    return { skillId: 'vesper_reshape', targetUid: actor.uid };
  }

  const targets = livingUnits(state, 'player');
  const healer = targets.find((u) => getUnitDef(u.defId).role === 'support' && !hasStatus(u, 'soul_wound'));
  const hardestHitter = targets.reduce((top, u) => (getStats(u).atk > getStats(top).atk ? u : top));
  const target = healer ?? hardestHitter;

  const skillId = canUseSkill(actor, 'vesper_soul_rend') ? 'vesper_soul_rend' : 'vesper_grasping_touch';
  return { skillId, targetUid: target.uid };
};
