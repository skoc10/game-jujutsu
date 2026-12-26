import { Color, CylinderGeometry, DodecahedronGeometry, SphereGeometry, TorusGeometry, type Vector3 } from 'three';
import { both, grade, lerp, ModelBuilder, noise3, rnd, smooth, type Bind, type Paint, type Slot, type V3 } from '../model/build';
import type { SurfaceStyle } from '../model/material';
import { ripple, type BirdShape, type FishShape, type FrogShape, type QuadShape, type SnakeShape } from '../model/motion';
import type { CharModel, Dangle } from '../model/rig';
import { eye, horn, mottled, plates, teeth } from './blights';
import { tail } from './human';

/** The spirit beasts. Living animals first, with their magic showing where light would. */

export interface BeastModel extends CharModel {
  shape: QuadShape | BirdShape | FishShape | FrogShape | SnakeShape;
}

type Tint = (p: Vector3, n: Vector3) => Color;
const asPaint = (p: Paint): Tint => (typeof p === 'string' ? () => new Color(p) : p);
const pack = (b: ModelBuilder, height: number, style: SurfaceStyle, dangles: Dangle[], shape: BeastModel['shape']): BeastModel => ({ ...b.finish(), dangles, height, style, shape });

// ---------- Four legs ----------

interface QuadFrame {
  hips: V3;
  spine: V3;
  chest: V3;
  neck: V3;
  head: V3;
  front: { x: number; z: number; top: number; knee: number; paw: number };
  hind: { x: number; z: number; top: number; knee: number; paw: number };
}

const CORNERS = ['FL', 'FR', 'HL', 'HR'] as const;

function quadBones(b: ModelBuilder, f: QuadFrame): void {
  b.bone('hips', null, f.hips).bone('spine', 'hips', f.spine).bone('chest', 'spine', f.chest).bone('neck', 'chest', f.neck).bone('head', 'neck', f.head).bone('jaw', 'head', [0, f.head[1] - 0.02, f.head[2] + 0.02]);
  for (const c of CORNERS) {
    const l = c[0] === 'F' ? f.front : f.hind;
    const x = l.x * (c[1] === 'L' ? 1 : -1);
    b.bone(`up${c}`, c[0] === 'F' ? 'chest' : 'hips', [x, l.top, l.z]).bone(`low${c}`, `up${c}`, [x, l.knee, l.z]).bone(`paw${c}`, `low${c}`, [x, l.paw, l.z]);
  }
}

interface LegSpec {
  slot: Slot;
  paint: Paint;
  /** Radii from the shoulder down to the paw joint, then down the cannon to the ground. */
  up: [number, number][];
  down: [number, number][];
  bump?: [number, number];
  seg?: number;
}

function quadLegs(b: ModelBuilder, f: QuadFrame, front: LegSpec, hind: LegSpec, foot: (corner: string, x: number, z: number, side: 1 | -1) => void): void {
  for (const c of CORNERS) {
    const isFront = c[0] === 'F';
    const l = isFront ? f.front : f.hind;
    const o = isFront ? front : hind;
    const side = c[1] === 'L' ? 1 : -1;
    const x = l.x * side;
    const n = o.up.length;
    const m = o.down.length;
    b.loft(
      [
        ...o.up.map(([rx, rz], i) => ({ p: [x - side * rx * 0.25 * (1 - i / n), lerp(l.top + rz * 0.3, l.paw, i / n), l.z] as V3, r: [rx, rz] as [number, number] })),
        ...o.down.map(([rx, rz], i) => ({ p: [x, lerp(l.paw, 0.03, i / (m - 1)), l.z] as V3, r: [rx, rz] as [number, number] })),
      ],
      { slot: o.slot, paint: o.paint, bind: b.chain([`up${c}`, `low${c}`, `paw${c}`], (l.top - l.paw) * 0.12), seg: o.seg ?? 12, sub: 3, cap: [0.8, 0.2], bump: o.bump },
    );
    foot(c, x, l.z, side);
  }
}

/** A clump of fur: a flat, pointed lock that lies along the body. */
function tuft(b: ModelBuilder, at: V3, dir: V3, len: number, width: number, paint: Paint, bind: Bind, slot: Slot = 'hair', curl = 0.25, out?: V3): void {
  const l = Math.hypot(...dir) || 1;
  const d = dir.map((v) => v / l) as V3;
  b.loft(
    [0, 0.35, 0.72, 1].map((t, i) => ({ p: [at[0] + d[0] * len * t, at[1] + d[1] * len * t - curl * len * t * t, at[2] + d[2] * len * t] as V3, r: [width * [0.7, 1, 0.65, 0.04][i]!, width * [0.35, 0.45, 0.3, 0.04][i]!] as [number, number] })),
    { slot, paint, bind, seg: 6, sub: 2, cap: [0.3, 0.2], front: out ?? [d[0] * 0.3, 1, d[2] * 0.3 - 0.2] },
  );
}

const toePaw = (b: ModelBuilder, w: number, slot: Slot, paint: Paint, claw: string, claws: number) => (c: string, x: number, z: number): void => {
  b.loft([{ p: [x, w * 0.42, z - w * 0.35], r: [w * 0.42, w * 0.4] }, { p: [x, w * 0.42, z + w * 0.15], r: [w * 0.55, w * 0.42] }, { p: [x, w * 0.3, z + w * 0.65], r: [w * 0.5, w * 0.28] }], { slot, paint, bind: `paw${c}`, seg: 12, sub: 3, front: [0, 1, 0] });
  for (let i = 0; i < 4; i++) {
    const k = lerp(-0.42, 0.42, i / 3) * w;
    b.add(new SphereGeometry(w * 0.2, 9, 7), { slot, paint, bind: `paw${c}`, at: [x + k, w * 0.24, z + w * 0.78], scale: [0.85, 0.95, 1.3] });
    b.loft([{ p: [x + k, w * 0.26, z + w * 0.92], r: w * 0.075 }, { p: [x + k * 1.05, w * 0.2, z + w * (1 + claws * 0.5)], r: w * 0.05 }, { p: [x + k * 1.1, w * 0.03, z + w * (1 + claws)], r: 0.001 }], { slot: 'metal', paint: claw, bind: `paw${c}`, seg: 6, sub: 2, front: [0, 1, 0] });
  }
};

