import { BoxGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { both, grade, lerp, ModelBuilder, noise3, rnd, smooth, type Bind, type Paint, type Slot, type V3 } from '../model/build';
import type { SurfaceStyle } from '../model/material';
import type { BipedShape } from '../model/motion';
import type { Dangle, Pose, Rig } from '../model/rig';
import { tail, type BipedModel } from './human';

/**
 * The lesser blights. Each is its own creature, but all stand on the same two-legged skeleton,
 * so every one of them walks, strikes, staggers and falls with its full weight.
 */

export interface Frame {
  hip: number;
  hipX: number;
  knee: number;
  ankle: number;
  spine: number;
  chest: number;
  neck: number;
  head: number;
  shoulderX: number;
  shoulder: number;
  elbow: number;
  wrist: number;
}

export const tone = (hex: string, k: number) => `#${new Color(hex).multiplyScalar(k).getHexString()}`;

export function skeleton(b: ModelBuilder, f: Frame): void {
  b.bone('hips', null, [0, f.hip, 0]).bone('spine', 'hips', [0, f.spine, 0]).bone('chest', 'spine', [0, f.chest, 0]).bone('neck', 'chest', [0, f.neck, 0]).bone('head', 'neck', [0, f.head, 0]).bone('jaw', 'head', [0, f.head, 0.02]);
  both((s, T) => {
    b.bone(`clav${T}`, 'chest', [s * f.shoulderX * 0.4, f.shoulder, 0]);
    b.bone(`upperArm${T}`, `clav${T}`, [s * f.shoulderX, f.shoulder, 0]).bone(`foreArm${T}`, `upperArm${T}`, [s * f.shoulderX, f.elbow, 0]).bone(`hand${T}`, `foreArm${T}`, [s * f.shoulderX, f.wrist, 0]);
    b.bone(`thigh${T}`, 'hips', [s * f.hipX, f.hip, 0]).bone(`shin${T}`, `thigh${T}`, [s * f.hipX, f.knee, 0]).bone(`foot${T}`, `shin${T}`, [s * f.hipX, f.ankle, 0]);
  });
}

export interface Limb {
  slot: Slot;
  paint: Paint;
  bump?: [number, number];
  flat?: boolean;
  seg?: number;
  sculpt?: (dir: { x: number; z: number }, t: number, c: { y: number }) => number;
}

/** Arms as a run of radii from shoulder to wrist, then a clawed hand. */
export function arms(b: ModelBuilder, f: Frame, radii: number[], o: Limb & { claw: string; clawSlot?: Slot; hand: number; fingers?: number; talon?: number }): void {
  both((s, T) => {
    const x = s * f.shoulderX;
    const bones = [`upperArm${T}`, `foreArm${T}`, `hand${T}`];
    const n = radii.length;
    b.loft(
      radii.map((r, i) => ({ p: [x, lerp(f.shoulder, f.wrist, i / (n - 1)), 0] as V3, r })),
      { ...o, bind: b.chain(bones, Math.abs(f.elbow - f.wrist) * 0.16), seg: o.seg ?? 12, sub: 3, cap: [0.9, 0.4] },
    );
    const h = o.hand;
    b.loft(
      [
        { p: [x, f.wrist + h * 0.1, 0], r: [h * 0.26, h * 0.32] },
        { p: [x, f.wrist - h * 0.35, 0.01], r: [h * 0.24, h * 0.48] },
        { p: [x, f.wrist - h * 0.75, 0.01], r: [h * 0.2, h * 0.44] },
      ],
      { ...o, sculpt: undefined, bind: `hand${T}`, seg: 10, sub: 2 },
    );
    const count = o.fingers ?? 4;
    for (let i = 0; i < count; i++) {
      const thumb = i === count - 1;
      const z = thumb ? h * 0.5 : lerp(-0.36, 0.3, i / Math.max(1, count - 2)) * h;
      const top = f.wrist - h * (thumb ? 0.3 : 0.72);
      const len = h * (thumb ? 0.6 : 0.85);
      const out = thumb ? h * 0.3 : 0;
      b.loft(
        [
          { p: [x, top, z], r: h * 0.115 },
          { p: [x + s * h * 0.05, top - len * 0.5, z + out * 0.6], r: h * 0.1 },
          { p: [x - s * h * 0.03, top - len, z + out], r: h * 0.07 },
        ],
        { ...o, sculpt: undefined, bind: `hand${T}`, seg: 7, sub: 2 },
      );
      const talon = h * (o.talon ?? 0.65);
      b.loft(
        [
          { p: [x - s * h * 0.03, top - len * 0.95, z + out], r: h * 0.072 },
          { p: [x - s * h * 0.08, top - len - talon * 0.5, z + out + h * 0.05], r: h * 0.048 },
          { p: [x - s * h * 0.24, top - len - talon, z + out + h * 0.04], r: 0.001 },
        ],
        { slot: o.clawSlot ?? 'metal', paint: o.claw, bind: `hand${T}`, seg: 6, sub: 3 },
      );
    }
  });
}

/** Legs from hip to ankle, then a foot with splayed toes. */
export function legs(b: ModelBuilder, f: Frame, radii: number[], o: Limb & { foot: number; claw?: string; toes?: number }): void {
  both((s, T) => {
    const x = s * f.hipX;
    const n = radii.length;
    b.loft(
      radii.map((r, i) => ({ p: [x, lerp(f.hip + radii[0]! * 0.2, f.ankle, i / (n - 1)), 0] as V3, r })),
      { ...o, bind: b.chain([`thigh${T}`, `shin${T}`, `foot${T}`], (f.hip - f.ankle) * 0.075), seg: o.seg ?? 12, sub: 3, cap: [0.7, 0.4] },
    );
    const w = o.foot;
    const toes = o.toes ?? 3;
    b.loft([{ p: [x, f.ankle * 0.8, -w * 0.35], r: [w * 0.24, f.ankle * 0.7] }, { p: [x, f.ankle * 0.75, w * 0.1], r: [w * 0.34, f.ankle * 0.72] }, { p: [x, f.ankle * 0.5, w * 0.55], r: [w * 0.4, f.ankle * 0.45] }], { ...o, sculpt: undefined, bind: `foot${T}`, seg: 10, sub: 3, front: [0, 1, 0] });
    for (let i = 0; i < toes; i++) {
      const k = toes === 1 ? 0 : lerp(-1, 1, i / (toes - 1));
      b.loft([{ p: [x + k * w * 0.26, f.ankle * 0.45, w * 0.5], r: w * 0.13 }, { p: [x + k * w * 0.38, f.ankle * 0.4, w * 0.85], r: w * 0.105 }], { ...o, sculpt: undefined, bind: `foot${T}`, seg: 7, sub: 2, front: [0, 1, 0] });
      if (o.claw) b.loft([{ p: [x + k * w * 0.38, f.ankle * 0.42, w * 0.88], r: w * 0.085 }, { p: [x + k * w * 0.42, f.ankle * 0.34, w * 1.08], r: w * 0.055 }, { p: [x + k * w * 0.44, 0.006, w * 1.24], r: 0.001 }], { slot: 'metal', paint: o.claw, bind: `foot${T}`, seg: 6, sub: 2, front: [0, 1, 0] });
    }
  });
}

/** A wet, living eye: dark ball, burning iris, slit pupil, and a lid pressed round it. */
export function eye(b: ModelBuilder, bind: Bind, at: V3, r: number, color: string, look: V3 = [0, 0, 1], lid?: { paint: string; slot: Slot }): void {
  const l = Math.hypot(...look);
  const d = look.map((v) => v / l) as V3;
  const yaw = Math.atan2(d[0], d[2]);
  const pitch = -Math.asin(d[1]);
  const on = (k: number): V3 => [at[0] + d[0] * r * k, at[1] + d[1] * r * k, at[2] + d[2] * r * k];
  b.add(new SphereGeometry(r, 16, 12), { slot: 'ice', paint: '#1b1420', bind, at });
  b.add(new SphereGeometry(r * 0.62, 16, 10), { slot: 'glow', paint: color, bind, at: on(0.52), rot: [pitch, yaw, 0], scale: [1, 1, 0.82] });
  b.add(new SphereGeometry(r * 0.3, 10, 8), { slot: 'skin', paint: '#050307', bind, at: on(0.93), rot: [pitch, yaw, 0], scale: [0.42, 1.35, 0.4] });
  if (lid) b.add(new TorusGeometry(r * 0.98, r * 0.24, 8, 20), { slot: lid.slot, paint: lid.paint, bind, at: on(0.34), rot: [pitch, yaw, 0], bump: [r * 0.12, 3 / r] });
}

/** A row of crooked teeth along an arc. `up` points them up from a lower jaw, otherwise down. */
export function teeth(b: ModelBuilder, bind: Bind, at: V3, width: number, depth: number, count: number, size: number, up: boolean, paint = '#d9cfae', seed = 0, arc = 1.35): void {
  for (let i = 0; i < count; i++) {
    const k = count === 1 ? 0 : lerp(-1, 1, i / (count - 1));
    const a = k * arc;
    const h = size * (0.6 + rnd(i, seed + 1) * 0.75) * (Math.abs(k) > 0.55 && Math.abs(k) < 0.8 ? 1.5 : 1);
    const dir = up ? 1 : -1;
    const x = at[0] + Math.sin(a) * width;
    const z = at[2] + Math.cos(a) * depth;
    b.loft(
      [
        { p: [x, at[1] - dir * h * 0.15, z], r: h * 0.24 },
        { p: [x + (rnd(i, seed + 2) - 0.5) * h * 0.2, at[1] + dir * h * 0.5, z + h * 0.06], r: h * 0.17 },
        { p: [x + (rnd(i, seed + 3) - 0.5) * h * 0.4, at[1] + dir * h, z - h * 0.02], r: 0.0008 },
      ],
      { slot: 'skin', paint: grade(at[1], tone(paint, 0.55), at[1] + dir * h, paint), bind, seg: 6, sub: 2 },
    );
  }
}

export function horn(b: ModelBuilder, bind: Bind, pts: V3[], r: number, paint: Paint, slot: Slot = 'stone', ridges = 0): void {
  b.loft(
    pts.map((p, i) => ({ p, r: Math.max(0.001, r * (1 - i / (pts.length - 1)) ** 0.75) })),
    { slot, paint, bind, seg: 9, sub: 5, sculpt: ridges ? (_d, t) => 1 + 0.1 * Math.sin(t * ridges) : undefined },
  );
}

/** Broken rock laid over a burning core, so the light shows only in the seams. */
export function plates(b: ModelBuilder, at: (i: number) => { p: V3; r: number; bind: Bind }, count: number, paint: string, slot: Slot = 'stone'): void {
  for (let i = 0; i < count; i++) {
    const { p, r, bind } = at(i);
    const c = new Color(paint).multiplyScalar(0.7 + rnd(i, 9) * 0.6);
    b.add(new DodecahedronGeometry(r, 0), { slot, paint: `#${c.getHexString()}`, bind, at: p, rot: [rnd(i, 1) * 6, rnd(i, 2) * 6, rnd(i, 3) * 6], scale: [1, 0.8 + rnd(i, 4) * 0.4, 0.75 + rnd(i, 5) * 0.4], flat: true });
  }
}

export const done = (b: ModelBuilder, f: Frame, height: number, style: SurfaceStyle, dangles: Dangle[], shape: Partial<BipedShape> & { carry: Pose }): BipedModel => ({
  ...b.finish(),
  dangles,
  height,
  style,
  shape: { kind: 'biped', ankle: f.ankle, footX: f.hipX * 1.15, footZ: 0, leg: f.hip - f.ankle, ...shape },
});

export const mottled = (base: string, dark: string, freq = 6): Paint => {
  const a = new Color(base);
  const d = new Color(dark);
  return (p) => a.clone().lerp(d, smooth(0.35, 0.7, noise3(p.x * freq + 3, p.y * freq, p.z * freq + 9)));
};

// ---------- The lesser blights ----------

/** İmp: a hunched scuttler, one great eye over a mouth too wide for its head. */
export function buildImp(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 0.52, hipX: 0.13, knee: 0.28, ankle: 0.06, spine: 0.62, chest: 0.78, neck: 0.98, head: 1.04, shoulderX: 0.23, shoulder: 0.95, elbow: 0.62, wrist: 0.3 };
  skeleton(b, f);
  const hide = mottled('#4b3468', '#1f1430', 9);
  const body = b.chain(['hips', 'spine', 'chest', 'neck'], 0.07);
  const limb: Limb = { slot: 'skin', paint: hide, bump: [0.08, 16] };
  b.loft([{ p: [0, 0.42, 0], r: [0.13, 0.12] }, { p: [0, 0.54, 0.02], r: [0.19, 0.19] }, { p: [0, 0.68, 0.01], r: [0.165, 0.16] }, { p: [0, 0.84, -0.01], r: [0.235, 0.19] }, { p: [0, 0.96, -0.02], r: [0.2, 0.15] }, { p: [0, 1.04, 0], r: [0.1, 0.1] }], {
    slot: 'skin', paint: (p, n) => (hide as (a: typeof p, c: typeof n) => Color)(p, n).lerp(new Color('#7a5a80'), smooth(0.05, 0.18, p.z) * 0.6), bind: body, seg: 22, sub: 4, bump: [0.05, 14],
    sculpt: (d, _t, c) => 1 + 0.035 * Math.sin(c.y * 75) * Math.max(0, d.z) * smooth(0.68, 0.78, c.y),
  });
  arms(b, f, [0.075, 0.07, 0.052, 0.055, 0.045, 0.034], { ...limb, claw: '#17101f', hand: 0.115, talon: 0.75 });
  legs(b, f, [0.115, 0.1, 0.066, 0.06, 0.04], { ...limb, claw: '#17101f', foot: 0.17 });
  // head: a wedge, split by the mouth
  b.loft([{ p: [0, 1.13, -0.16], r: [0.1, 0.1] }, { p: [0, 1.15, -0.03], r: [0.185, 0.155] }, { p: [0, 1.13, 0.1], r: [0.19, 0.125] }, { p: [0, 1.09, 0.2], r: [0.13, 0.07] }], { slot: 'skin', paint: hide, bind: 'head', seg: 22, sub: 4, bump: [0.05, 13], front: [0, 1, 0] });
  b.loft([{ p: [0, 1.0, -0.06], r: [0.13, 0.05] }, { p: [0, 0.985, 0.07], r: [0.17, 0.05] }, { p: [0, 0.99, 0.185], r: [0.115, 0.034] }], { slot: 'skin', paint: tone('#4b3468', 0.8), bind: 'jaw', seg: 18, sub: 4, front: [0, 1, 0] });
  b.loft([{ p: [0, 1.045, -0.05], r: [0.12, 0.035] }, { p: [0, 1.04, 0.1], r: [0.14, 0.03] }], { slot: 'skin', paint: '#5a0f2a', bind: 'head', seg: 14, sub: 2, front: [0, 1, 0] });
  teeth(b, 'head', [0, 1.062, 0.06], 0.155, 0.125, 13, 0.065, false, undefined, 1);
  teeth(b, 'jaw', [0, 1.018, 0.055], 0.145, 0.12, 11, 0.058, true, undefined, 5);
  eye(b, 'head', [0.015, 1.185, 0.135], 0.074, '#ff4fd8', [0, 0.05, 1], { paint: '#6a4a80', slot: 'skin' });
  eye(b, 'head', [-0.115, 1.2, 0.09], 0.026, '#ff4fd8', [-0.6, 0.2, 1], { paint: '#5a3c70', slot: 'skin' });
  // ragged ears and a row of quills down the back
  both((s) => horn(b, 'head', [[s * 0.15, 1.18, -0.05], [s * 0.27, 1.27, -0.12], [s * 0.36, 1.25, -0.2]], 0.05, tone('#4b3468', 1.2), 'skin'));
  for (let i = 0; i < 8; i++) horn(b, body, [[0, 1.05 - i * 0.07, -0.13 - Math.sin(i * 0.5) * 0.04], [0, 1.12 - i * 0.07, -0.24], [0, 1.14 - i * 0.07, -0.33 + i * 0.012]], 0.026, grade(0.6, '#2a1a3a', 1.2, '#c06ad0'));
  return done(b, f, 1.2, { rim: '#ff4fd8', rimPower: 0.45, ember: '#ff4fd8' }, [], { lift: 0.16, carry: { hips: [0.25, 0, 0], spine: [0.35, 0, 0], chest: [0.35, 0, 0], neck: [-0.45, 0, 0], head: [-0.4, 0, 0], jaw: [0.22, 0, 0], upperArmL: [-0.55, 0, 0.4], upperArmR: [-0.55, 0, -0.4], foreArmL: [-0.7, 0, 0], foreArmR: [-0.7, 0, 0], off: [0, -0.07, 0] } });
}

