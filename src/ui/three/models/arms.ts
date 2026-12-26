import { BufferAttribute, BufferGeometry, Color, OctahedronGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import type { SwordId } from '../../../data/swords';
import { grade, lerp, ModelBuilder, smooth, type ModelData, type Paint, type V3 } from '../model/build';
import type { CharModel } from '../model/rig';
import { PEOPLE, type HumanLook } from './human';

/**
 * What the hunter sees of themselves: two arms with jointed fingers, a kicking leg, and the blade.
 * Modelled in the eye's own space: x to the right, y up, looking along -z. The right hand is on +x,
 * and both hands are bound flat, palm down, fingers forward.
 */

export const UPPER = 0.29;
export const FORE = 0.27;
export const THIGH = 0.46;
export const SHIN = 0.44;

/** Where each finger leaves the palm (sideways, forward) and how long its three bones are. Index first. */
export const FINGERS: { x: number; z: number; len: V3; r: number }[] = [
  { x: -0.0285, z: 0.092, len: [0.043, 0.026, 0.021], r: 0.0097 },
  { x: -0.0092, z: 0.097, len: [0.048, 0.03, 0.022], r: 0.01 },
  { x: 0.0102, z: 0.092, len: [0.044, 0.028, 0.022], r: 0.0095 },
  { x: 0.0282, z: 0.082, len: [0.034, 0.021, 0.019], r: 0.0084 },
];
/** The thumb's resting direction for the right hand. */
export const THUMB: V3 = [-0.62, -0.28, -0.73];
export const THUMB_AT: V3 = [-0.022, -0.009, -0.026];
const THUMB_LEN: V3 = [0.044, 0.034, 0.027];

const tone = (hex: string, k: number) => `#${new Color(hex).multiplyScalar(k).getHexString()}`;
const bell = (x: number, at: number, width: number) => Math.exp(-(((x - at) / width) ** 2));

export interface ArmsModel extends CharModel {
  /** The Hükümdar's bands, drawn over the skin while the crowned form is worn. */
  marks: BufferGeometry;
}

function bones(b: ModelBuilder): void {
  for (const [s, T] of [[1, 'R'], [-1, 'L']] as const) {
    const x = s * 0.2;
    const w = 0.05 - UPPER - FORE;
    b.bone(`upperArm${T}`, null, [x, -0.3, 0.05]).bone(`foreArm${T}`, null, [x, -0.3, 0.05 - UPPER]).bone(`hand${T}`, null, [x, -0.3, w]);
    FINGERS.forEach((f, i) => {
      const fx = x + s * f.x;
      let z = w - f.z;
      ['a', 'b', 'c'].forEach((k, j) => {
        b.bone(`fing${i}${k}${T}`, j === 0 ? `hand${T}` : `fing${i}${['a', 'b'][j - 1]}${T}`, [fx, -0.3 + 0.001, z]);
        z -= f.len[j as 0 | 1 | 2];
      });
    });
    const d = new Vector3(s * THUMB[0], THUMB[1], THUMB[2]).normalize();
    const at = new Vector3(x + s * THUMB_AT[0], -0.3 + THUMB_AT[1], w + THUMB_AT[2]);
    ['a', 'b', 'c'].forEach((k, j) => {
      b.bone(`thumb${k}${T}`, j === 0 ? `hand${T}` : `thumb${['a', 'b'][j - 1]}${T}`, [at.x, at.y, at.z]);
      at.addScaledVector(d, THUMB_LEN[j as 0 | 1 | 2]);
    });
  }
  b.bone('thigh', null, [0.12, -0.9, 0.1]).bone('shin', null, [0.12, -0.9, 0.1 - THIGH]).bone('foot', null, [0.12, -0.9, 0.1 - THIGH - SHIN]);
}

export function buildArms(hero: string): ArmsModel {
  const look: HumanLook = PEOPLE[hero] ?? PEOPLE.ren!;
  const b = new ModelBuilder();
  bones(b);
  const bulk = look.build?.bulk ?? 1;
  const slim = lerp(0.9, 1.04, smooth(0.88, 1.06, bulk));
  const sleeve = look.sleeves ?? 'long';
  const glove = sleeve === 'gloves';
  const wrapped = sleeve === 'wrapped';
  // seen this close, skin needs its true depth: darker and warmer than it reads from across a yard
  const skinBase = new Color(look.skin).multiply(new Color(0.72, 0.62, 0.56));
  const warm = skinBase.clone().lerp(new Color('#8c2a1c'), 0.42);
  const pale = skinBase.clone().lerp(new Color('#ffe6cc'), 0.18);
  const wrapA = new Color('#a0957e');
  const wrapB = new Color('#4a4030');
  const leather = new Color(tone(look.dark, 1.15));
  const leatherDark = new Color(tone(look.dark, 0.55));

  for (const [s, T] of [[1, 'R'], [-1, 'L']] as const) {
    const X = s * 0.2;
    const Y = -0.3;
    const W = 0.05 - UPPER - FORE; // wrist
    const E = 0.05 - UPPER; // elbow
    const joints = FINGERS.flatMap((f) => [
      [X + s * f.x, W - f.z],
      [X + s * f.x, W - f.z - f.len[0]],
      [X + s * f.x, W - f.z - f.len[0] - f.len[1]],
    ]) as [number, number][];
    /** Blood under thin skin: redder at the joints and the tips, paler over the tendons. */
    const flesh: Paint = (p, n) => {
      const c = skinBase.clone();
      let red = 0;
      for (const [jx, jz] of joints) red = Math.max(red, bell(Math.hypot(p.x - jx, p.z - jz), 0, 0.0085));
      if (n.y > 0) c.lerp(warm, red * 0.55).lerp(pale, 0.35 * bell(p.z, W - 0.06, 0.03) * Math.max(0, Math.cos((p.x - X) * 330)) ** 3);
      else c.lerp(warm, 0.28);
      return c.lerp(warm, 0.45 * smooth(W - 0.165, W - 0.19, p.z));
    };
    // the bandage: overlapping turns, each with a shadow under its edge
    const turns = (p: Vector3) => p.z * 330 + Math.atan2(p.y - Y, p.x - X) * s;
    const bandage: Paint = (p) => wrapA.clone().lerp(wrapB, Math.max(0, Math.sin(turns(p))) ** 5 * 0.95).lerp(wrapB, 0.16 * Math.abs(Math.sin(p.z * 900 + p.x * 400)));
    const hide: Paint = (p, n) => leather.clone().lerp(leatherDark, 0.7 * (1 - Math.abs(n.y)) + 0.2 * Math.max(0, Math.sin(p.z * 260)));
    const handSlot = glove ? 'metal' : wrapped ? 'cloth' : 'skin';
    // leather is not metal: it borrows the cloth's slot, with the skin's sheen where the hand is bare
    const slot = handSlot === 'metal' ? 'skin' : handSlot;
    const paint = glove ? hide : wrapped ? bandage : flesh;
    const pad = glove ? 0.0016 : wrapped ? 0.002 : 0;

    // forearm
    const arm = b.chain([`upperArm${T}`, `foreArm${T}`, `hand${T}`], 0.03);
    b.loft(
      [
        { p: [X, Y, E + 0.03], r: 0.043 * slim },
        { p: [X, Y - 0.002, E - 0.05], r: [0.046 * slim, 0.043 * slim] },
        { p: [X, Y, E - 0.12], r: [0.042 * slim, 0.037 * slim] },
        { p: [X, Y, E - 0.2], r: [0.033 * slim, 0.027 * slim] },
        { p: [X, Y, W + 0.014], r: [0.0288 * slim + pad, 0.0218 * slim + pad] },
        // tucked inside the hand, so no seam shows
        { p: [X, Y, W - 0.014], r: [0.026 * slim, 0.0165 * slim] },
      ],
      { slot: wrapped ? 'cloth' : glove ? 'skin' : 'skin', paint: wrapped ? bandage : glove ? hide : flesh, bind: arm, seg: 22, sub: wrapped ? 17 : 6, cap: [0, 0], sculpt: wrapped ? (d, _t, c) => 1 + 0.022 * Math.sin(c.z * 330 + Math.atan2(d.y, d.x) * s) : (d, t) => 1 + 0.05 * bell(d.y, -0.7, 0.35) * bell(t, 0.8, 0.2) },
    );
    // palm: broad at the knuckles, hollow underneath, tendons on the back
    b.loft(
      [
        { p: [X, Y, W + 0.03], r: [0.0225 * slim, 0.0145 * slim] },
        { p: [X, Y, W + 0.006], r: [0.0288 * slim + pad, 0.0212 * slim + pad] },
        { p: [X - s * 0.001, Y, W - 0.022], r: [0.0325 * slim + pad, 0.0195 + pad] },
        { p: [X - s * 0.001, Y, W - 0.05], r: [0.0385 * slim + pad, 0.0172 + pad] },
        { p: [X, Y, W - 0.077], r: [0.0402 * slim + pad, 0.0152 + pad] },
        { p: [X, Y - 0.001, W - 0.094], r: [0.0375 * slim + pad, 0.0118 + pad] },
      ],
      {
        slot,
        paint,
        bind: b.chain([`foreArm${T}`, `hand${T}`], 0.022),
        seg: 28,
        sub: 5,
        cap: [0, 0.75],
        sculpt: (d, t) => {
          const back = Math.max(0, d.y);
          const across = d.x * s * 0.04;
          const ridge = FINGERS.reduce((m, f) => Math.max(m, bell(across, f.x, 0.0042)), 0);
          const hollow = Math.max(0, -d.y) * bell(d.x, 0, 0.6) * bell(t, 0.62, 0.3);
          return 1 + back * ridge * 0.1 * smooth(0.25, 0.9, t) - hollow * 0.16 + (wrapped ? 0.03 * Math.sin(t * 34 + d.x * 2) : 0);
        },
      },
    );
    // the pad of the thumb and the heel of the hand
    b.add(new SphereGeometry(1, 16, 12), { slot, paint, bind: b.chain([`hand${T}`, `thumba${T}`], 0.012), at: [X - s * 0.021, Y - 0.0095, W - 0.034], rot: [0.1, s * 0.5, 0], scale: [0.0155 + pad, 0.0135 + pad, 0.029] });
    b.add(new SphereGeometry(1, 16, 12), { slot, paint, bind: `hand${T}`, at: [X + s * 0.019, Y - 0.009, W - 0.036], rot: [0, s * -0.12, 0], scale: [0.0135 + pad, 0.0112 + pad, 0.033] });

    FINGERS.forEach((f, i) => {
      const fx = X + s * f.x;
      const z0 = W - f.z;
      const [z1, z2, z3] = [z0 - f.len[0], z0 - f.len[0] - f.len[1], z0 - f.len[0] - f.len[1] - f.len[2]];
      const r = f.r * slim;
      // bandages stop at the first joint; gloves lose their fingertips on the swordsman's hand
      const covered = wrapped ? z0 - f.len[0] * 0.62 : glove ? (hero === 'victor' ? z2 + 0.004 : -9) : 9;
      const names = [`hand${T}`, `fing${i}a${T}`, `fing${i}b${T}`, `fing${i}c${T}`];
      const y = Y + 0.001;
      b.loft(
        [
          { p: [fx, y, z0 + 0.016], r: [r * 0.95, r * 0.95] },
          { p: [fx, y + 0.0012, z0 - 0.002], r: [r * 1.06, r * 1.1] },
          { p: [fx, y - 0.0008, (z0 + z1) / 2], r: [r * 0.95, r * 0.98] },
          { p: [fx, y, z1], r: [r * 1.02, r * 1.0] },
          { p: [fx, y - 0.0008, (z1 + z2) / 2], r: [r * 0.9, r * 0.88] },
          { p: [fx, y, z2], r: [r * 0.93, r * 0.86] },
          { p: [fx, y - 0.001, z2 - f.len[2] * 0.55], r: [r * 0.85, r * 0.76] },
          { p: [fx, y - 0.0012, z3], r: [r * 0.6, r * 0.48] },
        ],
        {
          slot: glove && hero !== 'victor' ? 'skin' : 'skin',
          paint: (p, n) => (p.z > covered ? (paint as (p: Vector3, n: Vector3) => Color)(p, n) : (flesh as (p: Vector3, n: Vector3) => Color)(p, n)),
          bind: b.chain(names, 0.0065),
          seg: 14,
          sub: 5,
          cap: [0, 0.9],
          // creases across the joints
          sculpt: (d, _t, c) => 1 + (covered < 5 && c.z > covered ? 0.07 : 0) - 0.045 * (bell(c.z, z1, 0.0022) + bell(c.z, z2, 0.002)) * (0.5 + 0.5 * Math.abs(d.y)),
        },
      );
      if (!glove || hero === 'victor') b.add(new SphereGeometry(1, 12, 8), { slot: 'skin', paint: `#${skinBase.clone().lerp(new Color('#ffd9cf'), 0.55).getHexString()}`, bind: `fing${i}c${T}`, at: [fx, y + r * 0.56, z3 + f.len[2] * 0.32], rot: [0.16, 0, 0], scale: [r * 0.62, r * 0.17, r * 0.85] });
    });
    // thumb
    const d = new Vector3(s * THUMB[0], THUMB[1], THUMB[2]).normalize();
    const base = new Vector3(X + s * THUMB_AT[0], Y + THUMB_AT[1], W + THUMB_AT[2]);
    const along = (m: number): V3 => base.clone().addScaledVector(d, m).toArray() as V3;
    b.loft(
      [
        { p: along(-0.008), r: 0.0125 * slim },
        { p: along(0.02), r: 0.0128 * slim },
        { p: along(0.044), r: 0.0115 * slim },
        { p: along(0.06), r: 0.0103 * slim },
        { p: along(0.078), r: 0.0108 * slim },
        { p: along(0.094), r: [0.0104 * slim, 0.009 * slim] },
        { p: along(0.106), r: [0.0068 * slim, 0.0056 * slim] },
      ],
      { slot: 'skin', paint: (p, n) => (wrapped && p.distanceTo(base) > 0.035 ? flesh : paint as (p: Vector3, n: Vector3) => Color)(p, n), bind: b.chain([`hand${T}`, `thumba${T}`, `thumbb${T}`, `thumbc${T}`], 0.008), seg: 14, sub: 4, cap: [0.5, 0.9], front: [0, 1, 0] },
    );
    if (!glove) b.add(new SphereGeometry(1, 12, 8), { slot: 'skin', paint: `#${skinBase.clone().lerp(new Color('#ffd9cf'), 0.55).getHexString()}`, bind: `thumbc${T}`, at: [along(0.097)[0] - s * 0.0015, along(0.097)[1] + 0.0066, along(0.097)[2]], rot: [-0.2, s * 0.7, s * 0.25], scale: [0.0072, 0.0018, 0.0092] });

    // ---------- What the hunter wears ----------
    const cloth: Paint = (p) => new Color(look.outfit).multiplyScalar(lerp(0.62, 0.95, smooth(-0.06, 0.05, p.y - Y)));
    const upper = b.chain([`upperArm${T}`, `foreArm${T}`], 0.05);
    const folds = (z: number) => 1 + 0.05 * Math.sin(z * 190) * bell(z, E, 0.06) + 0.025 * Math.sin(z * 120 + 1);
    const cuffAt = wrapped ? E - 0.035 : sleeve === 'wide' ? E - 0.06 : W + 0.05;
    b.loft(
      [
        { p: [X, Y, 0.09], r: 0.062 * slim },
        { p: [X, Y, -0.05], r: 0.058 * slim },
        { p: [X, Y, E + 0.02], r: 0.054 * slim },
        ...(wrapped ? [] : [{ p: [X, Y, lerp(E, cuffAt, 0.5)] as V3, r: 0.0515 * slim }]),
        { p: [X, Y, cuffAt], r: (wrapped ? 0.055 : sleeve === 'wide' ? 0.056 : 0.0385) * slim },
      ],
      { slot: 'cloth', paint: cloth, bind: upper, seg: 24, sub: 7, cap: [0, 0], sculpt: (_d, _t, c) => folds(c.z) },
    );
    if (sleeve === 'wide') {
      const n = 30;
      b.sheet(n, 8, (u, v) => {
        const a = u * Math.PI * 2;
        const k = v ** 1.35;
        const r = lerp(0.059, 0.088, k) * (1 + 0.06 * Math.sin(a * 6 + 1) * k);
        return [X - s * Math.sin(a) * r * 0.82, Y + Math.cos(a) * r - 0.035 * k - Math.max(0, -Math.cos(a)) * 0.07 * k, lerp(E + 0.045, W + 0.035, v)];
      }, { slot: 'cloth', paint: (p) => new Color(look.outfit).multiplyScalar(lerp(0.62, 0.95, smooth(-0.09, 0.07, p.y - Y))), bind: upper, thick: s * 0.005 });
      b.sheet(n, 1, (u, v) => {
        const a = u * Math.PI * 2;
        const r = 0.0895 * (1 + 0.06 * Math.sin(a * 6 + 1));
        return [X - s * Math.sin(a) * r * 0.82, Y + Math.cos(a) * r - 0.035 - Math.max(0, -Math.cos(a)) * 0.07, W + 0.044 - v * 0.013];
      }, { slot: 'cloth', paint: look.trim, bind: `foreArm${T}`, thick: s * 0.004 });
    } else {
      const r = (wrapped ? 0.058 : 0.041) * slim;
      const z = cuffAt;
      b.loft([{ p: [X, Y, z + 0.034], r: r * 1.02 }, { p: [X, Y, z + 0.012], r: r * 1.05 }, { p: [X, Y, z - 0.012], r: r * 1.03 }], { slot: 'cloth', paint: look.dark, bind: `foreArm${T}`, seg: 24, sub: 3, cap: [0.12, 0.12] });
      b.loft([{ p: [X, Y, z + 0.045], r: r * 1.045 }, { p: [X, Y, z + 0.037], r: r * 1.045 }], { slot: hero === 'kael' || hero === 'mira' ? 'glow' : 'cloth', paint: tone(look.trim, hero === 'kael' ? 0.55 : hero === 'mira' ? 0.4 : 1), bind: `foreArm${T}`, seg: 24, sub: 1, cap: [0.1, 0.1] });
    }
    if (glove) {
      // a strap across the wrist
      b.loft([{ p: [X, Y, W + 0.02], r: [0.0325 * slim, 0.0255 * slim] }, { p: [X, Y, W + 0.004], r: [0.0325 * slim, 0.0255 * slim] }], { slot: 'cloth', paint: tone(look.dark, 0.6), bind: b.chain([`foreArm${T}`, `hand${T}`], 0.02), seg: 22, sub: 2, cap: [0.1, 0.1] });
      b.add(new TorusGeometry(0.0085, 0.0018, 6, 4), { slot: 'metal', paint: look.trim, bind: `hand${T}`, at: [X, Y + 0.0265 * slim, W + 0.012], rot: [Math.PI / 2, 0, Math.PI / 4] });
    }
    if (hero === 'ashe' && T === 'L') for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      b.add(new SphereGeometry(i === 4 ? 0.0085 : 0.0062, 10, 8), { slot: 'skin', paint: i === 4 ? look.trim : look.beads!, bind: `hand${T}`, at: [X + Math.cos(a) * 0.036, Y + Math.sin(a) * 0.029, W + 0.012] });
    }
  }

  // ---------- The kicking leg ----------
  const [LX, LY] = [0.12, -0.9];
  const [K, A] = [0.1 - THIGH, 0.1 - THIGH - SHIN];
  const boot = look.boots ?? '#1b1a20';
  b.loft(
    [
      { p: [LX, LY, 0.12], r: 0.095 },
      { p: [LX, LY, -0.1], r: [0.085, 0.09] },
      { p: [LX, LY, K], r: 0.066 },
      { p: [LX, LY - 0.01, K - 0.1], r: [0.062, 0.068] },
      { p: [LX, LY, K - 0.22], r: 0.055 },
    ].map((r) => ({ p: r.p as V3, r: r.r as number | [number, number] })),
    { slot: 'cloth', paint: (p) => new Color(look.dark).multiplyScalar(lerp(0.7, 1.25, smooth(-0.07, 0.07, p.y - LY))), bind: b.chain(['thigh', 'shin'], 0.06), seg: 22, sub: 6, cap: [0, 0], sculpt: (_d, _t, c) => 1 + 0.035 * Math.sin(c.z * 110) * bell(c.z, K, 0.1) },
  );
  const shaft = b.chain(['shin', 'foot'], 0.03);
  b.loft(
    [
      { p: [LX, LY, K - 0.17], r: 0.066 },
      { p: [LX, LY, K - 0.24], r: 0.06 },
      { p: [LX, LY, A + 0.06], r: [0.047, 0.05] },
      { p: [LX, LY + 0.004, A - 0.005], r: [0.045, 0.056] },
    ],
    { slot: 'skin', paint: grade(LY - 0.05, tone(boot, 0.7), LY + 0.06, tone(boot, 1.6)), bind: shaft, seg: 22, sub: 5, cap: [0.1, 0.4], front: [0, 1, 0], sculpt: (_d, _t, c) => 1 + 0.02 * Math.sin(c.z * 200) * bell(c.z, A + 0.06, 0.05) },
  );
  b.loft(
    [
      { p: [LX, LY - 0.065, A - 0.05], r: [0.034, 0.036] },
      { p: [LX, LY - 0.03, A - 0.045], r: [0.041, 0.046] },
      { p: [LX, LY + 0.05, A - 0.048], r: [0.042, 0.044] },
      { p: [LX, LY + 0.12, A - 0.06], r: [0.049, 0.033] },
      { p: [LX, LY + 0.185, A - 0.068], r: [0.038, 0.022] },
    ],
    { slot: 'skin', paint: tone(boot, 1.2), bind: 'foot', seg: 20, sub: 5, cap: [0.7, 0.8] },
  );
  b.loft(
    [
      { p: [LX, LY - 0.09, A - 0.093], r: [0.026, 0.01] },
      { p: [LX, LY - 0.05, A - 0.093], r: [0.038, 0.011] },
      { p: [LX, LY + 0.05, A - 0.093], r: [0.039, 0.01] },
      { p: [LX, LY + 0.12, A - 0.095], r: [0.047, 0.011] },
      { p: [LX, LY + 0.185, A - 0.092], r: [0.034, 0.009] },
    ],
    { slot: 'skin', paint: (p) => new Color('#0e0d10').multiplyScalar(Math.sin(p.y * 260) > 0.2 ? 1.6 : 0.7), bind: 'foot', seg: 18, sub: 7, cap: [0.6, 0.6] },
  );
  for (const z of [K - 0.21, A + 0.05]) b.loft([{ p: [LX, LY, z + 0.012], r: z < K - 0.25 ? 0.054 : 0.068 }, { p: [LX, LY, z - 0.012], r: z < K - 0.25 ? 0.054 : 0.066 }], { slot: 'cloth', paint: look.trim, bind: 'shin', seg: 20, sub: 1, cap: [0.1, 0.1] });

  const data = b.finish();
  const pad = glove ? 0.0026 : wrapped ? 0.0034 : 0.0011;
  return { ...data, dangles: [], style: { rim: '#c8d4ff', rimPower: 0.22 }, height: 1, marks: bands(pad, slim).geometry };
}

