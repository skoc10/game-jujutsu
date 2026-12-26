/** Blades the hunter can carry. All but the first are forged in the Ruh Diyarı. */
export type SwordId = 'steel' | 'arcane' | 'ghost' | 'cursed';

export interface Sword {
  id: SwordId;
  name: string;
  text: string;
  /** Colour of the blade and of its sparks. */
  color: string;
  /** Extra blade damage, as a fraction. */
  bonus: number;
  /** Scrolls it costs to forge. */
  cost: number;
}

export const swords: Sword[] = [
  { id: 'steel', name: 'Avcı Kılıcı', text: 'Okulun verdiği çelik. Güvenilir, sade.', color: '#cfd8ee', bonus: 0, cost: 0 },
  { id: 'arcane', name: 'Mor Büyü Kılıcı', text: 'Her kesik ileriye mor bir dalga yollar; arkadaki lanetleri de biçer.', color: '#b45cff', bonus: 0.3, cost: 12 },
  { id: 'ghost', name: 'Ruh Kılıcı', text: 'Kestiği laneti sersemletir; ruhlaşmış lanetlere iki kat işler.', color: '#7fe8ff', bonus: 0.2, cost: 16 },
  { id: 'cursed', name: 'Lanet Kılıcı', text: 'En sert vuran. Verdiği hasarın bir kısmını sana can olarak geri verir.', color: '#ff2d55', bonus: 0.55, cost: 24 },
];

export const getSword = (id: SwordId): Sword => swords.find((s) => s.id === id)!;

/** Honing: each step adds this much blade damage, up to MAX_EDGE steps. */
export const EDGE_BONUS = 0.1;
export const MAX_EDGE = 5;
export const edgeCost = (edge: number) => 4 + edge * 3;

/** Ruh özü: each one, taken from a spirit-touched blight, adds 1% to every blow. */
export const MAX_SOUL = 30;