/** Gölge Geyiği: a night-coloured stag whose antlers and mane are starlight. */
export function buildStag(): BeastModel {
  const b = new ModelBuilder();
  const f: QuadFrame = { hips: [0, 1.12, -0.46], spine: [0, 1.14, -0.12], chest: [0, 1.14, 0.26], neck: [0, 1.28, 0.46], head: [0, 1.82, 0.74], front: { x: 0.13, z: 0.34, top: 1.0, knee: 0.72, paw: 0.42 }, hind: { x: 0.14, z: -0.48, top: 1.05, knee: 0.74, paw: 0.46 } };
  quadBones(b, f);
  const hide: Paint = (p) => new Color('#2c2350').lerp(new Color('#0f0b1e'), smooth(0.95, 1.3, p.y) * 0.65).lerp(new Color('#6a5a9a'), smooth(1.02, 0.86, p.y) * smooth(0.6, 0.75, p.y) * 0.6).lerp(new Color('#cbb8ff'), smooth(0.7, 0.78, noise3(p.x * 13, p.y * 13, p.z * 13)) * 0.35);
  const core = b.chain(['hips', 'spine', 'chest', 'neck', 'head'], 0.13);
  b.loft([{ p: [0, 1.1, -0.78], r: [0.1, 0.12] }, { p: [0, 1.11, -0.62], r: [0.19, 0.2] }, { p: [0, 1.1, -0.38], r: [0.22, 0.225] }, { p: [0, 1.07, -0.05], r: [0.215, 0.215] }, { p: [0, 1.07, 0.26], r: [0.215, 0.25] }, { p: [0, 1.17, 0.46], r: [0.155, 0.225] }, { p: [0, 1.42, 0.58], r: [0.105, 0.15] }, { p: [0, 1.67, 0.68], r: [0.085, 0.11] }, { p: [0, 1.82, 0.74], r: [0.085, 0.1] }], { slot: 'skin', paint: hide, bind: core, seg: 24, sub: 5, front: [0, 1, 0], sculpt: (d, t) => 1 + 0.06 * Math.max(0, Math.abs(d.x) - 0.5) * Math.sin(t * 9) });
  b.loft([{ p: [0, 1.84, 0.66], r: [0.08, 0.09] }, { p: [0, 1.86, 0.78], r: [0.093, 0.1] }, { p: [0, 1.81, 0.92], r: [0.068, 0.073] }, { p: [0, 1.75, 1.07], r: [0.046, 0.047] }, { p: [0, 1.725, 1.14], r: [0.04, 0.036] }], { slot: 'skin', paint: hide, bind: 'head', seg: 18, sub: 4, front: [0, 1, 0] });
  b.loft([{ p: [0, 1.76, 0.82], r: [0.05, 0.032] }, { p: [0, 1.7, 1.02], r: [0.032, 0.02] }, { p: [0, 1.69, 1.11], r: [0.025, 0.014] }], { slot: 'skin', paint: '#241c40', bind: 'jaw', seg: 12, sub: 3, front: [0, 1, 0] });
  const cloven = (c: string, x: number, z: number) => both((s) => b.loft([{ p: [x + s * 0.021, 0.095, z], r: [0.021, 0.034] }, { p: [x + s * 0.024, 0.01, z + 0.022], r: [0.027, 0.05] }], { slot: 'metal', paint: '#cbb8ff', bind: `paw${c}`, seg: 9, sub: 2, cap: [0.4, 0.05] }));
  quadLegs(b, f, { slot: 'skin', paint: hide, up: [[0.09, 0.13], [0.07, 0.09], [0.042, 0.05]], down: [[0.04, 0.044], [0.027, 0.03], [0.032, 0.036]] }, { slot: 'skin', paint: hide, up: [[0.12, 0.2], [0.09, 0.14], [0.046, 0.058]], down: [[0.04, 0.05], [0.027, 0.031], [0.032, 0.036]] }, cloven);
  const light: Paint = (p) => new Color('#8a5cf0').lerp(new Color('#f2eaff'), smooth(1.95, 2.7, p.y));
  both((s) => {
    eye(b, 'head', [s * 0.072, 1.865, 0.83], 0.02, '#e9ddff', [s, 0.05, 0.45]);
    b.sheet(4, 6, (u, v) => [s * (0.075 + v * 0.17), 1.92 + v * 0.05 + Math.sin(u * Math.PI) * 0.0, 0.7 + (u - 0.5) * 0.085 * Math.sin(Math.min(1, v + 0.25) * Math.PI) - v * 0.05], { slot: 'skin', paint: '#3a2f62', bind: 'head', thick: 0.008 });
    // antlers: a main beam with tines, glowing toward the tips
    horn(b, 'head', [[s * 0.045, 1.93, 0.72], [s * 0.17, 2.14, 0.6], [s * 0.34, 2.38, 0.56], [s * 0.36, 2.66, 0.66], [s * 0.27, 2.86, 0.78]], 0.028, light, 'glow');
    horn(b, 'head', [[s * 0.1, 2.02, 0.67], [s * 0.13, 2.12, 0.86], [s * 0.1, 2.26, 0.96]], 0.018, light, 'glow');
    horn(b, 'head', [[s * 0.26, 2.26, 0.57], [s * 0.42, 2.34, 0.7], [s * 0.45, 2.5, 0.8]], 0.017, light, 'glow');
    horn(b, 'head', [[s * 0.35, 2.42, 0.56], [s * 0.52, 2.55, 0.5], [s * 0.56, 2.76, 0.52]], 0.017, light, 'glow');
  });
  // mane down the throat, tail, and constellations on the flank
  for (let i = 0; i < 46; i++) {
    const t = rnd(i, 1);
    const s = rnd(i, 2) - 0.5;
    tuft(b, [s * 0.17, lerp(1.66, 1.0, t), lerp(0.75, 0.62, t) - Math.abs(s) * 0.16], [s * 0.5, -1, 0.35], 0.17 + rnd(i, 3) * 0.09, 0.024, i % 4 ? '#4a3c80' : '#a98cf0', core, i % 4 ? 'hair' : 'glow');
  }
  for (let i = 0; i < 24; i++) both((s) => {
    const z = lerp(-0.66, 0.36, rnd(i, 5));
    const y = 1.13 + (rnd(i, 6) - 0.5) * 0.2;
    b.add(new SphereGeometry(0.0065 + rnd(i, 7) * 0.006, 7, 5), { slot: 'glow', paint: '#d8c6ff', bind: core, at: [s * Math.sqrt(Math.max(0, 1 - ((y - 1.09) / 0.23) ** 2)) * 0.213, y, z] });
  });
  const dangles: Dangle[] = [];
  const t = tail(b, 'tail', 'hips', [0, 1.18, -0.82], 4, 0.13, [0, -0.6, -0.8]);
  for (let i = 0; i < 7; i++) {
    const k = (i / 6 - 0.5) * 0.12;
    const pts = t.map((n) => b.at(n));
    b.loft([{ p: [k * 0.3, 1.18, -0.8], r: 0.018 }, ...pts.map((p, j) => ({ p: [p[0] + k * (1 + j * 0.4), p[1], p[2]] as V3, r: 0.024 - j * 0.002 })), { p: [k * 2.4, 0.78 - rnd(i) * 0.1, -1.36], r: 0.001 }], { slot: 'glow', paint: grade(0.7, '#e9ddff', 1.2, '#5a3cc0'), bind: b.chain(t, 0.05), seg: 6, sub: 2 });
  }
  dangles.push({ bones: t, stiff: 40, drag: 0.8 });
  return pack(b, 2.3, { rim: '#b48cff', rimPower: 0.8, ember: '#b48cff', glow: 1.5 }, dangles, { kind: 'quad', front: [0.13, 0, 0.36], hind: [0.14, 0, -0.52], cannon: [0.42, 0.46], leg: 1.0, carry: { off: [0, -0.05, 0] } });
}

/** Kemik Kurdu: a great wolf worn through to the bone, ghost-light burning in its ribs. */
export function buildWolf(): BeastModel {
  const b = new ModelBuilder();
  const f: QuadFrame = { hips: [0, 0.92, -0.5], spine: [0, 0.94, -0.16], chest: [0, 0.94, 0.24], neck: [0, 1.04, 0.46], head: [0, 1.18, 0.8], front: { x: 0.15, z: 0.32, top: 0.84, knee: 0.56, paw: 0.25 }, hind: { x: 0.15, z: -0.52, top: 0.86, knee: 0.58, paw: 0.31 } };
  quadBones(b, f);
  const fur: Paint = (p) => new Color('#34363f').lerp(new Color('#121318'), smooth(0.35, 0.7, noise3(p.x * 9, p.y * 9, p.z * 4)));
  const bone = mottled('#e4dcc6', '#a1977e', 9);
  const core = b.chain(['hips', 'spine', 'chest', 'neck', 'head'], 0.11);
  b.loft([{ p: [0, 0.92, -0.76], r: [0.09, 0.1] }, { p: [0, 0.92, -0.55], r: [0.165, 0.18] }, { p: [0, 0.94, -0.28], r: [0.12, 0.13] }, { p: [0, 0.9, 0.0], r: [0.13, 0.17] }, { p: [0, 0.89, 0.28], r: [0.185, 0.235] }, { p: [0, 1.01, 0.5], r: [0.16, 0.19] }, { p: [0, 1.13, 0.7], r: [0.12, 0.135] }, { p: [0, 1.18, 0.82], r: [0.1, 0.1] }], { slot: 'skin', paint: fur, bind: core, seg: 22, sub: 4, front: [0, 1, 0], bump: [0.06, 12] });
  // light inside, ribs outside
  b.add(new SphereGeometry(0.17, 18, 14), { slot: 'glow', paint: '#9adfff', bind: core, at: [0, 0.86, 0.02], scale: [0.86, 1, 1.75] });
  for (let i = 0; i < 7; i++) both((s) => {
    const z = 0.3 - i * 0.092;
    const w = 0.2 - Math.abs(i - 1.5) * 0.011;
    horn(b, core, [[s * 0.03, 1.08, z], [s * w, 1.0, z + 0.015], [s * (w + 0.01), 0.82, z + 0.05], [s * 0.05, 0.67 + i * 0.012, z + 0.085]], 0.026, bone, 'skin');
  });
  for (let i = 0; i < 17; i++) {
    const z = 0.56 - i * 0.079;
    const y = 1.115 + smooth(0.3, 0.56, z) * 0.06 - smooth(-0.6, -0.8, z) * 0.05;
    b.add(new DodecahedronGeometry(0.036, 0), { slot: 'skin', paint: bone, bind: core, at: [0, y, z], scale: [1, 0.9, 0.85], flat: true });
    horn(b, core, [[0, y, z], [0, y + 0.075, z - 0.035], [0, y + 0.11, z - 0.075]], 0.019, bone, 'skin');
  }
  // the skull it wears over its face
  b.loft([{ p: [0, 1.21, 0.76], r: [0.105, 0.1] }, { p: [0, 1.235, 0.88], r: [0.118, 0.098] }, { p: [0, 1.19, 1.01], r: [0.075, 0.066] }, { p: [0, 1.155, 1.16], r: [0.05, 0.045] }, { p: [0, 1.14, 1.25], r: [0.038, 0.032] }], { slot: 'skin', paint: bone, bind: 'head', seg: 20, sub: 4, front: [0, 1, 0], sculpt: (d, t) => 1 - 0.25 * Math.exp(-((Math.abs(d.x) - 0.72) ** 2) / 0.04) * Math.exp(-((t - 0.42) ** 2) / 0.008) });
  b.loft([{ p: [0, 1.1, 0.84], r: [0.075, 0.035] }, { p: [0, 1.06, 1.02], r: [0.05, 0.024] }, { p: [0, 1.07, 1.2], r: [0.032, 0.018] }], { slot: 'skin', paint: bone, bind: 'jaw', seg: 14, sub: 4, front: [0, 1, 0] });
  teeth(b, 'head', [0, 1.115, 1.0], 0.05, 0.24, 15, 0.042, false, '#f2ead2', 1);
  teeth(b, 'jaw', [0, 1.085, 0.98], 0.045, 0.22, 13, 0.038, true, '#f2ead2', 6);
  both((s) => {
    b.add(new SphereGeometry(0.03, 12, 9), { slot: 'skin', paint: '#0a0c10', bind: 'head', at: [s * 0.075, 1.235, 0.955], scale: [0.7, 1, 1.2] });
    b.add(new SphereGeometry(0.0155, 10, 8), { slot: 'glow', paint: '#bdf0ff', bind: 'head', at: [s * 0.086, 1.236, 0.966] });
    b.sheet(5, 6, (u, v) => [s * (0.062 + v * 0.045 + (u - 0.5) * 0.07 * (1 - v)), 1.3 + v * 0.17, 0.775 - v * 0.045 - Math.sin(u * Math.PI) * 0.022 * (1 - v)], { slot: 'hair', paint: '#26282f', bind: 'head', thick: 0.012 });
  });
  // ruff, hackles and shaggy haunches
  for (let i = 0; i < 95; i++) {
    const a = lerp(-2.5, 2.5, rnd(i, 1));
    const t = rnd(i, 2);
    const z = lerp(0.72, 0.3, t);
    const y = lerp(1.14, 0.98, t);
    const r = lerp(0.12, 0.2, t);
    tuft(b, [Math.sin(a) * r, y + Math.cos(a) * r * 1.1, z], [Math.sin(a) * 0.55, Math.cos(a) * 0.35 - 0.2, -1], 0.17 + rnd(i, 3) * 0.08, 0.05, i % 6 ? fur : '#4a4e5a', core, 'hair', 0.3, [Math.sin(a), Math.cos(a), 0.1]);
  }
  for (let i = 0; i < 40; i++) both((s) => {
    const p: V3 = [s * (0.12 + rnd(i, 5) * 0.06), lerp(0.62, 1.02, rnd(i, 6)), lerp(-0.72, -0.38, rnd(i, 7))];
    tuft(b, p, [s * 0.3, -0.45, -1], 0.14 + rnd(i, 8) * 0.05, 0.046, fur, p[1] < 0.8 ? `upH${s > 0 ? 'L' : 'R'}`   : core, 'hair', 0.3, [s, 0.2, 0]);
  });
  quadLegs(b, f, { slot: 'skin', paint: fur, up: [[0.08, 0.12], [0.06, 0.08], [0.04, 0.05]], down: [[0.038, 0.045], [0.032, 0.036], [0.036, 0.04]], bump: [0.08, 16] }, { slot: 'skin', paint: fur, up: [[0.11, 0.18], [0.08, 0.13], [0.042, 0.055]], down: [[0.036, 0.048], [0.03, 0.035], [0.036, 0.04]], bump: [0.08, 16] }, toePaw(b, 0.085, 'skin', bone, '#1a1a1e', 0.7));
  const dangles: Dangle[] = [];
  const t = tail(b, 'tail', 'hips', [0, 0.98, -0.78], 5, 0.13, [0, -0.5, -0.86]);
  const tb = b.chain(t, 0.06);
  for (let i = 0; i < 42; i++) {
    const k = rnd(i, 1);
    const a = rnd(i, 2) * 6.28;
    tuft(b, [Math.sin(a) * 0.035, 0.98 - k * 0.29 + Math.cos(a) * 0.035, -0.78 - k * 0.5], [Math.sin(a) * 0.35, Math.cos(a) * 0.3 - 0.45, -0.9], 0.2, 0.05, i % 5 ? fur : '#4a4e5a', tb, 'hair', 0.25, [Math.sin(a), Math.cos(a), 0]);
  }
  dangles.push({ bones: t, stiff: 46, drag: 0.7 });
  return pack(b, 1.45, { rim: '#bfe6ff', rimPower: 0.55, ember: '#bfe6ff', glow: 1.7 }, dangles, { kind: 'quad', front: [0.15, 0, 0.36], hind: [0.16, 0, -0.55], cannon: [0.25, 0.31], leg: 0.86, carry: { off: [0, -0.05, 0], neck: [0.1, 0, 0], head: [0.05, 0, 0], jaw: [0.12, 0, 0] } });
}

