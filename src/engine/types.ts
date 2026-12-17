export type Team = 'player' | 'enemy';
export type Uid = string;
export type SkillId = string;
export type StatusId = string;
export type UnitDefId = string;

export type SkillTag = 'melee' | 'ranged' | 'soul' | 'fire';
export type SkillKind = 'basic' | 'skill' | 'heal' | 'summon' | 'domain';
export type SkillTarget = 'enemy' | 'allEnemies' | 'ally' | 'allAllies' | 'self';
export type UnitRole = 'striker' | 'controller' | 'summoner' | 'support' | 'blight';

export interface Stats {
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  /** 0..1 */
  critRate: number;
  /** Multiplier applied on a critical hit, e.g. 1.5 */
  critDmg: number;
  domainPower: number;
}

// ---------- Status effects ----------

export type StatusEffect =
  /** Damage at the start of the bearer's turn, per stack, as a share of base max HP. */
  | { kind: 'dot'; pctMaxHp: number }
  | { kind: 'statAdd'; stat: 'critRate'; value: number }
  | { kind: 'statMult'; stat: 'atk' | 'def' | 'spd'; value: number }
  /** Lowers max HP, per stack, as a share of base max HP. */
  | { kind: 'maxHpCut'; pct: number }
  /** Widens the bearer's Breakpoint timing windows. */
  | { kind: 'qteWindow'; bonus: number }
  /** The next hit against the bearer is a guaranteed critical; consumed by that hit. */
  | { kind: 'mark' };

export interface StatusDef {
  id: StatusId;
  name: string;
  /** 3-4 letter label for status chips. */
  short: string;
  description: string;
  type: 'buff' | 'debuff';
  maxStacks: number;
  effects: StatusEffect[];
}

export interface StatusInstance {
  id: StatusId;
  stacks: number;
  /** Remaining turns of the bearer. */
  duration: number;
  /** Applied during the bearer's own turn; skips that turn's duration tick. */
  fresh: boolean;
}

export interface StatusApplication {
  status: StatusId;
  /** 0..1 */
  chance: number;
  duration: number;
  stacks?: number;
  to: 'target' | 'self';
}

// ---------- Breakpoint (QTE) ----------

export type QteGrade = 'perfect' | 'good' | 'miss';

/** A concrete timing challenge. All values in milliseconds from the bar's start. */
export interface QteSpec {
  durationMs: number;
  /** The ideal moment to strike. */
  targetMs: number;
  /** Max deviation from targetMs for a perfect. */
  perfectMs: number;
  /** Max deviation from targetMs for a good. */
  goodMs: number;
}

// ---------- Definitions ----------

export interface SkillDef {
  id: SkillId;
  name: string;
  description: string;
  kind: SkillKind;
  /** Essence spent to use the skill. */
  cost: number;
  /** Essence the user gains after the skill resolves. */
  essenceGain: number;
  target: SkillTarget;
  /** Total damage multiplier on ATK, split evenly across hits. 0 = no damage. */
  power: number;
  hits: number;
  tags: SkillTag[];
  guaranteedCrit?: boolean;
  /** Number of the user's own turns the skill is unavailable after use. */
  cooldown?: number;
  /** Base Breakpoint timing; present only on skills that trigger the QTE. */
  qte?: { durationMs: number; perfectMs: number; goodMs: number };
  applies?: StatusApplication[];
  /** Heals each target for this share of its current max HP. */
  heal?: number;
  /** Statuses removed from each target. */
  cleanses?: StatusId[];
}

export type PassiveDef = { kind: 'qteWindowBonus'; value: number };

export interface UnitDef {
  id: UnitDefId;
  name: string;
  title: string;
  role: UnitRole;
  stats: Stats;
  maxEssence: number;
  startEssence?: number;
  skills: SkillId[];
  passives?: PassiveDef[];
  /** CSS color used as the unit's accent. */
  accent: string;
  portrait: string;
}

// ---------- Runtime state ----------

export interface UnitState {
  uid: Uid;
  defId: UnitDefId;
  team: Team;
  hp: number;
  /** Current max HP, after max-HP cuts. */
  maxHp: number;
  essence: number;
  /** Action value: time left until this unit acts. Lowest acts next. */
  av: number;
  cooldowns: Record<SkillId, number>;
  statuses: StatusInstance[];
}

export type BattlePhase = 'awaitCommand' | 'qte' | 'enemyTurn' | 'ended';
export type BattleResult = 'victory' | 'defeat';

export interface PendingSkill {
  skillId: SkillId;
  targetUid: Uid;
  qte: QteSpec;
}

export interface BattleState {
  phase: BattlePhase;
  /** Number of unit turns started so far. */
  turn: number;
  /** Seeded RNG state; advanced only by the engine. */
  rng: number;
  units: UnitState[];
  activeUid: Uid | null;
  /** Skill waiting on a Breakpoint result (phase 'qte'). */
  pending?: PendingSkill;
  result?: BattleResult;
}

export type BattleAction =
  | { type: 'USE_SKILL'; skillId: SkillId; targetUid: Uid }
  /** offsetMs: signed deviation from the ideal moment; null when the player never struck. */
  | { type: 'QTE_RESULT'; offsetMs: number | null }
  | { type: 'ENEMY_ACT' };

export type BattleEvent =
  | { type: 'turnStart'; uid: Uid }
  | { type: 'skillUsed'; uid: Uid; skillId: SkillId; targetUids: Uid[] }
  | { type: 'qteStart'; uid: Uid; skillId: SkillId }
  | { type: 'qteResult'; uid: Uid; grade: QteGrade }
  | { type: 'damage'; sourceUid: Uid; targetUid: Uid; amount: number; crit: boolean }
  | { type: 'dot'; uid: Uid; statusId: StatusId; amount: number }
  | { type: 'heal'; targetUid: Uid; amount: number }
  | { type: 'statusApplied'; uid: Uid; statusId: StatusId; stacks: number }
  | { type: 'statusExpired'; uid: Uid; statusId: StatusId }
  | { type: 'defeated'; uid: Uid }
  | { type: 'battleEnd'; result: BattleResult };

export interface ReduceResult {
  state: BattleState;
  events: BattleEvent[];
  /** Set when the action was rejected; state is returned unchanged. */
  error?: string;
}
