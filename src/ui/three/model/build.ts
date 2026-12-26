import { BufferAttribute, BufferGeometry, Color, Euler, Matrix3, Matrix4, Quaternion, Sphere, Vector3 } from 'three';

/**
 * A small modelling kit. Characters are sculpted in code as smooth lofted surfaces around a skeleton,
 * so limbs bend at real joints instead of being separate blocks. No external model files are used.
 *
 * Conventions: models face +z, stand with their feet at y = 0, and are bound with every bone unrotated.
 * The model's own left is +x ("L"), its right is -x ("R").
 */

export type V3 = [number, number, number];

/** What a surface is made of; each slot becomes one draw call. */
export type Slot = 'skin' | 'cloth' | 'hair' | 'metal' | 'stone' | 'ice' | 'glow' | 'veil';
export const SLOTS: Slot[] = ['skin', 'cloth', 'hair', 'metal', 'stone', 'ice', 'glow', 'veil'];

export type Paint = string | ((p: Vector3, n: Vector3) => Color);
/** Which bones a surface follows: one bone, or a weighted mix worked out per vertex. */
export type Bind = string | ((p: Vector3) => [string, number][]);

export interface BoneDef {
  name: string;
  parent: string | null;
  at: V3;
}

export interface ModelData {
  geometry: BufferGeometry;
  bones: BoneDef[];
  slots: Slot[];
  sphere: Sphere;
}

/** One cross-section of a lofted surface: where it is, and its half-width sideways and front to back. */
export interface Ring {
  p: V3;
  r: number | [number, number];
}

export interface LoftOpts {
  slot: Slot;
  paint: Paint;
  bind: Bind;
  /** Points around the section. */
  seg?: number;
  /** Smoothing steps between two given rings. */
  sub?: number;
  /** How domed the start and end are: 0 is flat, 1 a half sphere. */
  cap?: [number, number];
  /** Leave the ends open. */
  open?: boolean;
  /** Multiplies the radius by direction and position along the surface (0..1), for muscle, folds and dents. */
  sculpt?: (dir: Vector3, t: number, center: Vector3) => number;
  /** Rough, natural surface: depth and frequency of the noise. */
  bump?: [number, number];
  /** Hard facets instead of a smooth surface. */
  flat?: boolean;
  /** Which way counts as the front of the section. */
  front?: V3;
}

export interface AddOpts {
  slot: Slot;
  paint: Paint;
  bind: Bind;
  at?: V3;
  rot?: V3;
  scale?: number | V3;
  bump?: [number, number];
  flat?: boolean;
}

interface Part {
  pos: number[];
  nor: number[];
  col: number[];
  bone: number[];
  weight: number[];
  index: number[];
}

// ---------- Noise ----------

const hash3 = (x: number, y: number, z: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Smooth 3D value noise, 0..1. */
export function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - ix);
  const v = f(y - iy);
  const w = f(z - iz);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(
    mix(mix(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), u), mix(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), u), v),
    mix(mix(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), u), mix(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), u), v),
    w,
  );
}

/** A repeatable 0..1 value for scattering details. */
export const rnd = (i: number, salt = 0): number => hash3(i * 1.37, salt * 2.11, 0.5);

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Colour that runs from one tone at height y0 to another at y1. */
export function grade(y0: number, c0: string, y1: number, c1: string): Paint {
  const a = new Color(c0);
  const b = new Color(c1);
  return (p) => a.clone().lerp(b, smooth(y0, y1, p.y));
}

/** Runs `fn` for the left (+1) and right (-1) side. */
export function both(fn: (side: 1 | -1, tag: 'L' | 'R') => void): void {
  fn(1, 'L');
  fn(-1, 'R');
}

const catmull = (a: number, b: number, c: number, d: number, t: number): number =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

// ---------- Builder ----------

export class ModelBuilder {
  readonly bones: BoneDef[] = [];
  private readonly order = new Map<string, number>();
  private readonly parts = new Map<Slot, Part>();

  bone(name: string, parent: string | null, at: V3): this {
    this.order.set(name, this.bones.length);
    this.bones.push({ name, parent, at });
    return this;
  }

  at(name: string): V3 {
    return this.bones[this.order.get(name)!]!.at;
  }