/** Avcı: starved and long-limbed, no eyes at all, forearms grown into blades. */
export function buildStalker(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 0.92, hipX: 0.11, knee: 0.5, ankle: 0.09, spine: 1.02, chest: 1.2, neck: 1.42, head: 1.5, shoulderX: 0.2, shoulder: 1.4, elbow: 1.02, wrist: 0.62 };
  skeleton(b, f);
  const hide = mottled('#25382e', '#0c1510', 8);
  const body = b.chain(['hips', 'spine', 'chest', 'neck'], 0.07);
  b.loft([{ p: [0, 0.84, 0], r: [0.09, 0.08] }, { p: [0, 0.93, 0], r: [0.125, 0.1] }, { p: [0, 1.06, 0.01], r: [0.075, 0.07] }, { p: [0, 1.22, 0], r: [0.145, 0.14] }, { p: [0, 1.38, -0.01], r: [0.16, 0.11] }, { p: [0, 1.46, 0], r: [0.06, 0.06] }], {
    slot: 'skin', paint: hide, bind: body, seg: 22, sub: 5, bump: [0.03, 18],
    // ribs under thin hide
    sculpt: (d, _t, c) => 1 + 0.07 * Math.sin(c.y * 105 - Math.abs(d.x) * 2) * smooth(1.08, 1.16, c.y) * (1 - smooth(1.34, 1.4, c.y)),
  });
  arms(b, f, [0.056, 0.052, 0.038, 0.044, 0.036, 0.026], { slot: 'skin', paint: hide, bump: [0.05, 20], claw: '#0b120e', hand: 0.1, talon: 1.1 });
  legs(b, f, [0.09, 0.082, 0.05, 0.05, 0.03], { slot: 'skin', paint: hide, bump: [0.05, 20], claw: '#0b120e', foot: 0.19, toes: 2 });
  // long snouted skull, jaws like a pike
  b.loft([{ p: [0, 1.57, -0.2], r: [0.03, 0.035] }, { p: [0, 1.575, -0.08], r: [0.085, 0.08] }, { p: [0, 1.56, 0.06], r: [0.08, 0.062] }, { p: [0, 1.535, 0.2], r: [0.05, 0.036] }, { p: [0, 1.52, 0.3], r: [0.026, 0.02] }], { slot: 'skin', paint: mottled('#35503f', '#101a14', 14), bind: 'head', seg: 18, sub: 4, front: [0, 1, 0], sculpt: (d, t) => 1 - 0.22 * Math.max(0, d.y) * Math.sin(t * Math.PI) * (1 - Math.abs(d.x)) });
  b.loft([{ p: [0, 1.5, -0.05], r: [0.06, 0.028] }, { p: [0, 1.48, 0.1], r: [0.052, 0.02] }, { p: [0, 1.488, 0.27], r: [0.022, 0.013] }], { slot: 'skin', paint: '#1c2c22', bind: 'jaw', seg: 14, sub: 4, front: [0, 1, 0] });
  for (let i = 0; i < 9; i++) both((s) => {
    const z = 0.27 - i * 0.027;
    const w = lerp(0.02, 0.055, i / 8);
    b.add(new ConeGeometry(0.0062, 0.032 + rnd(i, 1) * 0.022, 5), { slot: 'skin', paint: '#cfd6b8', bind: 'head', at: [s * w, 1.515, z], rot: [Math.PI, 0, 0] });
    b.add(new ConeGeometry(0.0055, 0.028 + rnd(i, 2) * 0.02, 5), { slot: 'skin', paint: '#cfd6b8', bind: 'jaw', at: [s * w * 0.9, 1.508, z - 0.01] });
  });
  // instead of eyes, three gill-slits of light on each side
  both((s) => {
    for (let i = 0; i < 3; i++) b.loft([{ p: [s * 0.06, 1.615 - i * 0.004, 0.05 - i * 0.045], r: 0.001 }, { p: [s * 0.083, 1.585, 0.035 - i * 0.045], r: 0.0065 }, { p: [s * 0.08, 1.55, 0.02 - i * 0.045], r: 0.001 }], { slot: 'glow', paint: '#4dffb0', bind: 'head', seg: 6, sub: 3 });
    horn(b, 'head', [[s * 0.06, 1.62, -0.1], [s * 0.1, 1.72, -0.26], [s * 0.09, 1.74, -0.44]], 0.026, grade(1.6, '#1a2a20', 1.75, '#4dffb0'));
  });
  // a scythe of bone along each forearm
  both((s, T) => {
    const x = s * f.shoulderX;
    b.sheet(2, 12, (u, v) => {
      const e = Math.sin(v * Math.PI) ** 0.6;
      return [x + s * 0.012, lerp(1.06, 0.38, v), -0.03 - (1 - u) * e * 0.12 - v * v * 0.1];
    }, { slot: 'metal', paint: grade(0.4, '#c9ffe6', 1.0, '#26382e'), bind: `foreArm${T}`, thick: 0.01 });
  });
  for (let i = 0; i < 7; i++) horn(b, body, [[0, 1.44 - i * 0.075, -0.09], [0, 1.56 - i * 0.075, -0.24], [0, 1.6 - i * 0.075, -0.4 + i * 0.03]], 0.024, grade(1, '#16211a', 1.6, '#4dffb0'));
  const dangles: Dangle[] = [];
  const t = tail(b, 'tail', 'hips', [0, 0.95, -0.09], 6, 0.13, [0, -0.35, -0.94]);
  b.loft([...t.map((n, i) => ({ p: b.at(n), r: 0.045 - i * 0.0065 })), { p: [0, 0.67, -0.84] as V3, r: 0.002 }], { slot: 'skin', paint: hide, bind: b.chain(t, 0.05), seg: 9, sub: 3 });
  dangles.push({ bones: t, stiff: 55, drag: 0.5 });
  return done(b, f, 1.6, { rim: '#4dffb0', rimPower: 0.5, ember: '#4dffb0' }, dangles, { lift: 0.18, carry: { hips: [0.35, 0, 0], spine: [0.25, 0, 0], chest: [0.3, 0, 0], neck: [-0.35, 0, 0], head: [-0.45, 0, 0], jaw: [0.18, 0, 0], upperArmL: [-0.2, 0, 0.35], upperArmR: [-0.2, 0, -0.35], foreArmL: [-1.1, 0, 0], foreArmR: [-1.1, 0, 0], off: [0, -0.15, -0.04] } });
}

