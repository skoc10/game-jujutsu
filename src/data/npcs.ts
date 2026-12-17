import type { FoeKind } from './traps';
import type { HeroId } from './heroes';

/** People of Cücesi Okulu. They stand in the yard on top of the mountain. */
export interface NpcSpot {
  x: number;
  z: number;
  /** Which way they face. */
  facing: number;
}

/** Where the fellow hunters stand. Whoever the player picked is not among them. */
export const npcSpots: NpcSpot[] = [
  { x: -52, z: 104, facing: Math.PI * 0.75 },
  { x: -36, z: 104, facing: -Math.PI * 0.75 },
  { x: -58, z: 112, facing: Math.PI / 2 },
  { x: -30, z: 112, facing: -Math.PI / 2 },
  { x: -44, z: 100, facing: Math.PI },
];

/** Everyone the player did not pick stands in the yard. */
export const NPC_POOL: HeroId[] = ['ren', 'victor', 'mira', 'kael', 'iris', 'ashe'];

/** The teacher: hard, short with words, and hiding what the school was built on. */
export const TEACHER = { id: 'teacher', name: 'Hoca Garrick Thorne', x: -44, z: 112, facing: Math.PI };

export const NPC_REACH = 3;

export interface Job {
  id: string;
  /** 'teacher' or a hunter's id. */
  giver: string;
  /** Which blights count; empty means any. */
  kinds: FoeKind[];
  count: number;
  reward: { relics?: number; scrolls?: number; tonics?: number };
  /** What the giver says when offering it, and when paying out. */
  ask: string;
  thanks: string;
}

/** Tasks taken from people at the school. Each giver's tasks come one after another; the reward is collected from them in person. */
export const jobs: Job[] = [
  { id: 'thorne-1', giver: 'teacher', kinds: [], count: 10, reward: { scrolls: 6 }, ask: 'Konuşma. On lanet öldür, sonra gel. Parşömenlerin hazır olur.', thanks: 'On. Sayabiliyorsun demek. Al.' },
  { id: 'thorne-2', giver: 'teacher', kinds: ['maw', 'lank'], count: 4, reward: { scrolls: 10 }, ask: 'Ağızlar ve Sırıklar yuvalardan çıkmaya başladı. Dördünü indir. Korkuyorsan okulda kal.', thanks: 'Fena değil. Bunlar eskiden yoktu; mühür zayıflıyor. Daha fazlasını sorma.' },
  { id: 'thorne-3', giver: 'teacher', kinds: ['golem', 'bulwark', 'shade'], count: 5, reward: { relics: 1, scrolls: 6 }, ask: 'Beş ağır lanet: Çark, Duvar ya da bir Koruyucu. Bunu yaparsan sana kasadaki yadigârı veririm. Ve belki gerçeği.', thanks: 'Al. Bu yadigâr ilk hocamızındı. Adı Malgrim\'di. Kapıyı tutmak için lanet oldu; biz de ona hükümdar dedik.' },
  { id: 'ren-1', giver: 'ren', kinds: ['imp', 'stalker', 'spitter'], count: 15, reward: { relics: 1 }, ask: 'On beş küçük lanet. Yumrukla, tekmeyle, nasıl istersen. Bitirince gel, sakladığım hükümdar yadigârı senin.', thanks: 'On beş! Söz sözdür: yadigâr senin. Bir dahaki sefere yarışırız.' },
  { id: 'victor-1', giver: 'victor', kinds: ['lank', 'brute', 'bulwark'], count: 6, reward: { scrolls: 12 }, ask: 'Altı iri lanet biç: Sırık, Dev ya da Duvar. Karşılığında dedemin kadim parşömenlerini veririm.', thanks: 'Temiz iş. Parşömenler senin; iyi kullan.' },
  { id: 'kael-1', giver: 'kael', kinds: ['golem', 'spitter', 'ember'], count: 5, reward: { scrolls: 8 }, ask: 'Uzaktan vuran beş laneti sustur: Çark, Tüküren ya da Köz. Ben sayarım.', thanks: 'Beş. Temiz. Parşömenler senin.' },
  { id: 'iris-1', giver: 'iris', kinds: ['wild'], count: 2, reward: { scrolls: 6, tonics: 2 }, ask: 'İki vahşi ruhu evcilleştir. Öldürme; yen ve bağla. Farkı öğrenmen gerek.', thanks: 'Onları dinledin demek. Bunları al.' },
  { id: 'ashe-1', giver: 'ashe', kinds: ['shade'], count: 2, reward: { relics: 1 }, ask: 'İki Yadigâr Koruyucusu. Gözünle değil, kulağınla dövüş. Dönersen bir yadigâr senin.', thanks: 'Ayak seslerin değişmiş. Al, hak ettin.' },
  { id: 'mira-1', giver: 'mira', kinds: ['ember', 'frost'], count: 4, reward: { tonics: 4, scrolls: 3 }, ask: 'Köz ve buz lanetleri yaralılarımı yakıyor. Dördünü durdur; sana iksirlerimden vereyim.', thanks: 'Teşekkür ederim. Bunları al, ve kendine dikkat et.' },
];

/** What they say once they have nothing left to ask. */
export const idleLines: Record<string, string> = {
  teacher: 'Hâlâ burada mısın? Vadi kendini temizlemiyor.',
  ren: 'İstersen yumruğum seninle.',
  victor: 'Kılıcım yolunu açar.',
  mira: 'Gel, yanında olayım.',
  kael: 'Arkanı ben kollarım.',
  iris: 'Ruhlarım seninle yürür.',
  ashe: 'Yolu sen göster; gerisini duyarım.',
};
