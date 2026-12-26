import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { noise3, rnd, smooth, type V3 } from '../model/build';
import { WORLD_HALF, type Peak } from '../../../world/layout';
import { build, type Builder, type Look } from './kit';

export const BARK: Look = { layer: 'bark', tint: '#6b5644', moss: 0.8 };
const DEADWOOD: Look = { layer: 'bark', tint: '#8a8078', moss: 0.4 };
const CHAR: Look = { layer: 'bark', tint: '#2b2626' };
const RINGS: Look = { layer: 'rings', tint: '#a88457' };
export const ROCK: Look = { layer: 'rock', tint: '#83858c', moss: 0.9 };
export const ICE: Look = { layer: 'rock', tint: '#a9d8f2', glow: 0.1 };

// ---------- Leaves ----------

/** Collects flat sprays of leaves; they share one painted picture. */
class Spray {
  pos: number[] = [];
  nor: number[] = [];
  uvs: number[] = [];
  col: number[] = [];
  index: number[] = [];

  /** A grid of points `at(across, along)`, both 0..1, wearing the left (0) or right (1) half of the picture. */
  add(nu: number, nv: number, half: 0 | 1, at: (a: number, t: number) => V3, normal: (p: Vector3) => Vector3, tone: (a: number, t: number) => Color): void {
    const base = this.pos.length / 3;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const [a, t] = [i / nu, j / nv];
        const p = new Vector3(...at(a, t));
        const n = normal(p);
        const c = tone(a, t);
        this.pos.push(p.x, p.y, p.z);
        this.nor.push(n.x, n.y, n.z);
        this.uvs.push((half + 0.01 + a * 0.98) / 2, t);
        this.col.push(c.r, c.g, c.b);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const k = base + j * (nu + 1) + i;
        this.index.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
      }
    }
  }

  finish(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

export interface TreeShape {
  wood: BufferGeometry;
  leaves: BufferGeometry | null;
}

const spot = new Vector3();

/** A fir: a straight trunk and tiers of drooping boughs, thinner and steeper towards the top. */
function fir(seed: number): TreeShape {
  const tall = 10 + rnd(seed, 1) * 1.6;
  const lean = (y: number): V3 => [Math.sin(y * 0.35 + seed) * 0.12 * (y / tall), y, Math.cos(y * 0.3 + seed * 2) * 0.12 * (y / tall)];
  const wood = build(seed, (b) => {
    const ys = [-0.15, 0.25, 0.8, 2.2, 4.4, 6.8, tall * 0.94];
    b.tube(ys.map(lean), [0.58, 0.4, 0.32, 0.27, 0.19, 0.1, 0.02], BARK, { seg: 8, bump: [0.1, 1.3], flare: (a, t) => 1 + 0.35 * Math.max(0, Math.sin(a * 5 + seed)) * Math.max(0, 1 - t * 3.4) });
    // dead snags under the living boughs
    for (let i = 0; i < 8; i++) {
      const y = 1.9 + i * 0.26;
      const a = b.rnd() * 6.28;
      const r = 0.5 + b.rnd() * 0.7;
      b.tube([lean(y), [Math.cos(a) * r, y - 0.05 - r * 0.12, Math.sin(a) * r]], [0.045, 0.012], DEADWOOD, { seg: 4 });
    }
  });
  const s = new Spray();
  const tiers = 14;
  const tone = new Color();
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1);
    // the lowest boughs clear a hunter's head
    const y = 3.05 + (tall - 3.65) * t ** 0.92;
    const long = (2.75 * (1 - t) ** 0.82 + 0.4) * (0.9 + rnd(k, seed) * 0.2);
    const count = Math.round(7.4 - t * 3);
    const rise = -0.16 + t * 0.95;
    for (let i = 0; i < count; i++) {
      const id = k * 11 + i;
      const a = ((i + (k % 2) * 0.5 + (rnd(id, seed + 2) - 0.5) * 0.5) / count) * Math.PI * 2;
      const len = long * (0.8 + rnd(id, seed + 3) * 0.36);
      const wide = len * (0.92 - t * 0.1);
      const sag = 0.3 + rnd(id, seed + 4) * 0.2 - t * 0.12;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      const [cx, , cz] = lean(y);
      const light = 0.72 + rnd(id, seed + 5) * 0.42;
      s.add(
        2,
        3,
        0,
        (u, v) => {
          const out = 0.08 + v * len;
          const across = (u - 0.5) * wide;
          // each bough hangs like a roof: high along its spine, low at its sides
          return [cx + dx * out - dz * across, y + out * rise - sag * v * v * len - Math.abs(u - 0.5) * wide * 0.44, cz + dz * out + dx * across];
        },
        (p) => new Vector3(p.x - cx, 0, p.z - cz).normalize().multiplyScalar(0.72).add(spot.set(0, 0.7 + (p.y - y) * 0.15, 0)).normalize(),
        (u, v) => tone.setRGB(0.25, 0.32, 0.17).multiplyScalar(light * (0.34 + 0.66 * smooth(0, 0.75, v)) * (0.82 + Math.abs(u - 0.5) * 0.36)).clone(),
      );
    }
  }
  // the leader
  for (const a of [0.4, 1.97]) {
    const [cx, , cz] = lean(tall - 0.9);
    s.add(1, 1, 0, (u, v) => [cx + Math.cos(a) * (u - 0.5) * 0.75, tall - 1.1 + v * 1.35, cz + Math.sin(a) * (u - 0.5) * 0.75], () => new Vector3(0.2, 0.9, 0.2).normalize(), () => tone.setRGB(0.25, 0.32, 0.17).clone());
  }
  return { wood, leaves: s.finish() };
}

