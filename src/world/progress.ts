import { EDGE_BONUS, getSword, type SwordId } from '../data/swords';
import { getHero, type HeroId } from '../data/heroes';
import type { SpiritKind } from '../data/spirits';

/** Character growth in the open world: level, the three masteries, and what blights drop. */

export type MasteryTree = 'fist' | 'blade' | 'power';

export type SkillId =
  | 'punch'
  | 'kick'
  | 'slash'
  | 'flurry'
  | 'breakpoint'
  | 'shock'
  | 'barrage'
  | 'bladeThrow'
  | 'whirl'
  | 'undertow'
  | 'burst'
  | 'collapse'
  | 'flow'
  | 'domain'
  | 'signature'
  | 'lunge'
  | 'storm'
  | 'veil';

/** Where an active skill sits on the skill bar. Passive skills have no slot. */
export type SkillSlot = 'attack' | 'heavy' | 'skill1' | 'skill2' | 'skill3' | 'skill4' | 'skill5' | 'flow' | 'domain' | 'signature' | 'veil';

export interface SkillInfo {
  id: SkillId;
  name: string;
  tree: MasteryTree;
  /** Mastery rank needed before it can be learned. 0 = known from the start. */
  rank: number;
  /** Scrolls spent to learn it. */
  cost: number;
  slot?: SkillSlot;
  text: string;
}

export const skills: SkillInfo[] = [
  { id: 'punch', name: 'Yumruk', tree: 'fist', rank: 0, cost: 0, slot: 'attack', text: 'Hızlı bir vuruş. Öz enerjisi biriktirir.' },
  { id: 'kick', name: 'Tekme', tree: 'fist', rank: 0, cost: 0, slot: 'heavy', text: 'Laneti geriye fırlatır ve sersemletir.' },
  { id: 'shock', name: 'Şok Yumruğu', tree: 'fist', rank: 1, cost: 1, slot: 'skill1', text: 'Çat diye patlayan tek bir yumruk: ağır hasar, şok dalgası ve uzun sersemletme.' },
  { id: 'barrage', name: 'Yumruk Yağmuru', tree: 'fist', rank: 2, cost: 2, slot: 'skill2', text: 'Ardı ardına altı yumruk; bekleme süresi yok.' },
  { id: 'flurry', name: 'Seri Stil', tree: 'fist', rank: 2, cost: 2, text: 'Pasif. Yumruklar çok daha hızlı çıkar.' },
  { id: 'breakpoint', name: 'Kırılma Vuruşu', tree: 'fist', rank: 3, cost: 3, text: 'Pasif. Zincirdeki her dördüncü yumruk 2,5 kat hasar verir.' },
  { id: 'slash', name: 'Kesik', tree: 'blade', rank: 0, cost: 0, slot: 'attack', text: 'Önündeki her şeyi biçen geniş bir kesik.' },
  { id: 'bladeThrow', name: 'Kılıç Fırlatma', tree: 'blade', rank: 2, cost: 2, slot: 'heavy', text: 'Kılıcı ileri fırlat. Yolundaki her laneti delip geçer.' },
  { id: 'lunge', name: 'Hamle', tree: 'blade', rank: 1, cost: 2, slot: 'skill1', text: 'Kılıç eldeyken. İleri doğru uzun bir saplama; yolundaki her laneti deler.' },
  { id: 'storm', name: 'Çelik Fırtına', tree: 'blade', rank: 2, cost: 3, slot: 'skill2', text: 'Kılıç eldeyken. Çevrende dönen kesikler; yakındaki her laneti biçer ve savurur.' },
  { id: 'whirl', name: 'Girdap Kesiği', tree: 'blade', rank: 3, cost: 3, text: 'Pasif. Kesik artık çevrenin tamamını biçer.' },
  { id: 'signature', name: 'İmza Tekniği', tree: 'power', rank: 0, cost: 0, slot: 'signature', text: 'Yalnızca bu avcının bildiği teknik.' },
  { id: 'undertow', name: 'Çekim', tree: 'power', rank: 1, cost: 2, slot: 'skill3', text: 'Uzaktaki lanetleri ayağının dibine çeker ve orada tutar.' },
  { id: 'burst', name: 'Patlama Tohumu', tree: 'power', rank: 2, cost: 3, slot: 'skill4', text: 'Ağır ilerleyen, geniş alanda patlayan bir küre.' },
  { id: 'collapse', name: 'Çöküş', tree: 'power', rank: 3, cost: 4, slot: 'skill5', text: 'Çekimi ve patlamayı tek bir çizgide birleştirir; geçtiği yeri siler.' },
  { id: 'domain', name: 'Alan Açılımı', tree: 'power', rank: 2, cost: 4, slot: 'domain', text: 'Avcının kendine özgü alanını açar. Tüm öz enerjini harcar; içeride her vuruşun kesin isabet ve daha güçlüdür.' },
  { id: 'veil', name: 'Dokunulmaz Perde', tree: 'power', rank: 2, cost: 5, slot: 'veil', text: 'Aç/kapat. Açıkken hiçbir şey sana dokunamaz; ama öz enerjin yavaş yavaş tükenir. Enerji bitince kapanır.' },
  { id: 'flow', name: 'Akış', tree: 'power', rank: 2, cost: 3, slot: 'flow', text: 'Çevrene şok dalgası salar; bir süre daha sert ve daha hızlı vurursun.' },
];

