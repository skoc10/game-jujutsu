import type { V3 } from './build';
import type { Pose } from './rig';

/**
 * Blows and gestures as key poses. Time runs 0 → 1 while a blow is being wound up, lands at 1,
 * and runs on to 2 for the follow-through, so every strike has weight before and after it.
 *
 * Angles: x negative raises a limb forward, z negative lifts the right arm out to the side,
 * y positive turns the right shoulder forward.
 */

interface Key {
  u: number;
  pose: Pose;
  /** How the body gets here from the last key: 'in' gathers speed (a strike), 'out' brakes, 'io' both. */
  ease?: 'in' | 'out' | 'io';
}

export interface Clip {
  keys: Key[];
  /** Fully in charge of the body between these two moments. */
  from: number;
  to: number;
}

const eased = (t: number, ease: Key['ease']): number => (ease === 'in' ? t * t * t : ease === 'out' ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t));

/** Every key names every bone the clip uses: gaps keep the value before them. */
function clip(from: number, to: number, keys: Key[]): Clip {
  const names = new Set(keys.flatMap((k) => Object.keys(k.pose)));
  let last: Pose = {};
  for (const n of names) last[n] = [0, 0, 0];
  const full = keys.map((k) => {
    last = { ...last, ...k.pose };
    return { ...k, pose: last };
  });
  return { keys: full, from, to };
}

/** The same blow with the other hand. */
export function mirror(c: Clip): Clip {
  const swap = (n: string) => (n.endsWith('L') ? `${n.slice(0, -1)}R` : n.endsWith('R') ? `${n.slice(0, -1)}L` : n);
  return {
    ...c,
    keys: c.keys.map((k) => ({
      ...k,
      pose: Object.fromEntries(
        Object.entries(k.pose).map(([n, v]) => [swap(n), (n === 'off' || n.startsWith('step') ? [-v[0], v[1], v[2]] : [v[0], -v[1], -v[2]]) as V3]),
      ),
    })),
  };
}

const out: Pose = {};

/** The clip's pose at `u` and how strongly it should override the walk underneath. */
export function sample(c: Clip, u: number): { pose: Pose; w: number } {
  const keys = c.keys;
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1]!.u) i++;
  const a = keys[i]!;
  const b = keys[Math.min(i + 1, keys.length - 1)]!;
  const t = eased(Math.max(0, Math.min(1, (u - a.u) / Math.max(0.001, b.u - a.u))), b.ease);
  for (const n in out) delete out[n];
  for (const n in a.pose) {
    const p = a.pose[n]!;
    const q = b.pose[n]!;
    out[n] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  }
  const s = (x: number) => x * x * (3 - 2 * x);
  const rise = s(Math.max(0, Math.min(1, u / c.from)));
  const fall = 1 - s(Math.max(0, Math.min(1, (u - c.to) / Math.max(0.01, 2 - c.to))));
  return { pose: out, w: Math.min(rise, fall) };
}

/** Fingers rolled tight, thumb across. */
const FIST_R: Pose = { fingAR: [0, 0, 1.5], fingBR: [0, 0, 1.75], thumbR: [0.5, 0, 0.9] };
const FIST_L: Pose = { fingAL: [0, 0, -1.5], fingBL: [0, 0, -1.75], thumbL: [0.5, 0, -0.9] };
const FISTS: Pose = { ...FIST_R, ...FIST_L };

/** A straight right: the hip turns first, the shoulder follows, the fist arrives last. */
const cross = clip(0.35, 1.35, [
  { u: 0.55, pose: { ...FISTS, hips: [0, -0.35, 0], spine: [0, -0.2, 0], chest: [0.05, -0.45, 0], head: [0, 0.85, 0], upperArmR: [0.55, 0, -0.4], foreArmR: [-2.1, 0, 0], handR: [0, 0, 0], upperArmL: [-1, 0, 0.3], foreArmL: [-1.75, 0, 0], off: [0, -0.06, -0.1], stepL: [0, 0, 0.05] } },
  { u: 1, ease: 'in', pose: { hips: [0.05, 0.4, 0], spine: [0.08, 0.28, 0], chest: [0.12, 0.55, 0], head: [-0.1, -1.05, 0], upperArmR: [-1.5, 0.12, -0.05], foreArmR: [-0.1, 0, 0], handR: [0.1, 0, 0], upperArmL: [-0.5, 0, 0.55], foreArmL: [-2.2, 0, 0], off: [0, -0.1, 0.26], stepL: [0, 0, 0.32] } },
  { u: 1.18, ease: 'out', pose: { chest: [0.18, 0.65, 0], foreArmR: [-0.25, 0, 0], off: [0, -0.12, 0.3] } },
  { u: 2, pose: { hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], upperArmR: [-0.6, 0, -0.2], foreArmR: [-1.4, 0, 0], off: [0, 0, 0], stepL: [0, 0, 0] } },
]);