/** Grows branches out of a trunk and returns where they end. */
function limbs(b: Builder, look: Look, from: V3, count: number, long: number, thick: number, depth: number, tips: V3[], spin = 0): void {
  for (let i = 0; i < count; i++) {
    const a = spin + (i / count) * Math.PI * 2 + (b.rnd() - 0.5) * 0.9;
    const len = long * b.between(0.75, 1.15);
    const up = b.between(0.45, 0.95);
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const mid: V3 = [from[0] + dx * len * 0.48, from[1] + len * up * 0.34, from[2] + dz * len * 0.48];
    const end: V3 = [from[0] + dx * len * 0.88 + b.between(-0.2, 0.2), from[1] + len * up, from[2] + dz * len * 0.88 + b.between(-0.2, 0.2)];
    b.tube([from, mid, end], [thick, thick * 0.66, thick * 0.3], look, { seg: 6, bump: [0.12, 2] });
    tips.push(end);
    if (depth > 0) limbs(b, look, mid, 2, long * 0.55, thick * 0.5, depth - 1, tips, a - 0.6);
  }
}

/** A broad-leaved tree: a forked trunk under a wide crown. */
function oak(seed: number): TreeShape {
  const tips: V3[] = [];
  const wood = build(seed, (b) => {
    const bend = b.between(-0.35, 0.35);
    const top: V3 = [bend, 3.4, bend * 0.5];
    b.tube([[0, -0.15, 0], [0.02, 0.4, 0], [bend * 0.4, 1.7, 0], top], [0.66, 0.42, 0.34, 0.27], BARK, { seg: 9, bump: [0.14, 1.1], flare: (a, t) => 1 + 0.4 * Math.max(0, Math.sin(a * 4 + seed)) * Math.max(0, 1 - t * 3) });
    limbs(b, BARK, [top[0], 3.2, top[2]], 4, 2.6, 0.17, 1, tips, seed);
    tips.push([top[0], 6.2, top[2]]);
    b.tube([top, [top[0] * 1.2, 4.8, 0], [top[0], 6.2, top[2]]], [0.22, 0.13, 0.05], BARK, { seg: 6 });
  });
  const s = new Spray();
  const heart = new Vector3(0, 4.9, 0);
  const tone = new Color();
  tips.forEach((tip, k) => {
    for (let i = 0; i < 8; i++) {
      const id = k * 17 + i;
      const size = 1.5 + rnd(id, seed) * 0.9;
      const c = new Vector3(tip[0] + (rnd(id, 2) - 0.5) * 1.7, tip[1] + (rnd(id, 3) - 0.4) * 1.4, tip[2] + (rnd(id, 4) - 0.5) * 1.7);
      const face = c.clone().sub(heart).normalize().add(spot.set(rnd(id, 5) - 0.5, rnd(id, 6) - 0.2, rnd(id, 7) - 0.5).multiplyScalar(1.5)).normalize();
      const side = new Vector3(0, 1, 0).cross(face).normalize();
      const up = face.clone().cross(side);
      const light = 0.62 + rnd(id, 8) * 0.5;
      s.add(
        1,
        1,
        1,
        (u, v) => {
          const p = c.clone().addScaledVector(side, (u - 0.5) * size).addScaledVector(up, (v - 0.5) * size);
          return [p.x, p.y, p.z];
        },
        (p) => p.clone().sub(heart).add(spot.set(0, 1.1, 0)).normalize(),
        () => tone.setRGB(0.38, 0.42, 0.2).multiplyScalar(light * (0.45 + 0.55 * smooth(3, 6.4, c.y)) * (0.5 + 0.5 * smooth(0.8, 2.6, c.distanceTo(heart)))).clone(),
      );
    }
  });
  return { wood, leaves: s.finish() };
}

