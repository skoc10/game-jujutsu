/** Spell orbs the Kör Usta shapes in his palm and throws. */
export type OrbKind = 'red' | 'blue' | 'yellow' | 'purple' | 'green' | 'white' | 'orange' | 'black';

export interface OrbDef {
  id: OrbKind;
  name: string;
  text: string;
  color: string;
  /** Metres per second. */
  speed: number;
  damage: number;
  /** Essence spent to shape it. */
  cost: number;
}

export const orbs: OrbDef[] = [
  { id: 'red', name: 'Kızıl Top', text: 'Çok hızlı uçar ve geniş alanda patlar.', color: '#ff3b3b', speed: 34, damage: 90, cost: 20 },
  { id: 'blue', name: 'Mavi Top', text: 'Çarptığı yerde çevredeki bütün lanetleri kendine çeker.', color: '#3b8bff', speed: 20, damage: 40, cost: 20 },
  { id: 'yellow', name: 'Sarı Top', text: 'Lanetten lanete seker; beş kez.', color: '#ffe23b', speed: 26, damage: 55, cost: 20 },
  { id: 'purple', name: 'Mor Top', text: 'Çok yavaş ilerler ama dokunduğu her şeyi ezer.', color: '#a44bff', speed: 4.5, damage: 420, cost: 45 },
  { id: 'green', name: 'Yeşil Top', text: 'Vurduğu lanetten can çalıp sana getirir.', color: '#3bff7a', speed: 22, damage: 50, cost: 20 },
  { id: 'white', name: 'Beyaz Top', text: 'Patladığı yerdeki lanetleri dondurur.', color: '#f2f6ff', speed: 22, damage: 30, cost: 25 },
  { id: 'orange', name: 'Turuncu Top', text: 'Yere düşer ve bir süre yanan bir göl bırakır.', color: '#ff9a2e', speed: 18, damage: 18, cost: 25 },
  { id: 'black', name: 'Kara Top', text: 'Lanetin içinden geçer; her geçtiğini uzun süre sersemletir.', color: '#2a2233', speed: 16, damage: 70, cost: 30 },
];

export const getOrb = (id: OrbKind): OrbDef => orbs.find((o) => o.id === id)!;