  has(name: string): boolean {
    return this.order.has(name);
  }

  /** Follows a chain of bones, blending over `soft` metres round every joint, so elbows and spines bend smoothly. */
  chain(names: string[], soft: number): Bind {
    const pts = names.map((n) => new Vector3(...this.at(n)));
    const arc = [0];
    for (let i = 1; i < pts.length; i++) arc.push(arc[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!));
    const d = new Vector3();
    const q = new Vector3();
    return (p) => {
      let best = Infinity;
      let s = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        d.copy(pts[i + 1]!).sub(pts[i]!);
        const len = d.length() || 1e-6;
        d.divideScalar(len);
        const last = i === pts.length - 2;
        const along = Math.max(i === 0 ? -1 : 0, Math.min(last ? len + 1 : len, q.copy(p).sub(pts[i]!).dot(d)));
        const gap = q.copy(pts[i]!).addScaledVector(d, along).distanceTo(p);
        if (gap < best) {
          best = gap;
          s = arc[i]! + along;
        }
      }
      const out: [string, number][] = [];
      let prev = 1;
      for (let i = 0; i < names.length; i++) {
        const next = i + 1 < names.length ? smooth(arc[i + 1]! - soft, arc[i + 1]! + soft, s) : 0;
        const w = prev - next;
        if (w > 0.001) out.push([names[i]!, w]);
        prev = next;
      }
      return out;
    };
  }

  loft(rings: Ring[], o: LoftOpts): this {
    const seg = o.seg ?? 12;
    const sub = o.sub ?? 3;
    const size = (r: Ring['r']): [number, number] => (typeof r === 'number' ? [r, r] : r);
    // 1. smooth the given rings into a denser path
    const path: { p: Vector3; a: number; b: number }[] = [];
    const n = rings.length;
    for (let i = 0; i < n - 1; i++) {
      const g = [rings[Math.max(0, i - 1)]!, rings[i]!, rings[i + 1]!, rings[Math.min(n - 1, i + 2)]!] as const;
      const s = g.map((r) => size(r.r)) as [V2, V2, V2, V2];
      for (let k = 0; k < sub; k++) {
        const t = k / sub;
        const c = (j: 0 | 1 | 2) => catmull(g[0].p[j], g[1].p[j], g[2].p[j], g[3].p[j], t);
        path.push({
          p: new Vector3(c(0), c(1), c(2)),
          a: Math.max(0.0008, catmull(s[0][0], s[1][0], s[2][0], s[3][0], t)),
          b: Math.max(0.0008, catmull(s[0][1], s[1][1], s[2][1], s[3][1], t)),
        });
      }
    }
    const end = rings[n - 1]!;
    path.push({ p: new Vector3(...end.p), a: Math.max(0.0008, size(end.r)[0]), b: Math.max(0.0008, size(end.r)[1]) });

    // 2. a frame at every ring, carried along so the surface does not twist
    const tan = path.map((_, i) => path[Math.min(path.length - 1, i + 1)]!.p.clone().sub(path[Math.max(0, i - 1)]!.p).normalize());
    const front = new Vector3(...(o.front ?? (Math.abs(tan[0]!.z) > 0.8 ? [0, 1, 0] : [0, 0, 1])));
    const frames = tan.map((t) => {
      front.addScaledVector(t, -front.dot(t)).normalize();
      return { f: front.clone(), s: new Vector3().crossVectors(t, front) };
    });

    // 3. rounded ends: a few shrinking rings beyond each one
    const [c0, c1] = o.cap ?? [0.6, 0.6];
    const sections: { p: Vector3; a: number; b: number; f: Vector3; s: Vector3; t: number }[] = [];
    const dome = (at: number, dir: 1 | -1, round: number) => {
      const r = path[at]!;
      const steps = round > 0.05 && Math.min(r.a, r.b) > 0.004 ? 3 : 0;
      for (let k = 1; k <= steps; k++) {
        const ang = (k / (steps + 0.4)) * (Math.PI / 2);
        const reach = Math.min(r.a, r.b) * round * Math.sin(ang);
        const item = { p: r.p.clone().addScaledVector(tan[at]!, dir * reach), a: r.a * Math.cos(ang), b: r.b * Math.cos(ang), ...frames[at]!, t: at === 0 ? 0 : 1 };
        dir < 0 ? sections.unshift(item) : sections.push(item);
      }
    };
    path.forEach((r, i) => sections.push({ ...r, ...frames[i]!, t: i / (path.length - 1) }));
    if (!o.open) {
      dome(0, -1, c0);
      dome(path.length - 1, 1, c1);
    }

    // 4. the surface itself
    const verts: Vector3[] = [];
    const dir = new Vector3();
    for (const r of sections) {
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        const x = Math.cos(a);
        const y = Math.sin(a);
        dir.copy(r.s).multiplyScalar(x).addScaledVector(r.f, y);
        let k = o.sculpt ? o.sculpt(dir, r.t, r.p) : 1;
        if (o.bump) {
          const q = r.p;
          k *= 1 + (noise3((q.x + dir.x * r.a) * o.bump[1] + 7, (q.y + dir.y * r.a) * o.bump[1] + 3, (q.z + dir.z * r.b) * o.bump[1] + 5) - 0.5) * 2 * o.bump[0];
        }
        verts.push(r.p.clone().addScaledVector(r.s, x * r.a * k).addScaledVector(r.f, y * r.b * k));
      }
    }
    const index: number[] = [];
    const rows = sections.length;
    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const a = i * seg + j;
        const b = i * seg + ((j + 1) % seg);
        index.push(a, a + seg, b, b, a + seg, b + seg);
      }
    }
    if (!o.open) {
      const first = verts.length;
      const last = first + 1;
      verts.push(center(verts, 0, seg), center(verts, (rows - 1) * seg, seg));
      for (let j = 0; j < seg; j++) {
        index.push(first, j, (j + 1) % seg);
        const base = (rows - 1) * seg;
        index.push(last, base + ((j + 1) % seg), base + j);
      }
    }
    this.emit(verts, index, null, o);
    return this;
  }

  /** Places a ready-made three.js shape: eyes, buckles, plates. */
  add(geometry: BufferGeometry, o: AddOpts): this {
    const s = o.scale ?? 1;
    const m = new Matrix4().compose(
      new Vector3(...(o.at ?? [0, 0, 0])),
      new Quaternion().setFromEuler(new Euler(...(o.rot ?? [0, 0, 0]))),
      typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s),
    );
    const nm = new Matrix3().getNormalMatrix(m);
    const pos = geometry.getAttribute('position');
    const nor = geometry.getAttribute('normal');
    const verts: Vector3[] = [];
    const normals: Vector3[] = [];
    for (let i = 0; i < pos.count; i++) {
      const v = new Vector3().fromBufferAttribute(pos, i);
      const nn = new Vector3().fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      v.applyMatrix4(m);
      if (o.bump) v.addScaledVector(nn, (noise3(v.x * o.bump[1] + 7, v.y * o.bump[1] + 3, v.z * o.bump[1] + 5) - 0.5) * 2 * o.bump[0]);
      verts.push(v);
      normals.push(nn);
    }
    const index = geometry.index ? Array.from(geometry.index.array) : verts.map((_, i) => i);
    // a mirrored (negative) scale turns the surface inside out
    if (m.determinant() < 0) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1]!, index[i]!];
    this.emit(verts, index, o.bump || o.flat ? null : normals, o);
    geometry.dispose();
    return this;
  }

  /** A free-form patch: a grid of points given by `at(u, v)`, both 0..1. Drawn on both sides. */
  sheet(nu: number, nv: number, at: (u: number, v: number) => V3, o: { slot: Slot; paint: Paint; bind: Bind; flat?: boolean; thick?: number }): this {
    const front: Vector3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) front.push(new Vector3(...at(i / nu, j / nv)));
    const index: number[] = [];
    const w = nu + 1;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = j * w + i;
        index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
      }
    }
    // the back is the same sheet pushed in by its thickness, wound the other way
    const normals = smoothNormals(front, index);
    const back = front.map((p, i) => p.clone().addScaledVector(normals[i]!, -(o.thick ?? 0.012)));
    const flip: number[] = [];
    for (let i = 0; i < index.length; i += 3) flip.push(index[i]!, index[i + 2]!, index[i + 1]!);
    this.emit(front, index, o.flat ? null : normals, o);
    this.emit(back, flip, o.flat ? null : normals.map((q) => q.clone().negate()), o);
    return this;
  }

  private emit(verts: Vector3[], index: number[], given: Vector3[] | null, o: { slot: Slot; paint: Paint; bind: Bind; flat?: boolean }): void {
    let normals = given;
    if (o.flat) {
      const flatVerts: Vector3[] = [];
      normals = [];
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [verts[index[i]!]!, verts[index[i + 1]!]!, verts[index[i + 2]!]!];
        const fn = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
        flatVerts.push(a, b, c);
        normals.push(fn, fn, fn);
      }
      verts = flatVerts;
      index = flatVerts.map((_, i) => i);
    }
    normals ??= smoothNormals(verts, index);
    let part = this.parts.get(o.slot);
    if (!part) this.parts.set(o.slot, (part = { pos: [], nor: [], col: [], bone: [], weight: [], index: [] }));
    const base = part.pos.length / 3;
    const fixed = typeof o.paint === 'string' ? new Color(o.paint) : null;
    verts.forEach((v, i) => {
      const nn = normals![i]!;
      part.pos.push(v.x, v.y, v.z);
      part.nor.push(nn.x, nn.y, nn.z);
      const c = fixed ?? (o.paint as (p: Vector3, n: Vector3) => Color)(v, nn);
      part.col.push(c.r, c.g, c.b);
      const w = typeof o.bind === 'string' ? ([[o.bind, 1]] as [string, number][]) : o.bind(v);
      const top = w.length > 4 ? [...w].sort((x, y) => y[1] - x[1]).slice(0, 4) : w;
      const sum = top.reduce((s, x) => s + x[1], 0) || 1;
      for (let k = 0; k < 4; k++) {
        const e = top[k];
        part.bone.push(e ? this.order.get(e[0])! : 0);
        part.weight.push(e ? e[1] / sum : 0);
      }
    });
    for (const i of index) part.index.push(base + i);
  }

  finish(): ModelData {
    const slots = SLOTS.filter((s) => this.parts.has(s));
    const pos: number[] = [];
    const nor: number[] = [];
    const col: number[] = [];
    const bone: number[] = [];
    const weight: number[] = [];
    const index: number[] = [];
    const geometry = new BufferGeometry();
    // 0 gives off light, 1 body, 2 arms: arms swing, so they must not leave a baked shadow on the coat
    const lit: number[] = [];
    const swings = this.bones.map((x) => /Arm|hand|fing|thumb/.test(x.name));
    slots.forEach((slot, g) => {
      const p = this.parts.get(slot)!;
      const base = pos.length / 3;
      geometry.addGroup(index.length, p.index.length, g);
      for (const i of p.index) index.push(base + i);
      append(pos, p.pos);
      append(nor, p.nor);
      append(col, p.col);
      append(bone, p.bone);
      append(weight, p.weight);
      for (let i = 0; i < p.pos.length / 3; i++) lit.push(slot === 'glow' || slot === 'veil' ? 0 : swings[p.bone[i * 4]!] ? 2 : 1);
    });
    shadeCreases(pos, nor, col, index, lit);
    geometry.setIndex(index);
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(bone), 4));
    geometry.setAttribute('skinWeight', new BufferAttribute(new Float32Array(weight), 4));
    geometry.computeBoundingSphere();
    // room for arms thrown out and bodies leaning
    const sphere = geometry.boundingSphere!.clone();
    sphere.radius *= 1.5;
    return { geometry, bones: this.bones, slots, sphere };
  }
}

