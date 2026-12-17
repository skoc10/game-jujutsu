/** Every kind of blight a trap can release. */
import type { SpiritKind } from './spirits';

export type FoeKind = 'imp' | 'brute' | 'ember' | 'frost' | 'shade' | 'wild' | 'stalker' | 'spitter' | 'bulwark' | 'maw' | 'lank' | 'golem';

export interface TrapDef {
  id: string;
  name: string;
  x: number;
  z: number;
  /** How close the player must stand to open it. */
  radius: number;
  /** How many of each blight crawl out. */
  pack: Partial<Record<FoeKind, number>>;
  /**
   * A relic guardian's nest: opening it raises an earthen arena that cannot be left
   * until the guardian or the hunter falls. It never refills.
   */
  guardian?: boolean;
  /** A wild spirit's shrine: beat the spirit inside and it is tamed. It never refills. */
  spirit?: SpiritKind;
}

/**
 * Sealed nests: small wooden houses on a post, like the ones people hang for birds.
 * Nothing comes out until the hunter opens the flaps (E). Ordinary nests refill some time after they are cleared.
 */
export const traps: TrapDef[] = [
  { id: 'trap-cottage', name: 'Çökmüş Kulübe', x: -12, z: 30.6, radius: 3, pack: { imp: 2 } },
  { id: 'trap-storehouse', name: 'Eski Ambar', x: 14, z: 36, radius: 3, pack: { imp: 3 } },
  { id: 'trap-smithy', name: 'Yıkık Demirhane', x: -10, z: 10, radius: 3, pack: { imp: 2, brute: 1 } },
  { id: 'trap-hall', name: 'Toplantı Evi', x: 16, z: 10.6, radius: 3, pack: { imp: 3 } },
  { id: 'trap-shrine', name: 'Kırık Tapınak', x: 2, z: -10, radius: 3, pack: { imp: 2, brute: 1 } },
  { id: 'trap-graves', name: 'Huzursuz Mezarlar', x: 48, z: -8, radius: 3.5, pack: { imp: 3, brute: 1 } },
  { id: 'trap-thicket', name: 'Fısıldayan Çalılık', x: -38, z: -2, radius: 3.5, pack: { imp: 4 } },
  { id: 'trap-hollow', name: 'Derin Çukur', x: -12, z: -44, radius: 3.5, pack: { imp: 1, brute: 2 } },
  // Kül Köyü, the burnt village in the south-west: elemental blights
  { id: 'trap-kiln', name: 'Kül Fırını', x: -108, z: -84, radius: 3, pack: { ember: 2, imp: 2 } },
  { id: 'trap-well', name: 'Donmuş Kuyu Evi', x: -90, z: -78, radius: 3, pack: { frost: 2, imp: 1 } },
  { id: 'trap-barn', name: 'Kavruk Ahır', x: -92, z: -98, radius: 3, pack: { ember: 1, frost: 1, brute: 1 } },
  { id: 'trap-watch', name: 'Yalnız Gözcü Evi', x: 60, z: 112, radius: 3, pack: { ember: 2, frost: 2 } },
  // relic guardians, one beside each lone ruin and one in Kül Köyü
  { id: 'guard-east', name: 'Doğu Koruyucusu', x: 110, z: -46, radius: 3, pack: { shade: 1 }, guardian: true },
  { id: 'guard-west', name: 'Batı Koruyucusu', x: -110, z: 64, radius: 3, pack: { shade: 1 }, guardian: true },
  { id: 'guard-north', name: 'Kuzey Koruyucusu', x: 20, z: -96, radius: 3, pack: { shade: 1 }, guardian: true },
  { id: 'guard-ash', name: 'Kül Koruyucusu', x: -100, z: -112, radius: 3, pack: { shade: 1 }, guardian: true },
  // wild spirits, waiting to be beaten and tamed
  { id: 'shrine-hawk', name: 'Şahin Mabedi', x: 64, z: -84, radius: 3, pack: { wild: 1 }, spirit: 'hawk' },
  { id: 'shrine-koi', name: 'Sazan Mabedi', x: -76, z: -44, radius: 3, pack: { wild: 1 }, spirit: 'koi' },
  { id: 'shrine-frog', name: 'Kurbağa Mabedi', x: -124, z: -4, radius: 3, pack: { wild: 1 }, spirit: 'frog' },
  { id: 'shrine-elephant', name: 'Fil Mabedi', x: 40, z: 128, radius: 3, pack: { wild: 1 }, spirit: 'elephant' },
  { id: 'shrine-roc', name: 'Kanat Mabedi', x: 124, z: 20, radius: 3, pack: { wild: 1 }, spirit: 'roc' },
];

export const guardianCount = traps.filter((t) => t.guardian).length;
