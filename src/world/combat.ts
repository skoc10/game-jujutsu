import { bosses, type BossKind } from '../data/bosses';
import { getHero, type HeroId } from '../data/heroes';
import { getOrb, type OrbKind } from '../data/orbs';
import type { SpiritKind } from '../data/spirits';
import { traps, type FoeKind as TrapFoe, type TrapDef } from '../data/traps';
import { createRng } from '../engine/rng';
import { breakBox, breakTree, colliderBoxes, colliderCircles, distance, mendAll, obstacleAt, WORLD_HALF, type Point } from './layout';
import { collides, forwardOf } from './movement';
import { damageScale, hasSkill, MAX_ESSENCE, maxHpAt, relicCount, skillScale, type MasteryTree, type Progress } from './progress';

export type { BossKind };
export type FoeKind = TrapFoe | BossKind;
/** The great blights that end a hunt. */
export const isBoss = (kind: FoeKind): kind is BossKind => kind in bosses;
/** Bosses and relic guardians: too heavy to throw, and they slam the ground. */
export const isElite = (kind: FoeKind): boolean => isBoss(kind) || kind === 'shade';

/**
 * Real-time fighting in the open world. Traps release blights; the player fights them
 * with fists, a blade and Essence techniques. The simulation is deterministic and has
 * no rendering in it: `stepCombat` advances it and reports what happened as events.
 */

// ---------- Tuning ----------

interface FoeSpec {
  hp: number;
  speed: number;
  damage: number;
  reach: number;
  windup: number;
  recover: number;
  xp: number;
  radius: number;
  /** Shown to the player: 4 is the weakest grade, 'Özel' the strongest. */
  rank: string;
  /** Seconds between ranged shots, for blights that have one. */
  shot?: number;
  /** Seconds between ground slams, for blights that have one. */
  slam?: number;
  /** Its touch slows the hunter. */
  chill?: boolean;
  /** Seconds between leaps onto the hunter, for blights that jump. */
  leap?: number;
}

/** Switches that tests turn off to get the same pack out of a nest every time. */
export const tuning = { variety: true };

export const FOES: Record<FoeKind, FoeSpec> = {
  imp: { hp: 110, speed: 4.2, damage: 8, reach: 1.7, windup: 0.45, recover: 0.8, xp: 12, radius: 0.5, rank: '4' },
  brute: { hp: 360, speed: 2.6, damage: 20, reach: 2.3, windup: 0.8, recover: 1.2, xp: 35, radius: 0.9, rank: '3' },
  // variants that turn up in ordinary nests: a fast lunger, one that spits from afar, and a walking wall that slams
  stalker: { hp: 85, speed: 6.2, damage: 10, reach: 1.8, windup: 0.3, recover: 0.6, xp: 18, radius: 0.45, rank: '3' },
  spitter: { hp: 95, speed: 3, damage: 9, reach: 1.6, windup: 0.5, recover: 1, xp: 22, radius: 0.5, rank: '3', shot: 3 },
  bulwark: { hp: 520, speed: 2.2, damage: 24, reach: 2.4, windup: 0.9, recover: 1.3, xp: 60, radius: 1, rank: '2', slam: 9 },
  // Ağız: a huge gaping mouth on stubby legs. Slow on foot, but it throws itself at the hunter.
  maw: { hp: 300, speed: 1.8, damage: 22, reach: 2, windup: 0.7, recover: 1.2, xp: 55, radius: 0.9, rank: '2', leap: 4 },
  // Sırık: twice a person's height, with arms that reach from far away.
  lank: { hp: 240, speed: 3.4, damage: 18, reach: 4.2, windup: 0.65, recover: 0.9, xp: 50, radius: 0.6, rank: '2' },
  // Çark: a blight grown around old machinery. Armoured, fires bolts, and stamps the ground.
  golem: { hp: 480, speed: 2.4, damage: 20, reach: 2.2, windup: 0.8, recover: 1.1, xp: 70, radius: 0.9, rank: '1', shot: 2.4, slam: 10 },
  // elemental blights: one spits fire from a distance, the other slows whoever it touches
  ember: { hp: 240, speed: 3.2, damage: 14, reach: 1.9, windup: 0.6, recover: 1, xp: 45, radius: 0.6, rank: '2', shot: 2.6 },
  frost: { hp: 420, speed: 3, damage: 16, reach: 2.2, windup: 0.6, recover: 1, xp: 55, radius: 0.8, rank: '2', chill: true },
  // a wild spirit guarding its shrine; beaten, it can be tamed
  wild: { hp: 1100, speed: 4.4, damage: 15, reach: 2.2, windup: 0.55, recover: 1, xp: 120, radius: 0.8, rank: '2', shot: 5 },
  // relic guardian: a blight in the shape of a person
  shade: { hp: 4600, speed: 4.6, damage: 14, reach: 2.6, windup: 0.5, recover: 1.1, xp: 180, radius: 0.8, rank: '1', slam: 6, shot: 4 },
  pyre: { hp: 5200, speed: 3.1, damage: 24, reach: 3.2, windup: 0.85, recover: 1, xp: 160, radius: 1.5, rank: 'Özel', slam: 7 },
  vesper: { hp: 7000, speed: 3.6, damage: 28, reach: 3.2, windup: 0.7, recover: 0.9, xp: 220, radius: 1.5, rank: 'Özel', slam: 7 },
  hrimm: { hp: 9000, speed: 3.4, damage: 26, reach: 3.3, windup: 0.7, recover: 0.9, xp: 300, radius: 1.5, rank: 'Özel', slam: 6, shot: 4, chill: true },
  morrow: { hp: 11000, speed: 3.8, damage: 27, reach: 3.3, windup: 0.65, recover: 0.9, xp: 380, radius: 1.5, rank: 'Özel', slam: 5.5, shot: 2.8 },
  aurel: { hp: 13000, speed: 4.6, damage: 28, reach: 3.4, windup: 0.6, recover: 0.8, xp: 460, radius: 1.5, rank: 'Özel', slam: 5, shot: 2.6, leap: 7 },
  // the strongest blight of all
  malgrim: { hp: 16000, speed: 4.2, damage: 22, reach: 3.4, windup: 0.6, recover: 0.8, xp: 600, radius: 1.6, rank: 'Özel', slam: 5.5, shot: 3 },
  // what waits behind the throne: faster than anything before it, and never still
  eidolon: { hp: 22000, speed: 5.4, damage: 25, reach: 3.4, windup: 0.5, recover: 0.7, xp: 900, radius: 1.4, rank: 'Özel', slam: 4.5, shot: 2.2, leap: 4 },
};

/** Blights grow with the player's level so old traps stay dangerous. */
export function foeStats(kind: FoeKind, level: number) {
  const base = FOES[kind];
  const step = level - 1;
  return {
    ...base,
    hp: Math.round(base.hp * (1 + 0.2 * step)),
    damage: Math.round(base.damage * (1 + 0.08 * step)),
    xp: Math.round(base.xp * (1 + 0.1 * step)),
  };
}

export type ActiveSkill = 'punch' | 'kick' | 'slash' | 'shock' | 'barrage' | 'bladeThrow' | 'undertow' | 'burst' | 'collapse' | 'flow' | 'domain' | 'signature' | 'lunge' | 'storm' | 'veil';
export type CombatAction = ActiveSkill | 'tonic' | 'form' | 'command' | 'nextMove';

/** Orders the hunter can give the spirits that are out. Each has its own wait. */
export type SpiritMove = 'spin' | 'vortex' | 'volley';
export const MOVES: Record<SpiritMove, { name: string; text: string; cooldown: number; who: SpiritKind[] }> = {
  spin: { name: 'Dönen Kesik', text: 'Dört ayaklı ruhlar olduğu yerde döner, çevresindeki her laneti biçer.', cooldown: 8, who: ['stag', 'wolf', 'bear', 'elephant', 'frog', 'serpent'] },
  vortex: { name: 'Girdap', text: 'Uçan ruhlar havada bir girdap açar; lanetleri içine çeker ve öğütür.', cooldown: 14, who: ['hawk', 'roc', 'koi'] },
  volley: { name: 'Hava Topu', text: 'Uçan ruhlar görebildiği her lanete birer hava topu atar.', cooldown: 6, who: ['hawk', 'roc'] },
};
export const MOVE_ORDER: SpiritMove[] = ['spin', 'vortex', 'volley'];
const ARCANE_RANGE = 9;
const SPIN_RADIUS = 4.5;
const SPIN_DAMAGE = 90;
export const VORTEX_RADIUS = 9;
const VORTEX_TIME = 4.5;
const VORTEX_DAMAGE = 45;
const VOLLEY_DAMAGE = 60;

export interface Vortex {
  id: number;
  x: number;
  z: number;
  life: number;
  /** Seconds until it next grinds what it holds. */
  tick: number;
}

interface AttackSpec {
  tree: MasteryTree;
  damage: number;
  cooldown: number;
  /** Essence spent. */
  cost: number;
  /** Mastery points per blight hit. */
  mastery: number;
}

export const ATTACKS: Record<ActiveSkill, AttackSpec> = {
  punch: { tree: 'fist', damage: 22, cooldown: 0.38, cost: 0, mastery: 1 },
  kick: { tree: 'fist', damage: 30, cooldown: 1.1, cost: 0, mastery: 1 },
  lunge: { tree: 'blade', damage: 120, cooldown: 5, cost: 15, mastery: 3 },
  storm: { tree: 'blade', damage: 110, cooldown: 9, cost: 25, mastery: 2 },
  veil: { tree: 'power', damage: 0, cooldown: 0.6, cost: 0, mastery: 0 },
  slash: { tree: 'blade', damage: 46, cooldown: 0.75, cost: 0, mastery: 1 },
  shock: { tree: 'fist', damage: 80, cooldown: 5, cost: 15, mastery: 3 },
  barrage: { tree: 'fist', damage: 15, cooldown: 7, cost: 20, mastery: 1 },
  flow: { tree: 'power', damage: 40, cooldown: 25, cost: 50, mastery: 2 },
  domain: { tree: 'power', damage: 0, cooldown: 45, cost: 100, mastery: 0 },
  signature: { tree: 'power', damage: 60, cooldown: 12, cost: 30, mastery: 2 },
  bladeThrow: { tree: 'blade', damage: 45, cooldown: 4, cost: 0, mastery: 2 },
  undertow: { tree: 'power', damage: 15, cooldown: 6, cost: 25, mastery: 3 },
  burst: { tree: 'power', damage: 90, cooldown: 5, cost: 30, mastery: 3 },
  collapse: { tree: 'power', damage: 260, cooldown: 14, cost: 70, mastery: 4 },
};