/** Taş Ayısı: a mountain that got up. Slabs of rock and moss on its back, embers in the cracks. */
export function buildBear(): BeastModel {
  const b = new ModelBuilder();
  const f: QuadFrame = { hips: [0, 1.35, -0.72], spine: [0, 1.45, -0.2], chest: [0, 1.45, 0.42], neck: [0, 1.5, 0.82], head: [0, 1.52, 1.2], front: { x: 0.38, z: 0.52, top: 1.22, knee: 0.72, paw: 0.26 }, hind: { x: 0.36, z: -0.78, top: 1.12, knee: 0.66, paw: 0.28 } };
  quadBones(b, f);
  const fur: Paint = (p) => new Color('#5a3d2a').lerp(new Color('#22150e'), smooth(0.3, 0.72, noise3(p.x * 6, p.y * 5, p.z * 3)));
  const rock: Paint = (p, n) => new Color('#6d6860').lerp(new Color('#3a3733'), smooth(0.3, 0.8, noise3(p.x * 4, p.y * 4, p.z * 4))).lerp(new Color('#5f7a34'), smooth(0.35, 0.9, n.y) * smooth(0.4, 0.65, noise3(p.x * 3 + 8, p.y * 3, p.z * 3)));
  const core = b.chain(['hips', 'spine', 'chest', 'neck', 'head'], 0.18);
  b.loft([{ p: [0, 1.22, -1.18], r: [0.3, 0.32] }, { p: [0, 1.24, -0.85], r: [0.52, 0.52] }, { p: [0, 1.25, -0.3], r: [0.58, 0.55] }, { p: [0, 1.28, 0.2], r: [0.6, 0.6] }, { p: [0, 1.38, 0.58], r: [0.54, 0.58] }, { p: [0, 1.46, 0.95], r: [0.38, 0.42] }, { p: [0, 1.5, 1.2], r: [0.3, 0.31] }], { slot: 'skin', paint: fur, bind: core, seg: 26, sub: 5, front: [0, 1, 0], bump: [0.06, 7] });
  // shaggy coat
  for (let i = 0; i < 300; i++) {
    const a = lerp(0.75, 2.85, rnd(i, 1)) * (i % 2 ? 1 : -1);
    const z = lerp(-1.1, 0.95, rnd(i, 2));
    const [rx, ry, cy] = z > 0.6 ? [0.42, 0.46, 1.44] : [0.57, 0.56, 1.27];
    tuft(b, [Math.sin(a) * rx, cy + Math.cos(a) * ry, z], [Math.sin(a) * 0.45, Math.cos(a) * 0.2 - 0.55, -0.75], 0.22 + rnd(i, 3) * 0.1, 0.1, i % 5 ? fur : '#6b4a30', core, 'hair', 0.3, [Math.sin(a), Math.cos(a), 0]);
  }
  // rock on its back, still hot underneath
  b.loft([{ p: [0, 1.62, -0.85], r: [0.3, 0.12] }, { p: [0, 1.72, -0.1], r: [0.4, 0.16] }, { p: [0, 1.82, 0.5], r: [0.36, 0.14] }], { slot: 'glow', paint: '#ff7a2a', bind: core, seg: 14, sub: 3, front: [0, 1, 0] });
  plates(b, (i) => {
    const z = lerp(-1.0, 0.72, (i % 9) / 8) + (rnd(i, 11) - 0.5) * 0.1;
    const s = Math.floor(i / 9) - 1;
    return { p: [s * 0.3 + (rnd(i, 12) - 0.5) * 0.09, 1.74 + smooth(-0.6, 0.6, z) * 0.16 - Math.abs(s) * 0.12, z], r: 0.2 + rnd(i, 13) * 0.07, bind: core };
  }, 27, '#6d6860');
  for (let i = 0; i < 7; i++) {
    const z = lerp(-0.8, 0.62, i / 6);
    b.loft([{ p: [(rnd(i, 2) - 0.5) * 0.3, 1.76, z], r: [0.2, 0.17] }, { p: [(rnd(i, 3) - 0.5) * 0.34, 2.06 + rnd(i, 4) * 0.14, z - 0.1], r: [0.14, 0.11] }, { p: [(rnd(i, 5) - 0.5) * 0.4, 2.3 + rnd(i, 6) * 0.26, z - 0.24], r: 0.03 }], { slot: 'stone', paint: rock, bind: core, seg: 6, sub: 1, flat: true, bump: [0.2, 4], cap: [0, 0.2] });
  }
  // head
  b.loft([{ p: [0, 1.54, 1.1], r: [0.3, 0.29] }, { p: [0, 1.58, 1.3], r: [0.33, 0.29] }, { p: [0, 1.52, 1.48], r: [0.23, 0.2] }, { p: [0, 1.44, 1.66], r: [0.15, 0.125] }, { p: [0, 1.42, 1.76], r: [0.115, 0.09] }], { slot: 'skin', paint: (p, n) => asPaint(fur)(p, n).lerp(new Color('#9a7a56'), smooth(1.42, 1.6, p.z) * 0.8), bind: 'head', seg: 22, sub: 4, front: [0, 1, 0], bump: [0.04, 10] });
  b.loft([{ p: [0, 1.36, 1.3], r: [0.19, 0.08] }, { p: [0, 1.3, 1.52], r: [0.13, 0.055] }, { p: [0, 1.31, 1.7], r: [0.08, 0.035] }], { slot: 'skin', paint: '#4a3222', bind: 'jaw', seg: 16, sub: 4, front: [0, 1, 0] });
  b.add(new SphereGeometry(0.066, 14, 10), { slot: 'metal', paint: '#120c0a', bind: 'head', at: [0, 1.465, 1.8], scale: [1.15, 0.75, 0.8] });
  teeth(b, 'head', [0, 1.36, 1.5], 0.11, 0.22, 9, 0.075, false, '#e6dcc0', 2);
  teeth(b, 'jaw', [0, 1.345, 1.47], 0.095, 0.2, 9, 0.065, true, '#e6dcc0', 7);
  both((s) => {
    eye(b, 'head', [s * 0.15, 1.65, 1.475], 0.034, '#ff9a4a', [s * 0.55, 0.05, 1], { paint: '#3a2418', slot: 'skin' });
    b.add(new TorusGeometry(0.075, 0.035, 9, 18), { slot: 'hair', paint: fur, bind: 'head', at: [s * 0.24, 1.86, 1.16], rot: [0, s * 0.4, 0] });
    b.add(new SphereGeometry(0.07, 12, 8), { slot: 'skin', paint: '#2a1812', bind: 'head', at: [s * 0.24, 1.86, 1.15], scale: [1, 1, 0.4] });
  });
  for (let i = 0; i < 46; i++) {
    const a = lerp(-2.4, 2.4, rnd(i, 21));
    tuft(b, [Math.sin(a) * 0.29, 1.56 + Math.cos(a) * 0.28, 1.12 + rnd(i, 22) * 0.14], [Math.sin(a) * 0.7, Math.cos(a) * 0.4 - 0.3, -0.7], 0.17, 0.08, i % 5 ? fur : '#6b4a30', 'head', 'hair', 0.3, [Math.sin(a), Math.cos(a), 0]);
  }
  quadLegs(b, f, { slot: 'skin', paint: fur, up: [[0.24, 0.3], [0.21, 0.25], [0.165, 0.18]], down: [[0.16, 0.175], [0.155, 0.17], [0.165, 0.19]], bump: [0.07, 9], seg: 16 }, { slot: 'skin', paint: fur, up: [[0.26, 0.36], [0.23, 0.29], [0.165, 0.185]], down: [[0.155, 0.175], [0.15, 0.17], [0.165, 0.19]], bump: [0.07, 9], seg: 16 }, toePaw(b, 0.33, 'skin', fur, '#d9cfb8', 0.55));
  for (let i = 0; i < 64; i++) {
    const c = CORNERS[i % 4]!;
    const l = c[0] === 'F' ? f.front : f.hind;
    const x = l.x * (c[1] === 'L' ? 1 : -1);
    const a = rnd(i, 31) * 6.28;
    const y = lerp(0.5, 1.15, rnd(i, 32));
    const r = lerp(0.17, 0.24, (y - 0.5) / 0.65);
    tuft(b, [x + Math.sin(a) * r, y, l.z + Math.cos(a) * r * 1.15], [Math.sin(a) * 0.3, -1, Math.cos(a) * 0.3 - 0.2], 0.2, 0.085, i % 5 ? fur : '#6b4a30', y > l.knee ? `up${c}` : `low${c}`, 'hair', 0.1, [Math.sin(a), 0, Math.cos(a)]);
  }
  return pack(b, 2.3, { rim: '#ff9a5a', rimPower: 0.4, ember: '#ff9a5a', glow: 1.7 }, [], { kind: 'quad', front: [0.4, 0, 0.58], hind: [0.38, 0, -0.8], cannon: [0.26, 0.28], leg: 1.15, weight: 0.8, carry: { off: [0, -0.06, 0], neck: [0.12, 0, 0], head: [0.02, 0, 0], jaw: [0.06, 0, 0] } });
}

