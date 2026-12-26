import { Color, CylinderGeometry, DodecahedronGeometry, Euler, OctahedronGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { both, grade, lerp, ModelBuilder, noise3, rnd, smooth, type Bind, type Paint, type Slot, type V3 } from '../model/build';
import { ripple } from '../model/motion';
import type { Dangle } from '../model/rig';
import { arms, done, eye, horn, legs, mottled, skeleton, teeth, type Frame } from './blights';
import { tail, type BipedModel } from './human';

/** The great blights. Each is built at its true size, in metres. */

interface Drape {
  name: string;
  parent: string;
  /** How many strands of bones carry the cloth, and how many links each has. */
  strands: number;
  links: number;
  a0: number;
  a1: number;
  from: (a: number) => V3;
  to: (a: number) => V3;
  slot: Slot;
  paint: Paint;
  /** Depth of the folds, and how far the hem is torn. */
  fold: number;
  ragged: number;
  stiff?: number;
  drag?: number;
}

/** A large hanging cloth: folds run down it, its hem is torn, and it swings strand by strand. */
function drape(b: ModelBuilder, dangles: Dangle[], o: Drape): void {
  const mix = (p: V3, q: V3, t: number): V3 => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
  const names: string[][] = [];
  for (let i = 0; i < o.strands; i++) {
    const a = lerp(o.a0, o.a1, (i + 0.5) / o.strands);
    const chain: string[] = [];
    for (let k = 0; k < o.links; k++) {
      const n = `${o.name}${i}_${k}`;
      b.bone(n, k ? chain[k - 1]! : o.parent, mix(o.from(a), o.to(a), k / o.links));
      chain.push(n);
    }
    names.push(chain);
    dangles.push({ bones: chain, stiff: o.stiff ?? 34, drag: o.drag ?? 0.55 });
  }
  const bind: Bind = (p) => {
    let a = Math.atan2(p.x, p.z);
    while (a < o.a0 - 0.2) a += Math.PI * 2;
    while (a > o.a1 + 0.2) a -= Math.PI * 2;
    const f = Math.max(0, Math.min(o.strands - 1, ((a - o.a0) / (o.a1 - o.a0)) * o.strands - 0.5));
    const i = Math.min(o.strands - 1, Math.floor(f));
    const j = Math.min(o.strands - 1, i + 1);
    const side = f - i;
    const v = Math.max(0, Math.min(0.999, (o.from(a)[1] - p.y) / Math.max(0.01, o.from(a)[1] - o.to(a)[1])));
    if (v < 0.03) return [[o.parent, 1]];
    const l = v * o.links;
    const k = Math.min(o.links - 1, Math.floor(l));
    const w = k > 0 ? 1 - smooth(0, 0.55, l - k) * 0.5 - 0.5 * smooth(0, 0.2, l - k) : 0;
    const out: [string, number][] = [];
    for (const [c, cw] of [
      [names[i]!, 1 - side],
      [names[j]!, side],
    ] as const) {
      if (cw < 0.01) continue;
      out.push([c[k]!, cw * (1 - w)]);
      if (w > 0.01) out.push([c[k - 1]!, cw * w]);
    }
    return out;
  };
  const turns = Math.round(((o.a1 - o.a0) / Math.PI) * 9);
  b.sheet(Math.max(18, o.strands * 7), 18, (u, v) => {
    const a = lerp(o.a0, o.a1, u);
    const p = mix(o.from(a), o.to(a), v);
    const k = 1 + o.fold * v * Math.sin(u * turns * Math.PI * 2 + Math.sin(u * 17) * 0.8);
    const tear = o.ragged * smooth(0.72, 1, v) * (noise3(u * 26, 3, 7) - 0.35 + 0.6 * (noise3(u * 70, 9, 1) - 0.5));
    return [p[0] * k, p[1] + tear, p[2] * k];
  }, { slot: o.slot, paint: o.paint, bind, thick: 0.02 });
}

type Shell = { y: number; rx: number; rz: number; x?: number; z?: number }[];

/** Slabs of rock laid over a surface in a loose brick pattern; the fire under it shows between them. */
function crust(b: ModelBuilder, shell: Shell, rows: number, size: number, paint: Paint, bind: Bind, seed = 0, gap = 0.9): void {
  const at = (v: number) => {
    const f = v * (shell.length - 1);
    const i = Math.min(shell.length - 2, Math.floor(f));
    const [p, q] = [shell[i]!, shell[i + 1]!];
    const t = f - i;
    return { y: lerp(p.y, q.y, t), rx: lerp(p.rx, q.rx, t), rz: lerp(p.rz, q.rz, t), x: lerp(p.x ?? 0, q.x ?? 0, t), z: lerp(p.z ?? 0, q.z ?? 0, t) };
  };
  const up = new Vector3(0, 1, 0);
  for (let row = 0; row < rows; row++) {
    const v = (row + 0.5) / rows;
    const c = at(v);
    const n = Math.max(4, Math.round(((c.rx + c.rz) * Math.PI) / (size * 1.72)));
    for (let i = 0; i < n; i++) {
      const id = seed + row * 40 + i;
      const a = ((i + (row % 2) * 0.5 + (rnd(id, 1) - 0.5) * 0.3) / n) * Math.PI * 2;
      const lean = (at(Math.min(1, v + 0.06)).rx - at(Math.max(0, v - 0.06)).rx) / ((shell[shell.length - 1]!.y - shell[0]!.y) * 0.12 || 1);
      const normal = new Vector3(Math.sin(a), -lean * 0.8, Math.cos(a)).normalize();
      const r = size * (0.88 + rnd(id, 2) * 0.32);
      const slab = new CylinderGeometry(r * 0.72, r * gap, size * (0.45 + rnd(id, 3) * 0.4), 5 + (id % 2), 1);
      slab.rotateY(rnd(id, 4) * 6);
      const e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(up, normal));
      b.add(slab, { slot: 'stone', paint, bind, at: [c.x + Math.sin(a) * c.rx, c.y + (rnd(id, 5) - 0.5) * size * 0.3, c.z + Math.cos(a) * c.rz], rot: [e.x, e.y, e.z], flat: true, bump: [size * 0.08, 6] });
    }
  }
}