/** Tükürücü: all belly and throat, the venom shining through the skin. */
export function buildSpitter(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 0.42, hipX: 0.17, knee: 0.24, ankle: 0.06, spine: 0.55, chest: 0.8, neck: 1.02, head: 1.12, shoulderX: 0.24, shoulder: 0.95, elbow: 0.72, wrist: 0.5 };
  skeleton(b, f);
  b.bone('sac', 'neck', [0, 0.98, 0.14]);
  const hide = mottled('#5a5a24', '#23240e', 7);
  const body = b.chain(['hips', 'spine', 'chest', 'neck'], 0.09);
  b.loft([{ p: [0, 0.3, 0.02], r: [0.14, 0.14] }, { p: [0, 0.46, 0.06], r: [0.28, 0.29] }, { p: [0, 0.64, 0.05], r: [0.29, 0.28] }, { p: [0, 0.84, 0], r: [0.21, 0.19] }, { p: [0, 0.98, 0], r: [0.15, 0.13] }], { slot: 'skin', paint: (p, n) => (hide as (a: typeof p, c: typeof n) => Color)(p, n).lerp(new Color('#b8a860'), smooth(0.12, 0.3, p.z) * 0.7), bind: body, seg: 24, sub: 4, bump: [0.05, 11] });
  // warts
  for (let i = 0; i < 34; i++) {
    const a = rnd(i, 1) * 6.28;
    const y = lerp(0.4, 0.95, rnd(i, 2));
    const r = y < 0.75 ? 0.275 : 0.18;
    if (Math.cos(a) > 0.55) continue;
    b.add(new SphereGeometry(0.014 + rnd(i, 3) * 0.022, 8, 6), { slot: 'skin', paint: i % 4 ? '#6e6a2c' : '#c8d84a', bind: body, at: [Math.sin(a) * r, y, Math.cos(a) * r + 0.03] });
  }
  arms(b, f, [0.055, 0.05, 0.042, 0.034, 0.028], { slot: 'skin', paint: hide, claw: '#1c1c0a', hand: 0.09, fingers: 4, talon: 0.5 });
  legs(b, f, [0.13, 0.115, 0.075, 0.05], { slot: 'skin', paint: hide, foot: 0.24, claw: '#1c1c0a' });
  // toad's head: flat, wide, eyes on stalks, lips round as a pipe
  b.loft([{ p: [0, 1.18, -0.14], r: [0.12, 0.09] }, { p: [0, 1.19, 0.02], r: [0.2, 0.11] }, { p: [0, 1.17, 0.14], r: [0.15, 0.085] }, { p: [0, 1.155, 0.24], r: [0.082, 0.07] }], { slot: 'skin', paint: hide, bind: 'head', seg: 20, sub: 4, front: [0, 1, 0], bump: [0.05, 14] });
  b.add(new TorusGeometry(0.066, 0.026, 10, 22), { slot: 'skin', paint: '#8a7a3a', bind: 'head', at: [0, 1.152, 0.255], scale: [1, 0.85, 1], bump: [0.006, 30] });
  b.add(new SphereGeometry(0.06, 14, 10), { slot: 'glow', paint: '#9ab81a', bind: 'head', at: [0, 1.152, 0.235], scale: [1, 0.85, 0.4] });
  both((s) => eye(b, 'head', [s * 0.13, 1.29, 0.05], 0.056, '#d6ff3a', [s * 0.45, 0.15, 1], { paint: '#6a6828', slot: 'skin' }));
  // the sac under the chin, thin enough to see the glow through
  b.add(new SphereGeometry(0.15, 22, 16), { slot: 'glow', paint: (p) => new Color('#c8f02a').lerp(new Color('#5a7a08'), smooth(0.3, 0.75, noise3(p.x * 16, p.y * 16, p.z * 16))).multiplyScalar(0.55), bind: 'sac', at: [0, 0.98, 0.17], scale: [1.05, 0.92, 0.9] });
  b.add(new SphereGeometry(0.163, 20, 14), { slot: 'ice', paint: '#7a8a20', bind: 'sac', at: [0, 0.98, 0.17], scale: [1.05, 0.92, 0.9] });
  for (let i = 0; i < 6; i++) horn(b, body, [[(i % 2 ? 1 : -1) * 0.07, 1.0 - i * 0.075, -0.13 - i * 0.02], [(i % 2 ? 1 : -1) * 0.1, 1.08 - i * 0.075, -0.25 - i * 0.015]], 0.03, '#8a8a34', 'skin');
  return done(b, f, 1.32, { rim: '#d6ff3a', rimPower: 0.35, ember: '#d6ff3a', wobble: 0.012, glow: 1.6 }, [], { lift: 0.09, footZ: 0.03, splay: 0.45, weight: 0.4, carry: { chest: [0.12, 0, 0], head: [-0.1, 0, 0], upperArmL: [-0.4, 0, 0.6], upperArmR: [-0.4, 0, -0.6], foreArmL: [-0.9, 0, 0], foreArmR: [-0.9, 0, 0] } });
}