/** A swinging hook, elbow high. */
const hook = clip(0.35, 1.4, [
  { u: 0.55, pose: { ...FISTS, hips: [0, -0.5, 0], spine: [0, -0.3, 0.05], chest: [0, -0.55, 0.05], head: [0, 1.15, 0], upperArmR: [0, -0.5, -1.15], foreArmR: [-1.5, 0, 0], upperArmL: [-1, 0, 0.3], foreArmL: [-1.9, 0, 0], off: [-0.04, -0.12, -0.06] } },
  { u: 1, ease: 'in', pose: { hips: [0, 0.5, 0], spine: [0.05, 0.4, -0.05], chest: [0.05, 0.65, -0.08], head: [0, -1.25, 0], upperArmR: [0, 0.75, -1.45], foreArmR: [-1.45, 0, 0], upperArmL: [-0.7, 0, 0.5], foreArmL: [-2.1, 0, 0], off: [0.05, -0.12, 0.16], stepL: [0, 0, 0.18] } },
  { u: 1.25, ease: 'out', pose: { hips: [0, 0.7, 0], chest: [0.08, 0.95, -0.1], head: [0, -1.5, 0], upperArmR: [0, 1.15, -1.35] } },
  { u: 2, pose: { hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], upperArmR: [-0.6, 0, -0.2], foreArmR: [-1.4, 0, 0], off: [0, 0, 0], stepL: [0, 0, 0] } },
]);

/** A roundhouse kick: the knee comes up, the hips roll over, the shin whips through. */
const kick = clip(0.3, 1.45, [
  { u: 0.55, pose: { ...FISTS, hips: [0, -0.3, 0], spine: [0.1, -0.1, 0], chest: [0, -0.35, 0], head: [0, 0.6, 0], upperArmR: [-0.4, 0, -0.5], foreArmR: [-1.6, 0, 0], upperArmL: [-1.2, 0, 0.3], foreArmL: [-1.6, 0, 0], off: [0.08, -0.05, 0], stepR: [-0.1, 0.35, -0.15] } },
  { u: 0.8, pose: { hips: [0, 0.35, 0.15], spine: [-0.1, 0.1, 0.1], stepR: [-0.12, 0.75, 0.2], off: [0.1, 0.02, 0.05] } },
  { u: 1, ease: 'in', pose: { hips: [-0.1, 0.95, 0.3], spine: [-0.25, -0.2, 0.25], chest: [-0.15, -0.35, 0.15], head: [0.1, -0.5, -0.4], upperArmR: [0.6, 0, -0.8], foreArmR: [-0.7, 0, 0], upperArmL: [-0.9, 0, 0.7], foreArmL: [-1.8, 0, 0], stepR: [0.1, 1.05, 0.95], off: [0.1, 0.03, 0.12] } },
  { u: 1.25, ease: 'out', pose: { hips: [0, 1.25, 0.2], stepR: [0.4, 0.8, 0.75] } },
  { u: 2, pose: { hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], stepR: [0, 0, 0], off: [0, 0, 0] } },
]);