/** Pyre, the smouldering blight: a mountain of cooled lava that never quite cooled. */
export function buildPyre(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 1.5, hipX: 0.46, knee: 0.85, ankle: 0.2, spine: 1.8, chest: 2.35, neck: 3.1, head: 3.18, shoulderX: 1.08, shoulder: 2.92, elbow: 2.05, wrist: 1.25 };
  skeleton(b, f);
  const lava: Paint = (p) => new Color('#ff4a0a').lerp(new Color('#ffc04a'), smooth(0.42, 0.78, noise3(p.x * 3, p.y * 3 + 4, p.z * 3)));
  const basalt: Paint = (p, n) => new Color('#2b2523').lerp(new Color('#4e423c'), smooth(0.3, 0.8, noise3(p.x * 5, p.y * 5, p.z * 5)) * 0.6 + Math.max(0, n.y) * 0.4);
  const body = b.chain(['hips', 'spine', 'chest'], 0.2);
  const torso: Shell = [{ y: 1.3, rx: 0.5, rz: 0.44 }, { y: 1.6, rx: 0.62, rz: 0.54 }, { y: 1.95, rx: 0.62, rz: 0.55 }, { y: 2.45, rx: 0.86, rz: 0.66 }, { y: 2.85, rx: 0.92, rz: 0.6, z: -0.06 }, { y: 3.15, rx: 0.58, rz: 0.42, z: -0.1 }];
  b.loft(torso.map((r) => ({ p: [0, r.y, r.z ?? 0] as V3, r: [r.rx, r.rz] as [number, number] })), { slot: 'glow', paint: lava, bind: body, seg: 24, sub: 3 });
  crust(b, torso, 9, 0.185, basalt, body, 1);
  both((s, T) => {
    const x = s * f.shoulderX;
    const lx = s * f.hipX;
    const armBind = b.chain([`upperArm${T}`, `foreArm${T}`, `hand${T}`], 0.1);
    const legBind = b.chain([`thigh${T}`, `shin${T}`, `foot${T}`], 0.09);
    const arm: Shell = [{ y: 3.0, rx: 0.3, rz: 0.32, x }, { y: 2.6, rx: 0.3, rz: 0.3, x }, { y: 2.1, rx: 0.21, rz: 0.22, x }, { y: 1.75, rx: 0.32, rz: 0.33, x }, { y: 1.3, rx: 0.33, rz: 0.34, x }];
    const leg: Shell = [{ y: 1.55, rx: 0.34, rz: 0.35, x: lx }, { y: 1.15, rx: 0.33, rz: 0.33, x: lx }, { y: 0.85, rx: 0.23, rz: 0.24, x: lx }, { y: 0.5, rx: 0.3, rz: 0.3, x: lx }, { y: 0.15, rx: 0.3, rz: 0.32, x: lx }];
    for (const [shell, bind, seed] of [
      [arm, armBind, 400],
      [leg, legBind, 800],
    ] as const) {
      b.loft(shell.map((r) => ({ p: [r.x!, r.y, 0] as V3, r: [r.rx * 0.94, r.rz * 0.94] as [number, number] })), { slot: 'glow', paint: lava, bind, seg: 14, sub: 3 });
      crust(b, shell, 7, 0.14, basalt, bind, seed + (s > 0 ? 0 : 200));
    }
    // fists like boulders
    b.add(new DodecahedronGeometry(0.36, 1), { slot: 'stone', paint: basalt, bind: `hand${T}`, at: [x, 1.0, 0.02], scale: [0.9, 0.95, 1.05], flat: true, bump: [0.05, 5] });
    for (let i = 0; i < 4; i++) {
      b.add(new DodecahedronGeometry(0.125, 0), { slot: 'stone', paint: basalt, bind: `hand${T}`, at: [x + s * 0.06, 0.78, -0.2 + i * 0.14], scale: [1, 1.25, 0.9], flat: true, rot: [i, 0, i * 2] });
      b.add(new SphereGeometry(0.075, 8, 6), { slot: 'glow', paint: lava, bind: `hand${T}`, at: [x + s * 0.04, 0.9, -0.2 + i * 0.14] });
    }
    b.add(new DodecahedronGeometry(0.33, 1), { slot: 'stone', paint: basalt, bind: `foot${T}`, at: [lx, 0.16, 0.14], scale: [1, 0.55, 1.45], flat: true, bump: [0.04, 6] });
    // shoulders: slag thrown up in spires
    for (let i = 0; i < 6; i++) horn(b, `upperArm${T}`, [[s * (0.9 + (i % 3) * 0.14), 2.98, -0.2 + Math.floor(i / 3) * 0.32], [s * (1.02 + (i % 3) * 0.16), 3.28 + rnd(i, 3) * 0.2, -0.26 + Math.floor(i / 3) * 0.3], [s * (1.08 + (i % 3) * 0.2), 3.55 + rnd(i, 4) * 0.35, -0.36 + Math.floor(i / 3) * 0.3]], 0.13, grade(3.0, '#2b2523', 3.8, '#ff6a1a'));
  });
  // the head: a low helm of stone, jaw full of fire
  b.add(new SphereGeometry(0.27, 18, 14), { slot: 'glow', paint: lava, bind: 'head', at: [0, 3.38, 0.16] });
  b.loft([{ p: [0, 3.36, -0.22], r: [0.28, 0.24] }, { p: [0, 3.46, 0.02], r: [0.37, 0.28] }, { p: [0, 3.46, 0.24], r: [0.34, 0.18] }, { p: [0, 3.42, 0.4], r: [0.24, 0.1] }], { slot: 'stone', paint: basalt, bind: 'head', seg: 12, sub: 2, flat: true, bump: [0.1, 6], front: [0, 1, 0] });
  b.loft([{ p: [0, 3.14, -0.05], r: [0.3, 0.13] }, { p: [0, 3.1, 0.22], r: [0.33, 0.12] }, { p: [0, 3.14, 0.42], r: [0.22, 0.08] }], { slot: 'stone', paint: basalt, bind: 'jaw', seg: 11, sub: 2, flat: true, bump: [0.1, 6], front: [0, 1, 0] });
  teeth(b, 'jaw', [0, 3.2, 0.16], 0.27, 0.24, 9, 0.13, true, '#5a4a42', 2);
  teeth(b, 'head', [0, 3.34, 0.18], 0.25, 0.22, 8, 0.1, false, '#5a4a42', 8);
  both((s) => {
    b.loft([{ p: [s * 0.05, 3.47, 0.42], r: 0.002 }, { p: [s * 0.14, 3.51, 0.385], r: 0.03 }, { p: [s * 0.25, 3.58, 0.27], r: 0.002 }], { slot: 'glow', paint: '#fff0b8', bind: 'head', seg: 7, sub: 3 });
    horn(b, 'head', [[s * 0.24, 3.58, 0.02], [s * 0.62, 3.72, -0.04], [s * 0.86, 4.02, 0.12], [s * 0.8, 4.4, 0.3]], 0.15, grade(3.6, '#1d1816', 4.3, '#ff7a22'), 'stone', 70);
  });
  // a mane of fire down the back
  const dangles: Dangle[] = [];
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + lerp(-1.1, 1.1, i / 8);
    const names = tail(b, `fire${i}`, i % 2 ? 'chest' : 'head', [Math.sin(a) * 0.3, 3.4 - (i % 2) * 0.3, Math.cos(a) * 0.3 - 0.1], 4, 0.3, [Math.sin(a) * 0.5, -0.35, Math.cos(a) * 0.8]);
    const pts = names.map((n) => b.at(n));
    const end = pts[3]!;
    b.loft([{ p: pts[0]!, r: 0.13 }, { p: pts[1]!, r: 0.17 }, { p: pts[2]!, r: 0.12 }, { p: end, r: 0.05 }, { p: [end[0] * 1.25, end[1] - 0.05, end[2] * 1.25], r: 0.003 }], { slot: 'veil', paint: (p) => new Color('#ffb040').lerp(new Color('#ff1e05'), smooth(0.4, 1.5, Math.hypot(p.x, p.z))), bind: b.chain(names, 0.12), seg: 9, sub: 3 });
    dangles.push({ bones: names, stiff: 30, drag: 1.2 });
  }
  return done(b, f, 4.1, { rim: '#ff7a2a', rimPower: 0.55, ember: '#ff8a3d', glow: 1.35 }, dangles, {
    weight: 1, lift: 0.13, footX: 0.55, splay: 0.3,
    carry: { hips: [0.1, 0, 0], spine: [0.14, 0, 0], chest: [0.2, 0, 0], neck: [-0.15, 0, 0], head: [-0.15, 0, 0], jaw: [0.14, 0, 0], upperArmL: [-0.15, 0, 0.2], upperArmR: [-0.15, 0, -0.2], foreArmL: [-0.55, 0, 0], foreArmR: [-0.55, 0, 0], off: [0, -0.1, 0] },
  });
}