/** Ezici: shoulders like a wall, a head sunk between them, and a furnace where the ribs should be. */
export function buildBrute(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 0.95, hipX: 0.27, knee: 0.52, ankle: 0.12, spine: 1.12, chest: 1.45, neck: 1.95, head: 2.02, shoulderX: 0.62, shoulder: 1.85, elbow: 1.3, wrist: 0.78 };
  skeleton(b, f);
  const hide = mottled('#463a52', '#1c1626', 5);
  const body = b.chain(['hips', 'spine', 'chest'], 0.14);
  b.loft([{ p: [0, 0.8, 0], r: [0.26, 0.24] }, { p: [0, 0.98, 0], r: [0.37, 0.31] }, { p: [0, 1.2, 0.03], r: [0.4, 0.35] }, { p: [0, 1.5, 0.02], r: [0.52, 0.4] }, { p: [0, 1.78, -0.05], r: [0.58, 0.36] }, { p: [0, 1.98, -0.1], r: [0.34, 0.24] }], {
    slot: 'skin', paint: hide, bind: body, seg: 28, sub: 4, bump: [0.05, 6],
    sculpt: (d, _t, c) => 1 + 0.06 * Math.max(0, d.z) * Math.abs(d.x) * smooth(1.5, 1.7, c.y) - 0.2 * Math.max(0, d.z - 0.55) * smooth(1.05, 1.2, c.y) * (1 - smooth(1.5, 1.62, c.y)),
  });
  // the furnace: burning inside a ring of broken ribs
  b.add(new SphereGeometry(0.24, 20, 14), { slot: 'glow', paint: (p) => new Color('#ff6a1e').lerp(new Color('#ffd070'), smooth(0.4, 0.8, noise3(p.x * 9, p.y * 9, p.z * 9))), bind: body, at: [0, 1.32, 0.2], scale: [1.15, 0.85, 0.75] });
  for (let i = 0; i < 9; i++) both((s) => {
    if (i > 4) return;
    const y = 1.12 + i * 0.1;
    horn(b, body, [[s * 0.33, y + 0.03, 0.2], [s * 0.24, y + 0.01, 0.4], [s * 0.05, y - 0.02 + rnd(i, s + 2) * 0.03, 0.44]], 0.042, '#c9b795');
  });
  arms(b, f, [0.21, 0.2, 0.15, 0.17, 0.16, 0.13], { slot: 'skin', paint: hide, bump: [0.06, 7], claw: '#14101a', hand: 0.3, talon: 0.35, seg: 16 });
  legs(b, f, [0.22, 0.2, 0.15, 0.15, 0.13], { slot: 'skin', paint: hide, bump: [0.06, 7], claw: '#14101a', foot: 0.34, seg: 16 });
  // stone grown over the shoulders and knuckles
  plates(b, (i) => {
    const s = i % 2 ? 1 : -1;
    const k = Math.floor(i / 2);
    return { p: [s * (0.42 + (k % 4) * 0.1), 1.98 - (k % 3) * 0.09, -0.12 + Math.floor(k / 4) * 0.13], r: 0.12 + rnd(i, 6) * 0.06, bind: k % 4 > 1 ? `upperArm${s > 0 ? 'L' : 'R'}` : 'chest' };
  }, 22, '#4a4452');
  // head
  b.loft([{ p: [0, 2.1, -0.16], r: [0.13, 0.12] }, { p: [0, 2.13, 0], r: [0.18, 0.15] }, { p: [0, 2.08, 0.14], r: [0.15, 0.1] }], { slot: 'skin', paint: hide, bind: 'head', seg: 18, sub: 4, front: [0, 1, 0], bump: [0.05, 12] });
  b.loft([{ p: [0, 1.97, -0.02], r: [0.15, 0.06] }, { p: [0, 1.955, 0.14], r: [0.17, 0.06] }, { p: [0, 1.98, 0.23], r: [0.11, 0.04] }], { slot: 'skin', paint: tone('#463a52', 0.75), bind: 'jaw', seg: 16, sub: 3, front: [0, 1, 0] });
  teeth(b, 'jaw', [0, 2.0, 0.1], 0.13, 0.12, 9, 0.075, true, undefined, 3);
  both((s) => {
    b.add(new SphereGeometry(0.022, 10, 8), { slot: 'glow', paint: '#ff8a3c', bind: 'head', at: [s * 0.075, 2.14, 0.17] });
    b.loft([{ p: [s * 0.02, 2.165, 0.17], r: 0.022 }, { p: [s * 0.08, 2.185, 0.165], r: 0.03 }, { p: [s * 0.15, 2.18, 0.09], r: 0.018 }], { slot: 'skin', paint: '#2e2638', bind: 'head', seg: 8, sub: 3 });
    horn(b, 'head', [[s * 0.13, 2.2, -0.02], [s * 0.3, 2.3, 0.02], [s * 0.36, 2.46, 0.14]], 0.062, grade(2.15, '#2a2230', 2.45, '#d8c8a0'), 'stone', 60);
  });
  return done(b, f, 2.35, { rim: '#ff7a3c', rimPower: 0.4, ember: '#ff7a3c' }, [], { weight: 1, lift: 0.12, splay: 0.35, footX: 0.33, carry: { hips: [0.12, 0, 0], spine: [0.15, 0, 0], chest: [0.2, 0, 0], neck: [-0.15, 0, 0], head: [-0.2, 0, 0], upperArmL: [-0.15, 0, 0.25], upperArmR: [-0.15, 0, -0.25], foreArmL: [-0.45, 0, 0], foreArmR: [-0.45, 0, 0], off: [0, -0.06, 0] } });
}

/** Siper: a walking wall. Slabs of old masonry on every side and a single red slit to see through. */
export function buildBulwark(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 1.0, hipX: 0.34, knee: 0.56, ankle: 0.14, spine: 1.2, chest: 1.6, neck: 2.2, head: 2.28, shoulderX: 0.78, shoulder: 2.05, elbow: 1.42, wrist: 0.85 };
  skeleton(b, f);
  const rock = mottled('#5c5b62', '#2b2a31', 4);
  const core: Paint = (p) => new Color('#ff3b3b').lerp(new Color('#7a0d10'), smooth(0.35, 0.7, noise3(p.x * 6, p.y * 6, p.z * 6)));
  const body = b.chain(['hips', 'spine', 'chest'], 0.12);
  b.loft([{ p: [0, 0.85, 0], r: [0.28, 0.25] }, { p: [0, 1.25, 0], r: [0.4, 0.34] }, { p: [0, 1.75, 0], r: [0.55, 0.42] }, { p: [0, 2.15, 0], r: [0.4, 0.3] }], { slot: 'glow', paint: core, bind: body, seg: 16, sub: 3 });
  // courses of stone over it
  for (let row = 0; row < 6; row++) {
    const y = 0.92 + row * 0.24;
    const n = 9;
    const rx = [0.36, 0.44, 0.54, 0.64, 0.66, 0.52][row]!;
    const rz = rx * 0.76;
    for (let i = 0; i < n; i++) {
      const a = ((i + (row % 2) * 0.5) / n) * Math.PI * 2;
      const w = (rx * Math.PI * 2) / n;
      b.add(new BoxGeometry(w * 0.88, 0.225, 0.17, 3, 3, 2), { slot: 'stone', paint: rock, bind: body, at: [Math.sin(a) * rx, y, Math.cos(a) * rz], rot: [(rnd(i, row) - 0.5) * 0.14, a, (rnd(i, row + 9) - 0.5) * 0.1], bump: [0.018, 9] });
    }
  }
  arms(b, f, [0.22, 0.22, 0.18, 0.2, 0.2, 0.17], { slot: 'stone', paint: rock, bump: [0.12, 6], flat: true, claw: '#35343a', clawSlot: 'stone', hand: 0.34, talon: 0.2, seg: 10 });
  legs(b, f, [0.25, 0.24, 0.2, 0.2, 0.18], { slot: 'stone', paint: rock, bump: [0.12, 6], flat: true, foot: 0.4, seg: 10 });
  // a slab strapped to each forearm, carved with a seal
  both((s, T) => {
    const x = s * (f.shoulderX + 0.24);
    b.add(new BoxGeometry(0.15, 1.05, 0.78, 3, 8, 6), { slot: 'stone', paint: mottled('#6a6870', '#34333b', 3), bind: `foreArm${T}`, at: [x, 1.1, 0.03], bump: [0.03, 5], flat: true });
    b.add(new TorusGeometry(0.2, 0.016, 5, 6), { slot: 'glow', paint: '#ff5a5a', bind: `foreArm${T}`, at: [x + s * 0.092, 1.14, 0.03], rot: [0, Math.PI / 2, 0] });
    b.add(new BoxGeometry(0.02, 0.32, 0.022), { slot: 'glow', paint: '#ff5a5a', bind: `foreArm${T}`, at: [x + s * 0.092, 1.14, 0.03] });
    plates(b, (i) => ({ p: [s * (0.7 + (i % 3) * 0.11), 2.24 - (i % 2) * 0.12, -0.14 + Math.floor(i / 3) * 0.2], r: 0.18 + rnd(i, 7) * 0.06, bind: `upperArm${T}` }), 7, '#5c5b62');
  });
  // a block of a head with a slit cut in it
  b.add(new BoxGeometry(0.44, 0.38, 0.4, 4, 4, 4), { slot: 'stone', paint: rock, bind: 'head', at: [0, 2.42, 0.08], bump: [0.03, 7], flat: true });
  b.add(new BoxGeometry(0.5, 0.12, 0.46, 4, 2, 4), { slot: 'stone', paint: tone('#5c5b62', 0.7), bind: 'head', at: [0, 2.56, 0.08], bump: [0.025, 7], flat: true });
  b.add(new BoxGeometry(0.31, 0.04, 0.03), { slot: 'glow', paint: '#ff5a5a', bind: 'head', at: [0, 2.44, 0.285] });
  return done(b, f, 2.75, { rim: '#ff5a5a', rimPower: 0.25, ember: '#ff5a5a' }, [], { weight: 1, lift: 0.12, splay: 0.3, footX: 0.4, carry: { hips: [0.06, 0, 0], spine: [0.08, 0, 0], chest: [0.12, 0, 0], head: [-0.1, 0, 0], upperArmL: [-0.35, 0, 0.12], upperArmR: [-0.35, 0, -0.12], foreArmL: [-0.8, 0, 0], foreArmR: [-0.8, 0, 0], off: [0, -0.05, 0] } });
}