const MELEE = {
  punch: { range: 2.6, arc: 0.6, knock: 2, stun: 0 },
  kick: { range: 2.8, arc: 0.7, knock: 10, stun: 0.6 },
  slash: { range: 3.4, arc: 1.1, knock: 3, stun: 0 },
  shock: { range: 2.9, arc: 0.7, knock: 14, stun: 1.3 },
} as const;

const SHOCK_SPLASH = 2.6;
const BARRAGE_HITS = 6;
const BARRAGE_GAP = 0.09;
export const FLOW_TIME = 8;
const FLOW_RADIUS = 6.5;
export const FLOW_DAMAGE = 1.3;
const FLOW_HASTE = 0.7;
/** Above this height the player is upstairs: out of reach of the fight on the ground. */
const UPSTAIRS = 2;

/** The Çağırıcı's spirit: how often it fires, how far, and how hard. */
export const FAMILIAR_EVERY = 1.4;
export const FAMILIAR_RANGE = 13;
export const FAMILIAR_DAMAGE = 20;

export const DOMAIN_TIME = 10;
export const DOMAIN_RADIUS = 18;
/** Inside any domain the hunter's blows cannot miss their mark: they all land as heavy hits. */
export const DOMAIN_DAMAGE = 1.4;
const DOMAIN_SLOW = 0.5;
/** Kızıl Arena: fists hit this much harder again. */
export const ARENA_FIST = 1.5;
/** Bin Kesik Bahçesi: every blight inside is cut this often, for this much. */
const GARDEN_EVERY = 0.5;
export const GARDEN_DAMAGE = 26;
/** Durgun Göl Mabedi: health per second, and how much of a blight's blow gets through. */
const LAKE_HEAL = 9;
export const LAKE_GUARD = 0.5;
/** Sönmez Gece: the familiar fires this much more often, at every blight inside. */
const NIGHT_HASTE = 0.3;

/** Kızıl Arena burns everything inside: blights badly, the hunter a little. */
export const ARENA_BURN = 14;
const ARENA_SELF_BURN = 2;

/** Relics needed to take the strongest form, how long it lasts, and what it does. */
export const FORM_RELICS = 4;
export const FORM_TIME = 20;
export const FORM_DAMAGE = 2;
export const FORM_GUARD = 0.5;
/** Lanet Formu: the lesser form anyone can take once a chest's seal has touched them. */
export const CURSE_TIME = 12;
export const CURSE_DAMAGE = 1.4;

/** A guardian's earthen arena: nobody leaves until it is over. */
export const ARENA_RADIUS = 11;
const CHILL_TIME = 2.5;
const SHOT_SPEED = 13;
const SHOT_RANGE = 18;
const SHOT_WINDUP = 0.6;
/** Spirits out at once: four to begin with, one more every three levels, six at most. */
export const maxSpirits = (level: number) => Math.min(6, 4 + Math.floor((level - 1) / 3));
/** Spirits grow with the hunter: this much more damage and size per level. */
export const spiritGrowth = (level: number) => 1 + Math.min(0.8, 0.07 * (level - 1));
/** Dokunulmaz Perde: essence per second while it is up. */
export const VEIL_DRAIN = 6;
/** Guarding with raised hands lets this much of a blow through. */
export const GUARD = 0.3;
/** Gök Kanadı's wing strength: seconds of flight when full. It drains in the air and comes back on the ground. */
export const MOUNT_TIME = 14;
const MOUNT_RECOVER = 0.6;
export const MOUNT_REACH = 4;
const LUNGE_RANGE = 8;
const STORM_RADIUS = 6;
const BEAST_LIFE = 16;
const ROC_LIFE = 90;

const LEAP_TIME = 0.8;
const LEAP_RADIUS = 2.6;
const SLAM_WINDUP = 1.3;
export const SLAM_RADIUS = 6;
const SLAM_DAMAGE = 1.5;

export const BREAKPOINT_EVERY = 4;
export const BREAKPOINT_MULT = 2.5;
const COMBO_WINDOW = 1.5;
const FLURRY_COOLDOWN = 0.65;
const MELEE_ESSENCE = 5;
const ESSENCE_REGEN = 1.5;
const HP_REGEN = 5;
const TONIC_HEAL = 0.45;

const UNDERTOW_RANGE = 16;
const UNDERTOW_ARC = 0.55;
const UNDERTOW_HOLD = 1.6;
const BURST_SPEED = 18;
const BURST_LIFE = 1.4;
const BURST_RADIUS = 4.5;
const THROW_SPEED = 26;
const THROW_LIFE = 0.9;
const THROW_RADIUS = 1.3;
const COLLAPSE_LENGTH = 34;
const COLLAPSE_HALF_WIDTH = 2.6;

const RISE_TIME = 0.9;
const LEASH = 45;
const REARM_TIME = 90;
const PICKUP_REACH = 1.6;
const DROP_CHANCE = { scroll: 0.55, tonic: 0.2 };

// ---------- State ----------

export type FoeState = 'rise' | 'chase' | 'windup' | 'recover' | 'stun' | 'slam' | 'cast' | 'leap';

export interface Foe extends Point {
  id: number;
  kind: FoeKind;
  /** Wild spirits only: which spirit this is. */
  spirit?: SpiritKind;
  trapId: string;
  hp: number;
  maxHp: number;
  damage: number;
  xp: number;
  state: FoeState;
  /** Time left in the current state. */
  timer: number;
  /** Knockback velocity. */
  vx: number;
  vz: number;
  /** Counts down after being hit, for the flash. */
  flash: number;
  /** Seconds until the next ground slam, for blights that slam. */
  slamIn: number;
  /** Seconds until the next ranged shot, for blights that shoot. */
  shotIn: number;
  /** Seconds until the next leap, and where the current one will land. */
  /** Seconds left of being thrown through the air by a crowned blow; whatever it meets on the way breaks. */
  flung?: number;
  /** Spirit-touched: a stronger, half-there version met in the Ruh Diyarı. */
  spectral?: boolean;
  leapIn?: number;
  tx?: number;
  tz?: number;
}

export interface Drop extends Point {
  id: number;
  /** Scrolls come in three grades: common (1), rare (3) and ancient (6). */
  kind: 'scroll' | 'rare' | 'epic' | 'tonic' | 'relic';
}

export const SCROLL_VALUE = { scroll: 1, rare: 3, epic: 6 } as const;

/** Someone fighting on the hunter's side: a summoned spirit beast, or a fellow hunter. */
export interface Ally extends Point {
  id: number;
  kind: SpiritKind | 'hunter';
  /** Team members only: which hunter or recruited great blight this is. */
  who?: string;
  /** Seconds left; Infinity for a companion. */
  life: number;
  /** Seconds until its next bite or blow. */
  cooldown: number;
  /** Bumped on each attack, for the animation. */
  strikes: number;
}

/** A pool of fire left by an orange orb. */
export interface Pool extends Point {
  id: number;
  life: number;
  tick: number;
  damage: number;
}

export interface Projectile extends Point {
  id: number;
  /** 'hostile' ones are thrown by blights at the hunter. */
  kind: 'blade' | 'burst' | 'wave' | 'hostile' | 'orb';
  /** Which spell orb this is, and how many bounces it has left. */
  orb?: OrbKind;
  bounces?: number;
  dx: number;
  dz: number;
  life: number;
  damage: number;
  /** Blights already cut by a piercing blade. */
  hit: number[];
}

export interface TrapState {
  state: 'armed' | 'sprung' | 'cleared';
  /** Seconds until a cleared trap re-arms. */
  rearm: number;
}

export interface CombatState {
  hp: number;
  essence: number;
  foes: Foe[];
  drops: Drop[];
  projectiles: Projectile[];
  allies: Ally[];
  /** The earthen arena of an opened guardian nest, if one is up. */
  arena: (Point & { r: number }) | null;
  /** Seconds the hunter stays slowed by a frost blight. */
  slow: number;
  /** Seconds of the strongest form left, and until it can be taken again. */
  form: number;
  formIn: number;
  /** The form taken is the full Hükümdar form, not the lesser Lanet Formu. */
  crowned: boolean;
  /** Dokunulmaz Perde is up. */
  veil: boolean;
  /** The hunter is holding their hands up (set by the controller each frame). */
  guarding: boolean;
  /** The spell orb waiting in the hunter's palm, and the one the wheel is set to. */
  orb: OrbKind | null;
  orbPick: OrbKind;
  /** The spirit the wheel is set to. */
  spirit: SpiritKind;
  /** The mount's wing strength left, in seconds of flight. */
  mount: number;
  /** The hunter is on the mount's back, in the air. */
  riding: boolean;
  pools: Pool[];
  /** Which realm the hunt is in; the Ruh Diyarı changes what the nests hold. */
  realm: string;
  vortices: Vortex[];
  /** The order Q gives, and the seconds until each order can be given again. */
  move: SpiritMove;
  moveIn: Record<SpiritMove, number>;
  traps: Record<string, TrapState>;
  cooldowns: Record<ActiveSkill, number>;
  /** Seconds of the open domain left, where it was opened, and whose it is. */
  domain: number;
  domainAt: Point;
  domainHero: HeroId | null;
  domainTick: number;
  /** Seconds until the familiar fires again. */
  familiarIn: number;
  /** Seconds of Flow left. */
  flow: number;
  /** Punches still to come from a Yumruk Yağmuru, and the time to the next one. */
  barrage: number;
  barrageTimer: number;
  /** Punches landed in a row. */
  combo: number;
  comboTimer: number;
  /** Bumped whenever foes, drops or projectiles are added or removed. */
  rev: number;
  nextId: number;
  rng: number;
}