/** Bare and broken: what stands round graves and burnt houses. */
function snag(seed: number, look: Look): TreeShape {
  return {
    wood: build(seed, (b) => {
      const tips: V3[] = [];
      b.tube([[0, -0.15, 0], [0, 0.4, 0], [0.12, 2.2, 0.05], [-0.05, 4.4, 0.1], [0.1, 6.3, 0]], [0.6, 0.38, 0.29, 0.2, 0.05], look, { seg: 8, bump: [0.16, 1.4], flare: (a, t) => 1 + 0.4 * Math.max(0, Math.sin(a * 4 + seed)) * Math.max(0, 1 - t * 3) });
      limbs(b, look, [0.05, 2.5, 0.05], 3, 1.9, 0.12, 1, tips, seed);
      limbs(b, look, [-0.02, 3.9, 0.08], 3, 1.5, 0.09, 1, tips, seed + 1);
    }),
    leaves: null,
  };
}

/** Low growth at the foot of the trees. */
function shrub(seed: number): BufferGeometry {
  const s = new Spray();
  const tone = new Color();
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + rnd(i, seed) * 0.5;
    const size = 0.75 + rnd(i, seed + 1) * 0.45;
    const lean = 0.25 + rnd(i, seed + 2) * 0.6;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const light = 0.5 + rnd(i, seed + 3) * 0.5;
    s.add(1, 1, 1, (u, v) => [dx * (0.1 + v * size * lean) - dz * (u - 0.5) * size, v * size * 0.95 - 0.08, dz * (0.1 + v * size * lean) + dx * (u - 0.5) * size], (p) => new Vector3(p.x, 0.8, p.z).normalize(), (_, v) => tone.setRGB(0.32, 0.38, 0.17).multiplyScalar(light * (0.4 + v * 0.6)).clone());
  }
  return s.finish();
}

/** What is left of a felled tree: a splintered stump. */
function stump(): BufferGeometry {
  return build(5, (b) => {
    b.tube([[0, -0.1, 0], [0, 0.2, 0], [0.02, 0.62, 0]], [0.62, 0.42, 0.36], BARK, { seg: 9, bump: [0.12, 1.4], caps: [null, RINGS], flare: (a, t) => 1 + 0.35 * Math.max(0, Math.sin(a * 5)) * Math.max(0, 1 - t * 2) });
    for (let i = 0; i < 9; i++) {
      const a = b.rnd() * 6.28;
      const r = b.between(0.12, 0.32);
      b.beam([Math.cos(a) * r, 0.5, Math.sin(a) * r], [Math.cos(a) * r * 1.2, b.between(0.75, 1.15), Math.sin(a) * r * 1.2], 0.09, 0.06, { layer: 'timber', tint: '#b8935f' }, 0.02);
    }
  });
}

export type TreeKind = 'firA' | 'firB' | 'firC' | 'oakA' | 'oakB' | 'dead' | 'burnt';
export interface Flora {
  trees: Record<TreeKind, TreeShape>;
  shrub: BufferGeometry;
  stump: BufferGeometry;
  stones: BufferGeometry[];
}