/** Kor: charred bones hung in fire. It has no legs; it drifts. */
export function buildEmber(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 0.95, hipX: 0.1, knee: 0.6, ankle: 0.3, spine: 1.05, chest: 1.22, neck: 1.48, head: 1.55, shoulderX: 0.28, shoulder: 1.42, elbow: 1.08, wrist: 0.76 };
  skeleton(b, f);
  const char: Paint = (p) => new Color('#2a1a16').lerp(new Color('#0e0908'), noise3(p.x * 12, p.y * 12, p.z * 12));
  const body = b.chain(['hips', 'spine', 'chest', 'neck'], 0.06);
  const fire: Paint = (p) => new Color('#ff5a12').lerp(new Color('#ffd25a'), smooth(0.4, 0.75, noise3(p.x * 8, p.y * 6, p.z * 8)));
  b.loft([{ p: [0, 0.8, 0], r: 0.04 }, { p: [0, 1.0, 0], r: [0.1, 0.09] }, { p: [0, 1.25, 0.01], r: [0.15, 0.12] }, { p: [0, 1.42, 0], r: [0.1, 0.08] }, { p: [0, 1.55, 0], r: 0.05 }], { slot: 'glow', paint: fire, bind: body, seg: 14, sub: 3 });
  // spine and ribs
  for (let i = 0; i < 10; i++) b.add(new DodecahedronGeometry(0.045 - i * 0.0012, 0), { slot: 'stone', paint: char, bind: body, at: [0, 0.84 + i * 0.066, -0.1 + Math.sin(i * 0.35) * 0.02], flat: true, rot: [i, i * 2, 0] });
  for (let i = 0; i < 5; i++) both((s) => horn(b, body, [[s * 0.02, 1.43 - i * 0.075, -0.1], [s * (0.2 - Math.abs(i - 1.5) * 0.018), 1.42 - i * 0.08, -0.02], [s * 0.17, 1.38 - i * 0.082, 0.12], [s * 0.05, 1.36 - i * 0.08, 0.17]], 0.026, char));
  arms(b, f, [0.052, 0.042, 0.03, 0.04, 0.028], { slot: 'stone', paint: char, bump: [0.2, 14], flat: true, claw: '#ff8a2a', clawSlot: 'glow', hand: 0.12, talon: 0.7, seg: 8 });
  plates(b, (i) => ({ p: [(i % 2 ? 1 : -1) * (0.25 + (i % 3) * 0.05), 1.47 - (i % 4) * 0.04, -0.03 + (i % 3) * 0.05], r: 0.065, bind: i % 2 ? 'upperArmL' : 'upperArmR' }), 8, '#241612');
  // a cracked skull, burning from inside
  b.add(new SphereGeometry(0.1, 16, 12), { slot: 'glow', paint: fire, bind: 'head', at: [0, 1.66, 0.02] });
  b.loft([{ p: [0, 1.6, 0.05], r: [0.07, 0.07] }, { p: [0, 1.66, 0.02], r: [0.105, 0.12] }, { p: [0, 1.74, 0], r: [0.11, 0.125] }, { p: [0, 1.8, -0.01], r: [0.07, 0.08] }], { slot: 'stone', paint: char, bind: 'head', seg: 16, sub: 3, flat: true, sculpt: (d, _t, c) => 1 - 0.42 * Math.exp(-((Math.abs(d.x) - 0.42) ** 2) / 0.03) * (d.z > 0 ? 1 : 0) * Math.exp(-((c.y - 1.68) ** 2) / 0.0009) });
  b.loft([{ p: [0, 1.575, 0], r: [0.06, 0.03] }, { p: [0, 1.56, 0.1], r: [0.055, 0.025] }], { slot: 'stone', paint: char, bind: 'jaw', seg: 10, sub: 2, flat: true, front: [0, 1, 0] });
  both((s) => {
    b.add(new SphereGeometry(0.022, 10, 8), { slot: 'glow', paint: '#fff0b0', bind: 'head', at: [s * 0.042, 1.685, 0.105] });
    horn(b, 'head', [[s * 0.08, 1.76, -0.01], [s * 0.18, 1.86, -0.04], [s * 0.16, 2.02, -0.02]], 0.036, grade(1.75, '#1a0f0c', 2.0, '#ff7a2a'), 'stone', 40);
  });
  // flames: tongues that hang from the body and stream behind it
  const dangles: Dangle[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const names = tail(b, `flame${i}`, 'hips', [Math.sin(a) * 0.06, 0.95, Math.cos(a) * 0.05], 4, 0.17, [Math.sin(a) * 0.14, -1, Math.cos(a) * 0.14]);
    const pts = names.map((n) => b.at(n));
    b.loft([{ p: pts[0]!, r: 0.075 }, { p: pts[1]!, r: 0.095 }, { p: pts[2]!, r: 0.06 }, { p: pts[3]!, r: 0.022 }, { p: [pts[3]![0] * 1.1, pts[3]![1] - 0.16, pts[3]![2] * 1.1], r: 0.002 }], { slot: 'veil', paint: grade(0.35, '#ff2a08', 0.95, '#ffb040'), bind: b.chain(names, 0.08), seg: 9, sub: 3 });
    dangles.push({ bones: names, stiff: 34, drag: 1.6 });
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.loft([{ p: [Math.sin(a) * 0.05, 1.74, Math.cos(a) * 0.05 - 0.02], r: 0.045 }, { p: [Math.sin(a) * 0.09, 1.86, Math.cos(a) * 0.08 - 0.06], r: 0.04 }, { p: [Math.sin(a + 0.5) * 0.07, 2.02 + rnd(i) * 0.1, Math.cos(a + 0.5) * 0.05 - 0.13], r: 0.002 }], { slot: 'veil', paint: grade(1.75, '#ffb040', 2.05, '#ff2a08'), bind: 'head', seg: 8, sub: 3 });
  }
  return done(b, f, 2.0, { rim: '#ff8a2a', rimPower: 0.9, ember: '#ffb020', glow: 2.6, wobble: 0.03 }, dangles, { floats: true, carry: { spine: [0.1, 0, 0], chest: [0.1, 0, 0], head: [-0.05, 0, 0], jaw: [0.2, 0, 0], upperArmL: [-0.4, 0, 0.6], upperArmR: [-0.4, 0, -0.6], foreArmL: [-0.8, 0, 0], foreArmR: [-0.8, 0, 0], off: [0, 0.12, 0] } });
}