/** Vesper, the shapeless: a tide of violet flesh that tries on faces and arms and keeps none of them. */
export function buildVesper(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 0.9, hipX: 0, knee: 0, ankle: 0, spine: 1.4, chest: 2.05, neck: 2.95, head: 3.2, shoulderX: 0.85, shoulder: 2.6, elbow: 1.65, wrist: 0.7 };
  b.bone('hips', null, [0, f.hip, 0]).bone('spine', 'hips', [0, f.spine, 0]).bone('chest', 'spine', [0, f.chest, 0]).bone('neck', 'chest', [0, f.neck, 0]).bone('head', 'neck', [0, f.head, 0]).bone('jaw', 'head', [0, 3.2, 0.05]);
  both((s, T) => {
    b.bone(`clav${T}`, 'chest', [s * 0.35, f.shoulder, 0]);
    b.bone(`upperArm${T}`, `clav${T}`, [s * f.shoulderX, f.shoulder, 0]).bone(`foreArm${T}`, `upperArm${T}`, [s * f.shoulderX, f.elbow, 0]).bone(`hand${T}`, `foreArm${T}`, [s * f.shoulderX, f.wrist, 0]);
  });
  const flesh: Paint = (p) => new Color('#4a2a6e').lerp(new Color('#1c0f30'), smooth(0.35, 0.7, noise3(p.x * 2.4, p.y * 2.4, p.z * 2.4))).lerp(new Color('#b46ac0'), smooth(0.62, 0.85, noise3(p.x * 4 + 9, p.y * 4, p.z * 4)) * 0.5);
  const body = b.chain(['hips', 'spine', 'chest', 'neck', 'head'], 0.24);
  b.loft([{ p: [0, 0.05, 0], r: [1.25, 1.2] }, { p: [0, 0.32, 0], r: [1.12, 1.08] }, { p: [0, 0.8, 0], r: [0.78, 0.74] }, { p: [0.05, 1.4, 0], r: [0.68, 0.62] }, { p: [0, 2.05, 0.02], r: [0.82, 0.68] }, { p: [0, 2.6, 0], r: [0.78, 0.56] }, { p: [0, 2.98, 0.02], r: [0.4, 0.36] }, { p: [0, 3.35, 0.06], r: [0.36, 0.38] }, { p: [0, 3.62, 0], r: [0.24, 0.27] }], {
    slot: 'ice', paint: flesh, bind: body, seg: 34, sub: 5, bump: [0.13, 2.4],
    sculpt: (d, _t, c) => 1 + 0.12 * Math.sin(Math.atan2(d.x, d.z) * 5 + c.y * 3) * smooth(1.7, 0.4, c.y),
  });
  arms(b, f, [0.3, 0.24, 0.17, 0.2, 0.16, 0.12], { slot: 'ice', paint: flesh, bump: [0.18, 4], claw: '#d9b8ff', clawSlot: 'glow', hand: 0.42, talon: 0.7, fingers: 5, seg: 14 });
  // tentacles from the tide it stands in
  const roots: string[][] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const high = i % 3 === 0;
    const start: V3 = high ? [Math.sin(a) * 0.5, 2.0, Math.cos(a) * 0.45] : [Math.sin(a) * 1.0, 0.3, Math.cos(a) * 0.95];
    const names = tail(b, `arm${i}_`, high ? 'chest' : 'hips', start, 6, 0.36, high ? [Math.sin(a) * 0.9, 0.3, Math.cos(a) * 0.6 - 0.4] : [Math.sin(a) * 0.95, 0.42, Math.cos(a) * 0.95]);
    const pts = names.map((n) => b.at(n));
    const end = pts[5]!;
    const d = pts[5]!.map((v, k) => v - pts[4]![k]!) as V3;
    b.loft([...pts.map((p, k) => ({ p, r: 0.19 - k * 0.026 })), { p: [end[0] + d[0], end[1] + d[1], end[2] + d[2]] as V3, r: 0.006 }], { slot: 'ice', paint: flesh, bind: b.chain(names, 0.16), seg: 10, sub: 4, bump: [0.12, 6] });
    for (let k = 1; k < 6; k++) b.add(new SphereGeometry(0.052 - k * 0.006, 8, 6), { slot: 'glow', paint: '#b58cff', bind: names[k]!, at: [pts[k]![0], pts[k]![1] - 0.14 + k * 0.02, pts[k]![2]] });
    roots.push(names);
  }
  // broken plates of porcelain it wears for a face, each split and set with a column of eyes
  const shard = (bind: Bind, at: V3, r: number, yaw: number, roll: number, eyes: number) => {
    const q = new Quaternion().setFromEuler(new Euler(0, yaw, roll));
    const on = (x: number, y: number, z: number): V3 => {
      const v = new Vector3(x * r, y * r, z * r).applyQuaternion(q);
      return [at[0] + v.x, at[1] + v.y, at[2] + v.z];
    };
    for (const s of [1, -1]) {
      // two halves that no longer meet
      b.sheet(8, 14, (u, v) => {
        const h = lerp(1.15, s > 0 ? -1.0 : -0.62, v);
        const w = Math.sqrt(Math.max(0, 1 - (h / 1.2) ** 2)) * (0.86 + 0.1 * Math.sin(v * 23 + s));
        const x = s * (0.1 + (s > 0 ? u : 1 - u) * w + 0.05 * Math.sin(v * 19));
        return on(x, h + s * 0.08, 0.52 - x * x * 0.55 - h * h * 0.12);
      }, { slot: 'skin', paint: (p) => new Color('#d9cfe4').lerp(new Color('#6b4a86'), smooth(0.5, 0.8, noise3(p.x * 9, p.y * 9, p.z * 9)) * 0.7), bind, thick: 0.03 });
    }
    for (let i = 0; i < eyes; i++) eye(b, bind, on(0.02 * (i % 2 ? 1 : -1), 0.62 - i * 0.5, 0.42), r * (0.2 - i * 0.02), i % 2 ? '#ff8ad8' : '#c79aff', new Vector3(0, 0, 1).applyQuaternion(q).toArray() as V3, { paint: '#6a3f8a', slot: 'skin' });
  };
  shard('head', [0, 3.36, 0.33], 0.38, 0, 0.06, 3);
  shard(body, [0.46, 2.35, 0.54], 0.27, 0.6, -0.5, 2);
  shard(body, [-0.36, 1.7, 0.56], 0.24, -0.5, 0.7, 1);
  // and eyes everywhere else
  for (let i = 0; i < 13; i++) {
    const y = lerp(0.6, 2.9, rnd(i, 1));
    const a = lerp(-2.4, 2.4, rnd(i, 2));
    const r = y > 1.8 ? 0.74 : 0.74 + (1.8 - y) * 0.12;
    eye(b, body, [Math.sin(a) * r, y, Math.cos(a) * r * 0.86], 0.05 + rnd(i, 3) * 0.075, i % 3 ? '#b58cff' : '#ff8ad8', [Math.sin(a), 0, Math.cos(a) + 0.4], { paint: '#6a3f8a', slot: 'skin' });
  }
  return done(b, f, 3.9, { rim: '#c79aff', rimPower: 0.8, ember: '#b58cff', wobble: 0.05 }, [], {
    weight: 1,
    carry: { chest: [0.1, 0, 0], head: [-0.05, 0, 0], upperArmL: [-0.3, 0, 0.35], upperArmR: [-0.3, 0, -0.35], foreArmL: [-0.6, 0, 0], foreArmR: [-0.6, 0, 0] },
    live: (rig, t) => {
      roots.forEach((r, i) => {
        ripple(rig, r, t + i * 1.7, 1.7, 0.3, 0.6, 'x');
        ripple(rig, r, t + i * 2.3, 1.2, 0.28, 0.7, 'z');
      });
      rig.add('hips', Math.sin(t * 0.9) * 0.05, 0, Math.sin(t * 0.7) * 0.07);
      rig.add('spine', 0, Math.sin(t * 0.6) * 0.12, Math.sin(t * 0.8 + 1) * 0.08);
    },
  });
}