/** Sel Fili: grey as a rain front, with the tide painted down its sides. */
export function buildElephant(): BeastModel {
  const b = new ModelBuilder();
  const f: QuadFrame = { hips: [0, 1.9, -0.8], spine: [0, 1.98, -0.2], chest: [0, 1.95, 0.5], neck: [0, 2.05, 1.0], head: [0, 2.2, 1.3], front: { x: 0.42, z: 0.62, top: 1.55, knee: 0.86, paw: 0.34 }, hind: { x: 0.42, z: -0.85, top: 1.5, knee: 0.84, paw: 0.34 } };
  quadBones(b, f);
  const hide: Paint = (p) => new Color('#5b7296').lerp(new Color('#26324a'), smooth(0.3, 0.75, noise3(p.x * 3, p.y * 3, p.z * 3))).lerp(new Color('#93a9c4'), smooth(1.6, 1.2, p.y) * smooth(1.0, 1.2, p.y) * 0.35);
  const core = b.chain(['hips', 'spine', 'chest', 'neck', 'head'], 0.2);
  // skin that hangs and creases
  const crease = (d: Vector3, _t: number, c: Vector3) => 1 + 0.012 * Math.sin(c.z * 46 + d.y * 7) + 0.01 * Math.sin(d.x * 26 + c.z * 9);
  b.loft([{ p: [0, 1.75, -1.32], r: [0.3, 0.36] }, { p: [0, 1.72, -1.0], r: [0.58, 0.62] }, { p: [0, 1.7, -0.35], r: [0.74, 0.74] }, { p: [0, 1.7, 0.3], r: [0.72, 0.72] }, { p: [0, 1.8, 0.78], r: [0.54, 0.58] }, { p: [0, 2.0, 1.1], r: [0.38, 0.42] }], { slot: 'skin', paint: hide, bind: core, seg: 30, sub: 7, front: [0, 1, 0], sculpt: crease });
  b.loft([{ p: [0, 2.12, 0.98], r: [0.36, 0.4] }, { p: [0, 2.26, 1.28], r: [0.46, 0.5] }, { p: [0, 2.2, 1.58], r: [0.36, 0.42] }, { p: [0, 1.98, 1.78], r: [0.24, 0.26] }], { slot: 'skin', paint: hide, bind: 'head', seg: 24, sub: 5, front: [0, 1, 0], sculpt: (d, t) => 1 + 0.07 * Math.max(0, d.y) * Math.abs(d.x) * 2 * Math.sin(t * Math.PI) });
  b.loft([{ p: [0, 1.82, 1.4], r: [0.2, 0.12] }, { p: [0, 1.7, 1.68], r: [0.12, 0.08] }, { p: [0, 1.68, 1.86], r: [0.05, 0.04] }], { slot: 'skin', paint: hide, bind: 'jaw', seg: 14, sub: 3, front: [0, 1, 0] });
  // trunk
  const trunk: string[] = [];
  const pt: V3[] = [[0, 1.96, 1.8], [0, 1.72, 1.98], [0, 1.44, 2.07], [0, 1.15, 2.1], [0, 0.87, 2.12], [0, 0.62, 2.18]];
  pt.forEach((p, i) => {
    b.bone(`trunk${i}`, i ? trunk[i - 1]! : 'head', p);
    trunk.push(`trunk${i}`);
  });
  b.loft([{ p: [0, 2.12, 1.66], r: [0.25, 0.26] }, ...pt.map((p, i) => ({ p, r: 0.205 - i * 0.024 })), { p: [0, 0.5, 2.26], r: 0.072 }], { slot: 'skin', paint: hide, bind: b.chain(['head', ...trunk], 0.09), seg: 18, sub: 8, sculpt: (_d, t) => 1 + 0.035 * Math.sin(t * 190) });
  b.bone('jet', 'trunk5', [0, 0.5, 2.26]);
  // the jet, folded to nothing until it sprays; it points along the trunk's end
  b.loft([{ p: [0, 0.5, 2.26], r: 0.06 }, { p: [0, 0.2, 2.44], r: 0.13 }, { p: [0, -0.12, 2.63], r: 0.2 }, { p: [0, -0.4, 2.8], r: 0.1 }], { slot: 'veil', paint: '#5ab4ff', bind: 'jet', seg: 12, sub: 4 });
  const dangles: Dangle[] = [];
  both((s, T) => {
    // ears: big, thin, and always moving
    const e = [`ear0${T}`, `ear1${T}`];
    b.bone(e[0]!, 'head', [s * 0.4, 2.32, 1.12]).bone(e[1]!, e[0]!, [s * 0.68, 2.2, 0.98]);
    b.sheet(12, 12, (u, v) => {
      const a = lerp(-1.2, 1.75, v);
      const r = (0.62 + 0.09 * Math.sin(v * 11) * u) * u;
      return [s * (0.38 + Math.cos(a) * r * 0.86), 2.22 - Math.sin(a) * r * 1.02, 1.12 - u * 0.24 + 0.03 * Math.sin(v * 14) * u];
    }, { slot: 'skin', paint: (p) => new Color('#4a5f82').lerp(new Color('#b98a9a'), smooth(0.55, 0.85, Math.abs(p.x)) * 0.35), bind: b.chain(e, 0.12), thick: 0.025 });
    // tusks and eye
    horn(b, 'head', [[s * 0.2, 1.86, 1.68], [s * 0.3, 1.62, 1.98], [s * 0.3, 1.58, 2.34], [s * 0.22, 1.74, 2.62]], 0.068, grade(1.5, '#fff6e0', 1.9, '#c9b48a'), 'metal');
    b.add(new TorusGeometry(0.069, 0.016, 8, 18), { slot: 'metal', paint: '#d9b04a', bind: 'head', at: [s * 0.292, 1.64, 1.93], rot: [0.6, 0, 0] });
    eye(b, 'head', [s * 0.345, 2.2, 1.6], 0.036, '#8fd0ff', [s, 0, 0.6], { paint: '#33435e', slot: 'skin' });
    // the tide on its flanks: rows of curling waves
    for (let row = 0; row < 3; row++) {
      const pts: V3[] = [];
      for (let i = 0; i <= 16; i++) {
        const z = lerp(-0.95, 0.62, i / 16);
        const y = 1.98 - row * 0.24 + Math.sin(i * 1.25 + row) * 0.05;
        const w = 0.735 * Math.sqrt(Math.max(0.05, 1 - ((y - 1.7) / 0.735) ** 2)) * (1 - smooth(0.35, 0.8, Math.abs(z + 0.1)) * 0.12);
        pts.push([s * (w + 0.012), y, z]);
      }
      b.loft(pts.map((p, i) => ({ p, r: 0.004 + 0.012 * Math.sin((i / 16) * Math.PI) })), { slot: 'glow', paint: '#4aa0ff', bind: core, seg: 6, sub: 2 });
    }
  });
  // a cloth on the forehead, edged in gold
  b.sheet(6, 8, (u, v) => {
    const x = lerp(-0.2, 0.2, u) * (1 - v * 0.75);
    return [x, lerp(2.72, 2.16, v) - x * x * 0.8, 1.26 + Math.sin(v * 1.35) * 0.55 - x * x];
  }, { slot: 'cloth', paint: (p) => new Color('#1f4a8a').lerp(new Color('#e0b850'), smooth(0.12, 0.19, Math.abs(p.x) + smooth(2.3, 2.18, p.y) * 0.2)), bind: 'head', thick: 0.012 });
  const nails = (c: string, x: number, z: number) => {
    b.loft([{ p: [x, 0.3, z], r: [0.2, 0.21] }, { p: [x, 0.05, z + 0.02], r: [0.25, 0.27] }], { slot: 'skin', paint: hide, bind: `paw${c}`, seg: 18, sub: 3, cap: [0.3, 0.05] });
    for (let i = 0; i < 4; i++) {
      const a = lerp(-0.85, 0.85, i / 3);
      b.add(new SphereGeometry(0.056, 10, 8), { slot: 'metal', paint: '#cfd8e6', bind: `paw${c}`, at: [x + Math.sin(a) * 0.225, 0.075, z + 0.02 + Math.cos(a) * 0.245], scale: [1, 1.15, 0.6], rot: [0, a, 0] });
    }
  };
  quadLegs(b, f, { slot: 'skin', paint: hide, up: [[0.28, 0.33], [0.25, 0.28], [0.21, 0.22]], down: [[0.205, 0.215], [0.2, 0.21], [0.23, 0.24]], seg: 18 }, { slot: 'skin', paint: hide, up: [[0.3, 0.4], [0.26, 0.32], [0.205, 0.22]], down: [[0.2, 0.215], [0.2, 0.21], [0.23, 0.24]], seg: 18 }, nails);
  const t = tail(b, 'tail', 'hips', [0, 1.88, -1.36], 4, 0.24, [0, -0.96, -0.28]);
  b.loft([...t.map((n, i) => ({ p: b.at(n), r: 0.05 - i * 0.009 })), { p: [0, 0.95, -1.63] as V3, r: 0.014 }], { slot: 'skin', paint: hide, bind: b.chain(t, 0.08), seg: 9, sub: 3 });
  for (let i = 0; i < 10; i++) tuft(b, [0, 1.0, -1.61], [Math.sin(i * 2.1) * 0.35, -1, Math.cos(i * 2.1) * 0.35], 0.24, 0.024, '#151c2a', t[3]!);
  dangles.push({ bones: t, stiff: 30, drag: 0.6 });
  return pack(b, 2.8, { rim: '#7fc0ff', rimPower: 0.45, ember: '#5a9bff', glow: 1.5 }, dangles, {
    kind: 'quad', front: [0.43, 0, 0.66], hind: [0.43, 0, -0.86], cannon: [0.34, 0.34], leg: 1.5, weight: 1, carry: { off: [0, -0.03, 0] },
    live: (rig, t, i) => {
      const act = i.bite ? Math.sin(Math.min(1, i.bite) * Math.PI) : 0;
      ripple(rig, trunk, t, 1.4, 0.09, 0.7, 'x');
      ripple(rig, trunk, t, 0.9, 0.07, 0.6, 'z');
      // to spray, the trunk lifts and levels
      trunk.forEach((n, k) => rig.add(n, -act * (k < 4 ? 0.36 : 0.06)));
      rig.scaleBone('jet', 0.02 + act * 1.6, 0.02 + act * 10, 0.02 + act * 10);
      both((s, T) => {
        rig.add(`ear0${T}`, 0, s * (0.15 + Math.sin(t * 1.3 + s) * 0.28), 0);
        rig.add(`ear1${T}`, 0, s * Math.sin(t * 1.3 + s - 0.8) * 0.28, 0);
      });
    },
  });
}