export type CombatEvent =
  | { type: 'swing'; skill: ActiveSkill }
  | { type: 'denied'; skill: CombatAction; reason: string }
  | { type: 'hit'; foeId: number; x: number; z: number; amount: number; crit: boolean; tree: MasteryTree; mastery: number }
  | { type: 'kill'; kind: FoeKind; x: number; z: number; xp: number }
  | { type: 'blast'; x: number; z: number; radius: number }
  | { type: 'beam'; x: number; z: number; dx: number; dz: number; length: number }
  | { type: 'pull'; x: number; z: number }
  | { type: 'flow'; x: number; z: number; radius: number }
  | { type: 'slamWarn'; x: number; z: number; radius: number; time: number }
  | { type: 'bossRise'; kind: BossKind }
  | { type: 'bolt'; x: number; z: number }
  | { type: 'soul'; x: number; z: number }
  | { type: 'crash'; x: number; z: number; what: 'tree' | 'wall' | 'rock' }
  | { type: 'spin'; x: number; z: number; radius: number }
  | { type: 'vortex'; x: number; z: number }
  | { type: 'move'; move: SpiritMove }
  | { type: 'arena'; x: number; z: number; radius: number }
  | { type: 'summon'; x: number; z: number }
  | { type: 'freeze'; x: number; z: number; radius: number }
  | { type: 'mend'; amount: number }
  | { type: 'form'; crowned: boolean; on: boolean }
  | { type: 'chill' }
  | { type: 'veil'; on: boolean }
  | { type: 'orb'; orb: OrbKind }
  | { type: 'thrown'; orb: OrbKind }
  | { type: 'mount'; on: boolean }
  | { type: 'tamed'; spirit: SpiritKind }
  | { type: 'guarded' }
  | { type: 'challenge'; spirit: SpiritKind }
  | { type: 'domain'; hero: HeroId; x: number; z: number; radius: number; time: number }
  | { type: 'hurt'; amount: number }
  | { type: 'down' }
  | { type: 'trapSprung'; trap: TrapDef }
  | { type: 'trapCleared'; trap: TrapDef }
  | { type: 'pickup'; kind: Drop['kind'] }
  | { type: 'heal'; amount: number };

export function createCombat(level = 1, seed = 7): CombatState {
  return {
    hp: maxHpAt(level),
    essence: 0,
    foes: [],
    drops: [],
    projectiles: [],
    allies: [],
    arena: null,
    slow: 0,
    form: 0,
    formIn: 0,
    crowned: false,
    veil: false,
    guarding: false,
    orb: null,
    orbPick: 'red',
    spirit: 'stag',
    mount: MOUNT_TIME,
    riding: false,
    pools: [],
    realm: 'valley',
    vortices: [],
    move: 'spin',
    moveIn: { spin: 0, vortex: 0, volley: 0 },
    traps: Object.fromEntries(traps.map((t) => [t.id, { state: 'armed', rearm: 0 } satisfies TrapState])),
    cooldowns: { punch: 0, kick: 0, slash: 0, shock: 0, barrage: 0, bladeThrow: 0, undertow: 0, burst: 0, collapse: 0, flow: 0, domain: 0, signature: 0, lunge: 0, storm: 0, veil: 0 },
    domain: 0,
    domainAt: { x: 0, z: 0 },
    domainHero: null,
    domainTick: 0,
    familiarIn: FAMILIAR_EVERY,
    flow: 0,
    barrage: 0,
    barrageTimer: 0,
    combo: 0,
    comboTimer: 0,
    rev: 0,
    nextId: 1,
    rng: seed,
  };
}

/**
 * Puts the world back after the player falls: blights gone, nests sealed, health restored.
 * Guardian nests that were already beaten stay beaten, unless `fresh` starts a whole new hunt.
 */
export function resetCombat(state: CombatState, level: number, fresh = false): void {
  const beaten = fresh ? [] : traps.filter((t) => (t.guardian || t.spirit) && state.traps[t.id]?.state === 'cleared');
  const picks = fresh ? {} : { orbPick: state.orbPick, spirit: state.spirit, realm: state.realm };
  if (fresh) mendAll();
  Object.assign(state, createCombat(level, state.rng), { rev: state.rev + 1, nextId: state.nextId }, picks);
  for (const trap of beaten) state.traps[trap.id] = { state: 'cleared', rearm: Infinity };
}

export interface PlayerPose extends Point {
  yaw: number;
  /** Height above the ground; upstairs the player is out of the fight. */
  y?: number;
}

const upstairs = (pose: PlayerPose) => (pose.y ?? 0) > UPSTAIRS;

/** Calls a great blight up at `at`. It stays until it or the player falls. */
export function spawnBoss(state: CombatState, kind: BossKind, at: Point, level: number): CombatEvent[] {
  const stats = foeStats(kind, level);
  state.foes.push({
    id: state.nextId++,
    kind,
    trapId: 'boss',
    x: at.x,
    z: at.z,
    hp: stats.hp,
    maxHp: stats.hp,
    damage: stats.damage,
    xp: stats.xp,
    state: 'rise',
    timer: RISE_TIME * 2,
    vx: 0,
    vz: 0,
    flash: 0,
    slamIn: FOES[kind].slam ?? 0,
    shotIn: FOES[kind].shot ?? 0,
  });
  state.rev += 1;
  return [{ type: 'bossRise', kind }];
}

export const bossOf = (state: CombatState): Foe | undefined => state.foes.find((foe) => isBoss(foe.kind));

// ---------- Helpers ----------

function roll(state: CombatState): number {
  const rng = createRng(state.rng);
  const value = rng.next();
  state.rng = rng.state();
  return value;
}

/** Angle between the player's facing and the direction to `target`, 0..π. */
function angleOff(pose: PlayerPose, target: Point): number {
  const f = forwardOf(pose.yaw);
  const dx = target.x - pose.x;
  const dz = target.z - pose.z;
  const length = Math.hypot(dx, dz) || 1;
  return Math.acos(Math.max(-1, Math.min(1, (dx * f.x + dz * f.z) / length)));
}

function moveFoe(foe: Foe, dx: number, dz: number): void {
  const radius = FOES[foe.kind].radius;
  if (!collides({ x: foe.x + dx, z: foe.z }, radius, colliderBoxes, WORLD_HALF, colliderCircles)) foe.x += dx;
  if (!collides({ x: foe.x, z: foe.z + dz }, radius, colliderBoxes, WORLD_HALF, colliderCircles)) foe.z += dz;
}

/** True while a domain is open and `p` stands inside it. */
export function inDomain(state: CombatState, p: Point): boolean {
  return state.domain > 0 && distance(p, state.domainAt) <= DOMAIN_RADIUS;
}

function damageFoe(
  state: CombatState,
  foe: Foe,
  amount: number,
  crit: boolean,
  spec: AttackSpec,
  events: CombatEvent[],
): void {
  if (foe.hp <= 0) return;
  if (inDomain(state, foe)) {
    amount *= DOMAIN_DAMAGE * (state.domainHero === 'ren' && spec.tree === 'fist' ? ARENA_FIST : 1);
    crit = true;
  }
  if (state.form > 0) amount *= state.crowned ? FORM_DAMAGE : CURSE_DAMAGE;
  const dealt = Math.round(amount);
  foe.hp -= dealt;
  foe.flash = 0.18;
  events.push({ type: 'hit', foeId: foe.id, x: foe.x, z: foe.z, amount: dealt, crit, tree: spec.tree, mastery: spec.mastery });
  if (foe.hp > 0) return;

  events.push({ type: 'kill', kind: foe.kind, x: foe.x, z: foe.z, xp: foe.xp });
  if (foe.spectral) events.push({ type: 'soul', x: foe.x, z: foe.z });
  if (foe.kind === 'wild' && foe.spirit) events.push({ type: 'tamed', spirit: foe.spirit });
  // What it leaves behind depends on how strong it was.
  const chance = roll(state);
  const kinds: Drop['kind'][] =
    foe.kind === 'imp' || foe.kind === 'stalker' || foe.kind === 'spitter'
      ? chance < DROP_CHANCE.scroll
        ? ['scroll']
        : chance < DROP_CHANCE.scroll + DROP_CHANCE.tonic
          ? ['tonic']
          : []
      : foe.kind === 'brute' || foe.kind === 'bulwark'
        ? [chance < 0.25 ? 'rare' : 'scroll']
        : foe.kind === 'shade'
          ? ['relic', 'epic']
          : isBoss(foe.kind)
            ? ['epic', 'rare']
            : [chance < 0.2 ? 'epic' : 'rare'];
  kinds.forEach((kind, i) => state.drops.push({ id: state.nextId++, kind, x: foe.x + i * 0.9, z: foe.z }));
}

/** Every blow against the hunter goes through here, so the strongest form can blunt it. */
function hurtPlayer(state: CombatState, amount: number, events: CombatEvent[]): void {
  // Nothing reaches a hunter behind the veil; raised hands take most of a blow.
  if (state.veil) return;
  if (state.guarding) events.push({ type: 'guarded' });
  const dealt = Math.max(1, Math.round(amount * (state.form > 0 ? (state.crowned ? FORM_GUARD : 0.75) : 1) * (state.guarding ? GUARD : 1)));
  state.hp = Math.max(0, state.hp - dealt);
  events.push({ type: 'hurt', amount: dealt });
}

/** In the Hükümdar form a blow does not push a blight back: it throws it, and it goes through whatever is behind it. */
const FLING_SPEED = 46;
const FLING_TIME = 1.4;
const CRASH_DAMAGE = 140;
function fling(foe: Foe, from: Point): void {
  const dx = foe.x - from.x;
  const dz = foe.z - from.z;
  const length = Math.hypot(dx, dz) || 1;
  const speed = FLING_SPEED * (isBoss(foe.kind) ? 0.45 : isElite(foe.kind) ? 0.7 : 1);
  foe.vx = (dx / length) * speed;
  foe.vz = (dz / length) * speed;
  foe.flung = FLING_TIME;
  if (foe.state !== 'rise') {
    foe.state = 'stun';
    foe.timer = Math.max(foe.timer, isBoss(foe.kind) ? 0.6 : FLING_TIME);
  }
}