/** Hrimm, the frozen shepherd: a gaunt giant in a cloak of rime, wearing the skull of its own ram. */
export function buildHrimm(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 2.45, hipX: 0.34, knee: 1.35, ankle: 0.2, spine: 2.75, chest: 3.3, neck: 4.3, head: 4.45, shoulderX: 0.86, shoulder: 4.1, elbow: 3.05, wrist: 2.05 };
  skeleton(b, f);
  const ice: Paint = (p) => new Color('#b8e4f6').lerp(new Color('#3c779c'), smooth(0.32, 0.78, noise3(p.x * 2.2, p.y * 2.2, p.z * 2.2)));
  const bone = mottled('#d9d2c0', '#8d8674', 5);
  const wool: Paint = (p) => new Color('#55687a').lerp(new Color('#dcecf4'), smooth(0.45, 0.8, noise3(p.x * 5, p.y * 3, p.z * 5)) * 0.8);
  const body = b.chain(['hips', 'spine', 'chest', 'neck'], 0.2);
  b.loft([{ p: [0, 2.2, 0], r: [0.36, 0.3] }, { p: [0, 2.5, 0], r: [0.46, 0.36] }, { p: [0, 2.85, 0], r: [0.33, 0.27] }, { p: [0, 3.45, 0], r: [0.58, 0.42] }, { p: [0, 3.95, -0.04], r: [0.66, 0.38] }, { p: [0, 4.25, -0.04], r: [0.3, 0.24] }, { p: [0, 4.5, 0], r: 0.18 }], { slot: 'ice', paint: ice, bind: body, seg: 11, sub: 2, flat: true, bump: [0.1, 3], sculpt: (d, _t, c) => 1 + 0.06 * Math.sin(c.y * 30) * Math.max(0, d.z) * smooth(3.0, 3.2, c.y) });
  b.loft([{ p: [0, 3.2, 0.1], r: 0.1 }, { p: [0, 3.6, 0.24], r: 0.22 }, { p: [0, 3.95, 0.12], r: 0.08 }], { slot: 'glow', paint: '#8fe0ff', bind: 'chest', seg: 6, sub: 1, flat: true });
  arms(b, f, [0.2, 0.19, 0.12, 0.16, 0.12, 0.09], { slot: 'ice', paint: ice, flat: true, bump: [0.12, 4], claw: '#eafaff', clawSlot: 'ice', hand: 0.36, talon: 0.9, seg: 8 });
  legs(b, f, [0.3, 0.27, 0.17, 0.19, 0.13], { slot: 'ice', paint: ice, flat: true, bump: [0.12, 4], foot: 0.5, toes: 2, claw: '#eafaff', seg: 8 });
  const dangles: Dangle[] = [];
  // the cloak: from the shoulders, open at the front, hung with icicles
  drape(b, dangles, { name: 'cloak', parent: 'chest', strands: 7, links: 4, a0: 0.75, a1: Math.PI * 2 - 0.75, slot: 'cloth', fold: 0.07, ragged: 0.7, drag: 0.4,
    from: (a) => [Math.sin(a) * 0.98, 4.12 + Math.cos(a) * -0.06, Math.cos(a) * 0.52 - 0.08], to: (a) => [Math.sin(a) * 1.35, 0.62, Math.cos(a) * 1.15 - 0.3],
    paint: (p) => new Color('#33475a').lerp(new Color('#a8c8dc'), smooth(2.2, 0.6, p.y) * 0.8).lerp(new Color('#eaf6fc'), smooth(0.6, 0.85, noise3(p.x * 6, p.y * 2, p.z * 6)) * 0.6) });
  // a collar of frozen fleece
  for (let i = 0; i < 44; i++) {
    const a = lerp(0.55, Math.PI * 2 - 0.55, rnd(i, 1));
    const k = rnd(i, 2);
    b.add(new SphereGeometry(0.15 + rnd(i, 3) * 0.09, 9, 7), { slot: 'cloth', paint: wool, bind: 'chest', at: [Math.sin(a) * lerp(0.42, 1.02, k), lerp(4.42, 4.08, k), Math.cos(a) * lerp(0.32, 0.6, k) - 0.06], bump: [0.045, 11] });
  }
  for (let i = 0; i < 20; i++) {
    const a = lerp(0.8, Math.PI * 2 - 0.8, i / 19);
    const at: V3 = [Math.sin(a) * 1.02, 3.98, Math.cos(a) * 0.62 - 0.08];
    const l = 0.5 + rnd(i, 5) * 0.75;
    b.loft([{ p: at, r: 0.06 }, { p: [at[0] * 1.03, at[1] - l * 0.5, at[2] * 1.03], r: 0.042 }, { p: [at[0] * 1.04, at[1] - l, at[2] * 1.04], r: 0.002 }], { slot: 'ice', paint: '#d8f2ff', bind: 'chest', seg: 6, sub: 2 });
  }
  // the skull
  b.loft([{ p: [0, 4.92, -0.24], r: [0.2, 0.2] }, { p: [0, 4.98, 0], r: [0.29, 0.27] }, { p: [0, 4.88, 0.28], r: [0.24, 0.2] }, { p: [0, 4.7, 0.58], r: [0.15, 0.13] }, { p: [0, 4.58, 0.78], r: [0.1, 0.075] }], { slot: 'skin', paint: bone, bind: 'head', seg: 20, sub: 4, front: [0, 1, 0], bump: [0.05, 5], sculpt: (d, t) => 1 - 0.28 * Math.exp(-((Math.abs(d.x) - 0.75) ** 2) / 0.05) * Math.exp(-((t - 0.45) ** 2) / 0.012) });
  b.loft([{ p: [0, 4.62, 0], r: [0.17, 0.07] }, { p: [0, 4.5, 0.35], r: [0.12, 0.05] }, { p: [0, 4.45, 0.66], r: [0.065, 0.035] }], { slot: 'skin', paint: bone, bind: 'jaw', seg: 12, sub: 3, front: [0, 1, 0] });
  teeth(b, 'head', [0, 4.6, 0.36], 0.1, 0.32, 10, 0.07, false, '#cfc6ae', 3);
  both((s) => {
    b.add(new SphereGeometry(0.1, 14, 10), { slot: 'skin', paint: '#0b1018', bind: 'head', at: [s * 0.2, 4.93, 0.27], scale: [0.7, 1, 1] });
    b.add(new SphereGeometry(0.05, 12, 8), { slot: 'glow', paint: '#c8f4ff', bind: 'head', at: [s * 0.24, 4.93, 0.3] });
    b.add(new SphereGeometry(0.035, 8, 6), { slot: 'skin', paint: '#0b1018', bind: 'head', at: [s * 0.045, 4.64, 0.79], scale: [0.7, 1.3, 1] });
    // ram's horns, curled right round
    const curl: V3[] = [];
    for (let k = 0; k <= 11; k++) {
      const a = 0.6 - k * 0.52;
      const r = 0.52 - k * 0.026;
      curl.push([s * (0.24 + k * 0.066), 4.92 + Math.sin(a + 0.9) * r - 0.02, -0.34 + Math.cos(a + 0.9) * r * 0.9 + 0.02]);
    }
    horn(b, 'head', curl, 0.19, grade(4.4, '#6d6452', 5.5, '#b3a98f'), 'stone', 150);
    // rime growing off them
    for (let i = 0; i < 4; i++) b.loft([{ p: [s * (0.3 + i * 0.12), 5.32 - i * 0.05, -0.3], r: 0.05 }, { p: [s * (0.42 + i * 0.22), 5.9 - i * 0.16, -0.46], r: 0.002 }], { slot: 'ice', paint: '#d8f2ff', bind: 'head', seg: 5, sub: 1, flat: true });
  });
  // beard of ice
  for (let i = 0; i < 9; i++) {
    const x = lerp(-0.13, 0.13, i / 8);
    b.loft([{ p: [x, 4.52, 0.28 + (i % 2) * 0.12], r: 0.035 }, { p: [x * 1.1, 4.16 - rnd(i) * 0.22, 0.34 + (i % 2) * 0.1], r: 0.002 }], { slot: 'ice', paint: '#d8f2ff', bind: 'jaw', seg: 6, sub: 2 });
  }
  // the crook, held in the right hand
  const x = -f.shoulderX;
  const hz = 0.12;
  const staff: V3[] = [[x, -0.05 + 1.75, hz - 2.0], [x, 1.8, hz - 0.8], [x, 1.78, hz + 0.6], [x, 1.8, hz + 2.2]];
  b.loft(staff.map((p) => ({ p, r: 0.062 })), { slot: 'stone', paint: '#4c5a66', bind: 'handR', seg: 9, sub: 3, bump: [0.12, 5] });
  const hook: V3[] = [];
  for (let k = 0; k <= 9; k++) hook.push([x, 1.8 + 0.42 - Math.cos(k * 0.46) * 0.42, hz + 2.2 + Math.sin(k * 0.46) * 0.42]);
  b.loft(hook.map((p, k) => ({ p, r: 0.066 - k * 0.0045 })), { slot: 'ice', paint: '#c8f0ff', bind: 'handR', seg: 9, sub: 3 });
  b.add(new OctahedronGeometry(0.13, 0), { slot: 'glow', paint: '#aeeaff', bind: 'handR', at: [x, 2.22, hz + 2.24], scale: [0.7, 1.4, 0.7] });
  return done(b, f, 5.8, { rim: '#cdf2ff', rimPower: 0.8, ember: '#9fe8ff', glow: 1.8 }, dangles, {
    weight: 0.7, lift: 0.12, footX: 0.42,
    // the staff lies along z when bound, so the wrist turns it upright
    carry: { hips: [0.08, 0, 0], spine: [0.12, 0, 0], chest: [0.16, 0, 0], neck: [0.1, 0, 0], head: [-0.3, 0, 0], upperArmL: [-0.1, 0, 0.22], upperArmR: [-0.7, 0, -0.3], foreArmL: [-0.4, 0, 0], foreArmR: [-0.85, 0, 0.1], handR: [-0.35, 0, 0.1], off: [0, -0.08, 0] },
  });
}