/** Ayaz: a figure broken out of a glacier. Every edge is sharp; something pale burns far inside. */
export function buildFrost(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 1.0, hipX: 0.2, knee: 0.55, ankle: 0.1, spine: 1.12, chest: 1.36, neck: 1.72, head: 1.78, shoulderX: 0.42, shoulder: 1.64, elbow: 1.18, wrist: 0.76 };
  skeleton(b, f);
  const ice: Paint = (p) => new Color('#a9dcf2').lerp(new Color('#3f7fa8'), smooth(0.3, 0.75, noise3(p.x * 4, p.y * 4, p.z * 4)));
  const body = b.chain(['hips', 'spine', 'chest', 'neck'], 0.08);
  b.loft([{ p: [0, 1.0, 0], r: 0.09 }, { p: [0, 1.4, 0], r: 0.17 }, { p: [0, 1.65, 0], r: 0.08 }], { slot: 'glow', paint: '#8fd8ff', bind: body, seg: 7, sub: 1, flat: true });
  b.loft([{ p: [0, 0.86, 0], r: [0.17, 0.15] }, { p: [0, 1.02, 0], r: [0.25, 0.2] }, { p: [0, 1.2, 0], r: [0.2, 0.17] }, { p: [0, 1.46, 0], r: [0.36, 0.27] }, { p: [0, 1.66, 0], r: [0.32, 0.2] }, { p: [0, 1.76, 0], r: [0.12, 0.11] }], { slot: 'ice', paint: ice, bind: body, seg: 8, sub: 1, flat: true, bump: [0.12, 5] });
  const shard = (bind: Bind, at: V3, to: V3, r: number) => b.loft([{ p: at, r: r * 0.65 }, { p: [lerp(at[0], to[0], 0.35), lerp(at[1], to[1], 0.35), lerp(at[2], to[2], 0.35)], r }, { p: to, r: 0.002 }], { slot: 'ice', paint: ice, bind, seg: 5, sub: 1, flat: true, cap: [0, 0] });
  arms(b, f, [0.12, 0.13, 0.085, 0.11, 0.07], { slot: 'ice', paint: ice, flat: true, seg: 6, bump: [0.15, 6], claw: '#dff6ff', clawSlot: 'ice', hand: 0.17, talon: 1.1, fingers: 4 });
  legs(b, f, [0.17, 0.16, 0.1, 0.12, 0.08], { slot: 'ice', paint: ice, flat: true, seg: 6, bump: [0.15, 6], foot: 0.26, toes: 2 });
  both((s, T) => {
    for (let i = 0; i < 5; i++) shard(`upperArm${T}`, [s * (0.36 + i * 0.045), 1.68 - i * 0.03, -0.06 + (i % 2) * 0.1], [s * (0.5 + i * 0.12), 2.16 - i * 0.12, -0.22 + (i % 3) * 0.08], 0.075 - i * 0.006);
    shard(`foreArm${T}`, [s * 0.46, 1.16, -0.05], [s * 0.6, 1.36, -0.34], 0.055);
    shard(`shin${T}`, [s * 0.2, 0.55, 0.08], [s * 0.22, 0.8, 0.24], 0.05);
  });
  for (let i = 0; i < 7; i++) shard(body, [(rnd(i, 1) - 0.5) * 0.3, 1.66 - i * 0.09, -0.16], [(rnd(i, 2) - 0.5) * 0.7, 2.02 - i * 0.13, -0.52 - rnd(i, 3) * 0.12], 0.07);
  // a faceted head with a jag of antlers
  b.loft([{ p: [0, 1.74, 0.06], r: [0.05, 0.05] }, { p: [0, 1.84, 0.04], r: [0.12, 0.13] }, { p: [0, 1.96, 0], r: [0.13, 0.15] }, { p: [0, 2.05, -0.03], r: [0.06, 0.07] }], { slot: 'ice', paint: ice, bind: 'head', seg: 7, sub: 1, flat: true });
  both((s) => {
    b.loft([{ p: [s * 0.022, 1.9, 0.165], r: 0.001 }, { p: [s * 0.06, 1.915, 0.15], r: 0.0115 }, { p: [s * 0.105, 1.945, 0.1], r: 0.001 }], { slot: 'glow', paint: '#ffffff', bind: 'head', seg: 5, sub: 2 });
    for (let i = 0; i < 4; i++) shard('head', [s * (0.04 + i * 0.028), 2.0 - i * 0.03, -0.02 - i * 0.03], [s * (0.09 + i * 0.13), 2.42 - i * 0.09, -0.1 - i * 0.07], 0.042);
  });
  return done(b, f, 2.4, { rim: '#d8f6ff', rimPower: 1.1, ember: '#bdf0ff', glow: 1.7 }, [], { weight: 0.6, lift: 0.12, footX: 0.24, carry: { hips: [0.05, 0, 0], spine: [0.1, 0, 0], chest: [0.12, 0, 0], head: [-0.08, 0, 0], upperArmL: [-0.15, 0, 0.3], upperArmR: [-0.15, 0, -0.3], foreArmL: [-0.5, 0, 0], foreArmR: [-0.5, 0, 0] } });
}

/** Ağız: nothing but a mouth on stubby legs, with tiny useless hands and too many eyes. */
export function buildMaw(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 0.62, hipX: 0.42, knee: 0.36, ankle: 0.1, spine: 0.85, chest: 1.1, neck: 1.25, head: 1.3, shoulderX: 0.98, shoulder: 1.25, elbow: 1.02, wrist: 0.82 };
  skeleton(b, f);
  // this one's jaws hinge far back: the whole upper half is the head
  b.bones.find((x) => x.name === 'head')!.at = [0, 1.25, -0.55];
  b.bones.find((x) => x.name === 'jaw')!.at = [0, 1.2, -0.55];
  b.bones.find((x) => x.name === 'jaw')!.parent = 'chest';
  const flesh = mottled('#6a2438', '#2a0c18', 5);
  const wet: Paint = (p) => new Color('#8a1830').lerp(new Color('#3a0614'), smooth(0.2, 0.9, -p.z + 0.4));
  // upper and lower halves, each a deep bowl with its own inside
  const bowl = (dir: 1 | -1, bind: string) => {
    const y0 = dir > 0 ? 1.27 : 1.2;
    const at = (r: number) => (u: number, v: number): V3 => {
      const a = u * Math.PI * 2;
      const e = v * Math.PI * 0.5;
      const bump = 1 + 0.07 * (noise3(Math.sin(a) * 3 + 5, v * 5, Math.cos(a) * 3 + dir) - 0.5) * 2;
      return [Math.sin(a) * Math.cos(e) * r * 1.02 * bump, y0 + dir * Math.sin(e) * r * (dir > 0 ? 0.82 : 0.78) * bump, Math.cos(a) * Math.cos(e) * r * 1.08 * bump];
    };
    const out = at(0.92);
    const inn = at(0.78);
    b.sheet(34, 12, (u, v) => out(dir > 0 ? u : 1 - u, 1 - v), { slot: 'skin', paint: flesh, bind, thick: 0.02 });
    b.sheet(26, 9, (u, v) => inn(dir > 0 ? 1 - u : u, 1 - v), { slot: 'ice', paint: wet, bind, thick: 0.01 });
    // the lip
    b.add(new TorusGeometry(0.86, 0.085, 10, 46), { slot: 'skin', paint: '#8a3448', bind, at: [0, y0, 0], rot: [Math.PI / 2, 0, 0], scale: [1.0, 1.07, 0.8], bump: [0.03, 7] });
    for (let row = 0; row < 2; row++) teeth(b, bind, [0, y0 - dir * (0.02 + row * 0.02), 0.02], 0.85 - row * 0.12, 0.9 - row * 0.12, 15 - row * 4, 0.21 - row * 0.05, dir < 0, '#e2d6b0', dir + row * 3 + 4, 1.2);
  };
  bowl(1, 'head');
  bowl(-1, 'jaw');
  // tongue
  const dangles: Dangle[] = [];
  const t = ['tongue0', 'tongue1', 'tongue2', 'tongue3'];
  t.forEach((n, i) => b.bone(n, i ? t[i - 1]! : 'jaw', [0, 1.0 + i * 0.03, -0.25 + i * 0.36]));
  b.loft([{ p: [0, 0.96, -0.4], r: [0.2, 0.1] }, { p: [0, 1.02, 0], r: [0.27, 0.1] }, { p: [0, 1.07, 0.45], r: [0.24, 0.075] }, { p: [0, 1.1, 0.85], r: [0.15, 0.05] }, { p: [0, 1.08, 1.12], r: [0.04, 0.02] }], { slot: 'ice', paint: '#d83a5c', bind: b.chain(t, 0.12), seg: 14, sub: 4, front: [0, 1, 0], sculpt: (d) => 1 - 0.3 * Math.max(0, d.y) * (1 - Math.min(1, Math.abs(d.x) * 5)) });
  // eyes, wherever they fit
  const eyes: [number, number, number][] = [[-0.5, 0.62, 0.075], [-0.16, 0.75, 0.115], [0.22, 0.62, 0.085], [0.5, 0.85, 0.06], [0.02, 1.08, 0.055], [-0.75, 0.95, 0.05], [0.8, 0.5, 0.05]];
  for (const [az, el, r] of eyes) {
    const d: V3 = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
    eye(b, 'head', [d[0] * 0.91, 1.27 + d[1] * 0.74, d[2] * 0.96], r, '#fff36a', [d[0], d[1] * 0.35, d[2] + 0.5], { paint: '#7a2c40', slot: 'skin' });
  }
  for (let i = 0; i < 16; i++) {
    const a = Math.PI + lerp(-1.3, 1.3, rnd(i, 1));
    const e = lerp(0.2, 1.2, rnd(i, 2));
    const d: V3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
    horn(b, 'head', [[d[0] * 0.9, 1.27 + d[1] * 0.72, d[2] * 0.95], [d[0] * 1.1, 1.36 + d[1] * 0.86, d[2] * 1.15], [d[0] * 1.16, 1.48 + d[1] * 0.88, d[2] * 1.3]], 0.05, grade(1.3, '#3a1020', 2.2, '#c86a7a'), 'skin');
  }
  arms(b, f, [0.07, 0.06, 0.045, 0.035], { slot: 'skin', paint: flesh, claw: '#1a0a10', hand: 0.12, talon: 0.5, seg: 9 });
  legs(b, f, [0.24, 0.22, 0.16, 0.13], { slot: 'skin', paint: flesh, bump: [0.08, 8], claw: '#1a0a10', foot: 0.32 });
  dangles.push({ bones: t.slice(1), stiff: 40, drag: 0.4 });
  return done(b, f, 2.2, { rim: '#ff3a6a', rimPower: 0.4, ember: '#ff3a6a', wobble: 0.015 }, dangles, { weight: 0.8, lift: 0.18, footX: 0.44, splay: 0.4, carry: { head: [-0.3, 0, 0], jaw: [0.24, 0, 0], upperArmL: [-0.7, 0, 0.7], upperArmR: [-0.7, 0, -0.7], foreArmL: [-1.2, 0, 0], foreArmR: [-1.2, 0, 0] } });
}