function shove(foe: Foe, from: Point, force: number, stun: number): void {
  const dx = foe.x - from.x;
  const dz = foe.z - from.z;
  const length = Math.hypot(dx, dz) || 1;
  // Great blights are too heavy to throw around, and shake off a stagger quickly.
  const weight = isElite(foe.kind) ? 0.2 : 1;
  foe.vx += (dx / length) * force * weight;
  foe.vz += (dz / length) * force * weight;
  if (stun > 0 && foe.state !== 'rise' && foe.state !== 'slam') {
    foe.state = 'stun';
    foe.timer = Math.max(foe.timer, stun * (isElite(foe.kind) ? 0.25 : 1));
  }
}

function blast(state: CombatState, at: Point, radius: number, damage: number, spec: AttackSpec, events: CombatEvent[]): void {
  events.push({ type: 'blast', x: at.x, z: at.z, radius });
  for (const foe of state.foes) {
    if (distance(foe, at) > radius + FOES[foe.kind].radius) continue;
    damageFoe(state, foe, damage, false, spec, events);
    shove(foe, at, 9, 0.5);
  }
}

// ---------- Player actions ----------

function perform(state: CombatState, progress: Progress, pose: PlayerPose, action: CombatAction, events: CombatEvent[]): void {
  if (action === 'tonic') {
    const maxHp = maxHpAt(progress.level);
    if (progress.tonics <= 0) return void events.push({ type: 'denied', skill: action, reason: 'İksir kalmadı' });
    if (state.hp >= maxHp) return void events.push({ type: 'denied', skill: action, reason: 'Canın zaten dolu' });
    const amount = Math.min(maxHp - state.hp, Math.round(maxHp * TONIC_HEAL));
    state.hp += amount;
    return void events.push({ type: 'heal', amount });
  }

  if (action === 'nextMove') {
    state.move = MOVE_ORDER[(MOVE_ORDER.indexOf(state.move) + 1) % MOVE_ORDER.length]!;
    return void events.push({ type: 'move', move: state.move });
  }

  if (action === 'command') {
    const move = MOVES[state.move];
    const doers = state.allies.filter((a) => a.kind !== 'hunter' && move.who.includes(a.kind));
    if (doers.length === 0) return void events.push({ type: 'denied', skill: action, reason: `${move.name} için uygun bir ruh çağırmalısın` });
    if (state.moveIn[state.move] > 0) return void events.push({ type: 'denied', skill: action, reason: `${move.name} hazır değil` });
    state.moveIn[state.move] = move.cooldown;
    const spec = { tree: 'power', damage: 0, cooldown: 0, cost: 0, mastery: 1 } as const;
    const scale = damageScale(progress, 'power') * spiritGrowth(progress.level);
    const live = state.foes.filter((foe) => foe.hp > 0 && foe.state !== 'rise');
    if (state.move === 'spin') {
      for (const ally of doers) {
        ally.strikes += 1;
        events.push({ type: 'spin', x: ally.x, z: ally.z, radius: SPIN_RADIUS }, { type: 'blast', x: ally.x, z: ally.z, radius: SPIN_RADIUS });
        for (const foe of live) {
          if (distance(foe, ally) > SPIN_RADIUS + FOES[foe.kind].radius) continue;
          shove(foe, ally, 7, 0.5);
          damageFoe(state, foe, SPIN_DAMAGE * scale, false, spec, events);
        }
      }
    } else if (state.move === 'vortex') {
      // opens over the nearest blight, or a little way ahead when there is none
      const near = live.filter((foe) => distance(foe, pose) <= 24).sort((a, b) => distance(a, pose) - distance(b, pose))[0];
      const at = near ? { x: near.x, z: near.z } : { x: pose.x - Math.sin(pose.yaw) * 8, z: pose.z - Math.cos(pose.yaw) * 8 };
      state.vortices.push({ id: state.nextId++, ...at, life: VORTEX_TIME, tick: 0.5 });
      events.push({ type: 'vortex', ...at });
    } else {
      for (const ally of doers) {
        ally.strikes += 1;
        for (const foe of live) {
          if (distance(foe, ally) > 20) continue;
          events.push({ type: 'bolt', x: foe.x, z: foe.z });
          shove(foe, ally, 6, 0.3);
          damageFoe(state, foe, VOLLEY_DAMAGE * scale, false, spec, events);
        }
      }
    }
    return;
  }

  if (action === 'form') {
    // A form is worn for as long as the hunter likes: the same key takes it off again.
    if (state.form > 0) {
      state.form = 0;
      return void events.push({ type: 'form', crowned: state.crowned, on: false });
    }
    const crowned = relicCount(progress) >= FORM_RELICS;
    if (!crowned && !progress.cursed) return void events.push({ type: 'denied', skill: action, reason: 'Önce en az bir sandık açmalısın' });
    state.crowned = crowned;
    state.form = Infinity;
    if (crowned) state.essence = MAX_ESSENCE;
    // the change throws back whatever stands close
    for (const foe of state.foes) if (foe.hp > 0 && distance(foe, pose) <= 6) shove(foe, pose, crowned ? 14 : 8, 0.8);
    return void events.push({ type: 'form', crowned, on: true }, { type: 'blast', x: pose.x, z: pose.z, radius: 6 });
  }

  if (state.guarding) return;

  // A shaped orb leaves the palm on the next punch.
  if (action === 'punch' && state.orb) {
    const orb = getOrb(state.orb);
    const f = forwardOf(pose.yaw);
    state.projectiles.push({
      id: state.nextId++,
      kind: 'orb',
      orb: orb.id,
      bounces: orb.id === 'yellow' ? 5 : 0,
      x: pose.x + f.x,
      z: pose.z + f.z,
      dx: f.x * orb.speed,
      dz: f.z * orb.speed,
      life: orb.id === 'purple' ? 9 : 2.2,
      damage: orb.damage * damageScale(progress, 'power') * skillScale(progress, 'signature'),
      hit: [],
    });
    events.push({ type: 'thrown', orb: orb.id });
    state.orb = null;
    state.cooldowns.punch = 0.3;
    return;
  }

  if (action === 'veil') {
    if (!hasSkill(progress, 'veil')) return void events.push({ type: 'denied', skill: action, reason: 'Henüz öğrenilmedi' });
    if (state.cooldowns.veil > 0) return;
    if (!state.veil && state.essence < 10) return void events.push({ type: 'denied', skill: action, reason: 'Öz enerjisi yetersiz' });
    state.veil = !state.veil;
    state.cooldowns.veil = ATTACKS.veil.cooldown;
    return void events.push({ type: 'veil', on: state.veil });
  }

  if (action === 'signature' && progress.hero === 'ashe') {
    // Top Biçimlendir: the orb the wheel is set to forms in the palm and waits there
    const orb = getOrb(state.orbPick);
    if (state.cooldowns.signature > 0) return;
    if (state.orb) return void events.push({ type: 'denied', skill: action, reason: 'Elinde zaten bir top var; yumrukla fırlat' });
    if (state.essence < orb.cost) return void events.push({ type: 'denied', skill: action, reason: 'Öz enerjisi yetersiz' });
    state.essence -= orb.cost;
    state.cooldowns.signature = 1.2;
    state.orb = orb.id;
    return void events.push({ type: 'orb', orb: orb.id });
  }
  if (action === 'signature' && progress.hero === 'iris' && !progress.tamed.includes(state.spirit)) {
    return void events.push({ type: 'denied', skill: action, reason: 'Bu ruh henüz evcilleştirilmedi; önce mabedinde yen' });
  }

  const spec = ATTACKS[action];
  if (!hasSkill(progress, action)) return void events.push({ type: 'denied', skill: action, reason: 'Henüz öğrenilmedi' });
  if (state.cooldowns[action] > 0) return;
  if (state.essence < spec.cost) return void events.push({ type: 'denied', skill: action, reason: 'Öz enerjisi yetersiz' });

  state.essence -= spec.cost;
  const haste =
    (action === 'punch' ? getHero(progress.hero).punchHaste * (hasSkill(progress, 'flurry') ? FLURRY_COOLDOWN : 1) : 1) * (state.flow > 0 && spec.cooldown < 2 ? FLOW_HASTE : 1);
  state.cooldowns[action] = spec.cooldown * haste;
  events.push({ type: 'swing', skill: action });
  const damage = spec.damage * damageScale(progress, spec.tree) * skillScale(progress, action) * (state.flow > 0 ? FLOW_DAMAGE : 1);
  const facing = forwardOf(pose.yaw);

  if (action === 'signature') {
    const hero = progress.hero;
    if (hero === 'ren') {
      // Deprem Vuruşu: everything around the hunter is thrown back
      if (!upstairs(pose)) blast(state, pose, 5.5, damage, spec, events);
    } else if (hero === 'victor') {
      // Hilal Dalgası: a wide wave that passes through everything
      state.projectiles.push({ id: state.nextId++, kind: 'wave', x: pose.x + facing.x, z: pose.z + facing.z, dx: facing.x * 20, dz: facing.z * 20, life: 1.1, damage: damage * damageScale(progress, 'blade'), hit: [] });
    } else if (hero === 'mira') {
      // Ters Akış: close her own wounds
      const maxHp = maxHpAt(progress.level);
      const amount = Math.min(maxHp - state.hp, Math.round(maxHp * 0.4));
      state.hp += amount;
      events.push({ type: 'mend', amount });
    } else if (hero === 'kael') {
      // Sabitle: nothing nearby moves for a while
      events.push({ type: 'freeze', x: pose.x, z: pose.z, radius: 13 });
      for (const foe of state.foes) {
        if (distance(foe, pose) > 13 || foe.state === 'rise') continue;
        foe.state = 'stun';
        foe.timer = Math.max(foe.timer, isElite(foe.kind) ? 1.5 : 3.5);
        foe.vx = foe.vz = 0;
      }
    } else {
      // Ruh Çağır: a spirit beast joins the fight; the oldest leaves if there are too many
      if (state.spirit === 'roc') {
        // Gök Kanadı is ridden, not sent to fight
        // Gök Kanadı lands beside the hunter and waits to be mounted
        state.allies = state.allies.filter((a) => a.kind !== 'roc');
        const land = { x: pose.x + facing.x * 3, z: pose.z + facing.z * 3 };
        state.allies.push({ id: state.nextId++, kind: 'roc', ...land, life: ROC_LIFE, cooldown: 0, strikes: 0 });
        events.push({ type: 'summon', ...land });
        return;
      }
      const beasts = state.allies.filter((a) => a.kind !== 'hunter' && a.kind !== 'roc');
      if (beasts.length >= maxSpirits(progress.level)) state.allies = state.allies.filter((a) => a !== beasts[0]);
      const at = { x: pose.x + facing.x * 2.5, z: pose.z + facing.z * 2.5 };
      state.allies.push({ id: state.nextId++, kind: state.spirit, ...at, life: BEAST_LIFE + progress.level, cooldown: 0.4, strikes: 0 });
      events.push({ type: 'summon', ...at });
    }
    return;
  }

  if (action === 'lunge') {
    // Hamle: a long thrust through everything in a narrow line
    events.push({ type: 'beam', x: pose.x + facing.x * 1.5, z: pose.z + facing.z * 1.5, dx: facing.x, dz: facing.z, length: LUNGE_RANGE });
    if (upstairs(pose)) return;
    for (const foe of state.foes) {
      const along = (foe.x - pose.x) * facing.x + (foe.z - pose.z) * facing.z;
      const side = Math.abs((foe.x - pose.x) * facing.z - (foe.z - pose.z) * facing.x);
      if (along < 0 || along > LUNGE_RANGE + FOES[foe.kind].radius || side > 1.3 + FOES[foe.kind].radius) continue;
      damageFoe(state, foe, damage, true, spec, events);
      shove(foe, pose, 7, 0.5);
    }
    return;
  }

  if (action === 'storm') {
    // Çelik Fırtına: cuts everything around the hunter
    if (!upstairs(pose)) blast(state, pose, STORM_RADIUS, damage, spec, events);
    return;
  }

  if (action === 'domain') {
    state.domain = DOMAIN_TIME;
    state.domainAt = { x: pose.x, z: pose.z };
    state.domainHero = progress.hero;
    state.domainTick = 0;
    events.push({ type: 'domain', hero: progress.hero, x: pose.x, z: pose.z, radius: DOMAIN_RADIUS, time: DOMAIN_TIME });
    return;
  }

  if (action === 'flow') {
    state.flow = FLOW_TIME;
    events.push({ type: 'flow', x: pose.x, z: pose.z, radius: FLOW_RADIUS });
    if (upstairs(pose)) return;
    for (const foe of state.foes) {
      if (distance(foe, pose) > FLOW_RADIUS + FOES[foe.kind].radius) continue;
      damageFoe(state, foe, damage, false, spec, events);
      shove(foe, pose, 11, 0.9);
    }
    return;
  }

  if (action === 'barrage') {
    state.barrage = BARRAGE_HITS;
    state.barrageTimer = 0;
    return;
  }

  if (upstairs(pose) && (action === 'punch' || action === 'kick' || action === 'slash' || action === 'shock')) return;

  if (action === 'punch' || action === 'kick' || action === 'slash' || action === 'shock') {
    const melee = MELEE[action];
    const arc = action === 'slash' && hasSkill(progress, 'whirl') ? Math.PI : melee.arc;
    const targets = state.foes.filter(
      (foe) => foe.hp > 0 && distance(foe, pose) <= melee.range + FOES[foe.kind].radius && angleOff(pose, foe) <= arc,
    );
    // Fists hit one blight; the blade cuts everything in the arc.
    const struck = action === 'slash' ? targets : targets.sort((a, b) => distance(a, pose) - distance(b, pose)).slice(0, 1);
    if (struck.length === 0) {
      if (action === 'punch') state.combo = 0;
      return;
    }

    let multiplier = 1;
    if (action === 'punch') {
      state.combo += 1;
      state.comboTimer = COMBO_WINDOW;
      if (hasSkill(progress, 'breakpoint') && state.combo % BREAKPOINT_EVERY === 0) multiplier = BREAKPOINT_MULT;
    }
    const sword = action === 'slash' ? progress.sword : 'steel';
    for (const foe of struck) {
      const before = foe.hp;
      // the Ruh Kılıcı bites twice as deep into what is half spirit already
      damageFoe(state, foe, damage * multiplier * (sword === 'ghost' && foe.spectral ? 2 : 1), multiplier > 1 || action === 'shock', spec, events);
      shove(foe, pose, melee.knock * (multiplier > 1 ? 3 : 1), melee.stun + (sword === 'ghost' ? 0.7 : 0));
      // the Lanet Kılıcı drinks: a share of the harm done comes back as health
      if (sword === 'cursed' && state.hp > 0) state.hp = Math.min(maxHpAt(progress.level), state.hp + (before - Math.max(0, foe.hp)) * 0.06);
      if (state.form > 0 && state.crowned && foe.hp > 0) fling(foe, pose);
    }
    if (sword === 'arcane') {
      // the Mor Büyü Kılıcı throws its cut forward: whatever stands in a narrow line behind the first blights is cut too
      const facing = forwardOf(pose.yaw);
      events.push({ type: 'beam', x: pose.x + facing.x * 1.5, z: pose.z + facing.z * 1.5, dx: facing.x, dz: facing.z, length: ARCANE_RANGE });
      for (const foe of state.foes) {
        if (foe.hp <= 0 || foe.state === 'rise' || struck.includes(foe)) continue;
        if (distance(foe, pose) <= ARCANE_RANGE + FOES[foe.kind].radius && angleOff(pose, foe) <= 0.3) damageFoe(state, foe, damage * 0.6, false, spec, events);
      }
    }
    if (action === 'shock') {
      // the shockwave catches whatever stands near the target
      const centre = struck[0]!;
      events.push({ type: 'blast', x: centre.x, z: centre.z, radius: SHOCK_SPLASH });
      for (const foe of state.foes) {
        if (foe === centre || distance(foe, centre) > SHOCK_SPLASH + FOES[foe.kind].radius) continue;
        damageFoe(state, foe, damage * 0.5, false, spec, events);
        shove(foe, centre, 8, 0.6);
      }
    }
    state.essence = Math.min(MAX_ESSENCE, state.essence + MELEE_ESSENCE * struck.length);
    return;
  }

  if (action === 'bladeThrow' || action === 'burst') {
    const speed = action === 'burst' ? BURST_SPEED : THROW_SPEED;
    state.projectiles.push({
      id: state.nextId++,
      kind: action === 'burst' ? 'burst' : 'blade',
      x: pose.x + facing.x,
      z: pose.z + facing.z,
      dx: facing.x * speed,
      dz: facing.z * speed,
      life: action === 'burst' ? BURST_LIFE : THROW_LIFE,
      damage,
      hit: [],
    });
    return;
  }

  if (action === 'undertow') {
    const hold = { x: pose.x + facing.x * 2.4, z: pose.z + facing.z * 2.4 };
    events.push({ type: 'pull', x: hold.x, z: hold.z });
    const caught = state.foes.filter((foe) => foe.hp > 0 && distance(foe, pose) <= UNDERTOW_RANGE && angleOff(pose, foe) <= UNDERTOW_ARC);
    caught.forEach((foe, i) => {
      // Fan the caught blights out in front of the player so they do not stack.
      const spread = (i - (caught.length - 1) / 2) * 0.9;
      foe.x = hold.x - facing.z * spread;
      foe.z = hold.z + facing.x * spread;
      foe.vx = foe.vz = 0;
      foe.state = 'stun';
      foe.timer = UNDERTOW_HOLD;
      damageFoe(state, foe, damage, false, spec, events);
    });
    return;
  }

  // collapse: everything along a straight line in front of the player
  events.push({ type: 'beam', x: pose.x, z: pose.z, dx: facing.x, dz: facing.z, length: COLLAPSE_LENGTH });
  for (const foe of state.foes) {
    const along = (foe.x - pose.x) * facing.x + (foe.z - pose.z) * facing.z;
    const across = Math.abs((foe.x - pose.x) * -facing.z + (foe.z - pose.z) * facing.x);
    if (along < 0 || along > COLLAPSE_LENGTH || across > COLLAPSE_HALF_WIDTH + FOES[foe.kind].radius) continue;
    damageFoe(state, foe, damage, true, spec, events);
    shove(foe, pose, 12, 0.8);
  }
}