type V2 = [number, number];

function append(to: number[], from: number[]): void {
  for (const v of from) to.push(v);
}

function center(verts: Vector3[], from: number, count: number): Vector3 {
  const c = new Vector3();
  for (let i = 0; i < count; i++) c.add(verts[from + i]!);
  return c.divideScalar(count);
}

function smoothNormals(verts: Vector3[], index: number[]): Vector3[] {
  const out = verts.map(() => new Vector3());
  const e1 = new Vector3();
  const e2 = new Vector3();
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
    e1.copy(verts[b]!).sub(verts[a]!);
    e2.copy(verts[c]!).sub(verts[a]!).crossVectors(e1, e2);
    out[a]!.add(e2);
    out[b]!.add(e2);
    out[c]!.add(e2);
  }
  return out.map((v) => (v.lengthSq() > 0 ? v.normalize() : v.set(0, 1, 0)));
}

/** Directions a crease check looks in, spread evenly over the sphere. */
const LOOK: V3[] = Array.from({ length: 26 }, (_, i) => {
  const y = 1 - ((i + 0.5) / 26) * 2;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.39996;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

/**
 * Darkens every spot that other parts of the body crowd in on: under the arms, inside a collar, between plates.
 * The body is filled into a coarse grid once, and each vertex looks out through it.
 */
function shadeCreases(pos: number[], nor: number[], col: number[], index: number[], lit: number[]): void {
  const count = pos.length / 3;
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) {
    const k = (i % 3) as 0 | 1 | 2;
    lo[k] = Math.min(lo[k], pos[i]!);
    hi[k] = Math.max(hi[k], pos[i]!);
  }
  const cell = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 52;
  const dim = [0, 1, 2].map((k) => Math.ceil((hi[k as 0]! - lo[k as 0]!) / cell) + 3) as V3;
  const grid = new Uint8Array(dim[0] * dim[1] * dim[2]);
  const key = (x: number, y: number, z: number) => {
    const ix = Math.floor((x - lo[0]) / cell) + 1;
    const iy = Math.floor((y - lo[1]) / cell) + 1;
    const iz = Math.floor((z - lo[2]) / cell) + 1;
    if (ix < 0 || iy < 0 || iz < 0 || ix >= dim[0] || iy >= dim[1] || iz >= dim[2]) return -1;
    return ix + dim[0] * (iy + dim[1] * iz);
  };
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t]! * 3, index[t + 1]! * 3, index[t + 2]! * 3];
    if (!lit[a / 3]) continue;
    const span = Math.max(Math.abs(pos[a]! - pos[b]!), Math.abs(pos[a + 1]! - pos[b + 1]!), Math.abs(pos[a + 2]! - pos[b + 2]!), Math.abs(pos[a]! - pos[c]!), Math.abs(pos[a + 1]! - pos[c + 1]!), Math.abs(pos[a + 2]! - pos[c + 2]!));
    const n = Math.min(12, Math.max(1, Math.ceil(span / cell)));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const u = i / n;
        const v = j / n;
        const w = 1 - u - v;
        const k = key(pos[a]! * w + pos[b]! * u + pos[c]! * v, pos[a + 1]! * w + pos[b + 1]! * u + pos[c + 1]! * v, pos[a + 2]! * w + pos[b + 2]! * u + pos[c + 2]! * v);
        if (k >= 0) grid[k]! |= lit[a / 3]!;
      }
    }
  }
  for (let i = 0; i < count; i++) {
    if (!lit[i]) continue;
    const [nx, ny, nz] = [nor[i * 3]!, nor[i * 3 + 1]!, nor[i * 3 + 2]!];
    const [px, py, pz] = [pos[i * 3]! + nx * cell * 1.6, pos[i * 3 + 1]! + ny * cell * 1.6, pos[i * 3 + 2]! + nz * cell * 1.6];
    const sees = lit[i] === 2 ? 3 : 1;
    let shut = 0;
    let total = 0;
    for (const [dx, dy, dz] of LOOK) {
      const face = nx * dx + ny * dy + nz * dz;
      if (face < 0.3) continue;
      total += face;
      for (let k = 1; k <= 7; k++) {
        const g = key(px + dx * cell * k, py + dy * cell * k, pz + dz * cell * k);
        if (g >= 0 && grid[g]! & sees) {
          shut += face * (1 - k / 9);
          break;
        }
      }
    }
    const open = 1 - 0.78 * (total > 0 ? shut / total : 0);
    // undersides also get a little less sky
    const sky = 0.86 + 0.14 * smooth(-0.8, 0.5, ny);
    for (let k = 0; k < 3; k++) col[i * 3 + k]! *= open * sky;
  }
}