/** Claws raked down across the body. */
const rake = clip(0.3, 1.4, [
  { u: 0.6, pose: { hips: [0, -0.3, 0], spine: [-0.2, -0.2, 0], chest: [-0.25, -0.5, -0.1], head: [0.1, 0.8, 0], jaw: [0.5, 0, 0], upperArmR: [-2.5, 0, -0.6], foreArmR: [-1.0, 0, 0], handR: [-0.5, 0, 0], upperArmL: [0.4, 0, 0.6], foreArmL: [-1.1, 0, 0], off: [0, 0.03, -0.12] } },
  { u: 1, ease: 'in', pose: { hips: [0.1, 0.4, 0], spine: [0.35, 0.25, 0], chest: [0.4, 0.55, 0.1], head: [-0.5, -0.8, 0], jaw: [0.15, 0, 0], upperArmR: [-1.0, 0.3, 0.25], foreArmR: [-0.35, 0, 0], handR: [0.5, 0, 0], upperArmL: [0.7, 0, 0.5], foreArmL: [-0.8, 0, 0], off: [0, -0.16, 0.3], stepL: [0, 0, 0.35] } },
  { u: 1.25, ease: 'out', pose: { chest: [0.55, 0.85, 0.15], upperArmR: [-0.15, 0.4, 0.5], foreArmR: [-0.6, 0, 0] } },
  { u: 2, pose: { hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], upperArmR: [0, 0, -0.2], foreArmR: [-0.4, 0, 0], handR: [0, 0, 0], off: [0, 0, 0], stepL: [0, 0, 0] } },
]);

/** Both fists raised high and brought down: the ground slam. The top of the swing is held, trembling. */
const slam = clip(0.18, 1.45, [
  { u: 0.2, pose: { ...FISTS, hips: [0.1, 0, 0], spine: [0.3, 0, 0], chest: [0.25, 0, 0], head: [-0.3, 0, 0], jaw: [0, 0, 0], upperArmR: [-0.4, 0, -0.3], foreArmR: [-1.2, 0, 0], upperArmL: [-0.4, 0, 0.3], foreArmL: [-1.2, 0, 0], off: [0, -0.22, 0] } },
  { u: 0.6, pose: { hips: [-0.1, 0, 0], spine: [-0.3, 0, 0], chest: [-0.4, 0, 0], head: [0.35, 0, 0], jaw: [0.6, 0, 0], upperArmR: [-2.95, 0, 0.12], foreArmR: [-0.7, 0, 0], upperArmL: [-2.95, 0, -0.12], foreArmL: [-0.7, 0, 0], off: [0, 0.06, -0.12] } },
  { u: 0.86, pose: { chest: [-0.5, 0, 0], foreArmR: [-1, 0, 0], foreArmL: [-1, 0, 0], off: [0, 0.09, -0.16] } },
  { u: 1, ease: 'in', pose: { hips: [0.35, 0, 0], spine: [0.55, 0, 0], chest: [0.55, 0, 0], head: [-0.7, 0, 0], jaw: [0.2, 0, 0], upperArmR: [-1.05, 0, 0.15], foreArmR: [-0.12, 0, 0], upperArmL: [-1.05, 0, -0.15], foreArmL: [-0.12, 0, 0], off: [0, -0.42, 0.2] } },
  { u: 1.35, ease: 'out', pose: { off: [0, -0.45, 0.2] } },
  { u: 2, pose: { hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], jaw: [0, 0, 0], upperArmR: [0, 0, -0.2], foreArmR: [-0.4, 0, 0], upperArmL: [0, 0, 0.2], foreArmL: [-0.4, 0, 0], off: [0, 0, 0] } },
]);

/** Power gathered at the hip and pushed out through an open palm. */
const cast = clip(0.3, 1.35, [
  { u: 0.7, pose: { hips: [0, -0.4, 0], spine: [0, -0.2, 0], chest: [0, -0.4, 0], head: [0, 0.9, 0], jaw: [0.2, 0, 0], upperArmR: [0.35, 0, -0.35], foreArmR: [-1.6, 0, 0], handR: [-0.8, 0, 0], upperArmL: [-1.3, 0, 0.1], foreArmL: [-0.4, 0, 0], handL: [-0.6, 0, 0], off: [0, -0.12, -0.08] } },
  { u: 1, ease: 'in', pose: { hips: [0, 0.35, 0], spine: [0.05, 0.2, 0], chest: [0.05, 0.5, 0], head: [0, -0.95, 0], jaw: [0.5, 0, 0], upperArmR: [-1.5, 0.1, 0], foreArmR: [-0.05, 0, 0], handR: [-1.2, 0, 0], upperArmL: [0.2, 0, 0.5], foreArmL: [-1.2, 0, 0], off: [0, -0.1, 0.18], stepL: [0, 0, 0.2] } },
  { u: 1.3, ease: 'out', pose: { upperArmR: [-1.65, 0.1, 0] } },
  { u: 2, pose: { hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], jaw: [0, 0, 0], upperArmR: [0, 0, -0.2], foreArmR: [-0.4, 0, 0], handR: [0, 0, 0], off: [0, 0, 0], stepL: [0, 0, 0] } },
]);