let grown: Flora | null = null;
/** Every growing thing, grown once. */
export function flora(): Flora {
  grown ??= {
    trees: { firA: fir(3), firB: fir(11), firC: fir(23), oakA: oak(4), oakB: oak(9), dead: snag(6, DEADWOOD), burnt: snag(13, CHAR) },
    shrub: shrub(2),
    stump: stump(),
    stones: [1, 2, 3].map((k) => build(k * 7, (b) => b.rock([0, 0, 0], [1, 0.72, 0.9], ROCK, { seed: k * 9.1, detail: 1, facet: 0.6 }))),
  };
  return grown;
}

/** One tuft of grass: a few bent blades; y runs 0..1. */
export function tuft(): BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4;
    const r = 0.05 + rnd(k, 3) * 0.17;
    const [cx, cz] = [Math.cos(a) * r, Math.sin(a) * r];
    const turn = rnd(k, 5) * 6.28;
    const [wx, wz] = [Math.cos(turn), Math.sin(turn)];
    const out = 0.1 + rnd(k, 7) * 0.2;
    const h = 0.55 + rnd(k, 9) * 0.45;
    const w = 0.022 + rnd(k, 4) * 0.012;
    const base = pos.length / 3;
    const put = (t: number, side: number) => pos.push(cx + Math.cos(a) * out * t * t + wx * w * side, h * t, cz + Math.sin(a) * out * t * t + wz * w * side);
    put(0, -1);
    put(0, 1);
    put(0.5, -0.8);
    put(0.5, 0.8);
    put(1, 0);
    index.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3));
  g.setIndex(index);
  return g;
}

/** A wild flower: five petals on a stem. Its normals carry marks for the shader, not directions. */
export function flower(): BufferGeometry {
  const pos: number[] = [];
  const mark: number[] = [];
  const index: number[] = [];
  const put = (x: number, y: number, z: number, petal: number) => {
    pos.push(x, y, z);
    mark.push(petal, 1, 1);
    return pos.length / 3 - 1;
  };
  const stem = [put(-0.008, 0, 0, 0), put(0.008, 0, 0, 0), put(0, 1, 0, 0)];
  index.push(...stem);
  const heart = put(0, 1.0, 0, 1);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const at = (turn: number, r: number, y: number) => put(Math.cos(a + turn) * r, y, Math.sin(a + turn) * r, 2);
    const [l, tip, r] = [at(-0.45, 0.05, 1.03), at(0, 0.085, 1.05), at(0.45, 0.05, 1.03)];
    index.push(heart, l, tip, heart, tip, r);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(mark), 3));
  g.setIndex(index);
  return g;
}

// ---------- The land itself ----------

const crest = (x: number, z: number, f: number, s: number): number => 1 - Math.abs(2 * noise3(x * f + s, 3.7, z * f + s * 2) - 1);

/** Height of the land: flat where the hunt is, then foothills, then the range that shuts the valley in. */
export function landHeight(x: number, z: number): number {
  const out = Math.max(Math.abs(x), Math.abs(z)) - (WORLD_HALF + 1.5);
  if (out <= 0) return 0;
  const hills = smooth(0, 30, out) * (4 + noise3(x * 0.045 + 9, 1, z * 0.045) * 13);
  const ridge = crest(x, z, 0.0085, 4) * 0.6 + crest(x, z, 0.02, 17) * 0.27 + crest(x, z, 0.047, 31) * 0.13;
  const peak = 0.35 + 0.9 * noise3(x * 0.0065 + 40, 2, z * 0.0065 + 12);
  return hills + smooth(12, 105, out) * (18 + ridge ** 1.7 * 125 * peak);
}

