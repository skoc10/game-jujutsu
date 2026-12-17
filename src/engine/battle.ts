import { getSkill, getUnitDef } from '../data';
import { chooseEnemyAction } from './ai';
import { computeHit, essenceFromDamage } from './damage';
import { applyStatus, consumeMark, removeStatus, tickTurnEnd, tickTurnStart } from './effects';
import { buildQteSpec, FLOW_DURATION, FLOW_STATUS, gradeQte, PERFECT_ESSENCE, QTE_MULTIPLIER } from './qte';
import { createRng, type Rng } from './rng';
import { affectedTargets, getUnit, livingUnits, skillBlockReason, validTargets } from './rules';
import { getStats, isAlive } from './stats';
import { actionInterval, pickNextActor } from './turnOrder';
import type {
  BattleAction,
  BattleEvent,
  BattleState,
  ReduceResult,
  SkillId,
  Team,
  Uid,
  UnitDefId,
  UnitState,
} from './types';

export interface BattleConfig {
  party: UnitDefId[];
  enemies: UnitDefId[];
  seed: number;
}

function makeUnit(defId: UnitDefId, team: Team, index: number): UnitState {
  const def = getUnitDef(defId);
  return {
    uid: `${team === 'player' ? 'p' : 'e'}${index}`,
    defId,
    team,
    hp: def.stats.maxHp,
    maxHp: def.stats.maxHp,
    essence: def.startEssence ?? 0,
    av: actionInterval(def.stats.spd),
    cooldowns: {},
    statuses: [],
  };
}

export function createBattle(config: BattleConfig): ReduceResult {
  const state: BattleState = {
    phase: 'awaitCommand',
    turn: 0,
    rng: config.seed | 0,
    units: [
      ...config.party.map((id, i) => makeUnit(id, 'player', i)),
      ...config.enemies.map((id, i) => makeUnit(id, 'enemy', i)),
    ],
    activeUid: null,
  };
  const events: BattleEvent[] = [];
  advance(state, events);
  return { state, events };
}

/**
 * Ends the battle if one side is down, otherwise advances time to the next actor and opens
 * their turn. Units killed by damage-over-time at turn start are skipped. Mutates `s`.
 */
function advance(s: BattleState, events: BattleEvent[]): void {
  for (;;) {
    if (livingUnits(s, 'enemy').length === 0) return endBattle(s, 'victory', events);
    if (livingUnits(s, 'player').length === 0) return endBattle(s, 'defeat', events);

    const entries = s.units.map((u) => ({ uid: u.uid, av: u.av, spd: getStats(u).spd, alive: isAlive(u) }));
    const next = pickNextActor(entries)!;
    for (const u of s.units) if (isAlive(u)) u.av -= next.av;

    const actor = getUnit(s, next.uid)!;
    for (const id of Object.keys(actor.cooldowns)) {
      actor.cooldowns[id] = Math.max(0, (actor.cooldowns[id] ?? 0) - 1);
    }

    s.activeUid = actor.uid;
    s.turn += 1;
    events.push({ type: 'turnStart', uid: actor.uid });

    tickTurnStart(actor, events);
    if (!isAlive(actor)) {
      events.push({ type: 'defeated', uid: actor.uid });
      continue;
    }

    s.phase = actor.team === 'player' ? 'awaitCommand' : 'enemyTurn';
    return;
  }
}

function endBattle(s: BattleState, result: 'victory' | 'defeat', events: BattleEvent[]): void {
  s.phase = 'ended';
  s.result = result;
  s.activeUid = null;
  s.pending = undefined;
  events.push({ type: 'battleEnd', result });
}

function gainEssence(unit: UnitState, amount: number): void {
  unit.essence = Math.min(getUnitDef(unit.defId).maxEssence, unit.essence + amount);
}