/** A two-handed diagonal cut, from the right shoulder to the left hip. */
const cut = clip(0.3, 1.45, [
  { u: 0.6, pose: { hips: [0, -0.4, 0], spine: [-0.05, -0.25, 0], chest: [-0.1, -0.55, 0], head: [0, 1.05, 0], upperArmR: [-2.3, 0, -0.35], foreArmR: [-1.35, 0, 0], handR: [-0.3, 0, 0], upperArmL: [-1.9, -0.5, -0.45], foreArmL: [-1.5, 0, 0], off: [0, 0, -0.1] } },
  { u: 1, ease: 'in', pose: { hips: [0.1, 0.45, 0], spine: [0.2, 0.3, 0], chest: [0.2, 0.5, 0], head: [-0.2, -1.1, 0], upperArmR: [-1.25, 0.35, 0.2], foreArmR: [-0.15, 0, 0], handR: [0.7, 0, 0], upperArmL: [-1.0, 0, 0.1], foreArmL: [-0.9, 0, 0], off: [0, -0.16, 0.26], stepL: [0, 0, 0.4] } },
  { u: 1.25, ease: 'out', pose: { hips: [0.1, 0.6, 0], chest: [0.25, 0.8, 0], head: [-0.2, -1.35, 0], upperArmR: [-0.55, 0.5, 0.45], handR: [0.9, 0, 0] } },
  { u: 2, pose: { hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], upperArmR: [-0.4, 0, -0.2], foreArmR: [-0.9, 0, 0], handR: [0.3, 0, 0], off: [0, 0, 0], stepL: [0, 0, 0] } },
]);

/** Crouch, throw the arms back, and spring. */
const leap = clip(0.05, 1.3, [
  { u: 0.05, pose: { hips: [0.3, 0, 0], spine: [0.35, 0, 0], chest: [0.2, 0, 0], head: [-0.7, 0, 0], jaw: [0.6, 0, 0], upperArmR: [0.9, 0, -0.5], foreArmR: [-0.3, 0, 0], upperArmL: [0.9, 0, 0.5], foreArmL: [-0.3, 0, 0], off: [0, -0.3, 0] } },
  { u: 0.35, pose: { hips: [0.2, 0, 0], spine: [-0.2, 0, 0], chest: [-0.3, 0, 0], head: [0, 0, 0], jaw: [0.9, 0, 0], upperArmR: [-2.4, 0, -0.5], foreArmR: [-0.6, 0, 0], upperArmL: [-2.4, 0, 0.5], foreArmL: [-0.6, 0, 0], off: [0, 0.05, 0], stepL: [0, 0.25, 0.1], stepR: [0, 0.35, -0.25] } },
  { u: 1, ease: 'in', pose: { hips: [0.3, 0, 0], spine: [0.5, 0, 0], chest: [0.4, 0, 0], head: [-0.6, 0, 0], jaw: [0.1, 0, 0], upperArmR: [-0.9, 0, -0.2], foreArmR: [-0.2, 0, 0], upperArmL: [-0.9, 0, 0.2], foreArmL: [-0.2, 0, 0], off: [0, -0.4, 0.1], stepL: [0, 0, 0.15], stepR: [0, 0, -0.05] } },
  { u: 2, pose: { hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], jaw: [0, 0, 0], off: [0, 0, 0], stepL: [0, 0, 0], stepR: [0, 0, 0] } },
]);

/** For the one that is mostly mouth: gape, then snap shut on whatever is in front. */
const chomp = clip(0.25, 1.45, [
  { u: 0.65, pose: { hips: [-0.12, 0, 0], spine: [-0.1, 0, 0], head: [-0.8, 0, 0], jaw: [0.5, 0, 0], upperArmL: [-1.4, 0, 1.2], upperArmR: [-1.4, 0, -1.2], off: [0, -0.1, -0.3] } },
  { u: 1, ease: 'in', pose: { hips: [0.2, 0, 0], spine: [0.1, 0, 0], head: [0.1, 0, 0], jaw: [-0.12, 0, 0], off: [0, 0.08, 0.6], stepL: [0, 0, 0.35], stepR: [0, 0, 0.2] } },
  { u: 1.3, ease: 'out', pose: { off: [0, -0.06, 0.55] } },
  { u: 2, pose: { hips: [0, 0, 0], spine: [0, 0, 0], head: [-0.3, 0, 0], jaw: [0.24, 0, 0], off: [0, 0, 0], stepL: [0, 0, 0], stepR: [0, 0, 0] } },
]);

