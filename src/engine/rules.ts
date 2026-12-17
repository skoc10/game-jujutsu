import { getSkill, getUnitDef } from '../data';
import { isAlive } from './stats';
import type { BattleState, SkillId, Uid, UnitState } from './types';

export function getUnit(state: BattleState, uid: Uid | null): UnitState | undefined {
  return state.units.find((u) => u.uid === uid);
}

export function livingUnits(state: BattleState, team: UnitState['team']): UnitState[] {
  return state.units.filter((u) => u.team === team && isAlive(u));
}

/** Why `unit` cannot use `skillId` right now, or null if it can. */
export function skillBlockReason(unit: UnitState, skillId: SkillId): string | null {
  if (!getUnitDef(unit.defId).skills.includes(skillId)) return 'Unknown skill';
  const skill = getSkill(skillId);
  if ((unit.cooldowns[skillId] ?? 0) > 0) return 'On cooldown';
  if (unit.essence < skill.cost) return 'Not enough Essence';
  return null;
}

export function canUseSkill(unit: UnitState, skillId: SkillId): boolean {
  return skillBlockReason(unit, skillId) === null;
}

/** Units the player (or AI) may pick as the target of `skillId`. */
export function validTargets(state: BattleState, unit: UnitState, skillId: SkillId): Uid[] {
  const skill = getSkill(skillId);
  const foes = unit.team === 'player' ? 'enemy' : 'player';
  switch (skill.target) {
    case 'enemy':
    case 'allEnemies':
      return livingUnits(state, foes).map((u) => u.uid);
    case 'ally':
    case 'allAllies':
      return livingUnits(state, unit.team).map((u) => u.uid);
    case 'self':
      return [unit.uid];
  }
}

/** Units actually affected once a target has been picked. */
export function affectedTargets(state: BattleState, unit: UnitState, skillId: SkillId, targetUid: Uid): Uid[] {
  const skill = getSkill(skillId);
  if (skill.target === 'allEnemies' || skill.target === 'allAllies') return validTargets(state, unit, skillId);
  return [targetUid];
}
