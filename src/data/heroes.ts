import type { MasteryTree, SkillId } from '../world/progress';

export type HeroId = 'ren' | 'victor' | 'mira' | 'kael' | 'iris' | 'ashe';

export interface HeroDef {
  id: HeroId;
  name: string;
  role: string;
  text: string;
  /** What makes this hunter play differently, in one line each. */
  perks: string[];
  accent: string;
  /** Sleeve colour of the first-person arms. */
  sleeve: string;
  /** Skills known from the start, on top of the basic three. */
  start: SkillId[];
  startStance: 'fist' | 'blade';
  tonics: number;
  /** Extra damage per mastery tree, e.g. 0.25 = +25%. */
  bonus: Partial<Record<MasteryTree, number>>;
  /** Punch cooldown multiplier. */
  punchHaste: number;
  /** Essence regeneration multiplier. */
  essenceRegen: number;
  /** Health regained per second even while blights are near. */
  combatRegen: number;
  /** A spirit that fights alongside the hunter. */
  familiar: boolean;
  /** The technique only this hunter has. */
  signature: { name: string; text: string };
  /** The hunter's own domain: a sealed space where their rules apply. */
  domain: { name: string; text: string; color: string; glow: string };
}

/** Five original hunters. Each starts the same hunt with a different kit. */
export const heroes: HeroDef[] = [
  {
    id: 'ren',
    name: 'Ren Akiyama',
    role: 'Dövüşçü',
    text: 'Yakın dövüşte en hızlısı. Lanetin dibine girer ve yumruk yağdırır.',
    perks: ['Yumruk ve tekmeleri %45 daha güçlü, %20 daha hızlı', 'Her yadigâr onda iki sayılır'],
    accent: '#ff5d73',
    sleeve: '#2b3470',
    start: ['shock'],
    startStance: 'fist',
    tonics: 1,
    bonus: { fist: 0.45 },
    punchHaste: 0.8,
    essenceRegen: 1,
    combatRegen: 0,
    familiar: false,
    signature: { name: 'Deprem Vuruşu', text: 'Yere inen yumruk çevredeki her laneti savurur ve sersemletir.' },
    domain: { name: 'Kızıl Arena', text: 'Zincirlerle çevrili bir dövüş çukuru. İçeride yumrukların çok daha sert vurur; ama içeride sen de lanetler de sürekli yanarsınız.', color: '#3a0a12', glow: '#ff3b4f' },
  },
  {
    id: 'victor',
    name: 'Victor Hale',
    role: 'Kılıç Ustası',
    text: 'Ölçülü ve keskin. Kılıcıyla bir kalabalığı tek hamlede biçer.',
    perks: ['Kılıç hasarı +%60', 'Kılıç Fırlatma ve Hamle ile, kılıç elde başlar'],
    accent: '#e8c15a',
    sleeve: '#565c74',
    start: ['bladeThrow', 'lunge'],
    startStance: 'blade',
    tonics: 1,
    bonus: { blade: 0.6 },
    punchHaste: 1,
    essenceRegen: 1,
    combatRegen: 0,
    familiar: false,
    signature: { name: 'Hilal Dalgası', text: 'Kılıçtan kopan geniş bir dalga, önündeki bütün lanetleri delip geçer.' },
    domain: { name: 'Bin Kesik Bahçesi', text: 'Havada asılı kılıçlardan bir bahçe. İçerideki her laneti durmadan biçer.', color: '#2a2208', glow: '#ffd76a' },
  },
  {
    id: 'mira',
    name: 'Mira Solen',
    role: 'Şifacı',
    text: 'Ters akışla kendi yaralarını kapatır. Uzun dövüşlerde ayakta kalan odur.',
    perks: ['Yumruk ve tekmeleri %25 daha güçlü', 'Dövüş sırasında bile can yeniler; 4 iksirle başlar'],
    accent: '#4fd1c5',
    sleeve: '#3a3f86',
    start: [],
    startStance: 'fist',
    tonics: 4,
    bonus: { fist: 0.25 },
    punchHaste: 1,
    essenceRegen: 1,
    combatRegen: 3,
    familiar: false,
    signature: { name: 'Ters Akış', text: 'Öz enerjisini tersine çevirip yaralarını kapatır.' },
    domain: { name: 'Durgun Göl Mabedi', text: 'Ay ışığında dingin bir göl. Seni hızla iyileştirir, lanetlerin vuruşunu yarıya indirir.', color: '#06282a', glow: '#4fd1c5' },
  },
  {
    id: 'kael',
    name: 'Kael Draven',
    role: 'Denetçi',
    text: 'Alanı öz enerjisiyle yönetir. Lanetleri istediği yere çeker, sonra hepsini birden vurur.',
    perks: ['Güç tekniği hasarı +%25', 'Öz enerjisi 2 kat hızlı dolar', 'Çekim ile başlar'],
    accent: '#49e0ff',
    sleeve: '#1d2a3a',
    start: ['undertow'],
    startStance: 'fist',
    tonics: 1,
    bonus: { power: 0.45 },
    punchHaste: 1,
    essenceRegen: 2,
    combatRegen: 0,
    familiar: false,
    signature: { name: 'Sabitle', text: 'Çevredeki bütün lanetleri oldukları yerde dondurur.' },
    domain: { name: 'Çöken Ufuk', text: 'Karanlık bir çekirdeğin çevresinde dönen kırık aylar. İçeride hiçbir lanet hareket edemez.', color: '#03060f', glow: '#49e0ff' },
  },
  {
    id: 'iris',
    name: 'Soren Vale',
    role: 'Çağırıcı',
    text: 'Gölgesinden ruh hayvanları çağırır. Yeni ruhları önce mabedinde yenip evcilleştirmesi gerekir.',
    perks: ['Ruh Çarkı ile altı farklı ruh: geyik, şahin, kurbağa, fil, sazan ve binek', 'Ruh yoldaşı Sönmez yakındaki lanete saldırır'],
    accent: '#b48cff',
    sleeve: '#3b2a55',
    start: [],
    startStance: 'fist',
    tonics: 2,
    bonus: { power: 0.2 },
    punchHaste: 1,
    essenceRegen: 1,
    combatRegen: 0,
    familiar: true,
    signature: { name: 'Ruh Çağır', text: 'Çarkta seçili ruhu çağırır; yanında dövüşür. Seviyen arttıkça ruhların büyür, güçlenir ve sayıları artar.' },
    domain: { name: 'Sönmez Gece', text: 'Binlerce kıvılcımla dolu bir gece. Ruh yoldaşın içerideki her lanete aynı anda, çok daha sık ateş eder.', color: '#160a2a', glow: '#b48cff' },
  },
  {
    id: 'ashe',
    name: 'Ashe Corvin',
    role: 'Kör Usta',
    text: 'Gözleri görmez; öz enerjisinin akışını duyar. Avucunda renk renk büyü topları biçimlendirir.',
    perks: ['Top Çarkı ile sekiz farklı büyü topu; yumruk tuşuyla fırlatır', 'Dokunulmaz Perde ile başlar'],
    accent: '#8fe3ff',
    sleeve: '#20242e',
    start: ['veil'],
    startStance: 'fist',
    tonics: 2,
    bonus: { power: 0.35, fist: 0.15 },
    punchHaste: 0.9,
    essenceRegen: 1.8,
    combatRegen: 0,
    familiar: false,
    signature: { name: 'Top Biçimlendir', text: 'Çarkta seçili büyü topunu avucunda oluşturur. Top elinde bekler; yumruk tuşuyla fırlatırsın.' },
    domain: { name: 'Sessiz Boşluk', text: 'Işığın da sesin de olmadığı bir boşluk. İçerideki lanetler kör olur: hiçbir vuruşları sana isabet etmez.', color: '#05080c', glow: '#8fe3ff' },
  },
];

export const getHero = (id: HeroId): HeroDef => heroes.find((h) => h.id === id)!;