/** Sırık: twice a person's height and no wider, arms past its knees, a mouth that opens the wrong way. */
export function buildLank(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 2.05, hipX: 0.16, knee: 1.1, ankle: 0.12, spine: 2.2, chest: 2.6, neck: 3.12, head: 3.35, shoulderX: 0.33, shoulder: 3.05, elbow: 1.95, wrist: 0.95 };
  skeleton(b, f);
  const hide = mottled('#b7ad9c', '#6d6358', 4);
  const body = b.chain(['hips', 'spine', 'chest', 'neck', 'head'], 0.12);
  b.loft([{ p: [0, 1.92, 0], r: [0.13, 0.11] }, { p: [0, 2.08, 0], r: [0.19, 0.13] }, { p: [0, 2.3, 0], r: [0.115, 0.09] }, { p: [0, 2.62, 0], r: [0.2, 0.17] }, { p: [0, 2.95, -0.01], r: [0.25, 0.15] }, { p: [0, 3.1, -0.01], r: [0.12, 0.09] }, { p: [0, 3.25, 0], r: 0.055 }, { p: [0, 3.42, 0.02], r: 0.055 }], {
    slot: 'skin', paint: hide, bind: body, seg: 22, sub: 5, bump: [0.03, 9],
    sculpt: (d, _t, c) => 1 + 0.085 * Math.sin(c.y * 58 - Math.abs(d.x) * 2.2) * smooth(2.35, 2.5, c.y) * (1 - smooth(2.92, 3.0, c.y)) - 0.12 * Math.max(0, d.z) * smooth(2.2, 2.3, c.y) * (1 - smooth(2.36, 2.48, c.y)),
  });
  arms(b, f, [0.07, 0.06, 0.042, 0.058, 0.044, 0.04, 0.034], { slot: 'skin', paint: hide, bump: [0.08, 9], claw: '#1b1816', hand: 0.24, talon: 1.1, seg: 10 });
  legs(b, f, [0.12, 0.1, 0.075, 0.07, 0.066, 0.045], { slot: 'skin', paint: hide, bump: [0.06, 9], claw: '#1b1816', foot: 0.3, seg: 10 });
  // knobbed joints
  both((s, T) => {
    b.add(new IcosahedronGeometry(0.085, 2), { slot: 'skin', paint: '#9a9080', bind: `shin${T}`, at: [s * 0.16, 1.1, 0.015], bump: [0.012, 16] });
    b.add(new IcosahedronGeometry(0.066, 2), { slot: 'skin', paint: '#9a9080', bind: `foreArm${T}`, at: [s * 0.33, 1.95, -0.01], bump: [0.012, 16] });
  });
  // the head: a long gourd, split from brow to chin
  b.loft([{ p: [0, 3.3, 0.07], r: [0.07, 0.07] }, { p: [0, 3.45, 0.05], r: [0.13, 0.15] }, { p: [0, 3.65, 0.01], r: [0.145, 0.165] }, { p: [0, 3.84, -0.03], r: [0.1, 0.12] }], { slot: 'skin', paint: hide, bind: 'head', seg: 26, sub: 5, bump: [0.03, 10], sculpt: (d, _t, c) => (d.z > 0 ? 1 - 0.34 * Math.exp(-(d.x * d.x) / 0.035) * smooth(3.32, 3.4, c.y) * (1 - smooth(3.7, 3.78, c.y)) : 1) });
  b.loft([{ p: [0, 3.34, 0.1], r: [0.012, 0.02] }, { p: [0, 3.52, 0.115], r: [0.05, 0.035] }, { p: [0, 3.73, 0.095], r: [0.012, 0.02] }], { slot: 'skin', paint: '#3a0810', bind: 'head', seg: 12, sub: 4 });
  for (let i = 0; i < 11; i++) both((s) => {
    const k = i / 10;
    const y = lerp(3.35, 3.71, k);
    const w = Math.sin(k * Math.PI) * 0.055 + 0.014;
    b.loft([{ p: [s * (w + 0.014), y, 0.165], r: 0.011 }, { p: [s * w * 0.4, y + (rnd(i, s + 2) - 0.5) * 0.02, 0.188], r: 0.007 }, { p: [s * -0.012, y + (rnd(i, s + 4) - 0.5) * 0.03, 0.182], r: 0.0008 }], { slot: 'skin', paint: '#e6dcbc', bind: 'head', seg: 6, sub: 2 });
  });
  eye(b, 'head', [0.105, 3.67, 0.105], 0.034, '#7dffcf', [0.5, 0, 1], { paint: '#8a8072', slot: 'skin' });
  eye(b, 'head', [-0.112, 3.6, 0.09], 0.022, '#7dffcf', [-0.6, 0, 1], { paint: '#8a8072', slot: 'skin' });
  // thin black hair to the waist
  const dangles: Dangle[] = [];
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + lerp(-1.7, 1.7, i / 8);
    const names = tail(b, `hair${i}`, 'head', [Math.sin(a) * 0.12, 3.74, Math.cos(a) * 0.13 - 0.02], 4, 0.26 + rnd(i) * 0.06, [Math.sin(a) * 0.12, -1, Math.cos(a) * 0.1]);
    const pts = names.map((n) => b.at(n));
    b.loft([{ p: [pts[0]![0] * 0.4, 3.84, pts[0]![2] * 0.4], r: [0.02, 0.012] }, ...pts.map((p, k) => ({ p, r: [0.032 - k * 0.004, 0.014] as [number, number] })), { p: [pts[3]![0], pts[3]![1] - 0.24, pts[3]![2]] as V3, r: 0.001 }], { slot: 'hair', paint: '#15131a', bind: b.chain(['head', ...names], 0.08), seg: 7, sub: 3 });
    dangles.push({ bones: names, stiff: 26, drag: 0.9 });
  }
  return done(b, f, 3.85, { rim: '#7dffcf', rimPower: 0.35, ember: '#7dffcf' }, dangles, { lift: 0.14, weight: 0.3, carry: { hips: [0.12, 0, 0], spine: [0.16, 0, 0], chest: [0.24, 0, 0], neck: [0.1, 0, 0], head: [-0.35, 0, 0.12], upperArmL: [-0.1, 0, 0.1], upperArmR: [-0.1, 0, -0.1], foreArmL: [-0.2, 0, 0], foreArmR: [-0.2, 0, 0], off: [0, -0.06, 0] } });
}

/** Çark: a blight grown round old machinery. Riveted plate, turning gears, pistons, and flesh in the seams. */
/** Meshed wheels: the smaller ones turn faster, and the other way. */
function turnGears(rig: Rig, t: number): void {
  rig.bone('gearA')!.rotation.z = t * 0.9;
  rig.bone('gearB')!.rotation.z = -t * 1.2;
  rig.bone('gearC')!.rotation.z = t * 2.4;
}

