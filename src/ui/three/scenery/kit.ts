import { BufferAttribute, BufferGeometry, Color, Euler, IcosahedronGeometry, Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { noise3, type V3 } from '../model/build';
import { LAYER, TILE_SIZE, type LayerName } from './textures';

/** What a piece is made of. The tint is the colour it reads as; the layer gives it grain, wear and relief. */
export interface Look {
  layer: LayerName;
  tint: string;
  /** Gives off its own light, stronger at night: windows and lanterns. */
  glow?: number;
  /** 0..1: how readily moss and damp settle on it. */
  moss?: number;
  /** Which way boards and beams run. */
  grain?: 0 | 1 | 2;
}

export interface BoxOpts {
  rot?: V3;
  /** Width of the worn edge, in metres. */
  bevel?: number;
  /** Shrinks (or widens) the top. */
  taper?: number;
}

const v = new Vector3();
const n = new Vector3();
const e1 = new Vector3();
const e2 = new Vector3();

/**
 * Builds still scenery: walls, roofs, beams, rocks. Everything lands in one geometry that shares one material,
 * so a whole house is a single draw. Sizes are metres and y = 0 is the ground.
 */
export class Builder {
  private pos: number[] = [];
  private nor: number[] = [];
  private uvs: number[] = [];
  private col: number[] = [];
  private surf: number[] = [];
  private index: number[] = [];
  private frame = new Matrix4();
  private spin = new Matrix3();
  private stack: Matrix4[] = [];
  private seed = 1;

  /** Repeatable 0..1 values, one after another. */
  rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  reseed(s: number): this {
    this.seed = (Math.floor(Math.abs(s) * 7919) % 2147483646) + 1;
    for (let i = 0; i < 3; i++) this.rnd();
    return this;
  }
  between(a: number, b: number): number {
    return a + (b - a) * this.rnd();
  }

  /** Runs `fn` with everything it adds moved, turned and scaled. */
  within(at: V3, rot: V3 | number, fn: () => void, scale: number | V3 = 1): this {
    this.stack.push(this.frame.clone());
    const r: V3 = typeof rot === 'number' ? [0, rot, 0] : rot;
    const s = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale);
    this.frame.multiply(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...r)), s));
    this.spin.getNormalMatrix(this.frame);
    fn();
    this.frame = this.stack.pop()!;
    this.spin.getNormalMatrix(this.frame);
    return this;
  }

  private vert(p: Vector3, normal: Vector3, tu: number, tv: number, c: Color, look: Look): number {
    v.copy(p).applyMatrix4(this.frame);
    n.copy(normal).applyMatrix3(this.spin).normalize();
    this.pos.push(v.x, v.y, v.z);
    this.nor.push(n.x, n.y, n.z);
    this.uvs.push(tu, tv);
    this.col.push(c.r, c.g, c.b);
    this.surf.push(LAYER[look.layer], look.glow ?? 0, look.moss ?? 0);
    return this.pos.length / 3 - 1;
  }

  /** Adds a triangle so that it faces along the normals of its corners. */
  private tri(a: number, b: number, c: number): void {
    const at = (i: number, to: Vector3) => to.set(this.pos[i * 3]!, this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]!);
    at(a, v);
    at(b, e1).sub(v);
    at(c, e2).sub(v);
    e1.cross(e2);
    const k = (i: number, j: number) => this.nor[i * 3 + j]!;
    const face = e1.x * (k(a, 0) + k(b, 0) + k(c, 0)) + e1.y * (k(a, 1) + k(b, 1) + k(c, 1)) + e1.z * (k(a, 2) + k(b, 2) + k(c, 2));
    if (face >= 0) this.index.push(a, b, c);
    else this.index.push(a, c, b);
  }

  /** The tint of one piece, a little lighter or darker than its neighbours. */
  private shade(look: Look, vary: number): Color {
    return new Color(look.tint).multiplyScalar(1 + (this.rnd() - 0.5) * vary);
  }

  /** A block with worn edges, given by its centre and full size. */
  box(c: V3, s: V3, look: Look, o: BoxOpts = {}): this {
    const half: V3 = [s[0] / 2, s[1] / 2, s[2] / 2];
    const bevel = Math.min(o.bevel ?? 0.015, half[0] * 0.45, half[1] * 0.45, half[2] * 0.45);
    const size = TILE_SIZE[look.layer];
    const g = look.grain ?? 1;
    const color = this.shade(look, 0.16);
    const [ou, ov] = [this.rnd(), this.rnd()];
    const q = o.rot ? new Quaternion().setFromEuler(new Euler(...o.rot)) : null;
    const ids: number[] = [];
    const p = new Vector3();
    const dir = new Vector3();
    for (let axis = 0; axis < 3; axis++) {
      for (let k = 0; k < 8; k++) {
        const sign: V3 = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1];
        const at = [0, 1, 2].map((i) => sign[i]! * (half[i]! - (i === axis ? 0 : bevel))) as V3;
        if (o.taper !== undefined && sign[1] > 0) {
          at[0] *= o.taper;
          at[2] *= o.taper;
        }
        // boards run along their grain; the other direction goes round the piece
        const along = axis === g ? (g + 1) % 3 : g;
        const across = 3 - axis - along;
        const tu = (at[across]! + (axis === 0 ? half[0] * sign[0] : 0)) / size + ou;
        const tv = at[along]! / size + ov;
        p.set(...at);
        dir.set(axis === 0 ? sign[0] : 0, axis === 1 ? sign[1] : 0, axis === 2 ? sign[2] : 0);
        if (q) {
          p.applyQuaternion(q);
          dir.applyQuaternion(q);
        }
        p.x += c[0];
        p.y += c[1];
        p.z += c[2];
        ids.push(this.vert(p, dir, tu, tv, color, look));
      }
    }
    const id = (axis: number, k: number) => ids[axis * 8 + k]!;
    for (let a = 0; a < 3; a++) {
      const [b, d] = [1 << ((a + 1) % 3), 1 << ((a + 2) % 3)];
      for (const s0 of [0, 1 << a]) {
        this.tri(id(a, s0), id(a, s0 | b), id(a, s0 | b | d));
        this.tri(id(a, s0), id(a, s0 | b | d), id(a, s0 | d));
      }
      if (bevel < 0.002) continue;
      // the worn edge between this side and the next one round
      const nx = (a + 1) % 3;
      for (const sa of [0, 1 << a]) {
        for (const sb of [0, b]) {
          this.tri(id(a, sa | sb), id(a, sa | sb | d), id(nx, sa | sb | d));
          this.tri(id(a, sa | sb), id(nx, sa | sb | d), id(nx, sa | sb));
        }
      }
    }
    if (bevel >= 0.002) for (let k = 0; k < 8; k++) this.tri(id(0, k), id(1, k), id(2, k));
    return this;
  }

  /** A beam from one point to another. */
  beam(a: V3, b: V3, w: number, h: number, look: Look, bevel = 0.02): this {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
    const r = new Euler().setFromQuaternion(q);
    return this.box([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [w, len, h], { ...look, grain: 1 }, { rot: [r.x, r.y, r.z], bevel });
  }

  /** A round limb along a path: trunks, pillars, ropes, rails. */
  tube(path: V3[], radii: number[], look: Look, o: { seg?: number; caps?: [Look | null, Look | null]; bump?: [number, number]; flare?: (a: number, t: number) => number } = {}): this {
    const seg = o.seg ?? 8;
    const pts = path.map((p) => new Vector3(...p));
    const tan = pts.map((_, i) => pts[Math.min(pts.length - 1, i + 1)]!.clone().sub(pts[Math.max(0, i - 1)]!).normalize());
    const front = Math.abs(tan[0]!.z) > 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
    const size = TILE_SIZE[look.layer];
    const turns = Math.max(1, Math.round((Math.max(...radii) * Math.PI * 2) / size));
    const color = this.shade(look, 0.12);
    const off = this.rnd();
    let along = 0;
    let before: number[] = [];
    pts.forEach((p, i) => {
      if (i > 0) along += p.distanceTo(pts[i - 1]!);
      const t = tan[i]!;
      front.addScaledVector(t, -front.dot(t)).normalize();
      const side = new Vector3().crossVectors(t, front);
      const slope = i === 0 ? radii[1]! - radii[0]! : radii[i]! - radii[i - 1]!;
      const run = i === 0 ? pts[1]!.distanceTo(p) : p.distanceTo(pts[i - 1]!);
      const row: number[] = [];
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        const d = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(front, Math.sin(a));
        let r = radii[i]! * (o.flare ? o.flare(a, i / (pts.length - 1)) : 1);
        if (o.bump) r *= 1 + (noise3(p.x * o.bump[1] + d.x * 1.3 + 5, p.y * o.bump[1] + d.y * 1.3 + 9, p.z * o.bump[1] + d.z * 1.3) - 0.5) * 2 * o.bump[0];
        row.push(this.vert(p.clone().addScaledVector(d, r), d.clone().addScaledVector(t, -slope / Math.max(0.01, run)).normalize(), (j / seg) * turns + off, along / size + off, color, look));
      }
      for (let j = 0; j < seg && before.length; j++) {
        this.tri(before[j]!, before[j + 1]!, row[j + 1]!);
        this.tri(before[j]!, row[j + 1]!, row[j]!);
      }
      before = row;
    });
    [0, 1].forEach((end) => {
      const cap = o.caps?.[end as 0 | 1];
      if (!cap) return;
      const i = end ? pts.length - 1 : 0;
      const t = tan[i]!.clone().multiplyScalar(end ? 1 : -1);
      const f = new Vector3(Math.abs(t.y) > 0.8 ? 1 : 0, Math.abs(t.y) > 0.8 ? 0 : 1, 0).addScaledVector(t, 0);
      f.addScaledVector(t, -f.dot(t)).normalize();
      const s = new Vector3().crossVectors(t, f);
      const c = this.shade(cap, 0.1);
      const mid = this.vert(pts[i]!, t, 0.5, 0.5, c, cap);
      const rim: number[] = [];
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        rim.push(this.vert(pts[i]!.clone().addScaledVector(s, Math.cos(a) * radii[i]!).addScaledVector(f, Math.sin(a) * radii[i]!), t, 0.5 + Math.cos(a) * 0.48, 0.5 + Math.sin(a) * 0.48, c, cap));
      }
      for (let j = 0; j < seg; j++) this.tri(mid, rim[j]!, rim[j + 1]!);
    });
    return this;
  }

  /**
   * A curved sheet from a grid of points. `uv` gives its texture position in metres.
   * `hole` leaves cells out; `under` adds the same sheet facing the other way, pushed in by that much.
   */
  sheet(nu: number, nv: number, at: (u: number, t: number) => V3, look: Look, o: { uv: (u: number, t: number) => [number, number]; hole?: (i: number, j: number) => boolean; under?: number; underLook?: Look; paint?: (p: Vector3, u: number, t: number) => string; toward?: V3; even?: boolean }): this {
    const pts: Vector3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(new Vector3(...at(i / nu, j / nv)));
    const w = nu + 1;
    const normals = pts.map((_, k) => {
      const i = k % w;
      const j = Math.floor(k / w);
      const du = pts[j * w + Math.min(nu, i + 1)]!.clone().sub(pts[j * w + Math.max(0, i - 1)]!);
      const dv = pts[Math.min(nv, j + 1) * w + i]!.clone().sub(pts[Math.max(0, j - 1) * w + i]!);
      if (du.lengthSq() < 1e-8) du.copy(pts[Math.max(0, j - 1) * w + nu]!).sub(pts[Math.max(0, j - 1) * w]!);
      const c = du.cross(dv).normalize();
      return c.lengthSq() < 0.5 ? new Vector3(0, 1, 0) : c;
    });
    if (o.toward) {
      const out = new Vector3(...o.toward);
      const sum = normals.reduce((s, q) => s + q.dot(out), 0);
      if (sum < 0) normals.forEach((q) => q.negate());
    }
    const size = TILE_SIZE[look.layer];
    const base = this.shade(look, o.even ? 0 : 0.1);
    const c = new Color();
    const lay = (face: 1 | -1, l: Look, push: number) => {
      const ids = pts.map((p, k) => {
        const [i, j] = [k % w, Math.floor(k / w)];
        const [mu, mv] = o.uv(i / nu, j / nv);
        const nn = normals[k]!.clone().multiplyScalar(face);
        const tone = o.paint ? c.set(o.paint(p, i / nu, j / nv)) : face > 0 ? base : c.set(l.tint);
        return this.vert(p.clone().addScaledVector(normals[k]!, -push), nn, mu / size, mv / size, tone, l);
      });
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
          if (o.hole?.(i, j)) continue;
          const a = j * w + i;
          this.tri(ids[a]!, ids[a + 1]!, ids[a + w + 1]!);
          this.tri(ids[a]!, ids[a + w + 1]!, ids[a + w]!);
        }
      }
    };
    lay(1, look, 0);
    if (o.under !== undefined) lay(-1, o.underLook ?? look, o.under);
    return this;
  }

  /** A flat many-sided plate in the x-y plane, given thickness along z: gable ends, arches, headstones. */
  plate(outline: [number, number][], z: number, thick: number, look: Look): this {
    const size = TILE_SIZE[look.layer];
    const c = this.shade(look, 0.12);
    const [ou, ov] = [this.rnd(), this.rnd()];
    const p = new Vector3();
    for (const s of [1, -1]) {
      const dir = new Vector3(0, 0, s);
      const ids = outline.map(([x, y]) => this.vert(p.set(x, y, z + (s * thick) / 2), dir, x / size + ou, y / size + ov, c, look));
      for (let i = 1; i < ids.length - 1; i++) this.tri(ids[0]!, ids[i]!, ids[i + 1]!);
    }
    let run = 0;
    const mid = outline.reduce((m, q) => [m[0] + q[0] / outline.length, m[1] + q[1] / outline.length], [0, 0]);
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length]!;
      const dir = new Vector3(b[1] - a[1], a[0] - b[0], 0).normalize();
      if (dir.x * (a[0] - mid[0]!) + dir.y * (a[1] - mid[1]!) < 0) dir.negate();
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ids = [a, b].flatMap((q, k) => [1, -1].map((s) => this.vert(p.set(q[0], q[1], z + (s * thick) / 2), dir, (s * thick) / 2 / size + ou, (run + k * len) / size + ov, c, look)));
      run += len;
      this.tri(ids[0]!, ids[1]!, ids[3]!);
      this.tri(ids[0]!, ids[3]!, ids[2]!);
    });
    return this;
  }

  /** A boulder: a ball beaten out of shape. */
  rock(c: V3, s: V3, look: Look, o: { seed?: number; detail?: number; rough?: number; facet?: number } = {}): this {
    const ball = new IcosahedronGeometry(1, o.detail ?? 1);
    const at = ball.getAttribute('position');
    const seed = o.seed ?? this.rnd() * 90;
    const rough = o.rough ?? 0.42;
    const size = TILE_SIZE[look.layer];
    const color = this.shade(look, 0.24);
    const pts: Vector3[] = [];
    const sum = new Map<string, Vector3>();
    const key = (q: Vector3) => `${q.x.toFixed(3)},${q.y.toFixed(3)},${q.z.toFixed(3)}`;
    for (let i = 0; i < at.count; i++) {
      const d = new Vector3().fromBufferAttribute(at, i);
      const k = 1 - rough / 2 + rough * noise3(d.x * 1.5 + seed, d.y * 1.5 + seed * 1.7, d.z * 1.5 + seed * 0.6) + (noise3(d.x * 4 + seed, d.y * 4, d.z * 4) - 0.5) * rough * 0.4;
      pts.push(new Vector3(d.x * s[0] * k, d.y * s[1] * k, d.z * s[2] * k));
    }
    ball.dispose();
    const faces: Vector3[] = [];
    for (let i = 0; i < pts.length; i += 3) {
      const f = pts[i + 1]!.clone().sub(pts[i]!).cross(pts[i + 2]!.clone().sub(pts[i]!));
      faces.push(f.clone().normalize());
      for (let k = 0; k < 3; k++) {
        const id = key(pts[i + k]!);
        sum.set(id, (sum.get(id) ?? new Vector3()).add(f));
      }
    }
    const spot = new Vector3();
    const facet = o.facet ?? 0.45;
    for (let i = 0; i < pts.length; i += 3) {
      const f = faces[i / 3]!;
      const [ax, ay, az] = [Math.abs(f.x), Math.abs(f.y), Math.abs(f.z)];
      const ids = [0, 1, 2].map((k) => {
        const q = pts[i + k]!;
        const [mu, mv] = ay > ax && ay > az ? [q.x, q.z] : ax > az ? [q.z, q.y] : [q.x, q.y];
        const nn = sum.get(key(q))!.clone().normalize().lerp(f, facet).normalize();
        return this.vert(spot.set(q.x + c[0], q.y + c[1], q.z + c[2]), nn, mu / size + seed, mv / size + seed, color, look);
      });
      this.tri(ids[0]!, ids[1]!, ids[2]!);
    }
    return this;
  }

  finish(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('surf', new BufferAttribute(new Float32Array(this.surf), 3));
    g.setIndex(this.pos.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(this.index), 1) : new BufferAttribute(new Uint16Array(this.index), 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** Builds a geometry from a recipe. */
export function build(seed: number, fn: (b: Builder) => void): BufferGeometry {
  const b = new Builder().reseed(seed);
  fn(b);
  return b.finish();
}

const kept = new Map<string, BufferGeometry>();
/** Builds a geometry the first time it is asked for and keeps it: the land never changes shape. */
export function once(key: string, seed: number, fn: (b: Builder) => void): BufferGeometry {
  let g = kept.get(key);
  if (!g) kept.set(key, (g = build(seed, fn)));
  return g;
}
