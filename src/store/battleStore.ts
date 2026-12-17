import { create } from 'zustand';
import { getSkill, getStatus, getUnitDef } from '../data';
import { createBattle, reduce } from '../engine/battle';
import { QTE_MULTIPLIER } from '../engine/qte';
import { getUnit } from '../engine/rules';
import type { BattleEvent, BattleState, QteGrade, ReduceResult, SkillId, Uid, UnitDefId } from '../engine/types';

export interface LogLine {
  id: number;
  text: string;
  tone: 'info' | 'player' | 'enemy' | 'crit' | 'heal' | 'status' | 'end';
}

export interface HitFx {
  seq: number;
  amount: number;
  crit: boolean;
  kind: 'damage' | 'heal';
}

/** The most recent skill use, used to trigger attack animations. */
export interface ActionFx {
  seq: number;
  uid: Uid;
}

export interface QteBanner {
  seq: number;
  grade: QteGrade;
}

interface BattleStore {
  battle: BattleState;
  enemyId: UnitDefId;
  log: LogLine[];
  /** Latest hit per unit, used to trigger hit animations. */
  hits: Record<Uid, HitFx>;
  lastAction: ActionFx | null;
  /** performance.now() timestamp at which the current Breakpoint bar starts moving. */
  qteStartsAt: number;
  banner: QteBanner | null;
  start: (enemyId?: UnitDefId) => void;
  useSkill: (skillId: SkillId, targetUid: Uid) => void;
  resolveQte: (offsetMs: number | null) => void;
  enemyAct: () => void;
}

export const PARTY: UnitDefId[] = ['ren', 'victor', 'mira'];
/** Beat between choosing a Breakpoint skill and the bar starting to move. */
export const QTE_LEAD_MS = 450;
const MAX_LOG = 80;

let nextLineId = 1;
let nextFxSeq = 1;

const GRADE_TEXT: Record<QteGrade, string> = {
  perfect: `Breakpoint — PERFECT! ×${QTE_MULTIPLIER.perfect} damage, Flow gained.`,
  good: `Breakpoint — good timing. ×${QTE_MULTIPLIER.good} damage.`,
  miss: 'Breakpoint missed.',
};

function describe(events: BattleEvent[], state: BattleState): LogLine[] {
  const name = (uid: Uid) => {
    const unit = getUnit(state, uid);
    return unit ? getUnitDef(unit.defId).name : uid;
  };
  const toneOf = (uid: Uid): LogLine['tone'] => (getUnit(state, uid)?.team === 'player' ? 'player' : 'enemy');
  const line = (text: string, tone: LogLine['tone']): LogLine => ({ id: nextLineId++, text, tone });

  const lines: LogLine[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'skillUsed':
        lines.push(line(`${name(e.uid)} uses ${getSkill(e.skillId).name}.`, toneOf(e.uid)));
        break;
      case 'qteResult':
        lines.push(line(GRADE_TEXT[e.grade], e.grade === 'perfect' ? 'crit' : 'info'));
        break;
      case 'damage':
        lines.push(
          line(`${name(e.targetUid)} takes ${e.amount} damage${e.crit ? ' — critical!' : '.'}`, e.crit ? 'crit' : 'info'),
        );
        break;
      case 'dot':
        lines.push(line(`${name(e.uid)} suffers ${e.amount} ${getStatus(e.statusId).name} damage.`, 'status'));
        break;
      case 'heal':
        if (e.amount > 0) lines.push(line(`${name(e.targetUid)} recovers ${e.amount} HP.`, 'heal'));
        break;
      case 'statusApplied': {
        const def = getStatus(e.statusId);
        const stacks = def.maxStacks > 1 ? ` (×${e.stacks})` : '';
        lines.push(line(`${name(e.uid)} ${def.type === 'buff' ? 'gains' : 'is afflicted with'} ${def.name}${stacks}.`, 'status'));
        break;
      }
      case 'statusExpired':
        lines.push(line(`${getStatus(e.statusId).name} fades from ${name(e.uid)}.`, 'info'));
        break;
      case 'defeated':
        lines.push(line(`${name(e.uid)} is defeated.`, 'end'));
        break;
      case 'battleEnd':
        lines.push(line(e.result === 'victory' ? 'Victory.' : 'Defeat.', 'end'));
        break;
      case 'turnStart':
      case 'qteStart':
        break;
    }
  }
  return lines;
}

/** Latest number to float over each unit. Multi-hit skills show their combined damage once. */
function collectHits(events: BattleEvent[], previous: Record<Uid, HitFx>): Record<Uid, HitFx> {
  const hits = { ...previous };
  const touched = new Set<Uid>();
  const add = (uid: Uid, amount: number, crit: boolean, kind: HitFx['kind']) => {
    const prior = touched.has(uid) && hits[uid]?.kind === kind ? hits[uid] : undefined;
    hits[uid] = { seq: nextFxSeq++, amount: (prior?.amount ?? 0) + amount, crit: crit || (prior?.crit ?? false), kind };
    touched.add(uid);
  };
  for (const e of events) {
    if (e.type === 'damage') add(e.targetUid, e.amount, e.crit, 'damage');
    else if (e.type === 'dot') add(e.uid, e.amount, false, 'damage');
    else if (e.type === 'heal' && e.amount > 0) add(e.targetUid, e.amount, false, 'heal');
  }
  return hits;
}

const openingLine = (enemyId: UnitDefId): LogLine => ({
  id: nextLineId++,
  text: `${getUnitDef(enemyId).name}, ${getUnitDef(enemyId).title}, stirs. The hunt begins.`,
  tone: 'info',
});

const newBattle = (enemyId: UnitDefId): ReduceResult => createBattle({ party: PARTY, enemies: [enemyId], seed: Date.now() });

export const useBattleStore = create<BattleStore>((set, get) => {
  const apply = (result: ReduceResult) => {
    if (result.error) return;
    const graded = result.events.find((e) => e.type === 'qteResult');
    const used = result.events.find((e) => e.type === 'skillUsed');
    set((prev) => ({
      battle: result.state,
      log: [...prev.log, ...describe(result.events, result.state)].slice(-MAX_LOG),
      hits: collectHits(result.events, prev.hits),
      lastAction: used?.type === 'skillUsed' ? { seq: nextFxSeq++, uid: used.uid } : prev.lastAction,
      qteStartsAt: result.state.phase === 'qte' ? performance.now() + QTE_LEAD_MS : prev.qteStartsAt,
      banner: graded?.type === 'qteResult' ? { seq: nextFxSeq++, grade: graded.grade } : prev.banner,
    }));
  };

  const initialEnemy: UnitDefId = 'pyre';
  return {
    battle: newBattle(initialEnemy).state,
    enemyId: initialEnemy,
    log: [openingLine(initialEnemy)],
    hits: {},
    lastAction: null,
    qteStartsAt: 0,
    banner: null,
    start: (enemyId = get().enemyId) =>
      set({ battle: newBattle(enemyId).state, enemyId, log: [openingLine(enemyId)], hits: {}, lastAction: null, banner: null }),
    useSkill: (skillId, targetUid) => apply(reduce(get().battle, { type: 'USE_SKILL', skillId, targetUid })),
    resolveQte: (offsetMs) => apply(reduce(get().battle, { type: 'QTE_RESULT', offsetMs })),
    enemyAct: () => apply(reduce(get().battle, { type: 'ENEMY_ACT' })),
  };
});