export function buildGolem(): BipedModel {
  const b = new ModelBuilder();
  const f: Frame = { hip: 0.98, hipX: 0.3, knee: 0.55, ankle: 0.15, spine: 1.15, chest: 1.5, neck: 2.12, head: 2.18, shoulderX: 0.76, shoulder: 1.95, elbow: 1.38, wrist: 0.88 };
  skeleton(b, f);
  b.bone('gearA', 'chest', [0, 1.72, -0.55]).bone('gearB', 'chest', [0.46, 1.32, -0.5]).bone('gearC', 'chest', [0.27, 1.52, 0.47]);
  const iron: Paint = (p) => new Color('#6b6459').lerp(new Color('#6a3218'), smooth(0.45, 0.78, noise3(p.x * 6 + 4, p.y * 6, p.z * 6)) * 0.85);
  const brass = '#a5813f';
  const body = b.chain(['hips', 'spine', 'chest'], 0.05);
  const gear = (bone: string, at: V3, r: number, n: number, face: V3) => {
    b.add(new TorusGeometry(r * 0.72, r * 0.16, 8, 28), { slot: 'metal', paint: brass, bind: bone, at, rot: face });
    b.add(new CylinderGeometry(r * 0.2, r * 0.2, r * 0.42, 12), { slot: 'metal', paint: '#54452a', bind: bone, at, rot: [Math.PI / 2 + face[0], face[1], face[2]] });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      b.add(new BoxGeometry(r * 0.24, r * 0.26, r * 0.28), { slot: 'metal', paint: brass, bind: bone, at: [at[0] + Math.cos(a) * r * 0.92, at[1] + Math.sin(a) * r * 0.92, at[2]], rot: [0, 0, a] });
    }
    for (let i = 0; i < 4; i++) b.add(new BoxGeometry(r * 1.3, r * 0.1, r * 0.12), { slot: 'metal', paint: '#7a6032', bind: bone, at, rot: [0, 0, (i / 4) * Math.PI] });
  };
  // a boiler of a body: rounded plates in bands, meat pushing out between them
  b.loft([{ p: [0, 0.92, 0], r: [0.3, 0.26] }, { p: [0, 1.3, 0], r: [0.46, 0.36] }, { p: [0, 1.85, 0], r: [0.56, 0.4] }, { p: [0, 2.08, 0], r: [0.34, 0.26] }], { slot: 'ice', paint: mottled('#8a2248', '#3a0a20', 7), bind: body, seg: 20, sub: 4, bump: [0.09, 7] });
  const bands: [number, number, number, number][] = [[0.92, 1.1, 0.35, 0.4], [1.16, 1.42, 0.47, 0.55], [1.49, 1.76, 0.6, 0.64], [1.83, 2.02, 0.6, 0.47]];
  bands.forEach(([y0, y1, r0, r1], k) => {
    b.sheet(40, 3, (u, v) => {
      const a = u * Math.PI * 2;
      const r = lerp(r1, r0, v) * (1 - 0.012 * Math.max(0, Math.cos(a * 10)));
      return [Math.sin(a) * r, lerp(y1, y0, v), Math.cos(a) * r * 0.77];
    }, { slot: 'metal', paint: iron, bind: body, thick: 0.03 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      b.add(new SphereGeometry(0.021, 8, 6), { slot: 'metal', paint: '#b8ad98', bind: body, at: [Math.sin(a) * (r1 + 0.006), y1 - 0.035, Math.cos(a) * (r1 * 0.77 + 0.006)] });
      if (k === 2) b.add(new SphereGeometry(0.021, 8, 6), { slot: 'metal', paint: '#b8ad98', bind: body, at: [Math.sin(a) * (r0 + 0.006), y0 + 0.035, Math.cos(a) * (r0 * 0.77 + 0.006)] });
    }
  });
  // furnace grate in the belly
  b.add(new BoxGeometry(0.34, 0.2, 0.05), { slot: 'glow', paint: '#ff5a1a', bind: body, at: [-0.05, 1.29, 0.385] });
  for (let i = 0; i < 6; i++) b.add(new BoxGeometry(0.022, 0.24, 0.05), { slot: 'metal', paint: '#2c2824', bind: body, at: [-0.2 + i * 0.06, 1.29, 0.41] });
  gear('gearA', [0, 1.72, -0.55], 0.42, 12, [0, 0, 0]);
  gear('gearB', [0.46, 1.32, -0.5], 0.24, 9, [0, 0, 0]);
  gear('gearC', [0.27, 1.52, 0.47], 0.13, 8, [0, 0, 0]);
  both((s, T) => {
    const x = s * f.shoulderX;
    // chimneys
    b.loft([{ p: [s * 0.3, 1.95, -0.26], r: 0.07 }, { p: [s * 0.32, 2.3, -0.32], r: 0.062 }, { p: [s * 0.32, 2.5, -0.33], r: 0.082 }], { slot: 'metal', paint: iron, bind: 'chest', seg: 12, sub: 3, cap: [0, 0] });
    b.add(new CylinderGeometry(0.055, 0.055, 0.02, 12), { slot: 'glow', paint: '#ff5a1a', bind: 'chest', at: [s * 0.32, 2.5, -0.33] });
    // shoulder dome, piston arm, iron fist
    b.add(new SphereGeometry(0.25, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), { slot: 'metal', paint: iron, bind: `upperArm${T}`, at: [x, 1.93, 0] });
    for (let i = 0; i < 8; i++) b.add(new SphereGeometry(0.019, 8, 6), { slot: 'metal', paint: '#b8ad98', bind: `upperArm${T}`, at: [x + Math.sin(i * 0.785) * 0.24, 1.9, Math.cos(i * 0.785) * 0.24] });
    b.loft([{ p: [x, 1.85, 0], r: 0.13 }, { p: [x, 1.45, 0], r: 0.1 }], { slot: 'metal', paint: iron, bind: `upperArm${T}`, seg: 14, sub: 2 });
    b.add(new CylinderGeometry(0.13, 0.13, 0.26, 16), { slot: 'metal', paint: brass, bind: `foreArm${T}`, at: [x, 1.38, 0], rot: [0, 0, Math.PI / 2] });
    b.loft([{ p: [x, 1.36, 0], r: 0.11 }, { p: [x, 1.22, 0], r: 0.17 }, { p: [x, 0.98, 0], r: 0.185 }, { p: [x, 0.9, 0], r: 0.13 }], { slot: 'metal', paint: iron, bind: `foreArm${T}`, seg: 16, sub: 3 });
    for (const z of [0.13, -0.13]) b.loft([{ p: [x + s * 0.1, 1.75, z], r: 0.027 }, { p: [x + s * 0.1, 1.15, z], r: 0.027 }], { slot: 'metal', paint: '#cfc7b6', bind: b.chain([`upperArm${T}`, `foreArm${T}`], 0.02), seg: 8, sub: 4 });
    b.add(new BoxGeometry(0.29, 0.29, 0.33, 2, 2, 2), { slot: 'metal', paint: iron, bind: `hand${T}`, at: [x, 0.74, 0] });
    for (let i = 0; i < 3; i++) b.loft([{ p: [x + s * 0.03, 0.62, -0.11 + i * 0.11], r: 0.05 }, { p: [x + s * 0.03, 0.5, -0.11 + i * 0.11], r: 0.046 }, { p: [x - s * 0.06, 0.42, -0.1 + i * 0.11], r: 0.03 }], { slot: 'metal', paint: '#4a443c', bind: `hand${T}`, seg: 8, sub: 2 });
    // legs: a drum, a piston, a plate for a foot
    const lx = s * f.hipX;
    b.loft([{ p: [lx, 1.02, 0], r: 0.19 }, { p: [lx, 0.7, 0], r: 0.16 }, { p: [lx, 0.6, 0], r: 0.1 }], { slot: 'metal', paint: iron, bind: `thigh${T}`, seg: 14, sub: 3 });
    b.add(new CylinderGeometry(0.115, 0.115, 0.24, 14), { slot: 'metal', paint: brass, bind: `shin${T}`, at: [lx, 0.55, 0], rot: [0, 0, Math.PI / 2] });
    b.loft([{ p: [lx, 0.52, 0], r: 0.1 }, { p: [lx, 0.4, 0], r: 0.16 }, { p: [lx, 0.18, 0], r: 0.175 }], { slot: 'metal', paint: iron, bind: `shin${T}`, seg: 14, sub: 3 });
    b.add(new BoxGeometry(0.36, 0.15, 0.52, 3, 2, 3), { slot: 'metal', paint: iron, bind: `foot${T}`, at: [lx, 0.08, 0.06], bump: [0.008, 9] });
  });
  // a diver's helmet with one red lens
  b.add(new SphereGeometry(0.27, 24, 16), { slot: 'metal', paint: iron, bind: 'head', at: [0, 2.32, 0.05], scale: [1, 0.95, 1] });
  b.add(new TorusGeometry(0.15, 0.034, 10, 26), { slot: 'metal', paint: brass, bind: 'head', at: [0, 2.33, 0.285] });
  b.add(new SphereGeometry(0.14, 18, 12), { slot: 'glow', paint: (p) => new Color('#ff2a1a').lerp(new Color('#ffb060'), smooth(0.07, 0, Math.hypot(p.x, p.y - 2.33))), bind: 'head', at: [0, 2.33, 0.27], scale: [1, 1, 0.42] });
  for (let i = 0; i < 8; i++) b.add(new SphereGeometry(0.016, 8, 6), { slot: 'metal', paint: '#b8ad98', bind: 'head', at: [Math.cos(i * 0.785) * 0.15, 2.33 + Math.sin(i * 0.785) * 0.15, 0.318] });
  return done(b, f, 2.7, { rim: '#ff7a3a', rimPower: 0.3, ember: '#ff5a2a' }, [], { weight: 1, lift: 0.12, splay: 0.15, footX: 0.34, live: turnGears, carry: { upperArmL: [-0.1, 0, 0.12], upperArmR: [-0.1, 0, -0.12], foreArmL: [-0.4, 0, 0], foreArmR: [-0.4, 0, 0], off: [0, -0.04, 0] } });
}
