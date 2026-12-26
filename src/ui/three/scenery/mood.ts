import { Color, type IUniform, type Texture } from 'three';
import type { RealmId } from '../../../data/realms';

/** How a realm changes the look of the same land. */
interface Mood {
  snow: number;
  moss: number;
  /** Standing damp: dark, shining ground. */
  wet: number;
  /** Washes everything built or grown. */
  wash: string;
  leaf: string;
  /** 0 only shades the leaves, 1 turns them wholly to that colour. */
  turn: number;
  /** 0..1: how many of the wild flowers are out. */
  bloom: number;
  /** The colour of the grass and of the ground under it. */
  grass: string;
  /** Height of the grass, 0 = none. */
  tall: number;
  /** Light in the cracks of the ground. */
  vein: string;
  veins: number;
}

export const moods: Record<RealmId, Mood> = {
  valley: { snow: 0, moss: 1, wet: 0, wash: '#ffffff', leaf: '#ffffff', turn: 0, bloom: 1, grass: '#8f9674', tall: 1, vein: '#000000', veins: 0 },
  ice: { snow: 1, moss: 0, wet: 0.2, wash: '#dfeaf6', leaf: '#cfe0e8', turn: 0, bloom: 0, grass: '#b4c4cc', tall: 0.55, vein: '#5ec8ff', veins: 0.35 },
  marsh: { snow: 0, moss: 1.5, wet: 1, wash: '#c9d6c4', leaf: '#c3cf9e', turn: 0, bloom: 0.5, grass: '#6f8560', tall: 1.5, vein: '#2dffa8', veins: 0.12 },
  spirit: { snow: 0, moss: 0.5, wet: 0.1, wash: '#d8cbff', leaf: '#e08cf0', turn: 0.9, bloom: 1, grass: '#8a7bc4', tall: 1.1, vein: '#ffd98a', veins: 0.7 },
  illusion: { snow: 0, moss: 0.2, wet: 0.5, wash: '#cdf5f0', leaf: '#7fe8e0', turn: 0.85, bloom: 0.8, grass: '#6fb8b0', tall: 0.9, vein: '#5dfff0', veins: 0.8 },
  curse: { snow: 0, moss: 0, wet: 0.3, wash: '#c79a94', leaf: '#a83c34', turn: 0.75, bloom: 0, grass: '#6b3d38', tall: 0.7, vein: '#ff2a3a', veins: 1.3 },
};

const u = <T>(value: T): IUniform<T> => ({ value });

/** The dials every piece of scenery shares. */
export const land = {
  uColorMap: u<Texture | null>(null),
  uRelief: u<Texture | null>(null),
  uMask: u<Texture | null>(null),
  uTime: u(0),
  uSnow: u(0),
  uMoss: u(1),
  uWet: u(0),
  uWash: u(new Color('#ffffff')),
  uLeaf: u(new Color('#ffffff')),
  uTurn: u(0),
  uBloom: u(1),
  uGrass: u(new Color('#8f9674')),
  uTall: u(1),
  uVein: u(new Color('#000000')),
  uVeins: u(0),
  /** 0 at noon, 1 at midnight. */
  uNight: u(0),
};

export function setMood(id: RealmId): void {
  const m = moods[id];
  land.uSnow.value = m.snow;
  land.uMoss.value = m.moss;
  land.uWet.value = m.wet;
  land.uWash.value.set(m.wash);
  land.uLeaf.value.set(m.leaf);
  land.uTurn.value = m.turn;
  land.uBloom.value = m.bloom;
  land.uGrass.value.set(m.grass);
  land.uTall.value = m.tall;
  land.uVein.value.set(m.vein);
  land.uVeins.value = m.veins;
}
