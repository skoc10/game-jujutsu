import type { HeroId } from './heroes';

/** Hunters met in Sisli Köy. Whoever the player did not pick can be found here. */
export interface NpcSpot {
  x: number;
  z: number;
  /** Which way they face. */
  facing: number;
}

export const npcSpots: NpcSpot[] = [
  { x: 96, z: 84, facing: Math.PI * 0.75 },
  { x: 104, z: 76, facing: -Math.PI * 0.5 },
];

/** Only these three have full 3D bodies, so they are the ones who can stand in the village. */
export const NPC_POOL: HeroId[] = ['ren', 'victor', 'mira'];

export const npcLines: Record<string, string[]> = {
  ren: ['Kül Köyü yanıyor, ama o ateş sıradan ateş değil. Közden yapılmış lanetler uzaktan vurur; dibine gir.', 'Tek başına koruyuculara gitme. İstersen yumruğum seninle.'],
  victor: ['Yalnız harabelerin yanındaki taş yuvalara dikkat et. Açarsan toprak çevreni sarar; koruyucu ölmeden çıkamazsın.', 'Dört yadigârı toplayan, hükümdarın gücünü bir süreliğine ödünç alır. Kılıcım yolunu açar.'],
  mira: ['Buzdan lanetlere dokunursan ağırlaşırsın; vurup geri çekil.', 'Taçsız Taht kuzeydoğuda. Oraya yaralı gitme. Gel, yanında olayım.'],
};

export const NPC_REACH = 3;