// ---------- Per-frame systems ----------

const ORB_SPEC = { tree: 'power', damage: 60, cooldown: 0, cost: 0, mastery: 2 } as const;

/** What each colour of orb does when it reaches a blight. */
function stepOrb(state: CombatState, progress: Progress, shot: Projectile, events: CombatEvent[]): void {
  const kind = shot.orb!;
  const reach = kind === 'purple' ? 2 : 0.7;
  const touched = state.foes.filter((foe) => foe.hp > 0 && !shot.hit.includes(foe.id) && distance(foe, shot) <= reach + FOES[foe.kind].radius);
  const wall = collides(shot, 0.2, colliderBoxes, WORLD_HALF);
  if (kind === 'purple' || kind === 'black') {
    // passes through everything in its way
    for (const foe of touched) {
      shot.hit.push(foe.id);
      damageFoe(state, foe, shot.damage, kind === 'purple', ORB_SPEC, events);
      shove(foe, shot, kind === 'purple' ? 6 : 1, kind === 'black' ? 4 : 0.5);
    }
    if (wall) shot.life = 0;
    return;
  }
  const first = touched[0];
  if (!first && !wall && shot.life > 0) return;
  const at = { x: shot.x, z: shot.z };
  if (kind === 'red') blast(state, at, 4.5, shot.damage, ORB_SPEC, events);
  else if (kind === 'white') {
    events.push({ type: 'freeze', x: at.x, z: at.z, radius: 5.5 });
    for (const foe of state.foes) {
      if (distance(foe, at) > 5.5 + FOES[foe.kind].radius || foe.state === 'rise') continue;
      damageFoe(state, foe, shot.damage, false, ORB_SPEC, events);
      if (foe.hp > 0 && foe.state !== 'slam') {
        foe.state = 'stun';
        foe.timer = Math.max(foe.timer, isElite(foe.kind) ? 1.2 : 3.5);
      }
    }
  } else if (kind === 'blue') {
    events.push({ type: 'pull', x: at.x, z: at.z });
    for (const foe of state.foes) {
      const gap = distance(foe, at);
      if (gap > 9 || foe.state === 'rise') continue;
      const drag = isElite(foe.kind) ? 0.25 : 0.9;
      foe.x += (at.x - foe.x) * drag;
      foe.z += (at.z - foe.z) * drag;
      damageFoe(state, foe, shot.damage, false, ORB_SPEC, events);
      shove(foe, at, 0, 1.2);
    }
  } else if (kind === 'orange') {
    events.push({ type: 'blast', x: at.x, z: at.z, radius: 4 });
    state.pools.push({ id: state.nextId++, ...at, life: 6, tick: 0, damage: shot.damage });
  } else if (first) {
    damageFoe(state, first, shot.damage, false, ORB_SPEC, events);
    shove(first, shot, 3, 0.3);
    if (kind === 'green') {
      const amount = Math.round(maxHpAt(progress.level) * 0.15);
      state.hp = Math.min(maxHpAt(progress.level), state.hp + amount);
      events.push({ type: 'mend', amount });
    }
    if (kind === 'yellow' && (shot.bounces ?? 0) > 0) {
      // skips on to the nearest blight it has not touched yet
      shot.hit.push(first.id);
      const next = state.foes.filter((foe) => foe.hp > 0 && !shot.hit.includes(foe.id) && distance(foe, shot) <= 16).sort((a, b) => distance(a, shot) - distance(b, shot))[0];
      if (next) {
        const gap = distance(next, shot) || 1;
        const speed = Math.hypot(shot.dx, shot.dz);
        shot.dx = ((next.x - shot.x) / gap) * speed;
        shot.dz = ((next.z - shot.z) / gap) * speed;
        shot.bounces = (shot.bounces ?? 0) - 1;
        shot.life = 1.5;
        events.push({ type: 'bolt', x: shot.x, z: shot.z });
        return;
      }
    }
  }
  shot.life = 0;
}