/** Morrow, the drowned: swollen with the sea it died in, dragging every hunter it took down with it. */
export function buildMorrow(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 1.35, hipX: 0.55, knee: 0.75, ankle: 0.18, spine: 1.75, chest: 2.6, neck: 3.75, head: 3.95, shoulderX: 1.22, shoulder: 3.4, elbow: 2.35, wrist: 1.35 };
  skeleton(b, f);
  const drowned: Paint = (p) => new Color('#5f8a7c').lerp(new Color('#1c3a36'), smooth(0.32, 0.72, noise3(p.x * 1.9, p.y * 1.9, p.z * 1.9))).lerp(new Color('#a9b89a'), smooth(0.68, 0.9, noise3(p.x * 5, p.y * 5, p.z * 5 + 4)) * 0.5);
  const weed: Paint = (p) => new Color('#16382a').lerp(new Color('#4f7a3a'), noise3(p.x * 6, p.y * 2, p.z * 6));
  const body = b.chain(['hips', 'spine', 'chest', 'neck'], 0.3);
  b.loft([{ p: [0, 1.0, 0], r: [0.72, 0.66] }, { p: [0, 1.4, 0.1], r: [1.12, 1.08] }, { p: [0, 1.95, 0.18], r: [1.28, 1.28] }, { p: [0, 2.6, 0.08], r: [1.15, 1.06] }, { p: [0, 3.2, -0.05], r: [1.02, 0.78] }, { p: [0, 3.65, -0.05], r: [0.56, 0.48] }, { p: [0, 3.95, 0.05], r: [0.42, 0.42] }], {
    slot: 'ice', paint: drowned, bind: body, seg: 34, sub: 5, bump: [0.055, 2.6],
    // folds of loose, waterlogged skin
    sculpt: (d, _t, c) => 1 - 0.045 * Math.exp(-(((c.y - 1.55 - Math.abs(d.x) * 0.2) / 0.05) ** 2)) - 0.04 * Math.exp(-(((c.y - 2.5 + Math.abs(d.x) * 0.25) / 0.06) ** 2)),
  });
  arms(b, f, [0.36, 0.33, 0.22, 0.27, 0.22, 0.16], { slot: 'ice', paint: drowned, bump: [0.08, 4], claw: '#1a2a24', hand: 0.52, talon: 0.45, fingers: 5, seg: 16 });
  legs(b, f, [0.44, 0.4, 0.3, 0.3, 0.26], { slot: 'ice', paint: drowned, bump: [0.08, 4], claw: '#1a2a24', foot: 0.6, toes: 4, seg: 16 });
  // head: a swollen face with a mouth hanging open to the chest
  b.loft([{ p: [0, 4.3, -0.3], r: [0.3, 0.3] }, { p: [0, 4.38, 0], r: [0.47, 0.42] }, { p: [0, 4.34, 0.28], r: [0.42, 0.34] }, { p: [0, 4.28, 0.46], r: [0.28, 0.2] }], { slot: 'ice', paint: drowned, bind: 'head', seg: 22, sub: 4, front: [0, 1, 0], bump: [0.06, 5] });
  b.loft([{ p: [0, 3.92, 0.05], r: [0.36, 0.14] }, { p: [0, 3.8, 0.35], r: [0.36, 0.14] }, { p: [0, 3.82, 0.56], r: [0.22, 0.09] }], { slot: 'ice', paint: drowned, bind: 'jaw', seg: 18, sub: 4, front: [0, 1, 0], bump: [0.06, 5] });
  b.add(new SphereGeometry(0.34, 18, 12), { slot: 'skin', paint: '#04120f', bind: 'head', at: [0, 4.08, 0.2], scale: [0.95, 0.8, 1] });
  teeth(b, 'jaw', [0, 3.92, 0.26], 0.29, 0.28, 12, 0.1, true, '#a8a884', 4);
  teeth(b, 'head', [0, 4.2, 0.24], 0.32, 0.27, 11, 0.11, false, '#a8a884', 9);
  both((s) => {
    b.add(new SphereGeometry(0.14, 18, 12), { slot: 'skin', paint: '#06110e', bind: 'head', at: [s * 0.2, 4.46, 0.38], scale: [1.1, 0.85, 0.6] });
    b.add(new SphereGeometry(0.075, 14, 10), { slot: 'glow', paint: '#6affd0', bind: 'head', at: [s * 0.2, 4.46, 0.43] });
  });
  const dangles: Dangle[] = [];
  // hair of kelp
  for (let i = 0; i < 13; i++) {
    const a = Math.PI + lerp(-2.0, 2.0, i / 12);
    const names = tail(b, `kelp${i}`, 'head', [Math.sin(a) * 0.38, 4.6 - Math.abs(Math.cos(a)) * 0.05, Math.cos(a) * 0.34], 4, 0.4 + rnd(i) * 0.12, [Math.sin(a) * 0.32, -1, Math.cos(a) * 0.3]);
    const pts = names.map((n) => b.at(n));
    const end = pts[3]!;
    b.loft([{ p: [pts[0]![0] * 0.3, 4.78, pts[0]![2] * 0.3], r: [0.06, 0.03] }, ...pts.map((p, k) => ({ p, r: [0.095 + (k % 2) * 0.035 - k * 0.008, 0.026] as [number, number] })), { p: [end[0], end[1] - 0.4, end[2]] as V3, r: 0.003 }], { slot: 'hair', paint: weed, bind: b.chain(['head', ...names], 0.14), seg: 8, sub: 3, front: [Math.sin(a), 0, Math.cos(a)] });
    dangles.push({ bones: names, stiff: 22, drag: 0.6 });
  }
  // the arms of the taken: thin, grey, reaching from its back
  const taken: string[][] = [];
  for (let i = 0; i < 8; i++) {
    const s = i % 2 ? 1 : -1;
    const row = Math.floor(i / 2);
    const start: V3 = [s * (0.85 - row * 0.05), 3.35 - row * 0.45, -0.5 - (row % 2) * 0.12];
    const names = tail(b, `taken${i}_`, row < 2 ? 'chest' : 'spine', start, 4, 0.52, [s * 0.85, 0.42 - row * 0.32, -0.35 + (row % 2) * 0.25]);
    const pts = names.map((n) => b.at(n));
    b.loft(pts.map((p, k) => ({ p, r: [0.12, 0.085, 0.09, 0.06][k]! })), { slot: 'skin', paint: mottled('#8fa79a', '#3a5048', 4), bind: b.chain(names, 0.12), seg: 9, sub: 3 });
    const h = pts[3]!;
    const d = pts[3]!.map((v, k) => (v - pts[2]![k]!) / 0.52) as V3;
    for (let q = 0; q < 5; q++) {
      const spread = lerp(-0.7, 0.7, q / 4);
      const tip: V3 = [h[0] + d[0] * 0.34 + spread * 0.02, h[1] + d[1] * 0.34 + spread * 0.24, h[2] + d[2] * 0.34 + spread * 0.12];
      b.loft([{ p: h, r: 0.045 }, { p: [(h[0] + tip[0]) / 2, (h[1] + tip[1]) / 2 + spread * 0.04, (h[2] + tip[2]) / 2], r: 0.03 }, { p: tip, r: 0.012 }], { slot: 'skin', paint: '#8fa79a', bind: names[3]!, seg: 6, sub: 2 });
    }
    taken.push(names);
  }
  // barnacles, and the rusted badges of the first hunters pressed into the belly
  for (let i = 0; i < 40; i++) {
    const a = lerp(-2.6, 2.6, rnd(i, 1));
    const y = lerp(1.5, 3.3, rnd(i, 2));
    const r = 1.27 - Math.abs(y - 2.0) * 0.14 - smooth(2.9, 3.4, y) * 0.12;
    const R = 0.05 + rnd(i, 3) * 0.06;
    const e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(Math.sin(a), 0.1, Math.cos(a)).normalize()));
    b.add(new CylinderGeometry(R * 0.55, R, R * 1.1, 8, 1, false), { slot: 'stone', paint: '#8a8a78', bind: body, at: [Math.sin(a) * r, y, Math.cos(a) * r * 0.95 + 0.1], rot: [e.x, e.y, e.z], bump: [0.01, 20] });
  }
  for (let i = 0; i < 5; i++) {
    const a = lerp(-0.75, 0.75, i / 4);
    const y = 2.35 + Math.cos(i * 2.1) * 0.35;
    const at: V3 = [Math.sin(a) * 1.22, y, Math.cos(a) * 1.18 + 0.12];
    b.add(new CylinderGeometry(0.15, 0.15, 0.05, 6), { slot: 'metal', paint: '#8a5226', bind: body, at, rot: [Math.PI / 2, 0, -a] });
    b.add(new TorusGeometry(0.1, 0.016, 6, 18), { slot: 'metal', paint: '#b98a4a', bind: body, at: [at[0] + Math.sin(a) * 0.03, y, at[2] + Math.cos(a) * 0.03], rot: [0, a, 0] });
  }
  return done(b, f, 4.9, { rim: '#4dd6a8', rimPower: 0.6, ember: '#4dd6a8', wobble: 0.025 }, dangles, {
    weight: 1, lift: 0.1, footX: 0.62, splay: 0.35,
    carry: { chest: [0.1, 0, 0], neck: [0.12, 0, 0], head: [-0.05, 0, 0.08], jaw: [0.2, 0, 0], upperArmL: [-0.2, 0, 0.35], upperArmR: [-0.2, 0, -0.35], foreArmL: [-0.35, 0, 0], foreArmR: [-0.35, 0, 0] },
    live: (rig, t) => taken.forEach((n, i) => {
      ripple(rig, n, t + i * 1.9, 1.1, 0.26, 0.8, 'x');
      ripple(rig, n, t + i * 1.3, 0.9, 0.3, 0.7, 'z');
    }),
  });
}

