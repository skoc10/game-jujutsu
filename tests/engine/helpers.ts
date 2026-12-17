import { getSkill, getUnitDef } from '../../src/data';
import { createBattle, reduce } from '../../src/engine/battle';
import { canUseSkill, getUnit, livingUnits } from '../../src/engine/rules';
import type { BattleAction, BattleState, UnitDefId } from '../../src/engine/types';

export const PARTY: UnitDefId[] = ['ren', 'victor', 'mira'];

export const startBattle = (enemy: UnitDefId, seed = 42, party: UnitDefId[] = PARTY): BattleState =>
  createBattle({ party, enemies: [enemy], seed }).state;

/** Applies an action and fails loudly if the engine rejects it. */
export function act(state: BattleState, action: BattleAction): BattleState {
  const result = reduce(state, action);
  if (result.error) throw new Error(`Rejected ${action.type}: ${result.error}`);
  return result.state;
}

/**
 * A sensible scripted player: heals when someone is hurt, otherwise uses the strongest
 * affordable damaging skill. `qteOffsetMs` is the timing it achieves on every Breakpoint.
 */
export function playerAction(state: BattleState, qteOffsetMs: number | null): BattleAction {
  if (state.phase === 'qte') return { type: 'QTE_RESULT', offsetMs: qteOffsetMs };

  const actor = getUnit(state, state.activeUid)!;
  const allies = livingUnits(state, 'player');
  const enemy = livingUnits(state, 'enemy')[0]!;
  const usable = getUnitDef(actor.defId).skills.filter((id) => canUseSkill(actor, id)).map(getSkill);

  const hurt = allies.filter((u) => u.hp / u.maxHp < 0.55).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  const groupHeal = usable.find((s) => s.heal && s.target === 'allAllies');
  const singleHeal = usable.find((s) => s.heal && s.target === 'ally');
  if (hurt.length >= 2 && groupHeal) return { type: 'USE_SKILL', skillId: groupHeal.id, targetUid: actor.uid };
  if (hurt.length >= 1 && singleHeal) return { type: 'USE_SKILL', skillId: singleHeal.id, targetUid: hurt[0]!.uid };

  const attack = usable.filter((s) => s.power > 0).sort((a, b) => b.power - a.power)[0]!;
  return { type: 'USE_SKILL', skillId: attack.id, targetUid: enemy.uid };
}

export function playOut(enemy: UnitDefId, seed: number, qteOffsetMs: number | null = 100) {
  let state = startBattle(enemy, seed);
  let steps = 0;
  while (state.phase !== 'ended' && steps < 2000) {
    state = act(state, state.phase === 'enemyTurn' ? { type: 'ENEMY_ACT' } : playerAction(state, qteOffsetMs));
    steps++;
  }
  return { state, steps };
}