function stepProjectiles(state: CombatState, progress: Progress, pose: PlayerPose, dt: number, events: CombatEvent[]): void {
  for (const shot of state.projectiles) {
    shot.x += shot.dx * dt;
    shot.z += shot.dz * dt;
    shot.life -= dt;
    if (shot.kind === 'hostile') {
      if (!upstairs(pose) && distance(shot, pose) <= 1) {
        hurtPlayer(state, shot.damage, events);
        shot.life = 0;
      } else if (collides(shot, 0.2, colliderBoxes, WORLD_HALF)) shot.life = 0;
      continue;
    }
    if (shot.kind === 'orb') {
      stepOrb(state, progress, shot, events);
      continue;
    }
    const spec = ATTACKS[shot.kind === 'burst' ? 'burst' : 'bladeThrow'];
    const blocked = collides(shot, 0.2, colliderBoxes, WORLD_HALF);

    if (shot.kind === 'burst') {
      const touching = state.foes.some((foe) => foe.hp > 0 && distance(foe, shot) <= FOES[foe.kind].radius + 0.6);
      if (touching || blocked || shot.life <= 0) {
        blast(state, shot, BURST_RADIUS, shot.damage, spec, events);
        shot.life = 0;
      }
      continue;
    }
    for (const foe of state.foes) {
      if (foe.hp <= 0 || shot.hit.includes(foe.id) || distance(foe, shot) > THROW_RADIUS * (shot.kind === 'wave' ? 2.4 : 1) + FOES[foe.kind].radius) continue;
      shot.hit.push(foe.id);
      damageFoe(state, foe, shot.damage, false, spec, events);
      shove(foe, shot, 4, 0.3);
    }
    if (blocked && shot.kind !== 'wave') shot.life = 0;
  }
}

function stepFoes(state: CombatState, pose: PlayerPose, dt: number, events: CombatEvent[]): void {
  for (const foe of state.foes) {
    const spec = FOES[foe.kind];
    foe.flash = Math.max(0, foe.flash - dt);

    // knockback, with friction
    if ((foe.flung ?? 0) > 0 && foe.hp > 0) {
      // thrown: it flies in a straight line and breaks what it meets
      foe.flung = Math.max(0, foe.flung! - dt);
      const next = { x: foe.x + foe.vx * dt, z: foe.z + foe.vz * dt };
      const hit = obstacleAt(next, spec.radius);
      if (hit) {
        const what = hit === 'solid' ? 'rock' : 'tree' in hit ? 'tree' : 'wall';
        if (hit !== 'solid') 'tree' in hit ? breakTree(hit.tree) : breakBox(hit.box);
        events.push({ type: 'crash', x: next.x, z: next.z, what }, { type: 'blast', x: next.x, z: next.z, radius: what === 'tree' ? 2.5 : 4 });
        state.rev += 1;
        // it ploughs on through what broke, slower; what does not break stops it dead
        const keep = hit === 'solid' ? 0 : 0.72;
        foe.vx *= keep;
        foe.vz *= keep;
        if (hit === 'solid') foe.flung = 0;
        damageFoe(state, foe, CRASH_DAMAGE + foe.maxHp * 0.04, true, { tree: 'fist', damage: 0, cooldown: 0, cost: 0, mastery: 0 }, events);
      } else Object.assign(foe, next);
      const drag = Math.max(0, 1 - 1.6 * dt);
      foe.vx *= drag;
      foe.vz *= drag;
      if (foe.flung === 0 || Math.hypot(foe.vx, foe.vz) < 6) foe.flung = 0;
    } else if (foe.vx !== 0 || foe.vz !== 0) {
      moveFoe(foe, foe.vx * dt, foe.vz * dt);
      const decay = Math.max(0, 1 - 6 * dt);
      foe.vx *= decay;
      foe.vz *= decay;
      if (Math.hypot(foe.vx, foe.vz) < 0.2) foe.vx = foe.vz = 0;
    }

    foe.timer = Math.max(0, foe.timer - dt);
    const gap = distance(foe, pose);
    const safe = upstairs(pose);
    // the slam timer runs through everything the great blight does, so it cannot be stalled by standing close
    if (foe.state !== 'rise') {
      foe.slamIn -= dt;
      foe.shotIn -= dt;
      foe.leapIn = (foe.leapIn ?? 0) - dt;
    }

    if (foe.state === 'slam') {
      if (foe.timer === 0) {
        events.push({ type: 'blast', x: foe.x, z: foe.z, radius: SLAM_RADIUS });
        if (!safe && gap <= SLAM_RADIUS) hurtPlayer(state, foe.damage * SLAM_DAMAGE, events);
        foe.state = 'recover';
        foe.timer = spec.recover * 1.5;
      }
    } else if (foe.state === 'leap') {
      // in the air: flies to where the hunter stood when it jumped
      const left = Math.max(foe.timer, dt);
      foe.x += (((foe.tx ?? foe.x) - foe.x) / left) * dt;
      foe.z += (((foe.tz ?? foe.z) - foe.z) / left) * dt;
      if (foe.timer === 0) {
        events.push({ type: 'blast', x: foe.x, z: foe.z, radius: LEAP_RADIUS });
        if (!safe && distance(foe, pose) <= LEAP_RADIUS) hurtPlayer(state, foe.damage * 1.4, events);
        foe.state = 'recover';
        foe.timer = spec.recover * 1.4;
      }
    } else if (foe.state === 'cast') {
      if (foe.timer === 0) {
        // spits a bolt at where the hunter stands now; step aside to dodge it
        state.projectiles.push({
          id: state.nextId++,
          kind: 'hostile',
          x: foe.x,
          z: foe.z,
          dx: ((pose.x - foe.x) / (gap || 1)) * SHOT_SPEED,
          dz: ((pose.z - foe.z) / (gap || 1)) * SHOT_SPEED,
          life: SHOT_RANGE / SHOT_SPEED + 0.3,
          damage: foe.damage * 0.8,
          hit: [],
        });
        foe.state = 'recover';
        foe.timer = spec.recover * 0.6;
      }
    } else if (foe.state === 'rise' || foe.state === 'stun' || foe.state === 'recover') {
      if (foe.timer === 0) foe.state = 'chase';
    } else if (foe.state === 'chase') {
      if (spec.slam && foe.slamIn <= 0 && gap <= SLAM_RADIUS + 3) {
        foe.state = 'slam';
        foe.timer = SLAM_WINDUP;
        foe.slamIn = spec.slam;
        events.push({ type: 'slamWarn', x: foe.x, z: foe.z, radius: SLAM_RADIUS, time: SLAM_WINDUP });
      } else if (spec.leap && (foe.leapIn ?? 0) <= 0 && !safe && gap > spec.reach + 1.5 && gap <= 13) {
        foe.state = 'leap';
        foe.timer = LEAP_TIME;
        foe.leapIn = spec.leap;
        foe.tx = pose.x;
        foe.tz = pose.z;
        events.push({ type: 'slamWarn', x: pose.x, z: pose.z, radius: LEAP_RADIUS, time: LEAP_TIME });
      } else if (spec.shot && foe.shotIn <= 0 && !safe && gap > spec.reach + 1.5 && gap <= SHOT_RANGE) {
        foe.state = 'cast';
        foe.timer = SHOT_WINDUP;
        foe.shotIn = spec.shot;
      } else if (safe) {
        // the player is upstairs: mill about below
      } else if (gap <= spec.reach) {
        foe.state = 'windup';
        foe.timer = spec.windup;
      } else {
        const step = (spec.speed * (inDomain(state, foe) ? DOMAIN_SLOW : 1) * dt) / gap;
        moveFoe(foe, (pose.x - foe.x) * step, (pose.z - foe.z) * step);
      }
    } else if (foe.timer === 0) {
      // the windup ends: the blow lands only if the player is still close
      const blinded = state.domainHero === 'ashe' && inDomain(state, foe);
      if (!safe && !blinded && gap <= spec.reach + 0.7) {
        hurtPlayer(state, foe.damage * (state.domainHero === 'mira' && inDomain(state, foe) ? LAKE_GUARD : 1), events);
        if (spec.chill) {
          state.slow = CHILL_TIME;
          events.push({ type: 'chill' });
        }
      }
      foe.state = 'recover';
      foe.timer = spec.recover;
    }
  }

  // keep blights from standing inside each other
  for (let i = 0; i < state.foes.length; i++) {
    for (let j = i + 1; j < state.foes.length; j++) {
      const a = state.foes[i]!;
      const b = state.foes[j]!;
      const min = FOES[a.kind].radius + FOES[b.kind].radius;
      const gap = distance(a, b);
      if (gap >= min || gap === 0) continue;
      const push = (min - gap) / 2 / gap;
      moveFoe(a, (a.x - b.x) * push, (a.z - b.z) * push);
      moveFoe(b, (b.x - a.x) * push, (b.z - a.z) * push);
    }
  }
}