export const CLIPS = { chomp, cross, jab: mirror(cross), hook, hookL: mirror(hook), kick, rake, rakeL: mirror(rake), slam, cast, cut, leap } as const;
export type ClipId = keyof typeof CLIPS;

// ---------- Held poses, laid over standing or walking ----------

/** Knees soft, fists up, side-on. */
export const GUARD: Pose = {
  ...FISTS,
  hips: [0, -0.35, 0],
  chest: [0.12, -0.15, 0],
  head: [-0.05, 0.45, 0],
  upperArmR: [-0.75, 0, -0.18],
  foreArmR: [-2.0, 0, 0],
  upperArmL: [-1.05, 0, 0.2],
  foreArmL: [-1.55, 0, 0],
  off: [0, -0.07, 0],
  stepL: [0.02, 0, 0.16],
  stepR: [-0.04, 0, -0.16],
};

/** One hand on the hilt, blade low. */
export const SWORD_READY: Pose = {
  hips: [0, -0.3, 0],
  chest: [0.06, -0.1, 0],
  head: [0, 0.35, 0],
  upperArmR: [-0.35, 0, -0.28],
  foreArmR: [-1.0, 0, 0],
  handR: [0.25, 0, 0],
  upperArmL: [0.1, 0, 0.25],
  foreArmL: [-0.7, 0, 0],
  off: [0, -0.05, 0],
  stepL: [0.02, 0, 0.14],
  stepR: [-0.03, 0, -0.14],
};

/** Arms folded, weight back: the teacher is waiting for you to be better. */
export const ARMS_FOLDED: Pose = {
  chest: [-0.06, 0, 0],
  head: [0.08, 0, 0],
  upperArmR: [-0.62, 0.5, -0.12],
  foreArmR: [-1.75, 0, 0.95],
  upperArmL: [-0.5, -0.5, 0.12],
  foreArmL: [-1.65, 0, -0.95],
  stepL: [0.05, 0, 0],
  stepR: [-0.05, 0, 0],
};

export const HANDS_BEHIND: Pose = {
  chest: [-0.05, 0, 0],
  upperArmR: [0.5, 0.2, -0.22],
  foreArmR: [-0.7, 0, 0.7],
  upperArmL: [0.5, -0.2, 0.22],
  foreArmL: [-0.7, 0, -0.7],
};

/** Head lolling, arms loose, knees going: stunned. */
export const DAZED: Pose = {
  hips: [0.12, 0, 0],
  spine: [0.3, 0, 0],
  chest: [0.28, 0, 0],
  neck: [0.2, 0, 0],
  head: [0.35, 0, 0.25],
  jaw: [0.35, 0, 0],
  upperArmR: [-0.35, 0, -0.18],
  foreArmR: [-0.35, 0, 0],
  upperArmL: [-0.3, 0, 0.18],
  foreArmL: [-0.4, 0, 0],
  off: [0, -0.16, 0],
};

/** Thrown backwards by a heavy blow: folded round the hit, limbs trailing. */
export const THROWN: Pose = {
  hips: [-0.35, 0, 0],
  spine: [0.4, 0, 0],
  chest: [0.45, 0, 0],
  head: [0.5, 0, 0],
  jaw: [0.7, 0, 0],
  upperArmR: [-1.6, 0, -0.5],
  foreArmR: [-0.3, 0, 0],
  upperArmL: [-1.7, 0, 0.5],
  foreArmL: [-0.35, 0, 0],
  off: [0, -0.12, -0.1],
  stepL: [0.08, 0.12, 0.42],
  stepR: [-0.08, 0.05, 0.3],
};

/** Nothing left in the limbs. */
export const LIMP: Pose = {
  hips: [0, 0, 0],
  spine: [-0.15, 0.1, 0.05],
  chest: [-0.2, 0.1, 0],
  neck: [-0.2, 0, 0],
  head: [-0.35, 0.4, 0.1],
  jaw: [0.5, 0, 0],
  upperArmR: [-0.5, 0, -1.2],
  foreArmR: [-0.6, 0, 0],
  upperArmL: [-0.9, 0, 1.0],
  foreArmL: [-0.9, 0, 0],
};
