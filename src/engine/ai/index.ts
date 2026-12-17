import type { BattleState, SkillId, Uid, UnitDefId, UnitState } from '../types';
import { vesperAi } from './vesper';
import { pyreAi } from './pyre';

export interface AiChoice {
  skillId: SkillId;
  targetUid: Uid;
}

export type AiPolicy = (state: BattleState, actor: UnitState) => AiChoice;

const policies: Record<UnitDefId, AiPolicy> = {
  pyre: pyreAi,
  vesper: vesperAi,
};

export function chooseEnemyAction(state: BattleState, actor: UnitState): AiChoice {
  const policy = policies[actor.defId];
  if (!policy) throw new Error(`No AI policy for ${actor.defId}`);
  return policy(state, actor);
}