function spring(state: CombatState, trap: TrapDef, level: number, events: CombatEvent[]): void {
  state.traps[trap.id] = { state: 'sprung', rearm: 0 };
  // Ordinary nests never hold quite the same pack twice: some of the usual blights are swapped for their kin.
  const kin: Partial<Record<FoeKind, FoeKind[]>> = { imp: ['stalker', 'spitter', 'lank'], brute: ['bulwark', 'maw', 'golem'], ember: ['frost', 'golem'], frost: ['ember', 'lank'] };
  const pack = (Object.entries(trap.pack) as [FoeKind, number][])
    .flatMap(([kind, count]) => Array<FoeKind>(count).fill(kind))
    .map((kind) => {
      const others = kin[kind];
      if (!tuning.variety || !others || roll(state) > 0.45) return kind;
      return others[Math.floor(roll(state) * others.length)]!;
    });
  // In the Ruh Diyarı the nests hold more, and what they hold is spirit-touched: tougher, harder-hitting, worth more.
  const spectral = state.realm === 'spirit' && !trap.guardian && !trap.spirit;
  if (spectral) pack.push(...pack.slice(0, 2));
  pack.forEach((kind, i) => {
    const plain = foeStats(kind, level);
    const stats = spectral ? { ...plain, hp: Math.round(plain.hp * 1.6), damage: Math.round(plain.damage * 1.3), xp: plain.xp * 2 } : plain;
    const angle = (i / pack.length) * Math.PI * 2 + roll(state) * 0.8;
    const ring = trap.radius + 1.5 + roll(state);
    state.foes.push({
      id: state.nextId++,
      kind,
      spectral: spectral || undefined,
      spirit: kind === 'wild' ? trap.spirit : undefined,
      trapId: trap.id,
      x: trap.x + Math.cos(angle) * ring,
      z: trap.z + Math.sin(angle) * ring,
      hp: stats.hp,
      maxHp: stats.hp,
      damage: stats.damage,
      xp: stats.xp,
      state: 'rise',
      timer: RISE_TIME,
      vx: 0,
      vz: 0,
      flash: 0,
      slamIn: FOES[kind].slam ?? 0,
      shotIn: FOES[kind].shot ?? 0,
    });
  });
  if (trap.guardian) {
    state.arena = { x: trap.x, z: trap.z, r: ARENA_RADIUS };
    events.push({ type: 'arena', x: trap.x, z: trap.z, radius: ARENA_RADIUS });
  }
  events.push({ type: 'trapSprung', trap });
}

/**
 * Calls a wild spirit out to be fought, right where the hunter stands. Beating it tames it.
 * Only one can be challenged at a time.
 */
export function challengeSpirit(state: CombatState, spirit: SpiritKind, pose: PlayerPose, level: number): CombatEvent[] {
  if (state.foes.some((foe) => foe.kind === 'wild')) return [{ type: 'denied', skill: 'signature', reason: 'Önce karşındaki vahşi ruhu yen' }];
  const stats = foeStats('wild', level);
  const f = forwardOf(pose.yaw);
  state.foes.push({
    id: state.nextId++,
    kind: 'wild',
    spirit,
    trapId: 'challenge',
    x: pose.x + f.x * 6,
    z: pose.z + f.z * 6,
    hp: stats.hp,
    maxHp: stats.hp,
    damage: stats.damage,
    xp: stats.xp,
    state: 'rise',
    timer: RISE_TIME,
    vx: 0,
    vz: 0,
    flash: 0,
    slamIn: 0,
    shotIn: FOES.wild.shot ?? 0,
  });
  state.rev += 1;
  return [{ type: 'challenge', spirit }];
}

/** The mount waiting close enough to climb onto, if any. */
export function mountInReach(state: CombatState, pose: Point): Ally | undefined {
  return state.allies.find((a) => a.kind === 'roc' && distance(a, pose) <= MOUNT_REACH);
}

/** Climbs onto the mount, or back down from it. */
export function toggleMount(state: CombatState, pose: Point): CombatEvent[] {
  if (state.riding) {
    state.riding = false;
    return [{ type: 'mount', on: false }];
  }
  if (!mountInReach(state, pose)) return [];
  if (state.mount < 2) return [{ type: 'denied', skill: 'signature', reason: 'Gök Kanadı yorgun; kanat gücü dolsun' }];
  state.riding = true;
  return [{ type: 'mount', on: true }];
}

/** The sealed nest the hunter is close enough to open, if any. */
export function trapInReach(state: CombatState, pose: Point): TrapDef | undefined {
  return traps.find((t) => state.traps[t.id]?.state === 'armed' && distance(t, pose) <= t.radius);
}

/** Opens a nest's flaps: its blights crawl out. Nests never open on their own. */
export function openTrap(state: CombatState, trap: TrapDef, level: number): CombatEvent[] {
  if (state.traps[trap.id]?.state !== 'armed') return [];
  const events: CombatEvent[] = [];
  spring(state, trap, level, events);
  state.rev += 1;
  return events;
}

function stepTraps(state: CombatState, pose: PlayerPose, dt: number, events: CombatEvent[]): void {
  for (const trap of traps) {
    const entry = state.traps[trap.id]!;
    if (entry.state === 'sprung') {
      if (!state.foes.some((foe) => foe.trapId === trap.id)) {
        // a beaten guardian's nest stays empty for good; its relic was dropped where it fell
        const once = trap.guardian || trap.spirit;
        state.traps[trap.id] = { state: 'cleared', rearm: once ? Infinity : REARM_TIME };
        if (trap.guardian) state.arena = null;
        if (!once) state.drops.push({ id: state.nextId++, kind: 'scroll', x: trap.x + 1.2, z: trap.z });
        events.push({ type: 'trapCleared', trap });
      } else if (!trap.guardian && distance(trap, pose) > LEASH) {
        // the player ran: the blights sink back and the nest seals itself again
        state.foes = state.foes.filter((foe) => foe.trapId !== trap.id);
        state.traps[trap.id] = { state: 'armed', rearm: 0 };
      }
    } else if (entry.state === 'cleared') {
      entry.rearm -= dt;
      if (entry.rearm <= 0 && distance(trap, pose) > trap.radius + 8) state.traps[trap.id] = { state: 'armed', rearm: 0 };
    }
  }
}

/** How each kind of ally fights: speed, how far it strikes from, how often, and how hard. */
const ALLY: Record<Ally['kind'], { speed: number; reach: number; every: number; damage: number }> = {
  hunter: { speed: 6.5, reach: 1.8, every: 1.1, damage: 40 },
  stag: { speed: 8, reach: 1.6, every: 0.8, damage: 36 },
  hawk: { speed: 15, reach: 1.4, every: 0.45, damage: 21 },
  frog: { speed: 5, reach: 10, every: 2.6, damage: 46 },
  elephant: { speed: 4, reach: 15, every: 2, damage: 75 },
  wolf: { speed: 12, reach: 1.5, every: 0.5, damage: 24 },
  serpent: { speed: 6.5, reach: 2, every: 2.4, damage: 34 },
  bear: { speed: 5.5, reach: 2.1, every: 1.4, damage: 95 },
  koi: { speed: 7, reach: 0, every: 1, damage: 0 },
  // Gök Kanadı flies beside the hunter and throws balls of air at whatever comes near
  roc: { speed: 11, reach: 14, every: 1.4, damage: 34 },
};
const KOI_HEAL = 5;

/** Spirit beasts and fellow hunters: stay near the player, go for the nearest blight, each in its own way. */
function stepAllies(state: CombatState, progress: Progress, pose: PlayerPose, dt: number, events: CombatEvent[]): void {
  for (const ally of state.allies) {
    const kit = ALLY[ally.kind];
    // the mount carries the hunter while ridden, and its time only runs when it is not
    const carried = ally.kind === 'roc' && state.riding;
    // it never leaves the hunter's side: it guards from where it is
    const stays = ally.kind === 'roc';
    if (!carried) ally.life -= dt;
    ally.cooldown = Math.max(0, ally.cooldown - dt);
    const target =
      ally.kind === 'koi'
        ? undefined
        : state.foes.filter((foe) => foe.hp > 0 && foe.state !== 'rise' && distance(foe, pose) <= 24).sort((a, b) => distance(a, ally) - distance(b, ally))[0];
    const goal = (stays ? undefined : target) ?? { x: pose.x + Math.cos(ally.id * 1.7) * 3, z: pose.z + Math.sin(ally.id * 1.7) * 3 };
    const gap = distance(ally, goal);
    const reach = target && !stays ? kit.reach + FOES[target.kind].radius : 0.6;
    const inReach = !!target && distance(ally, target) <= kit.reach + FOES[target.kind].radius;
    if (ally.kind === 'koi' && state.hp > 0) state.hp = Math.min(maxHpAt(progress.level), state.hp + KOI_HEAL * spiritGrowth(progress.level) * dt);
    if (carried) Object.assign(ally, { x: pose.x, z: pose.z });
    else if (gap > reach) {
      const step = Math.min(gap - reach, kit.speed * dt) / gap;
      ally.x += (goal.x - ally.x) * step;
      ally.z += (goal.z - ally.z) * step;
    }
    if (target && inReach && ally.cooldown === 0 && (stays || gap <= reach)) {
      ally.cooldown = kit.every;
      ally.strikes += 1;
      const spec = { tree: 'power', damage: kit.damage, cooldown: 0, cost: 0, mastery: ally.kind === 'hunter' ? 0 : 1 } as const;
      if (ally.kind === 'frog') {
        // the tongue drags the blight to the frog and leaves it dazed
        const pull = isElite(target.kind) ? 0.2 : 0.85;
        target.x += (ally.x - target.x) * pull;
        target.z += (ally.z - target.z) * pull;
        events.push({ type: 'pull', x: ally.x, z: ally.z });
        shove(target, ally, 0, 1);
      } else if (ally.kind === 'serpent') {
        // coils round the blight and holds it
        shove(target, ally, 0, 2.4);
      } else if (ally.kind === 'bear') {
        shove(target, ally, 10, 0.8);
      } else if (ally.kind === 'roc') {
        events.push({ type: 'bolt', x: target.x, z: target.z });
        shove(target, ally, 6, 0.3);
      } else if (ally.kind === 'elephant') {
        // a jet of water from far away throws the blight back
        events.push({ type: 'bolt', x: target.x, z: target.z });
        shove(target, ally, 9, 0.4);
      }
      // a recruited great blight hits far harder than a fellow hunter
      const grown = ally.kind === 'hunter' ? (ally.who && ally.who in bosses ? 2.2 : 1) * (1 + 0.1 * (progress.level - 1)) : spiritGrowth(progress.level);
      damageFoe(state, target, kit.damage * damageScale(progress, 'power') * grown, false, spec, events);
    }
    // a companion left far behind catches up at once
    if (distance(ally, pose) > 40) Object.assign(ally, { x: pose.x + 2, z: pose.z + 2 });
  }
  state.allies = state.allies.filter((ally) => ally.life > 0);
}