export const TREE_NAMES: Record<MasteryTree, string> = { fist: 'Yumruk', blade: 'Kılıç', power: 'Teknik' };

export const getSkillInfo = (id: SkillId): SkillInfo => skills.find((s) => s.id === id)!;

export interface Progress {
  /** The hunter chosen on the select screen. */
  hero: HeroId;
  level: number;
  xp: number;
  /** Total hits landed per tree. */
  mastery: Record<MasteryTree, number>;
  scrolls: number;
  tonics: number;
  /** Relics taken from chests. Each one makes every blow hit harder. */
  relics: number;
  /** Spirits the hunter has beaten and tamed. */
  tamed: SpiritKind[];
  /** A chest has been opened: the hunter can take the Lanet Formu. */
  cursed: boolean;
  /** How many of each kind of blight the hunter has put down. */
  kills: Record<string, number>;
  /** Blades owned, the one in hand, how far it has been honed, and ruh özü gathered. */
  swords: SwordId[];
  sword: SwordId;
  edge: number;
  soul: number;
  learned: SkillId[];
  /** How many times each skill has been used; skills grow with use. */
  uses: Partial<Record<SkillId, number>>;
}

export function createProgress(hero: HeroId = 'ren'): Progress {
  const def = getHero(hero);
  return {
    hero,
    level: 1,
    xp: 0,
    mastery: { fist: 0, blade: 0, power: 0 },
    scrolls: 0,
    tonics: def.tonics,
    relics: 0,
    tamed: ['stag'],
    cursed: false,
    kills: {},
    swords: ['steel'],
    sword: 'steel',
    edge: 0,
    soul: 0,
    learned: [...skills.filter((s) => s.rank === 0).map((s) => s.id), ...def.start],
    uses: {},
  };
}

/** Mastery points needed to reach rank 2, 3, 4, 5. */
export const RANK_THRESHOLDS = [0, 15, 45, 100, 200];
export const MAX_RANK = RANK_THRESHOLDS.length;

export function rankOf(points: number): number {
  let rank = 1;
  for (let i = 1; i < RANK_THRESHOLDS.length; i++) if (points >= RANK_THRESHOLDS[i]!) rank = i + 1;
  return rank;
}

/** Points still needed for the next rank, or null at the top rank. */
export function nextRankAt(points: number): number | null {
  return RANK_THRESHOLDS[rankOf(points)] ?? null;
}

export function xpToNext(level: number): number {
  return 40 + 30 * (level - 1);
}

export function maxHpAt(level: number): number {
  return 100 + 15 * (level - 1);
}

export const MAX_ESSENCE = 100;
export const USES_PER_SKILL_LEVEL = 10;
export const MAX_SKILL_LEVEL = 5;
export const RELIC_BONUS = 0.08;

/** A skill's own level, 1..5: it rises every ten uses. */
export function skillLevel(p: Progress, id: SkillId): number {
  return Math.min(MAX_SKILL_LEVEL, 1 + Math.floor((p.uses[id] ?? 0) / USES_PER_SKILL_LEVEL));
}

export function recordUse(p: Progress, id: SkillId): Progress {
  return { ...p, uses: { ...p.uses, [id]: (p.uses[id] ?? 0) + 1 } };
}

export function hasSkill(p: Progress, id: SkillId): boolean {
  return p.learned.includes(id);
}

/** Why a skill cannot be learned right now, or null if it can. */
export function learnBlockReason(p: Progress, id: SkillId): string | null {
  const info = getSkillInfo(id);
  if (hasSkill(p, id)) return 'Zaten öğrenildi';
  const rank = rankOf(p.mastery[info.tree]);
  if (rank < info.rank) return `${TREE_NAMES[info.tree]} ustalığı ${info.rank}. rütbe gerekli`;
  if (p.scrolls < info.cost) return `${info.cost} parşömen gerekli`;
  return null;
}

export function learn(p: Progress, id: SkillId): Progress {
  if (learnBlockReason(p, id)) return p;
  return { ...p, scrolls: p.scrolls - getSkillInfo(id).cost, learned: [...p.learned, id] };
}

/** Adds experience, rolling over into as many levels as it covers. */
export function gainXp(p: Progress, amount: number): Progress {
  let { level, xp } = p;
  xp += amount;
  while (xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level += 1;
  }
  return { ...p, level, xp };
}

export function gainMastery(p: Progress, tree: MasteryTree, amount: number): Progress {
  return { ...p, mastery: { ...p.mastery, [tree]: p.mastery[tree] + amount } };
}

/** Relics as they count for this hunter: Ren draws twice as much out of each one. */
export function relicCount(p: Progress): number {
  return p.relics * (p.hero === 'ren' ? 2 : 1);
}

/** Damage multiplier from level, relics, the hunter's own talent, and the rank of the tree a skill belongs to. */
export function damageScale(p: Progress, tree: MasteryTree): number {
  const blade = tree === 'blade' ? (1 + getSword(p.sword).bonus) * (1 + EDGE_BONUS * p.edge) : 1;
  return (1 + 0.1 * (p.level - 1)) * (1 + 0.08 * (rankOf(p.mastery[tree]) - 1)) * (1 + RELIC_BONUS * relicCount(p)) * (1 + (getHero(p.hero).bonus[tree] ?? 0)) * blade * (1 + 0.01 * p.soul);
}

/** Extra multiplier from how practised one particular skill is. */
export function skillScale(p: Progress, id: SkillId): number {
  return 1 + 0.12 * (skillLevel(p, id) - 1);
}