// ---------- Wings ----------

interface Plumage {
  back: Paint;
  belly: Paint;
  flight: (i: number, part: number) => Paint;
  beak: string;
  eye: string;
  edge: string;
  crest: boolean;
  scale: number;
  tail: number;
}

function buildBird(o: Plumage, style: SurfaceStyle, height: number, extra?: (b: ModelBuilder, core: Bind) => void): BeastModel {
  const b = new ModelBuilder();
  const stand = 0.62;
  b.bone('hips', null, [0, stand, 0]).bone('neck', 'hips', [0, stand + 0.1, 0.27]).bone('head', 'neck', [0, stand + 0.17, 0.44]).bone('jaw', 'head', [0, stand + 0.165, 0.49]).bone('tail0', 'hips', [0, stand - 0.01, -0.36]);
  const span = [0.42, 0.52, 0.0];
  both((s, T) => {
    b.bone(`wing0${T}`, 'hips', [s * 0.12, stand + 0.1, 0.12]).bone(`wing1${T}`, `wing0${T}`, [s * (0.12 + span[0]!), stand + 0.11, 0.17]).bone(`wing2${T}`, `wing1${T}`, [s * (0.12 + span[0]! + span[1]!), stand + 0.11, 0.1]);
    b.bone(`thigh${T}`, 'hips', [s * 0.1, stand - 0.08, -0.04]).bone(`shin${T}`, `thigh${T}`, [s * 0.1, stand - 0.3, -0.04]).bone(`foot${T}`, `shin${T}`, [s * 0.1, 0.05, -0.04]);
  });
  const core = b.chain(['hips', 'neck', 'head'], 0.09);
  const coat: Tint = (p, n) => asPaint(o.back)(p, n).lerp(asPaint(o.belly)(p, n), smooth(0.25, -0.35, n.y));
  b.loft([{ p: [0, stand, -0.44], r: [0.05, 0.045] }, { p: [0, stand, -0.26], r: [0.125, 0.115] }, { p: [0, stand, 0], r: [0.18, 0.175] }, { p: [0, stand + 0.03, 0.2], r: [0.165, 0.175] }, { p: [0, stand + 0.11, 0.35], r: [0.105, 0.115] }, { p: [0, stand + 0.17, 0.46], r: [0.088, 0.09] }], { slot: 'hair', paint: coat, bind: core, seg: 22, sub: 5, front: [0, 1, 0], bump: [0.03, 22] });
  b.loft([{ p: [0, stand + 0.17, 0.4], r: [0.08, 0.08] }, { p: [0, stand + 0.195, 0.49], r: [0.09, 0.083] }, { p: [0, stand + 0.185, 0.57], r: [0.058, 0.055] }], { slot: 'hair', paint: coat, bind: 'head', seg: 18, sub: 4, front: [0, 1, 0] });
  // hooked beak
  b.loft([{ p: [0, stand + 0.185, 0.575], r: [0.04, 0.04] }, { p: [0, stand + 0.19, 0.64], r: [0.03, 0.032] }, { p: [0, stand + 0.165, 0.7], r: [0.016, 0.02] }, { p: [0, stand + 0.125, 0.712], r: 0.002 }], { slot: 'metal', paint: o.beak, bind: 'head', seg: 12, sub: 4, front: [0, 1, 0] });
  b.loft([{ p: [0, stand + 0.153, 0.56], r: [0.032, 0.014] }, { p: [0, stand + 0.148, 0.655], r: [0.014, 0.008] }], { slot: 'metal', paint: o.beak, bind: 'jaw', seg: 9, sub: 2, front: [0, 1, 0] });
  both((s) => {
    eye(b, 'head', [s * 0.068, stand + 0.208, 0.535], 0.02, o.eye, [s, 0.05, 0.75]);
    b.loft([{ p: [s * 0.045, stand + 0.238, 0.575], r: 0.006 }, { p: [s * 0.078, stand + 0.235, 0.535], r: 0.012 }, { p: [s * 0.086, stand + 0.222, 0.48], r: 0.003 }], { slot: 'hair', paint: o.back, bind: 'head', seg: 7, sub: 2 });
  });
  // breast and back feathers, laid like tiles
  for (let i = 0; i < 150; i++) {
    const a = ((i * 2.39996) % 6.283) - Math.PI;
    const t = (i + 0.5) / 150;
    const z = lerp(0.4, -0.36, t);
    const r = z > 0.2 ? lerp(0.17, 0.1, (z - 0.2) / 0.2) : lerp(0.075, 0.176, smooth(-0.42, 0.05, z));
    const y = stand + smooth(0.05, 0.4, z) * 0.13;
    const at: V3 = [Math.sin(a) * r, y + Math.cos(a) * r, z];
    tuft(b, at, [Math.sin(a) * 0.22, Math.cos(a) * 0.22, -1], 0.095, 0.026, (p) => (Math.cos(a) > -0.15 ? asPaint(o.back) : asPaint(o.belly))(p, p).multiplyScalar(0.8 + rnd(i, 2) * 0.45), core, 'hair', 0);
  }
  const feather = (from: V3, dir: V3, len: number, width: number, bind: Bind, paint: Paint) => {
    const l = Math.hypot(...dir);
    const d = dir.map((v) => v / l) as V3;
    // across the vane, level with the wing
    const c: V3 = [d[2], 0, -d[0]];
    b.sheet(2, 7, (u, v) => {
      const w = width * Math.min(1, 0.45 + v * 1.4) * Math.sqrt(Math.max(0.02, 1 - Math.max(0, v - 0.55) ** 2 * 4.8)) * (u - 0.5) * 2;
      return [from[0] + d[0] * len * v + c[0] * w, from[1] + d[1] * len * v + (0.25 - (u - 0.5) ** 2) * 0.02 - v * v * len * 0.05, from[2] + d[2] * len * v + c[2] * w];
    }, { slot: 'hair', paint, bind, thick: 0.004 });
  };
  both((s, T) => {
    const arm: V3[] = [[0.12, stand + 0.1, 0.12], [0.54, stand + 0.11, 0.17], [1.06, stand + 0.11, 0.1], [1.3, stand + 0.11, 0.02]].map(([x, y, z]) => [s * x!, y!, z!]);
    const bones = [`wing0${T}`, `wing1${T}`, `wing2${T}`];
    const wb = b.chain(bones, 0.05);
    b.loft([{ p: arm[0]!, r: [0.07, 0.05] }, { p: arm[1]!, r: [0.05, 0.034] }, { p: arm[2]!, r: [0.034, 0.024] }, { p: arm[3]!, r: [0.012, 0.01] }], { slot: 'hair', paint: o.back, bind: wb, seg: 10, sub: 5, front: [0, 1, 0] });
    // flight feathers: ten long primaries off the hand, eleven off the forearm, six by the body
    for (let i = 0; i < 10; i++) {
      const k = i / 9;
      const a = lerp(0.12, 1.32, k ** 0.8);
      feather([s * lerp(1.27, 1.06, k), stand + 0.105 - i * 0.0012, lerp(0.03, 0.1, k)], [s * Math.cos(a), 0, -Math.sin(a)], lerp(0.62, 0.54, k) * (0.86 + 0.24 * Math.sin((k + 0.12) * Math.PI)), 0.04, bones[2]!, o.flight(i, 2));
    }
    for (let i = 0; i < 11; i++) {
      const k = i / 10;
      feather([s * lerp(1.03, 0.56, k), stand + 0.095 - i * 0.0012, lerp(0.1, 0.165, k)], [s * lerp(0.22, 0.02, k), 0, -1], lerp(0.5, 0.44, k), 0.04, bones[1]!, o.flight(i, 1));
    }
    for (let i = 0; i < 7; i++) {
      const k = i / 6;
      feather([s * lerp(0.53, 0.14, k), stand + 0.085, lerp(0.16, 0.1, k)], [s * -0.03, 0, -1], lerp(0.42, 0.36, k), 0.045, bones[0]!, o.flight(i, 0));
    }
    // two rows of coverts hide the quills
    for (let row = 0; row < 2; row++) for (let i = 0; i < 19; i++) {
      const k = i / 18;
      const x = lerp(1.24, 0.16, k);
      const z = x > 1.06 ? lerp(0.1, 0.03, (x - 1.06) / 0.2) : x > 0.54 ? lerp(0.17, 0.1, (x - 0.54) / 0.52) : lerp(0.12, 0.17, (x - 0.12) / 0.42);
      feather([s * x, stand + 0.126 + row * 0.008, z + 0.012 + row * 0.02], [s * lerp(0.55, 0, k ** 0.6), 0, -1], 0.2 - row * 0.065, 0.034, x > 1.08 ? bones[2]! : x > 0.55 ? bones[1]! : bones[0]!, (p) => asPaint(o.back)(p, p).multiplyScalar(0.75 + row * 0.25 + rnd(i, row) * 0.25));
    }
    // the leading edge carries the light
    b.loft([{ p: [s * 0.3, stand + 0.12, 0.205], r: 0.004 }, { p: [s * 0.54, stand + 0.125, 0.21], r: 0.011 }, { p: [s * 1.06, stand + 0.125, 0.128], r: 0.01 }, { p: [s * 1.3, stand + 0.12, 0.028], r: 0.003 }], { slot: 'glow', paint: o.edge, bind: wb, seg: 6, sub: 4 });
    // thighs in feather trousers, scaled shanks, talons
    b.loft([{ p: [s * 0.1, stand - 0.03, -0.04], r: [0.07, 0.09] }, { p: [s * 0.1, stand - 0.2, -0.04], r: [0.055, 0.065] }, { p: [s * 0.1, stand - 0.31, -0.04], r: 0.024 }], { slot: 'hair', paint: o.belly, bind: b.chain([`thigh${T}`, `shin${T}`], 0.04), seg: 12, sub: 3, bump: [0.08, 24] });
    b.loft([{ p: [s * 0.1, stand - 0.28, -0.04], r: 0.021 }, { p: [s * 0.1, 0.18, -0.04], r: 0.017 }, { p: [s * 0.1, 0.04, -0.04], r: 0.021 }], { slot: 'skin', paint: o.beak, bind: b.chain([`shin${T}`, `foot${T}`], 0.03), seg: 9, sub: 4, sculpt: (_d, t) => 1 + 0.08 * Math.sin(t * 60) });
    for (const [a, l] of [[-0.55, 0.13], [0, 0.155], [0.55, 0.13], [Math.PI, 0.1]] as const) {
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      const at = (d: number, y: number): V3 => [s * 0.1 + dx * d, y, -0.04 + dz * d];
      b.loft([{ p: at(0, 0.04), r: 0.019 }, { p: at(l * 0.55, 0.032), r: 0.016 }, { p: at(l, 0.02), r: 0.013 }], { slot: 'skin', paint: o.beak, bind: `foot${T}`, seg: 8, sub: 2, front: [0, 1, 0] });
      b.loft([{ p: at(l * 0.94, 0.026), r: 0.0125 }, { p: at(l + 0.035, 0.024), r: 0.008 }, { p: at(l + 0.062, 0.0), r: 0.001 }], { slot: 'metal', paint: '#15131a', bind: `foot${T}`, seg: 7, sub: 3, front: [0, 1, 0] });
    }
  });
  for (let i = 0; i < 9; i++) {
    const k = lerp(-1, 1, i / 8);
    feather([k * 0.045, stand + 0.012 - Math.abs(k) * 0.006, -0.36], [k * 0.42, 0, -1], o.tail * (1 - Math.abs(k) * 0.14), 0.045, 'tail0', o.flight(i, 3));
  }
  if (o.crest) for (let i = 0; i < 9; i++) {
    const k = lerp(-1, 1, i / 8);
    tuft(b, [k * 0.045, stand + 0.265, 0.47], [k * 0.35, 0.35, -1], 0.24 - Math.abs(k) * 0.07, 0.016, i % 2 ? o.edge : o.back, 'head', i % 2 ? 'glow' : 'hair', -0.35);
  }
  extra?.(b, core);
  return pack(b, height, style, [], { kind: 'bird', stand, foot: [0.11, 0, 0.0], ankle: 0.05, leg: 0.5, rate: 9 });
}