/** Advances the fight by `dt` seconds. `actions` are the buttons pressed since the last step. */
export function stepCombat(
  state: CombatState,
  progress: Progress,
  pose: PlayerPose,
  actions: readonly CombatAction[],
  dt: number,
): CombatEvent[] {
  const events: CombatEvent[] = [];
  const before = state.foes.length + state.drops.length + state.projectiles.length + state.allies.length + state.nextId + state.vortices.length;
  for (const m of MOVE_ORDER) state.moveIn[m] = Math.max(0, state.moveIn[m] - dt);

  for (const key of Object.keys(state.cooldowns) as ActiveSkill[]) state.cooldowns[key] = Math.max(0, state.cooldowns[key] - dt);
  state.comboTimer = Math.max(0, state.comboTimer - dt);
  if (state.comboTimer === 0) state.combo = 0;

  state.flow = Math.max(0, state.flow - dt);
  state.slow = Math.max(0, state.slow - dt);
  // Wing strength drains in the air and returns on the ground; when it is gone the mount glides down.
  const roc = state.allies.find((a) => a.kind === 'roc');
  if (state.riding) {
    state.mount = Math.max(0, state.mount - dt);
    if (state.mount === 0 || !roc) {
      state.riding = false;
      events.push({ type: 'mount', on: false });
    }
  } else state.mount = Math.min(MOUNT_TIME, state.mount + MOUNT_RECOVER * dt);
  // the veil eats essence for as long as it is up, and drops when there is none left
  if (state.veil) {
    state.essence = Math.max(0, state.essence - VEIL_DRAIN * dt);
    if (state.essence === 0) {
      state.veil = false;
      events.push({ type: 'veil', on: false });
    }
  }
  state.form = Math.max(0, state.form - dt);
  state.formIn = Math.max(0, state.formIn - dt);

  stepTraps(state, pose, dt, events);
  for (const action of actions) perform(state, progress, pose, action, events);

  // Yumruk Yağmuru: the remaining punches land on their own, one after another
  if (state.barrage > 0) {
    state.barrageTimer -= dt;
    while (state.barrage > 0 && state.barrageTimer <= 0) {
      state.barrage -= 1;
      state.barrageTimer += BARRAGE_GAP;
      events.push({ type: 'swing', skill: 'punch' });
      const spec = ATTACKS.barrage;
      const target = upstairs(pose)
        ? undefined
        : state.foes
            .filter((foe) => foe.hp > 0 && distance(foe, pose) <= MELEE.punch.range + FOES[foe.kind].radius && angleOff(pose, foe) <= MELEE.kick.arc)
            .sort((a, b) => distance(a, pose) - distance(b, pose))[0];
      if (!target) continue;
      const last = state.barrage === 0;
      const amount = spec.damage * damageScale(progress, 'fist') * skillScale(progress, 'barrage') * (state.flow > 0 ? FLOW_DAMAGE : 1);
      damageFoe(state, target, amount * (last ? 2 : 1), last, spec, events);
      shove(target, pose, last ? 9 : 0.5, last ? 0.6 : 0.15);
      state.essence = Math.min(MAX_ESSENCE, state.essence + 2);
    }
  }
  // The spirit familiar picks off whatever comes close, on its own.
  const hero = getHero(progress.hero);
  if (hero.familiar) {
    state.familiarIn = Math.max(0, state.familiarIn - dt);
    const target = state.foes
      .filter((foe) => foe.hp > 0 && foe.state !== 'rise' && distance(foe, pose) <= FAMILIAR_RANGE)
      .sort((a, b) => distance(a, pose) - distance(b, pose))[0];
    if (target && state.familiarIn === 0) {
      state.familiarIn = FAMILIAR_EVERY * (state.domainHero === 'iris' && state.domain > 0 ? NIGHT_HASTE : 1);
      events.push({ type: 'bolt', x: target.x, z: target.z });
      damageFoe(state, target, FAMILIAR_DAMAGE * damageScale(progress, 'power'), false, { tree: 'power', damage: FAMILIAR_DAMAGE, cooldown: 0, cost: 0, mastery: 1 }, events);
    }
  }

  stepProjectiles(state, progress, pose, dt, events);
  // a vortex drags blights to its eye and grinds whatever is caught there
  for (const v of state.vortices) {
    v.life -= dt;
    v.tick -= dt;
    const bite = v.tick <= 0;
    if (bite) v.tick = 0.5;
    for (const foe of state.foes) {
      const gap = distance(foe, v);
      if (foe.hp <= 0 || foe.state === 'rise' || gap > VORTEX_RADIUS) continue;
      const pull = (isElite(foe.kind) ? 2 : 7) * dt;
      if (gap > 0.6) {
        foe.x += ((v.x - foe.x) / gap) * Math.min(pull, gap);
        foe.z += ((v.z - foe.z) / gap) * Math.min(pull, gap);
      }
      if (bite && gap <= 3.5) damageFoe(state, foe, VORTEX_DAMAGE * damageScale(progress, 'power') * spiritGrowth(progress.level) * 0.5, false, { tree: 'power', damage: 0, cooldown: 0, cost: 0, mastery: 0 }, events);
    }
  }
  state.vortices = state.vortices.filter((v) => v.life > 0);
  // pools of fire left by orange orbs
  for (const pool of state.pools) {
    pool.life -= dt;
    pool.tick -= dt;
    if (pool.tick > 0) continue;
    pool.tick = 0.5;
    for (const foe of state.foes) if (foe.hp > 0 && distance(foe, pool) <= 4 + FOES[foe.kind].radius) damageFoe(state, foe, pool.damage, false, ORB_SPEC, events);
  }
  state.pools = state.pools.filter((pool) => pool.life > 0);
  // The open domain applies its owner's rule to every blight inside it.
  if (state.domain > 0) {
    state.domain = Math.max(0, state.domain - dt);
    state.domainTick -= dt;
    const inside = state.foes.filter((foe) => foe.hp > 0 && foe.state !== 'rise' && inDomain(state, foe));
    const owner = state.domainHero;
    if (owner === 'kael') {
      // Çöken Ufuk: dragged to the core and pinned there
      for (const foe of inside) {
        const gap = distance(foe, state.domainAt);
        const hold = 3 + FOES[foe.kind].radius;
        if (gap > hold) moveFoe(foe, ((state.domainAt.x - foe.x) / gap) * 14 * dt, ((state.domainAt.z - foe.z) / gap) * 14 * dt);
        if (foe.state !== 'slam') {
          foe.state = 'stun';
          foe.timer = Math.max(foe.timer, 0.3);
        }
      }
    }
    if (owner === 'mira' && state.hp > 0 && inDomain(state, pose)) state.hp = Math.min(maxHpAt(progress.level), state.hp + LAKE_HEAL * dt);
    if (state.domainTick <= 0) {
      state.domainTick = GARDEN_EVERY;
      const blade = { tree: 'blade', damage: GARDEN_DAMAGE, cooldown: 0, cost: 0, mastery: 1 } as const;
      const spark = { tree: 'power', damage: FAMILIAR_DAMAGE, cooldown: 0, cost: 0, mastery: 1 } as const;
      // Bin Kesik Bahçesi cuts everything; Sönmez Gece sends a spark at everything
      if (owner === 'ren') {
        // Kızıl Arena burns everyone in it; the hunter far less than the blights
        const fire = { tree: 'fist', damage: ARENA_BURN, cooldown: 0, cost: 0, mastery: 0 } as const;
        for (const foe of inside) damageFoe(state, foe, (ARENA_BURN * damageScale(progress, 'fist')) / (DOMAIN_DAMAGE * ARENA_FIST), false, fire, events);
        if (inDomain(state, pose) && state.hp > ARENA_SELF_BURN) state.hp -= ARENA_SELF_BURN;
      }
      if (owner === 'victor') for (const foe of inside) damageFoe(state, foe, GARDEN_DAMAGE * damageScale(progress, 'blade'), true, blade, events);
      if (owner === 'iris') {
        for (const foe of inside) {
          events.push({ type: 'bolt', x: foe.x, z: foe.z });
          damageFoe(state, foe, FAMILIAR_DAMAGE * 0.5 * damageScale(progress, 'power'), true, spark, events);
        }
      }
    }
    if (state.domain === 0) state.domainHero = null;
  }

  stepAllies(state, progress, pose, dt, events);
  stepFoes(state, pose, dt, events);

  state.foes = state.foes.filter((foe) => foe.hp > 0);
  state.projectiles = state.projectiles.filter((shot) => shot.life > 0);

  // walk over drops to take them
  state.drops = state.drops.filter((drop) => {
    if (distance(drop, pose) > PICKUP_REACH) return true;
    events.push({ type: 'pickup', kind: drop.kind });
    return false;
  });

  const maxHp = maxHpAt(progress.level);
  state.essence = Math.min(MAX_ESSENCE, state.essence + ESSENCE_REGEN * hero.essenceRegen * (state.flow > 0 ? 3 : 1) * (state.form > 0 ? 8 : 1) * (state.veil ? 0 : 1) * dt);
  if (state.hp > 0) state.hp = Math.min(maxHp, state.hp + (state.foes.length === 0 ? HP_REGEN : hero.combatRegen) * dt);
  if (state.hp <= 0) events.push({ type: 'down' });

  if (before !== state.foes.length + state.drops.length + state.projectiles.length + state.allies.length + state.nextId + state.vortices.length) state.rev += 1;
  return events;
}