/** Black bands round the wrists, forearms and fingers, and a barred line down the back of each hand. */
function bands(pad: number, slim: number): ModelData {
  const b = new ModelBuilder();
  bones(b);
  const ink = '#030305';
  for (const [s, T] of [[1, 'R'], [-1, 'L']] as const) {
    const [X, Y, W] = [s * 0.2, -0.3, 0.05 - UPPER - FORE];
    const arm = b.chain([`foreArm${T}`, `hand${T}`], 0.022);
    for (const [z, w, rx, ry] of [[W + 0.024, 0.007, 0.0295, 0.0226], [W - 0.004, 0.004, 0.0283, 0.0208], [W + 0.043, 0.004, 0.0302, 0.0237]] as const)
      b.loft([{ p: [X, Y, z + w], r: [rx * slim + pad, ry * slim + pad] }, { p: [X, Y, z - w], r: [rx * slim + pad, ry * slim + pad] }], { slot: 'cloth', paint: ink, bind: arm, seg: 24, sub: 2, cap: [0.05, 0.05] });
    b.loft([{ p: [X, Y + 0.0205 + pad, W - 0.018], r: [0.0012, 0.0006] }, { p: [X, Y + 0.0192 + pad, W - 0.05], r: [0.0034, 0.0008] }, { p: [X, Y + 0.0152 + pad, W - 0.088], r: [0.001, 0.0006] }], { slot: 'cloth', paint: ink, bind: `hand${T}`, seg: 8, sub: 4 });
    for (const [z, w] of [[W - 0.044, 0.018], [W - 0.058, 0.013]] as const) b.loft([{ p: [X - w, Y + 0.0166 + pad, z], r: [0.0008, 0.0005] }, { p: [X, Y + 0.0196 + pad, z], r: [0.0022, 0.0008] }, { p: [X + w, Y + 0.0166 + pad, z], r: [0.0008, 0.0005] }], { slot: 'cloth', paint: ink, bind: `hand${T}`, seg: 6, sub: 3, front: [0, 1, 0] });
    FINGERS.forEach((f, i) => {
      const z = W - f.z - f.len[0] * 0.5;
      const r = f.r * slim * 0.99 + pad;
      b.loft([{ p: [X + s * f.x, Y + 0.0004, z + 0.0035], r }, { p: [X + s * f.x, Y + 0.0004, z - 0.0035], r }], { slot: 'cloth', paint: ink, bind: `fing${i}a${T}`, seg: 14, sub: 1, cap: [0.05, 0.05] });
    });
  }
  return b.finish();
}