/** Fırtına Şahini: slate and white, with lightning along its wings. */
export const buildHawk = (): BeastModel =>
  buildBird(
    {
      back: (p) => new Color('#33475e').lerp(new Color('#121a26'), noise3(p.x * 18, p.y * 18, p.z * 18)),
      belly: (p) => new Color('#dfe8f0').lerp(new Color('#5c728a'), smooth(0.45, 0.62, noise3(p.x * 30, p.y * 60, p.z * 30))),
      flight: (i, part) => (p) => new Color('#22303f').lerp(new Color('#8fb4d0'), Math.abs((p.z * 11 + p.x * 3 * (part === 2 ? 1 : 0) + i * 0.1) % 1) < 0.28 ? 0.7 : 0),
      beak: '#e6b83c', eye: '#8fe4ff', edge: '#8fdcff', crest: true, scale: 1, tail: 0.42,
    },
    { rim: '#9fdcff', rimPower: 0.7, ember: '#7fd4ff', glow: 1.8 },
    0.95,
  );

/** Gök Kanadı: a golden bird big enough to ride, saddled for it. */
export const buildRoc = (): BeastModel =>
  buildBird(
    {
      back: (p) => new Color('#8a5a1e').lerp(new Color('#3a2210'), noise3(p.x * 14, p.y * 14, p.z * 14)),
      belly: (p) => new Color('#f0d9a4').lerp(new Color('#b98238'), smooth(0.42, 0.65, noise3(p.x * 24, p.y * 40, p.z * 24))),
      flight: (i, part) => (p) => new Color(part === 3 ? '#c98a2a' : '#6b3f14').lerp(new Color('#ffd98a'), part === 2 ? smooth(1.35, 1.75, Math.abs(p.x)) * 0.8 : smooth(-0.15, -0.38, p.z) * 0.7).multiplyScalar(0.85 + rnd(i, part) * 0.3),
      beak: '#3a2c20', eye: '#ffd24a', edge: '#ffd76a', crest: true, scale: 2, tail: 0.58,
    },
    { rim: '#ffd98a', rimPower: 0.6, ember: '#ffd76a', glow: 1.5 },
    0.95,
    (b, core) => {
      // saddle cloth, pad and girth
      b.sheet(14, 6, (u, v) => {
        const a = lerp(-1.35, 1.35, u);
        return [Math.sin(a) * 0.203, 0.63 + Math.cos(a) * 0.2, lerp(0.17, -0.16, v)];
      }, { slot: 'cloth', paint: (p) => new Color('#7a1f2a').lerp(new Color('#e0b850'), Math.max(smooth(0.14, 0.155, p.z), smooth(-0.13, -0.145, p.z), smooth(0.72, 0.69, p.y))), bind: core, thick: 0.01 });
      b.loft([{ p: [0, 0.86, 0.15], r: [0.06, 0.035] }, { p: [0, 0.835, 0.05], r: [0.1, 0.024] }, { p: [0, 0.835, -0.07], r: [0.115, 0.026] }, { p: [0, 0.875, -0.16], r: [0.095, 0.03] }], { slot: 'cloth', paint: '#3a2418', bind: core, seg: 14, sub: 4, front: [0, 1, 0] });
      b.add(new TorusGeometry(0.187, 0.011, 8, 34), { slot: 'cloth', paint: '#3a2418', bind: core, at: [0, 0.625, 0.03] });
      both((s) => b.add(new TorusGeometry(0.026, 0.006, 6, 14), { slot: 'metal', paint: '#e0b850', bind: core, at: [s * 0.2, 0.6, 0.04], rot: [0, Math.PI / 2, 0] }));
    },
  );

// ---------- The rest ----------