/** The whole land as one surface: coarse where it is flat, finer where the mountains are. */
export function terrain(): BufferGeometry {
  const far = 330;
  const steps: number[] = [];
  for (let k = -far; k < -WORLD_HALF - 1; k += 4.2) steps.push(k);
  for (let k = -WORLD_HALF; k <= WORLD_HALF; k += 28) steps.push(k);
  for (let k = far; k > WORLD_HALF + 1; k -= 4.2) steps.push(k);
  steps.sort((a, b) => a - b);
  const w = steps.length;
  const pos = new Float32Array(w * w * 3);
  const nor = new Float32Array(w * w * 3);
  const n = new Vector3();
  steps.forEach((z, j) =>
    steps.forEach((x, i) => {
      const k = (j * w + i) * 3;
      pos.set([x, landHeight(x, z), z], k);
      const e = 1.6;
      n.set(landHeight(x - e, z) - landHeight(x + e, z), 2 * e, landHeight(x, z - e) - landHeight(x, z + e)).normalize();
      nor.set([n.x, n.y, n.z], k);
    }),
  );
  const index: number[] = [];
  for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) index.push(j * w + i, (j + 1) * w + i, (j + 1) * w + i + 1, j * w + i, (j + 1) * w + i + 1, j * w + i + 1);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** The sheer sides of a table of rock. The rim and the foot stay where the collision is; the face between is eaten away. */