function resolveSkill(
  s: BattleState,
  actor: UnitState,
  skillId: SkillId,
  targetUid: Uid,
  multiplier: number,
  rng: Rng,
  events: BattleEvent[],
): void {
  const skill = getSkill(skillId);
  const targetUids = affectedTargets(s, actor, skillId, targetUid);

  actor.essence -= skill.cost;
  if (skill.cooldown) actor.cooldowns[skillId] = skill.cooldown + 1;
  events.push({ type: 'skillUsed', uid: actor.uid, skillId, targetUids });

  for (const uid of targetUids) {
    const target = getUnit(s, uid)!;

    if (skill.power > 0) {
      let forceCrit = consumeMark(target);
      for (let hit = 0; hit < skill.hits && isAlive(target); hit++) {
        const roll = computeHit(getStats(actor), getStats(target), skill, rng, multiplier, forceCrit);
        forceCrit = false;
        target.hp = Math.max(0, target.hp - roll.amount);
        events.push({ type: 'damage', sourceUid: actor.uid, targetUid: uid, amount: roll.amount, crit: roll.crit });
        if (isAlive(target)) gainEssence(target, essenceFromDamage(roll.amount, target.maxHp));
        else events.push({ type: 'defeated', uid });
      }
    }

    if (!isAlive(target)) continue;

    for (const id of skill.cleanses ?? []) removeStatus(target, id);

    if (skill.heal) {
      const amount = Math.min(target.maxHp - target.hp, Math.round(target.maxHp * skill.heal));
      target.hp += amount;
      events.push({ type: 'heal', targetUid: uid, amount });
    }

    for (const app of skill.applies ?? []) {
      if (app.to !== 'target') continue;
      if (rng.next() < app.chance) {
        applyStatus(target, app.status, { duration: app.duration, stacks: app.stacks, fresh: uid === s.activeUid }, events);
      }
    }
  }

  for (const app of skill.applies ?? []) {
    if (app.to !== 'self') continue;
    if (rng.next() < app.chance) {
      applyStatus(actor, app.status, { duration: app.duration, stacks: app.stacks, fresh: true }, events);
    }
  }

  gainEssence(actor, skill.essenceGain);
}

export function reduce(state: BattleState, action: BattleAction): ReduceResult {
  const reject = (error: string): ReduceResult => ({ state, events: [], error });
  if (state.phase === 'ended') return reject('Battle is over');

  const s = structuredClone(state);
  const actor = getUnit(s, s.activeUid);
  if (!actor) return reject('No active unit');

  const rng = createRng(s.rng);
  const events: BattleEvent[] = [];

  const validate = (skillId: SkillId, targetUid: Uid): string | null =>
    skillBlockReason(actor, skillId) ?? (validTargets(s, actor, skillId).includes(targetUid) ? null : 'Invalid target');

  switch (action.type) {
    case 'USE_SKILL': {
      if (s.phase !== 'awaitCommand') return reject('Not the player turn');
      const error = validate(action.skillId, action.targetUid);
      if (error) return reject(error);

      const skill = getSkill(action.skillId);
      if (skill.qte) {
        // Pause for the Breakpoint; the skill resolves on QTE_RESULT.
        s.pending = { skillId: skill.id, targetUid: action.targetUid, qte: buildQteSpec(actor, skill, rng.next()) };
        s.phase = 'qte';
        s.rng = rng.state();
        events.push({ type: 'qteStart', uid: actor.uid, skillId: skill.id });
        return { state: s, events };
      }
      resolveSkill(s, actor, action.skillId, action.targetUid, 1, rng, events);
      break;
    }

    case 'QTE_RESULT': {
      if (s.phase !== 'qte' || !s.pending) return reject('No Breakpoint in progress');
      const { skillId, targetUid, qte } = s.pending;
      const grade = gradeQte(qte, action.offsetMs);
      s.pending = undefined;
      events.push({ type: 'qteResult', uid: actor.uid, grade });
      resolveSkill(s, actor, skillId, targetUid, QTE_MULTIPLIER[grade], rng, events);
      if (grade === 'perfect') {
        gainEssence(actor, PERFECT_ESSENCE);
        applyStatus(actor, FLOW_STATUS, { duration: FLOW_DURATION, fresh: true }, events);
      }
      break;
    }

    case 'ENEMY_ACT': {
      if (s.phase !== 'enemyTurn') return reject('Not the enemy turn');
      const choice = chooseEnemyAction(s, actor);
      const error = validate(choice.skillId, choice.targetUid);
      if (error) return reject(error);
      resolveSkill(s, actor, choice.skillId, choice.targetUid, 1, rng, events);
      break;
    }
  }

  tickTurnEnd(actor, events);
  actor.av = actionInterval(getStats(actor).spd);
  s.rng = rng.state();
  advance(s, events);
  return { state: s, events };
}