/** Bataklık Kurbağası: broad, wet and patient, with lamplight in its throat. */
export function buildFrog(): BeastModel {
  const b = new ModelBuilder();
  b.bone('hips', null, [0, 0.42, -0.28]).bone('chest', 'hips', [0, 0.5, 0.1]).bone('head', 'chest', [0, 0.6, 0.22]).bone('jaw', 'chest', [0, 0.52, 0.14]).bone('sac', 'jaw', [0, 0.38, 0.44]).bone('tongue', 'jaw', [0, 0.53, 0.5]);
  both((s, T) => {
    b.bone(`upH${T}`, 'hips', [s * 0.27, 0.36, -0.36]).bone(`lowH${T}`, `upH${T}`, [s * 0.27, 0.02, -0.36]).bone(`pawH${T}`, `lowH${T}`, [s * 0.27, -0.32, -0.36]);
    b.bone(`upF${T}`, 'chest', [s * 0.3, 0.42, 0.22]).bone(`lowF${T}`, `upF${T}`, [s * 0.3, 0.19, 0.22]).bone(`pawF${T}`, `lowF${T}`, [s * 0.3, -0.03, 0.22]);
  });
  const skin: Paint = (p) => new Color('#4f9a48').lerp(new Color('#16331c'), smooth(0.48, 0.62, noise3(p.x * 6, p.y * 5, p.z * 6))).lerp(new Color('#d8e0a0'), smooth(0.42, 0.3, p.y) * smooth(-0.2, 0.2, p.z + 0.2) * 0.8);
  const core = b.chain(['hips', 'chest', 'head'], 0.16);
  b.loft([{ p: [0, 0.34, -0.62], r: [0.13, 0.11] }, { p: [0, 0.38, -0.42], r: [0.31, 0.25] }, { p: [0, 0.44, -0.08], r: [0.43, 0.31] }, { p: [0, 0.5, 0.2], r: [0.42, 0.24] }, { p: [0, 0.55, 0.4], r: [0.34, 0.15] }], { slot: 'ice', paint: skin, bind: core, seg: 28, sub: 5, front: [0, 1, 0], bump: [0.035, 9] });
  b.loft([{ p: [0, 0.62, 0.12], r: [0.41, 0.15] }, { p: [0, 0.645, 0.36], r: [0.41, 0.13] }, { p: [0, 0.6, 0.58], r: [0.28, 0.075] }, { p: [0, 0.575, 0.68], r: [0.14, 0.035] }], { slot: 'ice', paint: skin, bind: 'head', seg: 26, sub: 5, front: [0, 1, 0], bump: [0.03, 9] });
  b.loft([{ p: [0, 0.49, 0.12], r: [0.41, 0.09] }, { p: [0, 0.49, 0.38], r: [0.4, 0.075] }, { p: [0, 0.505, 0.58], r: [0.27, 0.05] }, { p: [0, 0.52, 0.67], r: [0.13, 0.025] }], { slot: 'ice', paint: '#c9d494', bind: 'jaw', seg: 24, sub: 4, front: [0, 1, 0] });
  b.add(new SphereGeometry(0.23, 22, 16), { slot: 'glow', paint: (p) => new Color('#6aff7a').lerp(new Color('#1a6a2a'), smooth(0.3, 0.7, noise3(p.x * 12, p.y * 12, p.z * 12))).multiplyScalar(0.55), bind: 'sac', at: [0, 0.38, 0.42], scale: [1.2, 0.72, 0.85] });
  b.add(new SphereGeometry(0.245, 22, 16), { slot: 'ice', paint: '#a8cc70', bind: 'sac', at: [0, 0.38, 0.42], scale: [1.2, 0.72, 0.85] });
  // the tongue, one metre long at rest and stretched when it lashes
  b.loft([{ p: [0, 0.53, 0.5], r: [0.06, 0.02] }, { p: [0, 0.53, 1.0], r: [0.04, 0.018] }, { p: [0, 0.53, 1.44], r: [0.045, 0.02] }, { p: [0, 0.53, 1.5], r: [0.08, 0.035] }], { slot: 'ice', paint: '#ff7aa8', bind: 'tongue', seg: 9, sub: 3, front: [0, 1, 0] });
  both((s) => {
    b.add(new SphereGeometry(0.125, 16, 12), { slot: 'ice', paint: skin, bind: 'head', at: [s * 0.235, 0.755, 0.32], scale: [1, 0.95, 1.05] });
    eye(b, 'head', [s * 0.265, 0.785, 0.36], 0.092, '#d8ff5a', [s * 0.75, 0.2, 0.8], { paint: '#3d7a3a', slot: 'skin' });
    b.add(new SphereGeometry(0.012, 7, 5), { slot: 'skin', paint: '#0c1a0e', bind: 'head', at: [s * 0.05, 0.622, 0.665] });
    // stripe of light along the back
    b.loft([{ p: [s * 0.27, 0.69, 0.16], r: 0.004 }, { p: [s * 0.31, 0.655, -0.08], r: 0.013 }, { p: [s * 0.24, 0.56, -0.4], r: 0.01 }, { p: [s * 0.1, 0.42, -0.62], r: 0.003 }], { slot: 'glow', paint: '#8aff8a', bind: core, seg: 6, sub: 4 });
  });
  for (let i = 0; i < 38; i++) {
    const a = lerp(-1.15, 1.15, rnd(i, 1));
    const z = lerp(-0.5, 0.12, rnd(i, 2));
    const w = lerp(0.3, 0.42, smooth(-0.5, -0.1, z));
    b.add(new SphereGeometry(0.013 + rnd(i, 3) * 0.02, 8, 6), { slot: 'ice', paint: i % 5 ? '#5aa850' : '#aaff8a', bind: core, at: [Math.sin(a) * w, 0.42 + smooth(-0.5, 0, z) * 0.03 + Math.cos(a) * w * 0.71, z] });
  }
  // moss, lily pad and a flower: it has sat still for a long time
  b.add(new CylinderGeometry(0.17, 0.16, 0.016, 22, 1, false, 0.25, Math.PI * 2 - 0.5), { slot: 'cloth', paint: '#6fae4a', bind: 'chest', at: [-0.08, 0.765, -0.06], rot: [-0.14, 0, 0.12] });
  for (let i = 0; i < 8; i++) tuft(b, [-0.08, 0.785, -0.06], [Math.sin(i * 0.785), 0.9, Math.cos(i * 0.785)], 0.11, 0.024, '#ffb3d1', 'chest', 'hair', -0.1);
  b.add(new SphereGeometry(0.022, 9, 7), { slot: 'glow', paint: '#ffe27a', bind: 'chest', at: [-0.08, 0.815, -0.06] });
  both((s, T) => {
    b.loft([{ p: [s * 0.27, 0.4, -0.36], r: [0.13, 0.16] }, { p: [s * 0.27, 0.2, -0.36], r: [0.12, 0.145] }, { p: [s * 0.27, 0.02, -0.36], r: [0.07, 0.08] }, { p: [s * 0.27, -0.16, -0.36], r: [0.075, 0.085] }, { p: [s * 0.27, -0.32, -0.36], r: 0.042 }], { slot: 'ice', paint: skin, bind: b.chain([`upH${T}`, `lowH${T}`, `pawH${T}`], 0.07), seg: 14, sub: 3 });
    b.loft([{ p: [s * 0.3, 0.45, 0.22], r: 0.09 }, { p: [s * 0.3, 0.19, 0.22], r: 0.052 }, { p: [s * 0.3, -0.03, 0.22], r: 0.04 }], { slot: 'ice', paint: skin, bind: b.chain([`upF${T}`, `lowF${T}`, `pawF${T}`], 0.05), seg: 12, sub: 4 });
    // webbed feet, bound where the legs end
    for (const [paw, y, z, l, n] of [[`pawH${T}`, -0.32, -0.36, 0.34, 5], [`pawF${T}`, -0.03, 0.22, 0.2, 4]] as const) {
      const cx = s * (paw[3] === 'H' ? 0.27 : 0.3);
      const at = (k: number, d: number): V3 => [cx + Math.sin(k) * d, y - 0.03, z + Math.cos(k) * d];
      b.sheet(n * 3, 4, (u, v) => {
        const k = lerp(-0.75, 0.75, u);
        return at(k, l * v * (0.78 + 0.16 * Math.cos(u * (n - 1) * Math.PI * 2)));
      }, { slot: 'ice', paint: '#8ab84a', bind: paw, thick: 0.012 });
      for (let i = 0; i < n; i++) {
        const k = lerp(-0.75, 0.75, i / (n - 1));
        b.loft([{ p: at(k, 0), r: 0.032 }, { p: at(k, l * 0.6), r: 0.02 }, { p: at(k, l), r: 0.028 }], { slot: 'ice', paint: skin, bind: paw, seg: 8, sub: 2, front: [0, 1, 0] });
      }
    }
  });
  return pack(b, 0.95, { rim: '#8aff9a', rimPower: 0.5, ember: '#7dff8a', glow: 1.7 }, [], { kind: 'frog', front: [0.36, 0.06, 0.42], hind: [0.42, 0.06, -0.3], leg: 0.68 });
}