// ---------- Blades ----------

export interface SwordModel extends CharModel {
  /** Where the cutting edge begins and ends above the grip, for the trail it leaves. */
  reach: [number, number];
}

interface Cut {
  y: number;
  /** How far the edge stands forward and the spine stands back, and how thick it is between. */
  front: number;
  back: number;
  thick: number;
}

/** A blade from its cross-sections: a sharp edge along -z, a flat, and a narrow spine along +z. */
function steel(cuts: Cut[]): BufferGeometry {
  const pos: number[] = [];
  const row = (c: Cut): V3[] => {
    const bevel = lerp(-c.front, c.back, 0.42);
    return [
      [0, c.y, -c.front],
      [c.thick, c.y, bevel],
      [c.thick * 0.62, c.y, c.back],
      [-c.thick * 0.62, c.y, c.back],
      [-c.thick, c.y, bevel],
    ];
  };
  const rows = cuts.map(row);
  const n = 5;
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) {
    const [a, b, c, d] = [rows[i]![j]!, rows[i]![(j + 1) % n]!, rows[i + 1]![j]!, rows[i + 1]![(j + 1) % n]!];
    pos.push(...a, ...c, ...b, ...b, ...c, ...d);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

/** The grip sits at the origin, the blade stands along +y and cuts toward -z. */
export function buildSword(id: SwordId): SwordModel {
  const b = new ModelBuilder();
  b.bone('root', null, [0, 0, 0]);
  const bind = 'root';
  const N = 26;
  const run = (fn: (t: number) => Omit<Cut, 'y'>, y0: number, y1: number): Cut[] => Array.from({ length: N + 1 }, (_, i) => ({ y: lerp(y0, y1, i / N), ...fn(i / N) }));
  const wrap = (a: string, c: string): Paint => (p) => new Color(Math.sin(p.y * 210 + Math.atan2(p.x, p.z) * 2) * Math.sin(p.y * 210 - Math.atan2(p.x, p.z) * 2) > 0.05 ? a : c);
  const grip = (paint: Paint) => b.loft([{ p: [0, -0.125, 0], r: [0.0115, 0.014] }, { p: [0, -0.06, 0], r: [0.0128, 0.0158] }, { p: [0, 0.02, 0], r: [0.012, 0.0148] }, { p: [0, 0.072, 0], r: [0.0132, 0.0162] }], { slot: 'cloth', paint, bind, seg: 18, sub: 22 });
  const tipped = (t: number, from: number) => 1 - smooth(from, 1, t) ** 1.4;
  let reach: [number, number] = [0.16, 0.92];

  if (id === 'steel') {
    grip(wrap('#1b1922', '#55506a'));
    b.add(new SphereGeometry(0.0165, 14, 10), { slot: 'metal', paint: '#b98f45', bind, at: [0, -0.133, 0], scale: [0.95, 0.75, 1.1] });
    b.loft([{ p: [0, 0.074, 0], r: [0.026, 0.04] }, { p: [0, 0.079, 0], r: [0.029, 0.044] }, { p: [0, 0.085, 0], r: [0.026, 0.04] }], { slot: 'metal', paint: '#c49a4c', bind, seg: 28, sub: 2, cap: [0.1, 0.1], sculpt: (d) => 1 + 0.06 * Math.cos(Math.atan2(d.x, d.z) * 4) });
    b.loft([{ p: [0, 0.085, 0], r: [0.0085, 0.019] }, { p: [0, 0.115, 0.001], r: [0.0062, 0.0185] }], { slot: 'metal', paint: '#d9b566', bind, seg: 12, sub: 1, cap: [0, 0.1] });
    // a gentle curve, and a wavering line where the edge was hardened
    const bow = (t: number) => 0.034 * t * t;
    b.add(steel(run((t) => ({ front: (0.0165 - t * 0.003) * tipped(t, 0.9) - bow(t), back: 0.0145 * (1 - t * 0.25) * tipped(t, 0.985) + bow(t), thick: 0.0038 * tipped(t, 0.93) + 0.0002 }), 0.1, 0.93)), {
      slot: 'metal',
      paint: (p) => {
        const t = (p.y - 0.1) / 0.83;
        const fromEdge = p.z + 0.0165 - bow(t) - 0.0035 - 0.0014 * Math.sin(p.y * 70) - 0.0008 * Math.sin(p.y * 173);
        return new Color(fromEdge < 0.004 ? '#ffffff' : '#8f9bb4');
      },
      bind,
      flat: true,
    });
  } else if (id === 'arcane') {
    grip(wrap('#1d1330', '#5a3a8c'));
    b.add(new OctahedronGeometry(0.02, 0), { slot: 'glow', paint: '#b45cff', bind, at: [0, -0.142, 0], scale: [0.8, 1.2, 0.8] });
    // two horns of dark metal cradling the blade
    for (const s of [1, -1]) b.loft([{ p: [0, 0.07, 0], r: [0.011, 0.014] }, { p: [0, 0.078, s * 0.035], r: 0.0085 }, { p: [0, 0.105, s * 0.062], r: 0.006 }, { p: [0, 0.15, s * 0.066], r: 0.001 }], { slot: 'metal', paint: '#4a3d66', bind, seg: 10, sub: 5, front: [1, 0, 0] });
    b.add(steel(run((t) => ({ front: (0.017 + 0.013 * Math.sin(t * Math.PI) ** 0.8) * tipped(t, 0.72), back: (0.017 + 0.013 * Math.sin(t * Math.PI) ** 0.8) * tipped(t, 0.72), thick: 0.0055 * tipped(t, 0.85) + 0.0003 }), 0.08, 0.95)), { slot: 'ice', paint: (p) => new Color('#3a1870').lerp(new Color('#a066ff'), smooth(0.1, 0.95, p.y)), bind, flat: true });
    // the light inside it, and the signs along its length
    b.add(steel(run((t) => ({ front: 0.0028 * tipped(t, 0.6), back: 0.0028 * tipped(t, 0.6), thick: 0.0062 * tipped(t, 0.8) }), 0.09, 0.86)), { slot: 'glow', paint: '#c98cff', bind, flat: true });
    for (let i = 0; i < 6; i++) for (const s of [1, -1]) b.add(new OctahedronGeometry(0.0062, 0), { slot: 'glow', paint: '#8f4dff', bind, at: [s * 0.0038, 0.2 + i * 0.1, (i % 2 ? 1 : -1) * 0.012], scale: [0.35, 1.9, 0.6], rot: [i * 0.5, 0, 0] });
    reach = [0.14, 0.94];
  } else if (id === 'ghost') {
    grip(wrap('#16323c', '#6fb8c8'));
    b.add(new TorusGeometry(0.017, 0.0032, 8, 24), { slot: 'metal', paint: '#9fc8d4', bind, at: [0, -0.146, 0], rot: [0, Math.PI / 2, 0] });
    b.add(new TorusGeometry(0.036, 0.0035, 8, 36), { slot: 'metal', paint: '#b8dbe4', bind, at: [0, 0.082, 0], rot: [Math.PI / 2, 0, 0], scale: [0.8, 1.15, 1] });
    b.add(steel(run((t) => ({ front: 0.0125 * tipped(t, 0.8), back: 0.0125 * tipped(t, 0.92), thick: 0.0032 * tipped(t, 0.9) + 0.0002 }), 0.08, 1.0)), { slot: 'ice', paint: '#bff4ff', bind, flat: true });
    b.add(steel(run((t) => ({ front: 0.0014, back: 0.0014 * tipped(t, 0.5), thick: 0.0036 * tipped(t, 0.8) }), 0.09, 0.95)), { slot: 'glow', paint: '#8fefff', bind, flat: true });
    // mist that never quite leaves the edge
    for (let i = 0; i < 3; i++) b.sheet(3, 14, (u, v) => [Math.sin(v * 7 + i * 2) * 0.012 * (0.4 + v), 0.12 + v * 0.86, 0.012 + (u * 0.04 + 0.006) * Math.sin(v * Math.PI) * (0.6 + 0.4 * Math.sin(v * 9 + i * 2.2))], { slot: 'veil', paint: (p) => new Color('#4ac8e0').multiplyScalar(0.5 * (1 - smooth(0.012, 0.05, p.z))), bind, thick: 0.001 });
    reach = [0.14, 0.99];
  } else {
    grip(wrap('#160a0c', '#5c1420'));
    b.loft([{ p: [0, -0.12, 0], r: 0.013 }, { p: [0, -0.15, 0.006], r: 0.011 }, { p: [0, -0.185, 0.022], r: 0.001 }], { slot: 'metal', paint: '#2a1a1e', bind, seg: 8, sub: 4 });
    // barbs swept forward for a guard, with something watching from the middle of it
    for (const [s, l] of [[-1, 0.075], [1, 0.055]] as const) b.loft([{ p: [0, 0.074, 0], r: 0.013 }, { p: [0, 0.086, s * l * 0.5], r: 0.009 }, { p: [0, 0.13, s * l], r: 0.001 }], { slot: 'metal', paint: '#33191e', bind, seg: 7, sub: 4, front: [1, 0, 0] });
    for (const s of [1, -1]) {
      b.add(new SphereGeometry(0.0105, 14, 10), { slot: 'glow', paint: '#ff2d45', bind, at: [s * 0.011, 0.084, 0], scale: [0.5, 1, 1] });
      b.add(new SphereGeometry(0.005, 10, 8), { slot: 'skin', paint: '#050103', bind, at: [s * 0.0155, 0.084, 0], scale: [0.4, 1.7, 0.6] });
    }
    const notch = (t: number) => 0.0065 * Math.max(0, Math.sin(t * 41)) * (1 - t * 0.5);
    b.add(steel(Array.from({ length: 61 }, (_, i) => i / 60).map((t) => ({ y: lerp(0.09, 0.98, t), front: (0.024 - 0.006 * t + 0.003 * Math.sin(t * 23)) * tipped(t, 0.8) - 0.02 * t * t, back: (0.016 + notch(t)) * tipped(t, 0.97) + 0.02 * t * t, thick: 0.0052 * tipped(t, 0.9) + 0.0003 }))), { slot: 'metal', paint: (p) => new Color(p.z < -0.008 ? '#8a5a60' : '#2b1a20'), bind, flat: true });
    // veins of red run through the steel
    for (const s of [1, -1]) b.loft(Array.from({ length: 9 }, (_, i) => ({ p: [s * 0.0032, 0.12 + i * 0.088, Math.sin(i * 2.3) * 0.0055 + 0.02 * (i / 9) ** 2] as V3, r: [0.0022 * (1 - i / 10), 0.0019 * (1 - i / 10)] as [number, number] })), { slot: 'glow', paint: '#ff1f3d', bind, seg: 6, sub: 4 });
    reach = [0.14, 0.97];
  }
  return { ...b.finish(), dangles: [], style: { rim: { steel: '#dfe8ff', arcane: '#b45cff', ghost: '#7fe8ff', cursed: '#ff2d55' }[id], rimPower: 0.5, glow: 2.4 }, height: 1, reach };
}