/** Aurel, shepherd of spirits: a robe with nobody in it, a mask with one eye, and six wings of light. */
export function buildAurel(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 2.7, hipX: 0, knee: 0, ankle: 0, spine: 3.0, chest: 3.5, neck: 4.35, head: 4.55, shoulderX: 0.68, shoulder: 4.15, elbow: 3.2, wrist: 2.35 };
  b.bone('hips', null, [0, f.hip, 0]).bone('spine', 'hips', [0, f.spine, 0]).bone('chest', 'spine', [0, f.chest, 0]).bone('neck', 'chest', [0, f.neck, 0]).bone('head', 'neck', [0, f.head, 0]);
  both((s, T) => {
    b.bone(`clav${T}`, 'chest', [s * 0.28, f.shoulder, 0]);
    b.bone(`upperArm${T}`, `clav${T}`, [s * f.shoulderX, f.shoulder, 0]).bone(`foreArm${T}`, `upperArm${T}`, [s * f.shoulderX, f.elbow, 0]).bone(`hand${T}`, `foreArm${T}`, [s * f.shoulderX, f.wrist, 0]);
  });
  b.bone('ring', 'hips', [0, 3.6, 0]);
  const silk: Paint = (p) => new Color('#f3e9cf').lerp(new Color('#b79a5e'), smooth(2.2, 0.4, p.y) * 0.75).lerp(new Color('#8f7a52'), smooth(0.55, 0.85, noise3(p.x * 3, p.y * 0.8, p.z * 3)) * 0.35);
  const gold = '#d9ac4a';
  const body = b.chain(['hips', 'spine', 'chest', 'neck'], 0.2);
  b.loft([{ p: [0, 2.5, 0], r: [0.42, 0.34] }, { p: [0, 2.8, 0], r: [0.36, 0.3] }, { p: [0, 3.4, 0], r: [0.46, 0.34] }, { p: [0, 3.95, -0.02], r: [0.55, 0.32] }, { p: [0, 4.22, -0.02], r: [0.34, 0.24] }, { p: [0, 4.45, 0], r: 0.13 }], { slot: 'cloth', paint: silk, bind: body, seg: 24, sub: 4, sculpt: (d, _t, c) => 1 + 0.025 * Math.sin(Math.atan2(d.x, d.z) * 14 + c.y * 5) });
  const dangles: Dangle[] = [];
  // two layers of robe, falling to nothing
  drape(b, dangles, { name: 'robe', parent: 'hips', strands: 8, links: 4, a0: -Math.PI, a1: Math.PI, slot: 'cloth', fold: 0.1, ragged: 0.9, drag: 0.5, stiff: 22,
    from: (a) => [Math.sin(a) * 0.4, 2.78, Math.cos(a) * 0.33], to: (a) => [Math.sin(a) * 1.05, 0.45, Math.cos(a) * 0.95 - 0.25], paint: silk });
  drape(b, dangles, { name: 'over', parent: 'hips', strands: 6, links: 3, a0: 0.42, a1: Math.PI * 2 - 0.42, slot: 'cloth', fold: 0.08, ragged: 0.25, drag: 0.45, stiff: 26,
    from: (a) => [Math.sin(a) * 0.45, 2.84, Math.cos(a) * 0.37], to: (a) => [Math.sin(a) * 1.0, 1.35, Math.cos(a) * 0.88 - 0.12],
    paint: (p) => new Color('#3a3358').lerp(new Color('#7a6cb0'), smooth(0.4, 0.8, noise3(p.x * 4, p.y, p.z * 4)) * 0.5).lerp(new Color(gold), smooth(1.66, 1.58, p.y)) });
  // stole, belt and collar in gold
  b.add(new TorusGeometry(0.42, 0.05, 10, 40), { slot: 'metal', paint: gold, bind: 'hips', at: [0, 2.82, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.83, 1] });
  both((s) => b.sheet(3, 22, (u, v) => {
    const y = lerp(4.26, 1.5, v);
    const open = lerp(0.24, 0.14, smooth(0, 0.4, v));
    const z = y > 2.8 ? lerp(0.345, 0.38, smooth(2.8, 3.6, y)) * (1 - smooth(3.95, 4.3, y) * 0.35) : lerp(0.34, 0.68, (2.8 - y) / 1.3);
    return [s * (open + (u - 0.5) * 0.15 * -s), y, z];
  }, { slot: 'cloth', paint: (p) => new Color(Math.abs((p.y * 5) % 1) < 0.18 ? '#ffe9a8' : gold), bind: b.chain(['hips', 'spine', 'chest'], 0.2), thick: 0.012 }));
  b.sheet(44, 6, (u, v) => {
    const a = u * Math.PI * 2;
    const r = lerp(0.2, 0.7, v);
    return [Math.sin(a) * r, lerp(4.5, 4.12, v ** 1.4), Math.cos(a) * r * 0.62 - 0.02];
  }, { slot: 'metal', paint: (p) => new Color(gold).multiplyScalar(0.6 + 0.4 * Math.abs(Math.sin(Math.atan2(p.x, p.z) * 11))), bind: 'chest', thick: 0.02 });
  // sleeves wide as bells, hands thin and dark
  both((s, T) => {
    const x = s * f.shoulderX;
    b.loft([{ p: [x, 4.2, 0], r: 0.19 }, { p: [x, 3.7, 0], r: 0.2 }, { p: [x, 3.2, 0], r: 0.21 }, { p: [x, 2.75, -0.04], r: [0.23, 0.36] }, { p: [x, 2.42, -0.1], r: [0.25, 0.52] }], { slot: 'cloth', paint: (p) => (silk as (q: Vector3, n: Vector3) => Color)(p, p).lerp(new Color(gold), smooth(2.52, 2.46, p.y)), bind: b.chain([`upperArm${T}`, `foreArm${T}`], 0.14), seg: 18, sub: 4, open: true });
    b.loft([{ p: [x, 2.42, -0.1], r: [0.245, 0.51] }, { p: [x, 2.7, -0.04], r: [0.2, 0.33] }, { p: [x, 3.1, 0], r: 0.1 }], { slot: 'cloth', paint: '#4a3f6a', bind: `foreArm${T}`, seg: 18, sub: 2, open: true });
  });
  arms(b, f, [0.07, 0.07, 0.06, 0.06, 0.05], { slot: 'skin', paint: '#1c1730', claw: gold, hand: 0.3, talon: 0.7, fingers: 5, seg: 9 });
  // the mask
  b.loft([{ p: [0, 4.5, -0.02], r: 0.13 }, { p: [0, 4.75, 0.02], r: [0.22, 0.24] }, { p: [0, 5.05, 0], r: [0.27, 0.3] }, { p: [0, 5.32, -0.04], r: [0.17, 0.2] }], { slot: 'cloth', paint: '#2a2342', bind: 'head', seg: 18, sub: 4 });
  b.add(new SphereGeometry(0.31, 30, 24), { slot: 'metal', paint: (p) => new Color('#fff6de').lerp(new Color(gold), smooth(0.2, 0.27, Math.abs(p.x)) * 0.9), bind: 'head', at: [0, 4.96, 0.14], scale: [0.8, 1.18, 0.62] });
  b.loft([{ p: [0, 4.78, 0.315], r: [0.002, 0.01] }, { p: [0, 4.98, 0.33], r: [0.062, 0.03] }, { p: [0, 5.18, 0.3], r: [0.002, 0.01] }], { slot: 'glow', paint: '#ffe08a', bind: 'head', seg: 12, sub: 5 });
  b.loft([{ p: [0, 4.9, 0.352], r: [0.002, 0.006] }, { p: [0, 4.98, 0.362], r: [0.016, 0.01] }, { p: [0, 5.06, 0.352], r: [0.002, 0.006] }], { slot: 'skin', paint: '#1a1020', bind: 'head', seg: 8, sub: 3 });
  both((s) => {
    // antlers
    const trunk: V3[] = [[s * 0.13, 5.26, -0.04], [s * 0.34, 5.52, -0.12], [s * 0.5, 5.86, -0.1], [s * 0.42, 6.3, 0.02]];
    horn(b, 'head', trunk, 0.055, grade(5.2, '#8a7448', 6.3, '#fff0c0'), 'stone', 60);
    horn(b, 'head', [[s * 0.34, 5.52, -0.12], [s * 0.62, 5.62, 0.02], [s * 0.76, 5.88, 0.1]], 0.036, '#e0cc94', 'stone');
    horn(b, 'head', [[s * 0.49, 5.84, -0.1], [s * 0.72, 6.02, -0.2], [s * 0.76, 6.32, -0.2]], 0.032, '#f0dca8', 'stone');
    horn(b, 'head', [[s * 0.24, 5.4, -0.08], [s * 0.26, 5.6, 0.12], [s * 0.22, 5.82, 0.2]], 0.03, '#e0cc94', 'stone');
  });
  // six wings: blades of light in fans
  both((s, T) => {
    for (let w = 0; w < 3; w++) {
      const n = `light${w}${T}`;
      const root: V3 = [s * 0.2, 3.95 - w * 0.32, -0.32];
      b.bone(n, 'chest', root);
      for (let i = 0; i < 6; i++) {
        const a = lerp(1.15, 0.15, i / 5) - w * 0.62;
        const len = (2.3 - w * 0.35) * (1 - i * 0.075);
        const tip: V3 = [root[0] + s * Math.cos(a) * len, root[1] + Math.sin(a) * len, root[2] - 0.35 - i * 0.05];
        const at = (t: number, up = 0): V3 => [lerp(root[0], tip[0], t), lerp(root[1], tip[1], t) + up, lerp(root[2], tip[2], t)];
        b.loft([{ p: at(0.06), r: [0.02, 0.012] }, { p: at(0.35, 0.03), r: [0.085, 0.014] }, { p: at(0.75, 0.03), r: [0.075, 0.012] }, { p: tip, r: 0.002 }], { slot: 'veil', paint: (p) => new Color('#ffdf90').lerp(new Color('#c97a10'), smooth(0.3, 1.8, Math.abs(p.x))).multiplyScalar(0.42), bind: n, seg: 6, sub: 3, front: [0, 0, 1] });
        b.loft([{ p: at(0.05), r: 0.01 }, { p: at(0.5, 0.03), r: 0.012 }, { p: at(0.96), r: 0.002 }], { slot: 'glow', paint: '#ffdf8a', bind: n, seg: 5, sub: 2 });
      }
    }
  });
  // lanterns, each with a spirit it keeps
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const at: V3 = [Math.sin(a) * 2.05, 3.2 + Math.sin(i * 2) * 0.4, Math.cos(a) * 2.05];
    b.bone(`lamp${i}`, 'ring', at);
    b.add(new SphereGeometry(0.1, 12, 10), { slot: 'glow', paint: '#fff0b8', bind: `lamp${i}`, at });
    for (const dy of [0.15, -0.15]) b.add(new CylinderGeometry(dy > 0 ? 0.04 : 0.12, dy > 0 ? 0.13 : 0.06, 0.07, 6), { slot: 'metal', paint: gold, bind: `lamp${i}`, at: [at[0], at[1] + dy, at[2]] });
    for (let k = 0; k < 6; k++) b.add(new CylinderGeometry(0.008, 0.008, 0.28, 5), { slot: 'metal', paint: gold, bind: `lamp${i}`, at: [at[0] + Math.sin(k * 1.047) * 0.12, at[1], at[2] + Math.cos(k * 1.047) * 0.12] });
  }
  return done(b, f, 6.2, { rim: '#ffe6a0', rimPower: 0.7, ember: '#ffe08a', glow: 1.05 }, dangles, {
    floats: true, weight: 0.3,
    carry: { chest: [0.06, 0, 0], head: [0.06, 0, 0], upperArmL: [-0.45, 0, 0.5], upperArmR: [-0.45, 0, -0.5], foreArmL: [-0.75, 0, 0], foreArmR: [-0.75, 0, 0], handL: [0.3, 0, 0], handR: [0.3, 0, 0] },
    live: (rig, t) => {
      rig.add('off', 0, Math.sin(t * 1.3) * 0.12 + 0.1, 0);
      rig.add('ring', 0, t * 0.6, 0);
      for (let i = 0; i < 6; i++) rig.add(`lamp${i}`, Math.sin(t * 1.4 + i) * 0.2, 0, Math.sin(t * 1.1 + i * 2) * 0.2);
      for (let w = 0; w < 3; w++) both((s, T) => rig.add(`light${w}${T}`, 0, s * (0.12 + Math.sin(t * 1.5 - w * 0.6) * 0.16), s * Math.sin(t * 1.5 - w * 0.5) * 0.13));
    },
  });
}