export function cliff(b: Builder, p: Peak, look: Look, seed: number): void {
  const [hx, hz] = [(p.x1 - p.x0) / 2, (p.z1 - p.z0) / 2];
  const [cx, cz] = [(p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2];
  const round = 4 * (hx + hz);
  const cells = Math.round(round / 1.15);
  const rows = Math.round(p.h / 0.8);
  b.sheet(
    cells,
    rows,
    (u, t) => {
      const s = u * round;
      let x: number;
      let z: number;
      if (s < 2 * hx) [x, z] = [-hx + s, hz];
      else if (s < 2 * hx + 2 * hz) [x, z] = [hx, hz - (s - 2 * hx)];
      else if (s < 4 * hx + 2 * hz) [x, z] = [hx - (s - 2 * hx - 2 * hz), -hz];
      else [x, z] = [-hx, -hz + (s - 4 * hx - 2 * hz)];
      const y = t * p.h;
      const layer = Math.floor(y / 2.1 + noise3(x * 0.12, 1, z * 0.12) * 1.5);
      const shelf = noise3(x * 0.16 + layer * 5.3 + seed, layer * 3.1, z * 0.16);
      const crack = Math.max(0, 1 - Math.abs(2 * noise3(x * 0.42 + seed, y * 0.05, z * 0.42) - 1) * 5);
      const d = (shelf * 1.5 + noise3(x * 0.6, y * 0.7, z * 0.6 + seed) * 0.8 + crack * 0.7) * smooth(0, 0.1, t) * smooth(1, 0.88, t);
      return [cx + Math.max(-hx + d, Math.min(hx - d, x)), y, cz + Math.max(-hz + d, Math.min(hz - d, z))];
    },
    look,
    { uv: (u, t) => [u * round, t * p.h], even: true },
  );
  // fallen blocks along the foot
  for (let i = 0; i < 46; i++) {
    const s = b.rnd();
    const side = b.rnd() < 0.5 ? 1 : -1;
    const alongX = b.rnd() < hx / (hx + hz);
    const r = b.between(0.25, 0.75);
    const at: V3 = alongX ? [cx + (s - 0.5) * 2 * hx, r * 0.15, cz + side * (hz + r * 0.2)] : [cx + side * (hx + r * 0.2), r * 0.15, cz + (s - 0.5) * 2 * hz];
    b.rock(at, [r, r * b.between(0.5, 0.9), r], look, { facet: 0.65 });
  }
  // a broken rim of set stones, so the edge can be seen from above
  for (let s = 0; s < round; s += 1.5) {
    const k = s + b.rnd() * 0.6;
    const x = k < 2 * hx ? -hx + k : k < 2 * hx + 2 * hz ? hx : k < 4 * hx + 2 * hz ? hx - (k - 2 * hx - 2 * hz) : -hx;
    const z = k < 2 * hx ? hz : k < 2 * hx + 2 * hz ? hz - (k - 2 * hx) : k < 4 * hx + 2 * hz ? -hz : -hz + (k - 4 * hx - 2 * hz);
    const st = p.stairs;
    if (cx + x > st.x0 - 0.6 && cx + x < st.x1 + 0.6 && Math.abs(cz + z - st.top) < 1) continue;
    b.rock([cx + x * 0.996, p.h - 0.06, cz + z * 0.996], [b.between(0.45, 0.8), b.between(0.12, 0.26), b.between(0.4, 0.6)], look, { facet: 0.6 });
  }
}

/** A flight of worn stone steps with low walls on both sides. */
export function stair(b: Builder, p: Peak, look: Look): void {
  const st = p.stairs;
  const dir = Math.sign(st.top - st.foot);
  const count = Math.round(p.h / 0.5);
  const run = Math.abs(st.top - st.foot) / count;
  const [cx, w] = [(st.x0 + st.x1) / 2, st.x1 - st.x0];
  for (let i = 0; i < count; i++) {
    const top = (i + 0.75) * (p.h / count);
    const z = st.foot + dir * (i + 0.5) * run;
    // two or three slabs to a step, their joints never in line
    const cut = b.between(-0.22, 0.22) * w;
    const parts: [number, number][] = [
      [-w / 2, cut],
      [cut, w / 2],
    ];
    for (const [a, c] of parts) b.box([cx + (a + c) / 2, top - 0.3 + b.between(-0.012, 0.012), z - dir * 0.05], [c - a - 0.015, 0.6, run + 0.12], look, { bevel: 0.035 });
  }
  for (const s of [-1, 1]) {
    const x = cx + s * (w / 2 + 0.02);
    const steps = 14;
    b.sheet(steps, 1, (u, t) => [x + s * 0.24, t * Math.max(0.05, u * p.h + 0.32), st.foot + dir * u * Math.abs(st.top - st.foot)], look, { uv: (u, t) => [u * Math.abs(st.top - st.foot), t * (u * p.h + 0.32)], toward: [s, 0, 0], even: true });
    for (let i = 0; i < count; i += 2) {
      const u = (i + 1) / count;
      b.box([x, u * p.h + 0.1, st.foot + dir * u * Math.abs(st.top - st.foot)], [0.55, 0.5, run * 2 + 0.1], look, { bevel: 0.05, rot: [-dir * Math.atan2(p.h, Math.abs(st.top - st.foot)), 0, 0] });
    }
  }
}

/** The crags behind the school. */
export function crags(b: Builder, look: Look): void {
  [-74, -61, -50, -38, -27, -14].forEach((x, i) => {
    const h = 13 + (i % 2) * 7 + b.rnd() * 5;
    const r = 7 + b.rnd() * 2.5;
    const seed = i * 7.3;
    b.sheet(
      26,
      14,
      (u, t) => {
        const a = -u * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const k = (1 - t) ** 0.72 * (0.72 + 0.62 * noise3(c * 1.5 + seed, t * 3.2, s * 1.5)) + (noise3(c * 4 + seed, t * 11, s * 4) - 0.5) * 0.2 * (1 - t);
        return [x + c * r * k, t * h * (0.92 + noise3(c * 2, seed, s * 2) * 0.16), 143.5 + s * r * k * 0.95];
      },
      look,
      { uv: (u, t) => [u * r * 5, t * h * 1.2], even: true },
    );
  });
}

/** A fallen trunk lying along x, its top at `h`. */
export function fallenLog(b: Builder, long: number, h: number): void {
  const r = h / 2;
  const half = long / 2;
  b.tube([-1, -0.5, 0, 0.5, 1].map((t): V3 => [t * half, r, Math.sin(t * 2) * 0.03]), [r, r * 1.02, r * 0.98, r, r * 0.95], { ...BARK, moss: 1 }, { seg: 12, bump: [0.07, 1.6], caps: [RINGS, RINGS] });
  for (let i = 0; i < 3; i++) {
    const x = b.between(-half * 0.7, half * 0.7);
    const a = b.between(-0.9, 0.9);
    b.tube([[x, r + Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.8], [x + 0.18, r + Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.6]], [0.09, 0.06], BARK, { seg: 6, caps: [null, RINGS] });
  }
  // shelf fungus on the shaded side
  for (let i = 0; i < 6; i++) b.rock([b.between(-half * 0.8, half * 0.8), r + b.between(-0.15, 0.2), r * 0.94], [0.13, 0.035, 0.1], { layer: 'plaster', tint: '#d8b98a' }, { rough: 0.2, facet: 0 });
}