/** Ay Sazanı: a pearl carp trailing silk. The moon it swims for hangs behind it. */
export function buildKoi(): BeastModel {
  const b = new ModelBuilder();
  const spine = ['hips', 's1', 's2', 's3', 's4', 's5'];
  const z = [0.32, 0.1, -0.13, -0.35, -0.56, -0.74];
  spine.forEach((n, i) => b.bone(n, i ? spine[i - 1]! : null, [0, 0.5, z[i]!]));
  b.bone('jaw', 'hips', [0, 0.47, 0.42]);
  const pearl: Paint = (p) => {
    const patch = smooth(0.52, 0.58, noise3(p.x * 5 + 2, p.y * 3, p.z * 4.2 + 6)) * smooth(0.42, 0.52, p.y);
    const scale = Math.abs(Math.sin(p.z * 60) * Math.sin(Math.atan2(p.x, p.y - 0.5) * 11 + p.z * 30));
    return new Color('#fdf2fa').lerp(new Color('#e8577f'), patch).multiplyScalar(0.8 + scale * 0.28);
  };
  const core = b.chain(spine, 0.09);
  b.loft([{ p: [0, 0.48, 0.56], r: [0.05, 0.05] }, { p: [0, 0.5, 0.46], r: [0.11, 0.125] }, { p: [0, 0.51, 0.3], r: [0.155, 0.185] }, { p: [0, 0.51, 0.05], r: [0.17, 0.215] }, { p: [0, 0.505, -0.2], r: [0.14, 0.18] }, { p: [0, 0.5, -0.45], r: [0.085, 0.115] }, { p: [0, 0.5, -0.66], r: [0.04, 0.07] }, { p: [0, 0.5, -0.76], r: [0.022, 0.08] }], { slot: 'metal', paint: pearl, bind: core, seg: 26, sub: 6, front: [0, 1, 0] });
  b.loft([{ p: [0, 0.45, 0.42], r: [0.06, 0.03] }, { p: [0, 0.455, 0.56], r: [0.038, 0.018] }], { slot: 'skin', paint: '#ffd9e6', bind: 'jaw', seg: 12, sub: 2, front: [0, 1, 0] });
  const veil: Paint = (p) => new Color('#ff8fc0').lerp(new Color('#fff0fa'), smooth(0.2, 0.75, Math.abs(p.x) + Math.max(0, -p.z - 0.6)));
  const silk = (bind: Bind, at: (u: number, v: number) => V3, nu = 14, nv = 10) => {
    b.sheet(nu, nv, at, { slot: 'veil', paint: (p, n) => asPaint(veil)(p, n).multiplyScalar(0.36), bind, thick: 0.004 });
    // the rays that hold it
    for (let i = 0; i <= 5; i++) b.loft([0.02, 0.35, 0.7, 0.98].map((v, k) => ({ p: at(i / 5, v), r: 0.0065 - k * 0.0015 })), { slot: 'glow', paint: '#ffb3d8', bind, seg: 5, sub: 2 });
  };
  const fins: string[] = [];
  b.bone('fan0', 's5', [0, 0.5, -0.76]).bone('fan1', 'fan0', [0, 0.5, -1.02]).bone('fan2', 'fan1', [0, 0.5, -1.3]);
  const fan = b.chain(['fan0', 'fan1', 'fan2'], 0.1);
  for (const up of [1, -1]) silk(fan, (u, v) => [Math.sin(v * 5 + u * 3) * 0.05 * v, 0.5 + up * (0.02 + u * 0.44) * smooth(-0.1, 0.8, v) - v * 0.05, -0.74 - v * (0.52 + u * 0.36) + Math.sin(u * 9) * 0.03 * v]);
  silk(core, (u, v) => [Math.sin(v * 3) * 0.015, 0.68 + v * 0.25 * Math.sin((u * 0.8 + 0.2) * Math.PI) - smooth(0.5, 1, u) * 0.06, 0.2 - u * 0.5 - v * 0.14]);
  both((s, T) => {
    for (const [k, zz, l] of [[0, 0.3, 0.42], [1, -0.16, 0.26]] as const) {
      const n = `fin${k}${T}`;
      b.bone(n, k ? 's2' : 'hips', [s * 0.12, 0.42, zz]);
      fins.push(n);
      silk(n, (u, v) => [s * (0.12 + v * l * (0.65 + 0.35 * Math.sin(u * Math.PI))), 0.42 - v * 0.13 - v * v * 0.08, zz - u * 0.16 * (0.4 + v) - v * l * 0.55], 10, 8);
    }
    eye(b, 'hips', [s * 0.108, 0.545, 0.44], 0.026, '#ffe6f4', [s, 0.1, 0.35], { paint: '#f0b0c8', slot: 'skin' });
    // whiskers
    b.loft([{ p: [s * 0.045, 0.45, 0.54], r: 0.007 }, { p: [s * 0.13, 0.39, 0.6], r: 0.005 }, { p: [s * 0.2, 0.36, 0.5], r: 0.001 }], { slot: 'glow', paint: '#ffc4de', bind: 'hips', seg: 6, sub: 4 });
  });
  b.bone('moon', 'hips', [0, 0.62, -0.05]);
  b.add(new TorusGeometry(0.62, 0.012, 8, 64, Math.PI * 1.55), { slot: 'glow', paint: '#fff0c8', bind: 'moon', at: [0, 0.62, -0.05], rot: [0, 0, 0.72] });
  for (let i = 0; i < 5; i++) b.add(new SphereGeometry(0.028, 12, 9), { slot: 'glow', paint: '#ffe6f6', bind: 'moon', at: [Math.cos(i * 1.257) * 0.62, 0.62 + Math.sin(i * 1.257) * 0.62, -0.05] });
  return pack(b, 1.1, { rim: '#ffd1f0', rimPower: 0.8, ember: '#ffd1f0', glow: 1.4 }, [{ bones: ['fan1', 'fan2'], stiff: 30, drag: 0.5 }], { kind: 'fish', spine: [...spine, 'fan0'], fins });
}

/** Düğüm Yılanı: thick as a tree and marked with knots of light, hood spread to strike. */
export function buildSerpent(): BeastModel {
  const b = new ModelBuilder();
  const link = 0.3;
  const count = 15;
  const bones = Array.from({ length: count }, (_, i) => `b${i}`);
  // bound lying straight along -z, at the height of its own radius
  const R = 0.2;
  const zOf = (i: number) => -i * link;
  bones.forEach((n, i) => b.bone(n, null, [0, 0.0, zOf(i)]));
  b.bone('jaw', 'b0', [0, -0.03, 0.02]);
  const bind: Bind = (p) => {
    const f = Math.max(0, Math.min(count - 1, -p.z / link));
    const i = Math.floor(f);
    const w = smooth(0, 1, f - i);
    return i + 1 < count && w > 0.001 ? [[bones[i]!, 1 - w], [bones[i + 1]!, w]] : [[bones[i]!, 1]];
  };
  const scales: Paint = (p) => {
    const a = Math.atan2(p.x, p.y);
    const s = Math.max(0, Math.sin(p.z * 42 + Math.cos(a * 9) * 1.5)) * 0.35;
    const band = smooth(0.15, 0.45, Math.sin(p.z * 5.2 + Math.cos(a * 2) * 0.7));
    return new Color('#2f5a2a').lerp(new Color('#0e1c10'), band).lerp(new Color('#d3d8a2'), smooth(-0.35, -0.8, Math.cos(a))).multiplyScalar(0.78 + s);
  };
  const girth = (t: number) => R * (0.62 + 0.48 * Math.sin(Math.min(1, t * 1.25 + 0.16) * Math.PI * 0.62)) * (1 - smooth(0.55, 1, t) * 0.93);
  b.loft(Array.from({ length: count + 1 }, (_, i) => ({ p: [0, 0, zOf(i) + (i === 0 ? 0.02 : 0)] as V3, r: [girth(i / count) * 1.06, girth(i / count) * 0.94] as [number, number] })), { slot: 'metal', paint: scales, bind, seg: 20, sub: 6, front: [0, 1, 0] });
  // hood
  b.sheet(26, 12, (u, v) => {
    const k = lerp(-1, 1, u);
    const w = Math.sin(v * Math.PI) ** 0.7 * 0.36;
    return [k * (w + 0.1), -0.02 - k * k * 0.05 + (1 - k * k) * 0.1, 0.0 - v * 0.95];
  }, { slot: 'metal', paint: (p) => new Color('#2c5a2a').lerp(new Color('#9dff6a'), smooth(0.05, 0.015, Math.abs(Math.hypot((Math.abs(p.x) - 0.23) * 1.2, p.z + 0.47) - 0.1)) * 0.9).multiplyScalar(0.8 + 0.3 * Math.max(0, Math.sin(p.z * 50))), bind, thick: 0.035 });
  // head: broad and flat, brow ridges, fangs
  b.loft([{ p: [0, 0.02, -0.16], r: [0.13, 0.1] }, { p: [0, 0.045, 0.02], r: [0.19, 0.115] }, { p: [0, 0.035, 0.2], r: [0.16, 0.09] }, { p: [0, 0.015, 0.36], r: [0.1, 0.06] }, { p: [0, 0.005, 0.43], r: [0.06, 0.035] }], { slot: 'metal', paint: scales, bind: 'b0', seg: 22, sub: 4, front: [0, 1, 0] });
  b.loft([{ p: [0, -0.06, 0.0], r: [0.16, 0.045] }, { p: [0, -0.075, 0.2], r: [0.13, 0.036] }, { p: [0, -0.06, 0.4], r: [0.055, 0.022] }], { slot: 'metal', paint: '#c9d09a', bind: 'jaw', seg: 18, sub: 4, front: [0, 1, 0] });
  b.loft([{ p: [0, -0.035, 0.02], r: [0.12, 0.02] }, { p: [0, -0.035, 0.32], r: [0.06, 0.014] }], { slot: 'skin', paint: '#8a1f3a', bind: 'jaw', seg: 12, sub: 2, front: [0, 1, 0] });
  both((s) => {
    eye(b, 'b0', [s * 0.13, 0.095, 0.18], 0.034, '#c8ff5a', [s * 0.8, 0.15, 0.7], { paint: '#1c3a1c', slot: 'skin' });
    horn(b, 'b0', [[s * 0.1, 0.13, 0.22], [s * 0.17, 0.17, 0.08], [s * 0.24, 0.24, -0.1]], 0.032, grade(0.1, '#22401f', 0.25, '#e4dcc6'), 'stone', 40);
    horn(b, 'b0', [[s * 0.07, -0.01, 0.34], [s * 0.072, -0.09, 0.355], [s * 0.068, -0.17, 0.32]], 0.017, '#f2ead2', 'metal');
    b.loft([{ p: [s * 0.004, -0.03, 0.38], r: 0.008 }, { p: [s * 0.012, -0.03, 0.52], r: 0.006 }, { p: [s * 0.045, -0.02, 0.62], r: 0.001 }], { slot: 'glow', paint: '#ff5a8a', bind: 'jaw', seg: 6, sub: 3, front: [0, 1, 0] });
  });
  // knots of light bound round the body, and a ridge of spines
  for (let i = 4; i < 13; i += 2) {
    const g = girth(i / count);
    const at: V3 = [0, 0, zOf(i)];
    b.add(new TorusGeometry(g * 1.04, 0.017, 8, 32), { slot: 'glow', paint: '#9dff6a', bind, at });
    both((s) => b.add(new TorusGeometry(g * 0.32, 0.013, 7, 20), { slot: 'glow', paint: '#d4ffb0', bind, at: [s * g * 0.24, g * 1.0, zOf(i)], rot: [1.3, s * 0.4, 0] }));
  }
  for (let i = 0; i < 30; i++) {
    const zz = -0.55 - i * 0.12;
    const g = girth(-zz / link / count) * 0.94;
    horn(b, bind, [[0, g * 0.94, zz], [0, g + 0.055, zz - 0.045], [0, g + 0.075, zz - 0.11]], 0.022 * (1 - i / 42), '#c9d09a', 'stone');
  }
  return pack(b, 1.25, { rim: '#9dff6a', rimPower: 0.5, ember: '#9dff6a', glow: 1.5 }, [], { kind: 'snake', bones, link, radius: R * 0.95 });
}
