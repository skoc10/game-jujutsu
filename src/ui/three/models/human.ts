import { BoxGeometry, Color, ConeGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry, type Vector3 } from 'three';
import { both, grade, lerp, ModelBuilder, rnd, smooth, type Bind, type Paint, type Slot, type V3 } from '../model/build';
import type { BipedShape } from '../model/motion';
import type { CharModel, Dangle } from '../model/rig';
import type { SurfaceStyle } from '../model/material';

/**
 * People. One sculpted body with a real skeleton, dressed differently for every hunter:
 * face, hair, coat, boots, hands and gear are all built here.
 */

export interface HumanLook {
  skin: string;
  hair: string;
  /** Lighter tone at the ends of the hair. */
  tips: string;
  eye: string;
  /** Main garment, its darker partner, and the accent running through both. */
  outfit: string;
  dark: string;
  trim: string;
  boots?: string;
  hairStyle: 'spikes' | 'swept' | 'crop' | 'long' | 'messy' | 'tied' | 'slick' | 'none';
  coat: 'short' | 'long' | 'robe' | 'tatters';
  collar: 'high' | 'open' | 'scarf' | 'none';
  sleeves?: 'long' | 'wide' | 'wrapped' | 'gloves';
  build?: { bulk?: number; shoulders?: number; waist?: number };
  /** Cloth over the eyes, with loose ends. */
  band?: string;
  beard?: string;
  /** Finer features: narrower nose and brows, fuller lips, larger eyes. */
  soft?: boolean;
  scar?: boolean;
  pauldron?: boolean;
  capelet?: string;
  beads?: string;
  charms?: boolean;
  weapon?: 'sword';
  wisp?: boolean;
  /** Not a person at all: a blight that wears the shape of one. */
  blight?: { mask: 'hollow' | 'slit' | 'mirror'; crown?: boolean; armour?: boolean; halo?: boolean; slot?: Slot };
  style?: SurfaceStyle;
}

export interface BipedModel extends CharModel {
  shape: BipedShape;
}

/** The head as a stack of ovals: height, half width, half depth, and how far forward it sits. */
const SKULL: [number, number, number, number][] = [
  [1.587, 0.022, 0.022, 0.058],
  [1.603, 0.041, 0.046, 0.041],
  [1.625, 0.0555, 0.068, 0.024],
  [1.654, 0.0645, 0.082, 0.013],
  [1.688, 0.0705, 0.09, 0.006],
  [1.725, 0.0735, 0.094, 0.001],
  [1.76, 0.074, 0.094, -0.003],
  [1.79, 0.066, 0.083, -0.006],
  [1.812, 0.046, 0.058, -0.008],
  [1.823, 0.02, 0.026, -0.009],
];

function skullAt(y: number): { rx: number; rz: number; z: number } {
  let i = 0;
  while (i < SKULL.length - 2 && y > SKULL[i + 1]![0]) i++;
  const a = SKULL[i]!;
  const b = SKULL[i + 1]!;
  const t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0])));
  return { rx: lerp(a[1], b[1], t), rz: lerp(a[2], b[2], t), z: lerp(a[3], b[3], t) };
}

/** A point on the scalp: angle 0 is the face, positive goes to the left ear. */
function scalp(angle: number, y: number, out = 0): V3 {
  const s = skullAt(y);
  return [Math.sin(angle) * (s.rx + out), y, s.z + Math.cos(angle) * (s.rz + out)];
}

/** A point on the upper head by direction: `el` runs from the crown (PI / 2) down past the ears (below 0). */
function dome(az: number, el: number, out = 0): V3 {
  if (el < 0) return scalp(az, 1.735 + el * 0.09, out);
  const c = Math.cos(el);
  return [Math.sin(az) * c * (0.0765 + out), 1.735 + Math.sin(el) * (0.0915 + out), -0.002 + Math.cos(az) * c * (0.099 + out)];
}

const bell = (x: number, at: number, width: number) => Math.exp(-(((x - at) / width) ** 2));
const tone = (hex: string, k: number) => `#${new Color(hex).multiplyScalar(k).getHexString()}`;
const mixHex = (a: string, b: string, t: number) => `#${new Color(a).lerp(new Color(b), t).getHexString()}`;

function skeleton(b: ModelBuilder, shoulders: number): void {
  b.bone('hips', null, [0, 0.98, 0]).bone('spine', 'hips', [0, 1.1, 0]).bone('chest', 'spine', [0, 1.26, 0]).bone('neck', 'chest', [0, 1.5, -0.012]).bone('head', 'neck', [0, 1.59, 0]);
  both((s, T) => {
    const x = s * 0.185 * shoulders;
    b.bone(`clav${T}`, 'chest', [s * 0.03, 1.45, 0]);
    b.bone(`upperArm${T}`, `clav${T}`, [x, 1.44, -0.006]).bone(`foreArm${T}`, `upperArm${T}`, [x, 1.16, -0.01]).bone(`hand${T}`, `foreArm${T}`, [x, 0.915, 0]);
    b.bone(`fingA${T}`, `hand${T}`, [x, 0.835, 0.002]).bone(`fingB${T}`, `fingA${T}`, [x, 0.8, 0.002]).bone(`thumb${T}`, `hand${T}`, [x, 0.89, 0.025]);
    b.bone(`thigh${T}`, 'hips', [s * 0.092, 0.94, 0]).bone(`shin${T}`, `thigh${T}`, [s * 0.092, 0.505, 0.004]).bone(`foot${T}`, `shin${T}`, [s * 0.092, 0.085, -0.012]);
  });
}

function face(b: ModelBuilder, look: HumanLook): void {
  const base = new Color(look.skin);
  const warm = new Color(look.skin).lerp(new Color('#c2453a'), 0.35);
  const shade = new Color(look.skin).multiplyScalar(0.62);
  const lips = new Color(look.skin).lerp(new Color(look.soft ? '#c2384c' : '#a03a3a'), look.soft ? 0.7 : 0.5);
  const skin: Paint = (p) => {
    const c = base.clone();
    const a = Math.atan2(p.x, p.z);
    if (p.z > 0) {
      const ax = Math.abs(p.x);
      c.lerp(warm, 0.5 * bell(ax, 0.045, 0.02) * bell(p.y, 1.667, 0.018));
      c.lerp(shade, 0.55 * bell(ax, 0.031, 0.017) * bell(p.y, 1.706, 0.011));
      c.lerp(lips, 0.95 * bell(ax, 0, 0.018) * bell(p.y, 1.6355, 0.0075));
      c.lerp(shade, 0.35 * bell(ax, 0, 0.016) * bell(p.y, 1.622, 0.005));
      if (look.scar) c.lerp(new Color('#7a3a34'), 0.8 * bell(p.x - (p.y - 1.7) * 0.25, 0.036, 0.0035) * smooth(1.63, 1.65, p.y) * (1 - smooth(1.745, 1.76, p.y)));
      if (look.beard) c.lerp(new Color(look.beard), 0.45 * (1 - smooth(1.625, 1.655, p.y)) * smooth(0, 0.6, Math.abs(a) + 0.35));
    }
    return c;
  };
  b.loft(
    SKULL.map(([y, rx, rz, z]) => ({ p: [0, y, z] as V3, r: [rx, rz] as [number, number] })),
    {
      slot: 'skin',
      paint: skin,
      bind: 'head',
      seg: 40,
      sub: 4,
      cap: [0.3, 0.4],
      sculpt: (d, _t, c) => {
        const a = Math.atan2(d.x, d.z);
        const y = c.y;
        const aa = Math.abs(a);
        let k = 1;
        k -= 0.085 * bell(aa, 0.36, 0.2) * bell(y, 1.704, 0.014); // eye sockets
        k += 0.022 * bell(aa, 0.3, 0.3) * bell(y, 1.73, 0.01); // brow
        k += 0.02 * bell(aa, 0.72, 0.28) * bell(y, 1.676, 0.022); // cheekbones
        k -= 0.012 * bell(aa, 0.85, 0.3) * bell(y, 1.637, 0.02); // hollow below them
        k += 0.03 * bell(aa, 0, 0.2) * bell(y, 1.636, 0.009); // lips
        k += 0.05 * bell(aa, 0, 0.3) * bell(y, 1.598, 0.012); // chin
        k -= 0.03 * bell(aa, 1.35, 0.3) * bell(y, 1.725, 0.03); // temples
        return k;
      },
    },
  );
  // nose
  b.loft(
    [
      { p: [0, 1.712, 0.089], r: [0.0055, 0.006] },
      { p: [0, 1.692, 0.0965], r: [0.006, 0.0075] },
      { p: [0, 1.6745, look.soft ? 0.099 : 0.1025], r: look.soft ? [0.0068, 0.0075] : [0.008, 0.0085] },
      { p: [0, 1.6655, look.soft ? 0.0965 : 0.0995], r: look.soft ? [0.0085, 0.007] : [0.0102, 0.008] },
      { p: [0, 1.6585, 0.092], r: [0.008, 0.006] },
    ],
    { slot: 'skin', paint: `#${base.clone().lerp(warm, 0.18).getHexString()}`, bind: 'head', seg: 10, sub: 3 },
  );
  // the line of the mouth
  b.loft([-0.021, -0.011, 0, 0.011, 0.021].map((x) => ({ p: [x, 1.6352 - Math.abs(x) * 0.07, 0.0935 - x * x * 12] as V3, r: Math.abs(x) > 0.02 ? 0.0004 : 0.0013 })), {
    slot: 'skin',
    paint: tone(look.skin, 0.28),
    bind: 'head',
    seg: 6,
    sub: 2,
    front: [0, 0, 1],
  });
  const big = look.soft ? 1.1 : 1;
  both((s) => {
    const x = s * 0.0305;
    // ear: an outer shell and the hollow inside it
    b.add(new SphereGeometry(1, 12, 10), { slot: 'skin', paint: look.skin, bind: 'head', at: [s * 0.0735, 1.694, -0.008], rot: [0.12, s * 0.35, 0], scale: [0.007, 0.023, 0.0145] });
    b.add(new SphereGeometry(1, 10, 8), { slot: 'skin', paint: tone(look.skin, 0.55), bind: 'head', at: [s * 0.0775, 1.696, -0.004], rot: [0.12, s * 0.35, 0], scale: [0.0045, 0.014, 0.008] });
    if (!look.band) {
      b.add(new SphereGeometry(1, 14, 10), { slot: 'skin', paint: '#e9e6e2', bind: 'head', at: [x, 1.7035, 0.0755], rot: [0, s * 0.3, 0], scale: [0.0172, 0.0112 * big, 0.0088] });
      b.add(new SphereGeometry(1, 14, 10), { slot: 'metal', paint: look.eye, bind: 'head', at: [x * 0.97, 1.7035, 0.0808], rot: [0, s * 0.2, 0], scale: [0.0088 * big, 0.0102 * big, 0.0048] });
      b.add(new SphereGeometry(1, 10, 8), { slot: 'skin', paint: '#08070b', bind: 'head', at: [x * 0.96, 1.7035, 0.0838], scale: [0.0043, 0.0055, 0.0026] });
      b.add(new SphereGeometry(1, 6, 6), { slot: 'glow', paint: '#8a8a8a', bind: 'head', at: [x * 0.96 + 0.003, 1.7072, 0.0859], scale: 0.0014 });
      // lids: a dark lash line above, a soft one below
      const lid = (dy: number, r: number, bend: number, paint: string) =>
        b.loft([-1, -0.5, 0, 0.5, 1].map((k) => ({ p: [x + k * 0.0182, 1.7035 + dy + (1 - k * k) * bend + k * s * 0.0012, 0.0815 - k * k * 0.0035 - Math.max(0, k * s) * 0.0062] as V3, r: [r, r * 1.4] as [number, number] })), { slot: 'skin', paint, bind: 'head', seg: 6, sub: 3, front: [0, 0, 1] });
      lid(0.0038, 0.002, 0.0076, '#141016');
      lid(0.0074, 0.0024, 0.0082, tone(look.skin, 0.86));
      lid(-0.0042, 0.001, -0.0066, tone(look.skin, 0.6));
    }
    if (look.hairStyle !== 'none') {
      b.loft(
        [0, 0.35, 0.7, 1].map((k) => ({ p: [s * lerp(0.0125, 0.0515, k), 1.7265 + Math.sin(k * 2.4) * 0.0072 - k * 0.002, 0.0905 - k * k * 0.0235] as V3, r: [lerp(0.003, 0.0012, k) / big ** 4, lerp(0.0032, 0.0014, k) / big ** 4] as [number, number] })),
        { slot: 'hair', paint: look.beard ?? mixHex(look.hair, '#1a1512', 0.35), bind: 'head', seg: 6, sub: 3, front: [0, 0, 1] },
      );
    }
  });
  if (look.beard) {
    // a short beard following the jaw, and a moustache
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 15; i++) {
        const az = lerp(-1.45, 1.45, (i + (row % 2) * 0.5) / 14.5);
        const y = 1.645 - row * 0.019 + Math.abs(az) * 0.026;
        if (Math.abs(az) < 0.28 && row === 0) continue;
        const [from, to] = [scalp(az, y, 0.001), scalp(az * 0.96, y - 0.03, 0.007)];
        b.loft([{ p: from, r: [0.0085, 0.003] }, { p: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2 + 0.002], r: [0.009, 0.0042] }, { p: to, r: [0.0015, 0.001] }], { slot: 'hair', paint: grade(1.57, tone(look.beard, 1.15), 1.66, tone(look.beard, 0.6)), bind: 'head', seg: 6, sub: 2, front: [Math.sin(az), 0, Math.cos(az)] });
      }
    }
    b.loft([-0.026, -0.013, 0, 0.013, 0.026].map((x) => ({ p: [x, 1.6485 - Math.abs(x) * 0.28, 0.0955 - x * x * 14] as V3, r: [0.0038, 0.003] as [number, number] })), { slot: 'hair', paint: look.beard, bind: 'head', seg: 7, sub: 2, front: [0, 0, 1] });
  }
  if (look.band) {
    const cloth = grade(1.68, tone(look.band, 0.8), 1.73, tone(look.band, 1.7));
    b.sheet(36, 4, (u, v) => scalp(lerp(-Math.PI, Math.PI, u), lerp(1.727, 1.682, v) - 0.004 * Math.sin(u * 30) * (v - 0.5) + 0.008 * Math.cos(lerp(-Math.PI, Math.PI, u)) - 0.004, 0.0045), { slot: 'cloth', paint: cloth, bind: 'head', thick: 0.004 });
    b.add(new SphereGeometry(1, 10, 8), { slot: 'cloth', paint: tone(look.band, 1.4), bind: 'head', at: [0, 1.698, -0.105], scale: [0.016, 0.012, 0.01] });
  }
}

/** One lock of hair: a flattened, tapering curve that leaves the scalp in one direction and then falls. */
function lock(b: ModelBuilder, look: HumanLook, from: V3, dir: V3, len: number, width: number, fall: number, bind: Bind = 'head', curl = 0): void {
  const l = Math.hypot(...dir) || 1;
  const d = dir.map((v) => v / l) as V3;
  const at = (t: number): V3 => [from[0] + d[0] * len * t + curl * t * t * len, from[1] + d[1] * len * t - fall * t * t * len, from[2] + d[2] * len * t];
  const root = new Color(look.hair).multiplyScalar(0.7);
  const mid = new Color(look.hair);
  const tip = new Color(look.tips);
  const paint: Paint = (p) => {
    const t = Math.min(1, Math.hypot(p.x - from[0], p.y - from[1], p.z - from[2]) / len);
    return t < 0.4 ? root.clone().lerp(mid, t / 0.4) : mid.clone().lerp(tip, (t - 0.4) / 0.6);
  };
  b.loft(
    [0, 0.3, 0.65, 1].map((t, i) => ({ p: at(t), r: [width * [0.75, 1, 0.7, 0.04][i]!, width * [0.4, 0.45, 0.3, 0.03][i]!] as [number, number] })),
    { slot: 'hair', paint, bind, seg: 7, sub: 3, cap: [0.3, 0.2], front: [from[0] * 8, (from[1] - 1.7) * 8, from[2] * 8 + 0.01] },
  );
}

/** A lock that lies along the head: from one spot on the scalp to another, lifting off a little toward its end. */
function comb(b: ModelBuilder, look: HumanLook, from: [number, number], to: [number, number], width: number, lift: number, shade = 1): void {
  const root = new Color(look.hair).multiplyScalar(0.72 * shade);
  const tip = new Color(look.hair).lerp(new Color(look.tips), 0.55).multiplyScalar(shade);
  const pts = [0, 0.3, 0.65, 1].map((t) => dome(lerp(from[0], to[0], t), lerp(from[1], to[1], t), 0.006 + lift * t * t));
  b.loft(pts.map((p, i) => ({ p, r: [width * [0.8, 1, 0.8, 0.05][i]!, width * [0.4, 0.5, 0.4, 0.04][i]!] as [number, number] })), {
    slot: 'hair',
    paint: (p) => root.clone().lerp(tip, smooth(0, 1, Math.hypot(p.x - pts[0]![0], p.y - pts[0]![1], p.z - pts[0]![2]) / (Math.hypot(pts[3]![0] - pts[0]![0], pts[3]![1] - pts[0]![1], pts[3]![2] - pts[0]![2]) || 1))),
    bind: 'head',
    seg: 7,
    sub: 3,
    cap: [0.3, 0.2],
    front: [pts[1]![0], pts[1]![1] - 1.72, pts[1]![2] + 0.001],
  });
}

function hair(b: ModelBuilder, look: HumanLook, dangles: Dangle[]): void {
  const style = look.hairStyle;
  if (style === 'none') return;
  const nape = style === 'crop' || style === 'slick' ? -0.85 : -1.15;
  /** How low the hair comes at each angle round the head: high over the brow, over the ears, down to the nape. */
  const line = (az: number) => {
    const x = Math.abs(az) / Math.PI;
    return x < 0.3 ? lerp(style === 'slick' ? 0.52 : 0.42, 0.26, x / 0.3) : x < 0.46 ? lerp(0.26, -0.3, (x - 0.3) / 0.16) : lerp(-0.3, nape, smooth(0.46, 0.7, x));
  };
  // the cap the locks grow out of
  b.sheet(36, 12, (u, v) => {
    const az = lerp(-Math.PI, Math.PI, u);
    return dome(az, lerp(Math.PI / 2, line(az), v), 0.0065 * (1 - 0.7 * v ** 6) + 0.0012 * Math.sin(az * 19) * v);
  }, { slot: 'hair', paint: grade(1.64, tone(look.hair, 0.55), 1.82, tone(look.hair, 0.85)), bind: 'head', thick: 0.005 });
  const spot = (i: number, n: number): [number, number] => {
    // evenly over the crown and down the sides, like seeds on a sunflower
    const az = ((i * 2.39996) % (Math.PI * 2)) - Math.PI;
    return [az, lerp(Math.PI / 2 - 0.12, line(az) + 0.12, (i / n) ** 0.72)];
  };

  if (style === 'spikes' || style === 'messy') {
    const wild = style === 'spikes';
    const n = wild ? 92 : 66;
    for (let i = 0; i < n; i++) {
      const [az, el] = spot(i, n);
      const c = Math.cos(el);
      const back = 1 - Math.max(0, Math.cos(az));
      const dir: V3 = wild
        ? [Math.sin(az) * c + (rnd(i, 1) - 0.5) * 0.5, 0.35 + Math.sin(el) * 0.75, Math.cos(az) * c * 0.6 - 0.45 + (rnd(i, 2) - 0.5) * 0.35]
        : [Math.sin(az) * c * 0.75 + (rnd(i, 1) - 0.5) * 0.6, Math.sin(el) * 0.4 - 0.28, Math.cos(az) * c * 0.75 - 0.1 + (rnd(i, 2) - 0.5) * 0.4];
      lock(b, look, dome(az, el, 0.002), dir, (wild ? 0.07 : 0.082) + rnd(i, 3) * (wild ? 0.05 : 0.028) + back * 0.008, wild ? 0.0155 : 0.0195, wild ? 0.3 : 0.85, 'head', (rnd(i, 4) - 0.5) * 0.35);
    }
    // the fringe, broken into points
    for (let i = 0; i < 9; i++) {
      const az = lerp(-0.95, 0.95, i / 8);
      lock(b, look, dome(az, 0.62, 0.005), [Math.sin(az) * 0.6 + (rnd(i, 7) - 0.5) * 0.6, 0.1, 0.8], (0.056 + rnd(i, 8) * 0.024) * (wild ? 0.95 : 1.3), 0.0165, 0.95, 'head', (rnd(i, 9) - 0.5) * 0.5);
    }
    both((s) => lock(b, look, dome(s * 1.35, 0.1, 0.004), [s * 0.15, -1, 0.1], 0.062, 0.0125, 0.1));
    for (let i = 0; i < 9; i++) lock(b, look, dome(Math.PI + lerp(-1.1, 1.1, i / 8), -0.75, 0.004), [Math.sin(i * 3) * 0.25, -0.85, -0.45], wild ? 0.055 : 0.07, 0.017, 0.2);
  } else if (style === 'crop') {
    // short, brushed forward and up off the brow
    for (let i = 0; i < 110; i++) {
      const [az, el] = spot(i, 110);
      const side = Math.abs(Math.sin(az));
      comb(b, look, [az, el], [az * lerp(0.8, 1.02, side), el - lerp(0.34, 0.24, side)], 0.0115, 0.006 + rnd(i, 3) * 0.006, 0.85 + rnd(i, 5) * 0.3);
    }
    for (let i = 0; i < 9; i++) lock(b, look, dome(lerp(-0.7, 0.7, i / 8), 0.6, 0.003), [(rnd(i, 1) - 0.4) * 0.8, 0.75, 0.5], 0.036, 0.0115, 0.2);
  } else if (style === 'slick' || style === 'tied') {
    // drawn straight back from the brow
    for (let i = 0; i < 26; i++) {
      const az = lerp(-1.75, 1.75, i / 25);
      const el = line(az) + 0.02;
      const s = Math.sign(az) || 1;
      comb(b, look, [az, el], [s * lerp(1.2, 2.2, Math.abs(az) / 1.75), lerp(1.35, 0.45, Math.abs(az) / 1.75)], 0.0125, 0.004, 0.85 + rnd(i, 5) * 0.3);
    }
    for (let i = 0; i < 40; i++) {
      const [az, el] = spot(i, 40);
      const s = Math.sign(az) || 1;
      if (Math.abs(az) < 1) continue;
      comb(b, look, [az, el], [s * Math.min(Math.PI, Math.abs(az) + 0.55), style === 'tied' ? lerp(el, 0.3, 0.6) : el - 0.5], 0.0135, 0.005, 0.85 + rnd(i, 5) * 0.3);
    }
    both((s) => lock(b, look, dome(s * 1.38, 0.02, 0.002), [s * 0.05, -1, 0.05], 0.04, 0.0095, 0.05));
    if (style === 'tied') {
      // a long tail, and a few strands that have come loose
      b.add(new TorusGeometry(0.0165, 0.0065, 8, 16), { slot: 'metal', paint: look.trim, bind: 'head', at: [0, 1.768, -0.113], rot: [0.5, 0, 0] });
      const names = tail(b, 'pony', 'head', [0, 1.768, -0.118], 4, 0.12, [0, -0.955, -0.29]);
      strand(b, look, names, [0.022, 0.03, 0.028, 0.02, 0.004]);
      dangles.push({ bones: names, stiff: 60, drag: 1.1 });
      both((s) => {
        lock(b, look, dome(s * 0.95, 0.5, 0.004), [s * 0.42, -0.75, 0.3], 0.13, 0.0075, 0.25, 'head', s * -0.12);
        lock(b, look, dome(s * 0.45, 0.62, 0.004), [s * 0.55, -0.2, 0.5], 0.105, 0.007, 0.6, 'head', s * 0.05);
      });
    }
  } else {
    // parted to one side and falling over the ears
    const part = -0.35;
    for (let i = 0; i < 90; i++) {
      const [az, el] = spot(i, 90);
      const s = az > part ? 1 : -1;
      comb(b, look, [az, el], [az + s * lerp(0.35, 0.05, Math.abs(az) / Math.PI), el - 0.52], 0.0165, 0.012 + rnd(i, 3) * 0.008, 0.82 + rnd(i, 5) * 0.36);
    }
    for (let i = 0; i < 10; i++) {
      const az = lerp(-1.15, 1.15, i / 9);
      const s = az > part ? 1 : -1;
      lock(b, look, dome(lerp(part, az, 0.45), 0.85, 0.006), [s * 0.3 + Math.sin(az) * 0.55, -0.05, 0.62 - Math.abs(az) * 0.2], 0.088 + Math.abs(az) * 0.016, 0.0175, 0.8, 'head', s * -0.05);
    }
    for (let i = 0; i < 9; i++) lock(b, look, dome(Math.PI + lerp(-1.2, 1.2, i / 8), -0.7, 0.004), [Math.sin(i * 3) * 0.2, -0.9, -0.3], 0.06, 0.0165, 0.2);
    both((s) => lock(b, look, dome(s * 1.4, 0.2, 0.006), [s * 0.2, -1, 0.12], style === 'long' ? 0.05 : 0.075, 0.0135, 0.1));
    if (style === 'long') {
      const names = tail(b, 'mane', 'head', [0, 1.7, -0.092], 5, 0.115, [0, -0.995, -0.1]);
      const bind = b.chain(['head', ...names], 0.05);
      // the mane is many overlapping falls, not one slab
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 13; i++) {
          const k = lerp(-1, 1, (i + row * 0.5) / 12.5);
          const long = 0.6 - Math.abs(k) * 0.13 - rnd(i, row) * 0.07;
          const x = k * 0.072;
          const z = -0.082 + k * k * 0.055 - row * 0.012;
          b.loft(
            [0, 0.3, 0.65, 1].map((t, j) => ({ p: [x * lerp(1, 1.65, Math.sin(Math.min(1, t * 1.3) * 1.57)) * (1 - 0.25 * t ** 3) + 0.008 * Math.sin(t * 7 + i), 1.745 - t * long, z - t * 0.055 - Math.sin(t * 3) * 0.012] as V3, r: [0.0165 * [0.8, 1.15, 1, 0.08][j]!, 0.0085 * [0.8, 1.1, 0.9, 0.1][j]!] as [number, number] })),
            { slot: 'hair', paint: (p) => new Color(look.hair).lerp(new Color(look.tips), smooth(1.6, 1.12, p.y)).multiplyScalar(0.72 + rnd(i, row + 3) * 0.4), bind, seg: 7, sub: 4, front: [k * 0.5, 0, -1] },
          );
        }
      }
      dangles.push({ bones: names, stiff: 46, drag: 0.9 });
      // two locks in front of the shoulders, held by a ring
      both((s, T) => {
        const side = tail(b, `side${T}`, 'head', [s * 0.074, 1.705, 0.035], 4, 0.095, [s * 0.13, -0.985, 0.08]);
        strand(b, look, side, [0.0125, 0.0165, 0.0155, 0.0115, 0.002]);
        dangles.push({ bones: side, stiff: 60, drag: 0.8 });
        b.add(new TorusGeometry(0.0155, 0.0042, 6, 14), { slot: 'metal', paint: look.trim, bind: side[2]!, at: b.at(side[2]!), rot: [Math.PI / 2, 0, 0] });
      });
    }
  }
}

/** Adds a chain of bones hanging from `parent`, for something that swings. */
export function tail(b: ModelBuilder, name: string, parent: string, from: V3, links: number, step: number, dir: V3): string[] {
  const names: string[] = [];
  for (let i = 0; i < links; i++) {
    const n = `${name}${i}`;
    b.bone(n, i === 0 ? parent : names[i - 1]!, [from[0] + dir[0] * step * i, from[1] + dir[1] * step * i, from[2] + dir[2] * step * i]);
    names.push(n);
  }
  return names;
}

function strand(b: ModelBuilder, look: HumanLook, names: string[], radii: number[]): void {
  const pts = names.map((n) => b.at(n));
  const [p, q] = [pts[pts.length - 2]!, pts[pts.length - 1]!];
  pts.push([q[0] * 2 - p[0], q[1] * 2 - p[1], q[2] * 2 - p[2]]);
  b.loft(pts.map((at, i) => ({ p: at, r: [radii[i]!, radii[i]! * 0.7] as [number, number] })), { slot: 'hair', paint: grade(pts[pts.length - 1]![1], look.tips, pts[0]![1], look.hair), bind: b.chain(names, 0.035), seg: 10, sub: 4, sculpt: (d) => 1 + 0.12 * Math.sin(Math.atan2(d.x, d.z) * 5) });
}

function hands(b: ModelBuilder, look: HumanLook, shoulders: number): void {
  const glove = look.sleeves === 'gloves';
  const claws = !!look.blight;
  const slot: Slot = glove ? 'cloth' : claws ? (look.blight!.slot ?? 'stone') : 'skin';
  const color = glove ? tone(look.dark, 0.8) : look.skin;
  both((s, T) => {
    const x = s * 0.185 * shoulders;
    b.loft(
      [
        { p: [x, 0.925, 0], r: [0.021, 0.027] },
        { p: [x, 0.895, 0.003], r: [0.0185, 0.034] },
        { p: [x, 0.862, 0.004], r: [0.0165, 0.0405] },
        { p: [x, 0.838, 0.002], r: [0.014, 0.039] },
      ],
      { slot, paint: color, bind: b.chain([`foreArm${T}`, `hand${T}`], 0.02), seg: 12, sub: 3, cap: [0, 0.5] },
    );
    const fold = b.chain([`hand${T}`, `fingA${T}`, `fingB${T}`], 0.012);
    [-0.03, -0.0105, 0.0095, 0.0285].forEach((z, i) => {
      const len = [0.066, 0.08, 0.084, 0.074][i]! * (claws ? 1.35 : 1);
      b.loft(
        [
          { p: [x, 0.846, z], r: 0.0092 },
          { p: [x - s * 0.002, 0.846 - len * 0.45, z * 1.04], r: 0.0088 },
          { p: [x - s * 0.006, 0.846 - len, z * 1.02], r: claws ? 0.006 : 0.0072 },
        ],
        { slot, paint: color, bind: fold, seg: 7, sub: 3 },
      );
      if (claws) b.add(new ConeGeometry(0.0062, 0.05, 6), { slot: 'metal', paint: '#15131a', bind: `fingB${T}`, at: [x - s * 0.01, 0.828 - len, z * 1.02], rot: [Math.PI, 0, s * -0.15] });
    });
    b.loft(
      [
        { p: [x - s * 0.004, 0.898, 0.026], r: 0.013 },
        { p: [x - s * 0.01, 0.868, 0.05], r: 0.011 },
        { p: [x - s * 0.013, 0.838, 0.06], r: 0.0085 },
      ],
      { slot, paint: color, bind: b.chain([`hand${T}`, `thumb${T}`], 0.01), seg: 8, sub: 3 },
    );
  });
}

/** Cloth hanging from the waist, driven by four corner chains so the legs can push through it. */
function skirt(b: ModelBuilder, dangles: Dangle[], opts: { hem: number; flare: number; slit: number; paint: Paint; tatter?: number; slot?: Slot; edge?: string; waist: number }): void {
  const mid = lerp(0.97, opts.hem, 0.5);
  for (const f of ['F', 'B'] as const) {
    both((s, T) => {
      const z = f === 'F' ? 0.09 : -0.09;
      const names = [`coat${f}${T}0`, `coat${f}${T}1`];
      b.bone(names[0]!, 'hips', [s * 0.09, 0.97, z]).bone(names[1]!, names[0]!, [s * 0.1, mid, z * 1.2]);
      dangles.push({ bones: names, stiff: f === 'F' ? 95 : 62, drag: f === 'F' ? 0.55 : 1.05, over: { thigh: `thigh${T}`, side: f === 'F' ? 1 : -1 } });
    });
  }
  const bind: Bind = (p) => {
    const lr = smooth(-0.07, 0.07, p.x);
    const fb = smooth(-0.05, 0.05, p.z);
    const hold = smooth(0.95, 1.0, p.y);
    const low = 1 - smooth(mid - 0.1, mid + 0.1, p.y);
    const out: [string, number][] = [['hips', hold]];
    for (const [f, wf] of [['F', fb], ['B', 1 - fb]] as const) for (const [T, wt] of [['L', lr], ['R', 1 - lr]] as const) for (const [k, wk] of [['0', 1 - low], ['1', low]] as const) out.push([`coat${f}${T}${k}`, wf * wt * wk * (1 - hold)]);
    return out.filter((e) => e[1] > 0.004);
  };
  const point = (u: number, v: number, out = 0): V3 => {
    const a = lerp(opts.slit, Math.PI * 2 - opts.slit, u);
    const fold = 1 + 0.05 * v * Math.sin(a * 9) + 0.03 * v * Math.sin(a * 17 + 1);
    const y = lerp(1.005, opts.hem, v);
    const r = Math.max(lerp(1, opts.flare, v) * fold, 1 + 0.2 * smooth(1.0, 0.92, y) * fold);
    const ragged = opts.tatter ? opts.tatter * v ** 4 * (rnd(Math.round(u * 40), 5) - 0.2) : 0;
    return [Math.sin(a) * (0.166 * opts.waist * r + out), y + ragged, Math.cos(a) * (0.12 * opts.waist * r + 0.012 + out) - 0.004];
  };
  b.sheet(40, 10, (u, v) => point(u, v), { slot: opts.slot ?? 'cloth', paint: opts.paint, bind, thick: 0.008 });
  if (opts.edge) {
    // piping along the hem and both front edges
    const line = (at: (t: number) => V3, n: number) => b.loft(Array.from({ length: n }, (_, i) => ({ p: at(i / (n - 1)), r: 0.0042 })), { slot: 'cloth', paint: opts.edge!, bind, seg: 5, sub: 2 });
    line((t) => point(t, 1), 30);
    line((t) => point(0, t), 8);
    line((t) => point(1, t), 8);
  }
}

export function buildHuman(look: HumanLook): BipedModel {
  const b = new ModelBuilder();
  const dangles: Dangle[] = [];
  const bulk = look.build?.bulk ?? 1;
  const shoulders = look.build?.shoulders ?? 1;
  const waist = look.build?.waist ?? 1;
  const blight = look.blight;
  const hard = blight?.slot;
  skeleton(b, shoulders);

  // ---------- Body ----------
  const cloth: Slot = hard ?? 'cloth';
  const main = grade(0.86, tone(look.outfit, 0.72), 1.42, look.outfit);
  const trousers = grade(0.1, tone(look.dark, 0.75), 0.95, look.dark);
  const spineBind = b.chain(['hips', 'spine', 'chest', 'neck'], 0.055);
  const T: [number, number, number, number][] = [
    [0.875, 0.1, 0.085, 0],
    [0.92, 0.152, 0.108, -0.004],
    [0.98, 0.155 * waist, 0.11, -0.004],
    [1.06, 0.137 * waist, 0.098, 0],
    [1.14, 0.136 * waist, 0.098, 0.002],
    [1.23, 0.15, 0.11, 0.004],
    [1.32, 0.162 * shoulders, 0.114, 0.003],
    [1.385, 0.181 * shoulders, 0.104, -0.004],
    [1.428, 0.183 * shoulders, 0.08, -0.012],
    [1.46, 0.13 * shoulders, 0.066, -0.014],
    [1.492, 0.062, 0.056, -0.012],
  ];
  /** Muscle and cloth over the plain oval. */
  const relief = (angle: number, y: number) => {
    const a = Math.abs(angle);
    let k = 1 + 0.05 * bell(a, 0.55, 0.35) * bell(y, 1.335, 0.045); // chest
    k -= 0.035 * bell(a, 0, 0.16) * bell(y, 1.32, 0.09); // the furrow between
    k -= 0.05 * bell(a, Math.PI, 0.22) * bell(y, 1.26, 0.16); // the line of the back
    return k;
  };
  /** A point on the front of the jacket, so seams and lapels lie on it. */
  const onTorso = (a: number, y: number, out: number): V3 => {
    let i = 0;
    while (i < T.length - 2 && y > T[i + 1]![0]) i++;
    const [p, q] = [T[i]!, T[i + 1]!];
    const t = smooth(0, 1, (y - p[0]) / (q[0] - p[0])) * 0.4 + ((y - p[0]) / (q[0] - p[0])) * 0.6;
    const k = relief(a, y);
    return [Math.sin(a) * (lerp(p[1], q[1], t) * bulk * k + out), y, lerp(p[3], q[3], t) + Math.cos(a) * (lerp(p[2], q[2], t) * bulk * k + out)];
  };
  b.loft(
    T.map(([y, rx, rz, z]) => ({ p: [0, y, z] as V3, r: [rx * bulk, rz * bulk] as [number, number] })),
    {
      slot: cloth,
      paint: main,
      bind: spineBind,
      seg: 28,
      sub: 3,
      flat: hard === 'metal',
      // creases where the cloth gathers at the waist
      sculpt: (d, _t, c) => relief(Math.atan2(d.x, d.z), c.y) + 0.018 * Math.sin(c.y * 150 + Math.sin(Math.abs(Math.atan2(d.x, d.z)) * 3) * 2.2) * bell(c.y, 1.08, 0.06),
    },
  );
  b.loft(
    [
      { p: [0, 1.46, -0.014], r: [0.052, 0.05] },
      { p: [0, 1.51, -0.012], r: [0.044, 0.045] },
      { p: [0, 1.56, -0.002], r: [0.042, 0.046] },
      { p: [0, 1.61, 0.006], r: [0.042, 0.05] },
    ],
    { slot: blight ? cloth : 'skin', paint: blight ? look.dark : grade(1.48, tone(look.skin, 0.75), 1.6, tone(look.skin, 0.92)), bind: b.chain(['chest', 'neck', 'head'], 0.03), seg: 14, sub: 3 },
  );

  both((s, tag) => {
    const x = s * 0.185 * shoulders;
    const sleeve = look.sleeves ?? 'long';
    const arm = b.chain([`upperArm${tag}`, `foreArm${tag}`, `hand${tag}`], 0.045);
    const crease = (y: number) => 1 + 0.045 * Math.sin(y * 210) * (bell(y, 1.16, 0.045) + 0.5 * bell(y, 0.96, 0.03));
    const wrap = new Color('#d8cfbd');
    const wrapDark = new Color('#8f8471');
    const sleevePaint: Paint = (p) => {
      if (sleeve === 'wrapped' && p.y < 1.1) return wrap.clone().lerp(wrapDark, Math.max(0, Math.sin(p.y * 330 + p.z * 60)) ** 3);
      return new Color(look.outfit).multiplyScalar(lerp(0.7, 1, smooth(0.95, 1.4, p.y)));
    };
    b.loft(
      [
        { p: [x * 0.72, 1.412, -0.012], r: 0.03 },
        { p: [x * 0.9, 1.41, -0.01], r: 0.0415 * bulk },
        { p: [x * 0.995, 1.375, -0.007], r: [0.0475 * bulk, 0.055 * bulk] },
        { p: [x, 1.31, -0.006], r: [0.047 * bulk, 0.051 * bulk] },
        { p: [x, 1.21, -0.008], r: 0.043 * bulk },
        { p: [x, 1.16, -0.01], r: 0.0435 * bulk },
        { p: [x, 1.1, -0.008], r: [0.042 * bulk, 0.045 * bulk] },
        { p: [x, 1.0, -0.004], r: 0.035 * bulk },
        { p: [x, 0.928, 0], r: 0.0275 },
      ],
      { slot: cloth, paint: sleevePaint, bind: arm, seg: 16, sub: 4, cap: [0.5, 0], sculpt: (_d, _t, c) => crease(c.y), flat: hard === 'metal' },
    );
    if (sleeve === 'wide') {
      // a bell sleeve, open at the wrist
      b.sheet(22, 6, (u, v) => {
        const a = u * Math.PI * 2;
        const r = lerp(0.046, 0.098, v ** 1.3) * (1 + 0.05 * Math.sin(a * 5) * v);
        return [x + Math.sin(a) * r * 0.75, lerp(1.17, 0.93, v) - Math.max(0, -Math.cos(a)) * 0.09 * v, Math.cos(a) * r - 0.03 * v];
      }, { slot: 'cloth', paint: grade(0.86, look.trim, 0.93, look.outfit), bind: `foreArm${tag}`, thick: 0.006 });
    } else if (sleeve !== 'wrapped') {
      // cuff, with a band of the accent colour
      b.loft([{ p: [x, 0.985, -0.003], r: 0.038 * bulk }, { p: [x, 0.955, -0.002], r: 0.039 * bulk }, { p: [x, 0.93, 0], r: 0.0375 * bulk }], { slot: cloth, paint: look.dark, bind: `foreArm${tag}`, seg: 16, sub: 2, cap: [0.1, 0.1] });
      b.loft([{ p: [x, 0.992, -0.003], r: 0.0392 * bulk }, { p: [x, 0.984, -0.003], r: 0.0394 * bulk }], { slot: hard ? 'glow' : 'cloth', paint: look.trim, bind: `foreArm${tag}`, seg: 16, sub: 1, cap: [0.1, 0.1] });
    }
    // legs and boots
    const loose = look.coat === 'robe' ? 0.94 : 1;
    b.loft(
      [
        { p: [s * 0.078, 0.965, -0.004], r: [0.078, 0.088] },
        { p: [s * 0.088, 0.9, -0.002], r: [0.083 * loose, 0.093 * loose] },
        { p: [s * 0.092, 0.78, 0], r: [0.073 * loose, 0.082 * loose] },
        { p: [s * 0.092, 0.62, 0.002], r: 0.062 * loose },
        { p: [s * 0.092, 0.505, 0.004], r: 0.056 * loose },
        { p: [s * 0.092, 0.42, -0.003], r: [0.053 * loose, 0.06 * loose] },
        { p: [s * 0.092, 0.3, -0.007], r: 0.05 * loose },
        { p: [s * 0.092, 0.2, -0.01], r: 0.043 },
      ].map((r) => ({ p: r.p as V3, r: (typeof r.r === 'number' ? r.r * bulk ** 0.5 : [r.r[0]! * bulk ** 0.5, r.r[1]! * bulk ** 0.5]) as number | [number, number] })),
      { slot: cloth, paint: trousers, bind: b.chain([`thigh${tag}`, `shin${tag}`, `foot${tag}`], 0.06), seg: 18, sub: 4, sculpt: (_d, _t, c) => 1 + 0.03 * Math.sin(c.y * 170) * (bell(c.y, 0.5, 0.06) + bell(c.y, 0.27, 0.05)), flat: hard === 'metal' },
    );
    const boot = look.boots ?? '#1b1a20';
    const bootSlot: Slot = hard ?? 'skin';
    b.loft(
      [
        { p: [s * 0.092, 0.315, -0.007], r: [0.0545, 0.0575] },
        { p: [s * 0.092, 0.24, -0.01], r: [0.0485, 0.0525] },
        { p: [s * 0.092, 0.14, -0.013], r: [0.041, 0.046] },
        { p: [s * 0.092, 0.075, -0.008], r: [0.041, 0.052] },
      ],
      { slot: bootSlot, paint: grade(0.05, tone(boot, 0.7), 0.3, tone(boot, 1.5)), bind: b.chain([`shin${tag}`, `foot${tag}`], 0.03), seg: 16, sub: 3, cap: [0.1, 0.3], sculpt: (_d, _t, c) => 1 + 0.02 * Math.sin(c.y * 230) * bell(c.y, 0.15, 0.05) },
    );
    b.loft(
      [
        { p: [s * 0.092, 0.046, -0.062], r: [0.03, 0.034] },
        { p: [s * 0.092, 0.05, -0.03], r: [0.037, 0.043] },
        { p: [s * 0.093, 0.048, 0.03], r: [0.038, 0.043] },
        { p: [s * 0.096, 0.036, 0.09], r: [0.045, 0.031] },
        { p: [s * 0.095, 0.028, 0.15], r: [0.036, 0.021] },
      ],
      { slot: bootSlot, paint: tone(boot, 1.1), bind: `foot${tag}`, seg: 14, sub: 4, cap: [0.7, 0.8], front: [0, 1, 0] },
    );
    b.loft(
      [
        { p: [s * 0.092, 0.009, -0.09], r: [0.026, 0.01] },
        { p: [s * 0.092, 0.009, -0.05], r: [0.038, 0.01] },
        { p: [s * 0.093, 0.009, 0.03], r: [0.038, 0.01] },
        { p: [s * 0.097, 0.009, 0.1], r: [0.048, 0.01] },
        { p: [s * 0.095, 0.011, 0.17], r: [0.03, 0.01] },
      ],
      { slot: bootSlot, paint: '#0b0a0d', bind: `foot${tag}`, seg: 10, sub: 3, front: [0, 1, 0] },
    );
    if (!blight) {
      // straps and buckles
      for (const y of [0.285, 0.13]) {
        b.loft([{ p: [s * 0.092, y + 0.009, -0.01], r: y > 0.2 ? 0.0555 : 0.0475 }, { p: [s * 0.092, y - 0.009, -0.01], r: y > 0.2 ? 0.054 : 0.0475 }], { slot: 'skin', paint: tone(boot, 0.55), bind: y > 0.2 ? `shin${tag}` : b.chain([`shin${tag}`, `foot${tag}`], 0.03), seg: 16, sub: 1, cap: [0.05, 0.05] });
        b.add(new BoxGeometry(0.018, 0.02, 0.006), { slot: 'metal', paint: '#b9a57a', bind: `shin${tag}`, at: [s * 0.092 + s * 0.028, y, y > 0.2 ? 0.041 : 0.035], rot: [0, s * 0.6, 0] });
      }
    }
  });
  hands(b, look, shoulders);

  // ---------- Clothes ----------
  // the front closure: an edge that runs from collar to belt, off to one side
  if (!blight) {
    const strip = (from: [number, number], to: [number, number], width: number, paint: string, out: number) =>
      b.sheet(2, 14, (u, v) => {
        const p = onTorso(lerp(from[0], to[0], v) + (u - 0.5) * width * 9, lerp(from[1], to[1], v) , out);
        return p;
      }, { slot: 'cloth', paint, bind: spineBind, thick: 0.006 });
    if (look.coat === 'robe') {
      // one side laid over the other
      strip([-1.05, 1.452], [0.15, 1.14], 0.03, tone(look.trim, 0.75), 0.0055);
      strip([1.05, 1.452], [-0.42, 1.035], 0.032, look.trim, 0.0095);
    } else {
      strip([0.12, 1.45], [0.12, 1.035], 0.011, look.trim, 0.007);
      for (let i = 0; i < 5; i++) b.add(new SphereGeometry(0.0075, 10, 8), { slot: 'metal', paint: '#d8c48a', bind: spineBind, at: onTorso(0.33, 1.4 - i * 0.075, 0.003), scale: [1, 1, 0.6] });
    }
  }
  // belt and buckle, or a sash
  b.loft([{ p: [0, 1.03, -0.002], r: [0.152 * bulk * waist, 0.108 * bulk] }, { p: [0, 0.985, -0.004], r: [0.162 * bulk * waist, 0.116 * bulk] }], { slot: blight ? cloth : look.coat === 'robe' ? 'cloth' : 'skin', paint: look.coat === 'robe' ? look.trim : tone(look.dark, 0.6), bind: b.chain(['hips', 'spine'], 0.04), seg: 28, sub: 2, cap: [0.05, 0.05] });
  if (!blight && look.coat !== 'robe') b.add(new BoxGeometry(0.045, 0.036, 0.012), { slot: 'metal', paint: look.trim, bind: 'hips', at: [0, 1.008, 0.112 * bulk] });

  const hem = { short: 0.83, long: 0.4, robe: 0.24, tatters: 0.3 }[look.coat];
  skirt(b, dangles, {
    hem,
    waist: bulk * waist,
    flare: { short: 1.2, long: 1.75, robe: 1.7, tatters: 1.9 }[look.coat],
    slit: look.coat === 'robe' ? 0.03 : look.coat === 'tatters' ? 0.35 : 0.2,
    paint: grade(hem, tone(look.outfit, blight ? 0.35 : 0.5), 1, tone(look.outfit, 0.85)),
    tatter: look.coat === 'tatters' ? 0.3 : 0,
    slot: cloth === 'metal' ? 'metal' : 'cloth',
    edge: blight ? undefined : look.trim,
  });

  if (look.collar === 'high') {
    b.sheet(26, 4, (u, v) => {
      const a = lerp(0.16, Math.PI * 2 - 0.16, u);
      const r = lerp(0.064, 0.069, v);
      return [Math.sin(a) * r, lerp(1.557, 1.462, v) - (1 + Math.cos(a)) * 0.01, Math.cos(a) * (r + 0.002) - 0.006 + (1 - v) * 0.006];
    }, { slot: 'cloth', paint: grade(1.532, tone(look.outfit, 0.9), 1.538, look.trim), bind: b.chain(['chest', 'neck'], 0.05), thick: 0.008 });
  } else if (look.collar === 'open') {
    both((s) => {
      // folded lapels
      b.sheet(5, 8, (u, v) => {
        const a = lerp(0.2, 2.9, v);
        return [s * (Math.sin(a) * 0.07 + 0.045 * u * (1 - v * 0.55) + (1 - v) * 0.012), 1.5 - 0.13 * (1 - v) ** 1.5 - u * 0.045 * (0.5 + v), Math.cos(a) * 0.068 + 0.028 * (1 - v) + 0.006 - u * 0.012 + (1 - v) * 0.018];
      }, { slot: 'cloth', paint: tone(look.dark, 1.15), bind: b.chain(['spine', 'chest', 'neck'], 0.05), thick: s > 0 ? 0.007 : -0.007 });
    });
  } else if (look.collar === 'scarf') {
    // wound twice round the neck, two long ends behind
    const roll = (y: number, r: number, w: number, tilt: number, seed: number) =>
      b.sheet(40, 20, (u, v) => {
        const a = u * Math.PI * 2;
        const c = v * Math.PI * 2;
        const k = w * (1 + 0.17 * Math.sin(c * 4 + Math.sin(a * 2 + seed) * 2.4 + a) + 0.1 * Math.sin(a * 7 + c * 2 + seed));
        const rr = r + Math.cos(c) * k * 0.85;
        return [Math.sin(a) * rr, y + Math.sin(c) * k * -1.15 + Math.cos(a) * tilt, Math.cos(a) * rr * 1.03 - 0.004];
      }, { slot: 'cloth', paint: grade(y - w, tone(look.trim, 0.5), y + w * 0.6, tone(look.trim, 0.95)), bind: b.chain(['chest', 'neck'], 0.04), thick: 0.002 });
    roll(1.482, 0.074, 0.03, -0.012, 0);
    roll(1.52, 0.064, 0.025, 0.006, 2);
    both((s, tag) => {
      const names = tail(b, `scarf${tag}`, 'chest', [s * 0.045, 1.49, -0.095], 5, s > 0 ? 0.135 : 0.11, [s * 0.05, -0.99, -0.12]);
      const ends = names.map((n) => b.at(n));
      const bot = ends[4]![1] - 0.12;
      b.sheet(4, 16, (u, v) => {
        const y = lerp(1.5, bot, v);
        const k = u - 0.5;
        return [s * lerp(0.03, 0.075, v) + k * lerp(0.05, 0.085, v), y - Math.abs(k) * 0.02 * v, -0.095 - v * 0.07 + 0.008 * Math.sin(k * 14)];
      }, { slot: 'cloth', paint: grade(bot, tone(look.trim, 0.6), 1.5, look.trim), bind: b.chain(names, 0.05), thick: -0.007 });
      dangles.push({ bones: names, stiff: 44, drag: 1.5 });
    });
  }

  if (look.pauldron || blight?.armour) {
    both((s, tag) => {
      if (s < 0 && !blight?.armour) return;
      const x = s * 0.185 * shoulders;
      const plates = blight?.armour ? 4 : 3;
      for (let i = 0; i < plates; i++) {
        b.sheet(12, 6, (u, v) => {
          const a = lerp(-1.5, 1.5, u);
          const e = lerp(0.12, 1.25, v);
          const r = 0.082 + i * 0.006;
          return [x + s * (Math.sin(e) * Math.cos(a) * r - 0.012), 1.462 - i * 0.034 + Math.cos(e) * r * 0.62, s * -1 * Math.sin(a) * Math.sin(e) * r * 1.15 * -1 * s - 0.005] as V3;
        }, { slot: 'metal', paint: (p) => new Color(i === 0 ? look.trim : tone(look.outfit, 1.6)).multiplyScalar(0.6 + 0.4 * smooth(1.36, 1.52, p.y)), bind: `upperArm${tag}`, thick: s > 0 ? 0.007 : -0.007 });
        if (blight?.armour && i < 3) b.add(new ConeGeometry(0.017, 0.13 - i * 0.025, 6), { slot: 'metal', paint: '#0b0a10', bind: `upperArm${tag}`, at: [x + s * (0.055 + i * 0.022), 1.525 - i * 0.045, -0.01], rot: [-0.25, 0, s * (-0.55 - i * 0.35)] });
      }
    });
  }
  if (look.capelet) {
    const names: string[] = [];
    both((_s, tag) => {
      b.bone(`cape${tag}0`, 'chest', [_s * 0.1, 1.4, -0.1]).bone(`cape${tag}1`, `cape${tag}0`, [_s * 0.12, 1.2, -0.13]);
      names.push(`cape${tag}0`);
      dangles.push({ bones: [`cape${tag}0`, `cape${tag}1`], stiff: 55, drag: 1 });
    });
    b.sheet(36, 9, (u, v) => {
      const a = lerp(0.16, Math.PI * 2 - 0.16, u);
      const over = smooth(0, 0.4, v);
      const rx = lerp(0.066, 0.262 * shoulders, over) + v * 0.022;
      const rz = lerp(0.062, 0.148, over) + v * 0.045;
      const fold = 1 + 0.045 * v * Math.sin(a * 11);
      return [Math.sin(a) * rx * fold, 1.505 - 0.05 * over - v * 0.36, Math.cos(a) * rz * fold - 0.012];
    }, {
      slot: 'cloth',
      paint: grade(1.13, look.trim, 1.17, look.capelet),
      bind: (p) => {
        const free = 1 - smooth(1.2, 1.42, p.y);
        const back = 1 - smooth(-0.06, 0.05, p.z);
        const l = smooth(-0.06, 0.06, p.x);
        const w = free * back;
        const low = 1 - smooth(1.14, 1.28, p.y);
        const armed = (1 - w) * 0.45 * smooth(0.1, 0.2, Math.abs(p.x));
        return ([['chest', (1 - w) - armed], [p.x > 0 ? 'upperArmL' : 'upperArmR', armed], ['capeL0', w * l * (1 - low)], ['capeL1', w * l * low], ['capeR0', w * (1 - l) * (1 - low)], ['capeR1', w * (1 - l) * low]] as [string, number][]).filter((e) => e[1] > 0.004);
      },
      thick: 0.008,
    });
    b.add(new OctahedronGeometry(0.018, 0), { slot: 'glow', paint: look.trim, bind: 'chest', at: [0, 1.468, 0.075], scale: [1, 1.3, 0.6] });
  }
  if (look.beads) {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const drop = (1 + Math.cos(a)) / 2;
      b.add(new SphereGeometry(i === 0 ? 0.0165 : 0.0105, 10, 8), { slot: 'metal', paint: i % 5 === 0 ? look.trim : look.beads, bind: spineBind, at: [Math.sin(a) * lerp(0.07, 0.092, drop), 1.49 - drop * 0.21, Math.cos(a) * 0.062 + drop * 0.056 * bulk + 0.004] });
    }
  }
  if (look.charms) {
    // paper seals and small bells on the belt
    for (let i = 0; i < 4; i++) {
      const s = i < 2 ? 1 : -1;
      const x = s * (0.1 + (i % 2) * 0.05);
      const names = tail(b, `charm${i}`, 'hips', [x, 0.985, 0.095 - (i % 2) * 0.055], 2, 0.07, [0, -1, 0]);
      b.add(new BoxGeometry(0.03, 0.12, 0.004), { slot: 'cloth', paint: (p) => new Color(Math.abs(p.x - x) < 0.004 ? '#a33a5a' : '#e6dcc4'), bind: b.chain(names, 0.03), at: [x, 0.915, 0.098 - (i % 2) * 0.055], rot: [0, s * (i % 2) * 0.7, 0] });
      dangles.push({ bones: names, stiff: 80, drag: 0.9 });
    }
  }
  if (look.weapon === 'sword') {
    const x = -0.185 * shoulders;
    // held in the right fist, edge down, pointing forward
    b.loft([{ p: [x, 0.845, -0.1], r: 0.011 }, { p: [x, 0.845, 0.1], r: 0.0115 }], { slot: 'cloth', paint: (p) => new Color(Math.sin(p.z * 190) > 0 ? '#2a1d2e' : look.trim), bind: 'handR', seg: 10, sub: 8 });
    b.add(new SphereGeometry(0.0165, 10, 8), { slot: 'metal', paint: look.trim, bind: 'handR', at: [x, 0.845, -0.108] });
    b.add(new TorusGeometry(0.034, 0.0065, 8, 22), { slot: 'metal', paint: look.trim, bind: 'handR', at: [x, 0.845, 0.108] });
    b.loft(
      [
        { p: [x, 0.845, 0.11], r: [0.0042, 0.021] },
        { p: [x, 0.846, 0.45], r: [0.0038, 0.0195] },
        { p: [x, 0.853, 0.8], r: [0.0033, 0.0175] },
        { p: [x, 0.862, 0.98], r: [0.0024, 0.0125] },
        { p: [x, 0.874, 1.05], r: [0.0006, 0.001] },
      ],
      { slot: 'metal', paint: (p) => new Color('#e6edf8').multiplyScalar(p.y < 0.836 ? 1.25 : 0.8), bind: 'handR', seg: 8, sub: 4, front: [0, 1, 0], cap: [0, 0] },
    );
    // scabbard on the left hip
    b.loft([{ p: [0.17, 1.02, 0.12], r: [0.012, 0.024] }, { p: [0.185, 0.88, -0.35], r: [0.011, 0.022] }, { p: [0.19, 0.74, -0.76], r: [0.008, 0.015] }], { slot: 'skin', paint: '#241a22', bind: 'hips', seg: 10, sub: 5, front: [0, 1, 0] });
    b.add(new TorusGeometry(0.0225, 0.005, 6, 16), { slot: 'metal', paint: look.trim, bind: 'hips', at: [0.171, 1.012, 0.095], rot: [0.28, 0.05, 0], scale: [0.7, 1.15, 1] });
  }
  if (look.wisp) {
    // a small spirit that keeps to its hunter's shoulder
    b.bone('wisp', null, [0.45, 1.75, 0]);
    const at = b.at('wisp');
    b.add(new SphereGeometry(0.042, 14, 12), { slot: 'glow', paint: mixHex(look.trim, '#ffffff', 0.1), bind: 'wisp', at });
    b.loft([{ p: at, r: 0.075 }, { p: [at[0], at[1] + 0.03, at[2] - 0.12], r: 0.045 }, { p: [at[0], at[1] + 0.1, at[2] - 0.26], r: 0.004 }], { slot: 'veil', paint: look.trim, bind: 'wisp', seg: 12, sub: 4 });
    both((s) => b.add(new SphereGeometry(0.008, 8, 8), { slot: 'skin', paint: '#120a1a', bind: 'wisp', at: [at[0] + s * 0.015, at[1] + 0.006, at[2] + 0.038] }));
  }

  // ---------- Head ----------
  if (blight) blightHead(b, look, blight, dangles);
  else {
    face(b, look);
    hair(b, look, dangles);
  }
  if (look.band) {
    both((s, tag) => {
      const names = tail(b, `band${tag}`, 'head', [s * 0.012, 1.698, -0.108], 3, 0.1, [s * 0.16, -0.96, -0.2]);
      b.sheet(3, 10, (u, v) => [s * (0.012 + v * 0.045) + (u - 0.5) * 0.024, 1.698 - v * 0.31, -0.108 - v * 0.055], { slot: 'cloth', paint: tone(look.band!, 1.5), bind: b.chain(names, 0.04), thick: -0.004 });
      dangles.push({ bones: names, stiff: 42, drag: 1.6 });
    });
  }

  const shape: BipedShape = {
    kind: 'biped',
    ankle: 0.085,
    footX: 0.105,
    footZ: 0,
    leg: 0.855,
    // hands half closed, arms a little away from the coat
    carry: {
      upperArmL: [0.02, 0, 0.13],
      upperArmR: [0.02, 0, -0.13],
      foreArmL: [-0.18, 0, 0],
      foreArmR: [-0.18, 0, 0],
      fingAL: [0, 0, -0.35],
      fingBL: [0, 0, -0.5],
      fingAR: [0, 0, look.weapon ? 1.45 : 0.35],
      fingBR: [0, 0, look.weapon ? 1.6 : 0.5],
      thumbR: [look.weapon ? 0.3 : 0, 0, look.weapon ? 0.6 : 0],
    },
  };
  return { ...b.finish(), dangles, height: 1.83, style: { rim: look.trim, rimPower: 0.28, ...look.style }, shape };
}

/** Masks, crowns and halos for the blights that wear a human shape. */
function blightHead(b: ModelBuilder, look: HumanLook, kind: NonNullable<HumanLook['blight']>, dangles: Dangle[]): void {
  const pale = kind.mask === 'mirror' ? '#e9ffff' : '#e6dfd2';
  b.loft(SKULL.map(([y, rx, rz, z]) => ({ p: [0, y, z - 0.012] as V3, r: [rx * 0.97, rz * 0.97] as [number, number] })), { slot: kind.slot ?? 'stone', paint: look.dark, bind: 'head', seg: 24, sub: 3, flat: kind.mask !== 'hollow' });
  // the mask: a smooth shell over the face with a sharp rim
  const maskAt = (u: number, v: number): V3 => {
    const a = lerp(-1.15, 1.15, u);
    const y = lerp(1.79, 1.572, v);
    const p = scalp(a * (1 - 0.35 * v * v), y, 0.012 + 0.012 * bell(v, 0.55, 0.3) * bell(a, 0, 0.3));
    return [p[0], p[1] - Math.abs(a) * 0.004, p[2]];
  };
  const crack = new Color('#4a4038');
  b.sheet(26, 22, maskAt, {
    slot: kind.mask === 'mirror' ? 'metal' : 'skin',
    paint: (p: Vector3) => {
      const c = new Color(pale).multiplyScalar(lerp(0.75, 1, smooth(1.58, 1.72, p.y)));
      if (kind.mask === 'hollow') {
        for (const s of [1, -1]) c.lerp(new Color('#050308'), bell(p.x, s * 0.032, 0.0155) * bell(p.y, 1.706 + s * 0.003, 0.021) * 1.4 > 0.5 ? 1 : 0);
        if (Math.abs(p.x - 0.022 - Math.sin(p.y * 160) * 0.004) < 0.0022 && p.y < 1.69) c.lerp(crack, 0.9);
      }
      return c;
    },
    bind: 'head',
    thick: 0.008,
    flat: kind.mask === 'mirror',
  });
  if (kind.mask === 'hollow') {
    both((s) => {
      b.add(new SphereGeometry(0.0075, 10, 8), { slot: 'glow', paint: '#e8dcff', bind: 'head', at: [s * 0.031, 1.706, 0.098] });
      // black tears
      b.loft([{ p: [s * 0.032, 1.688, 0.1], r: 0.0035 }, { p: [s * 0.035, 1.645, 0.0925], r: 0.0028 }, { p: [s * 0.034, 1.61, 0.0815], r: 0.0006 }], { slot: 'skin', paint: '#08060c', bind: 'head', seg: 6, sub: 3 });
    });
    // hair like wet weed
    for (let i = 0; i < 26; i++) {
      const a = Math.PI + lerp(-1.9, 1.9, i / 25);
      lock(b, look, scalp(a, 1.8 - (i % 3) * 0.02, 0.004), [Math.sin(a) * 0.7, 0.05, Math.cos(a) * 0.5], 0.24 + rnd(i, 3) * 0.12, 0.013, 1.05);
    }
  } else {
    // one vertical slit of light, brow to chin
    b.loft([{ p: [0, 1.77, 0.103], r: [0.001, 0.003] }, { p: [0, 1.715, 0.111], r: [0.0062, 0.004] }, { p: [0, 1.65, 0.1135], r: [0.005, 0.004] }, { p: [0, 1.6, 0.0955], r: [0.001, 0.003] }], { slot: 'glow', paint: look.trim, bind: 'head', seg: 8, sub: 4 });
    // horned helm sweeping back from the mask
    both((s) => {
      for (let i = 0; i < 3; i++) {
        const y = 1.775 - i * 0.045;
        b.loft([{ p: [s * (0.058 + i * 0.008), y, 0.02 - i * 0.02], r: 0.017 - i * 0.003 }, { p: [s * (0.105 + i * 0.016), y + 0.03 - i * 0.02, -0.06], r: 0.0125 - i * 0.002 }, { p: [s * (0.12 + i * 0.025), y + 0.12 - i * 0.055, -0.16 - i * 0.01], r: 0.0008 }], { slot: 'metal', paint: grade(1.75, look.dark, 1.9, look.trim), bind: 'head', seg: 7, sub: 4, flat: true });
      }
    });
  }
  if (kind.crown) {
    // a broken crown that never touches the head
    b.bone('crown', 'head', [0, 1.94, -0.01]);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const h = 0.085 + rnd(i, 5) * 0.085;
      b.add(new ConeGeometry(0.0145, h, 4), { slot: i % 3 ? 'metal' : 'glow', paint: i % 3 ? '#2a0a12' : look.trim, bind: 'crown', at: [Math.sin(a) * 0.125, 1.93 + rnd(i, 6) * 0.025, Math.cos(a) * 0.125 - 0.01], rot: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35] });
      b.add(new ConeGeometry(0.0145, 0.03, 4), { slot: 'metal', paint: '#2a0a12', bind: 'crown', at: [Math.sin(a) * 0.112, 1.93 - h / 2 + rnd(i, 6) * 0.025, Math.cos(a) * 0.112 - 0.01], rot: [Math.PI, 0, 0] });
    }
  }
  if (kind.halo) {
    // slivers of mirror turning behind the head
    b.bone('crown', 'chest', [0, 1.72, -0.2]);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 0.36 + (i % 2) * 0.1;
      b.add(new OctahedronGeometry(0.05, 0), { slot: i % 4 === 0 ? 'glow' : 'metal', paint: i % 4 === 0 ? look.trim : '#dffcff', bind: 'crown', at: [Math.sin(a) * r, 1.72 + Math.cos(a) * r, -0.22], rot: [0, 0, -a], scale: [0.42, 1.6 + (i % 2) * 0.8, 0.12], flat: true });
    }
  }
  if (kind.armour) {
    // a heavy mantle down the back, in two halves
    both((s, tag) => {
      const names = tail(b, `mantle${tag}`, 'chest', [s * 0.1, 1.44, -0.115], 5, 0.26, [s * 0.05, -0.985, -0.14]);
      b.sheet(9, 18, (u, v) => {
        const k = lerp(0, 1, u);
        const w = lerp(0.2, 0.33, v);
        return [s * (k * w - 0.004), 1.475 - v * 1.32 + (rnd(Math.round(u * 9), 8) - 0.3) * 0.16 * v ** 5, -0.105 - 0.05 * Math.sin(k * Math.PI) - v * 0.2 + 0.022 * v * Math.sin(k * 15) + k * k * 0.05];
      }, { slot: 'cloth', paint: grade(0.15, '#120206', 1.45, tone(look.trim, 0.32)), bind: b.chain(names, 0.09), thick: s > 0 ? -0.01 : 0.01 });
      dangles.push({ bones: names, stiff: 30, drag: 0.9 });
    });
    // seams of light in the breastplate
    for (const [x, y, l, r] of [[0, 1.27, 0.2, 0], [0.055, 1.335, 0.1, -0.75], [-0.055, 1.335, 0.1, 0.75], [0.04, 1.2, 0.07, 0.6], [-0.04, 1.2, 0.07, -0.6]] as const) {
      b.add(new BoxGeometry(0.008, l, 0.006), { slot: 'glow', paint: look.trim, bind: 'chest', at: [x, y, 0.123 - Math.abs(x) * 0.2], rot: [y > 1.3 ? -0.05 : 0.1, 0, r] });
    }
  }
}

// ---------- The cast ----------

export const PEOPLE: Record<string, HumanLook> = {
  // Ren Akiyama, the fighter: short navy jacket, bandaged fists, a red scarf that never hangs still
  ren: { skin: '#e2b48e', hair: '#232a63', tips: '#5563c4', eye: '#c4553a', outfit: '#2b3368', dark: '#1b1d2e', trim: '#cf2f47', hairStyle: 'spikes', coat: 'short', collar: 'scarf', sleeves: 'wrapped', boots: '#2a1f22', build: { bulk: 1.04 } },
  // Victor Hale, the swordsman: silver crop, long grey coat, one plated shoulder
  victor: { skin: '#7a4c30', hair: '#b9bec9', tips: '#f2f5fa', eye: '#e8c15a', outfit: '#565d78', dark: '#2c3040', trim: '#d9ab45', hairStyle: 'crop', coat: 'long', collar: 'high', sleeves: 'gloves', pauldron: true, weapon: 'sword', build: { bulk: 1.05, shoulders: 1.06 } },
  // Mira Solen, the healer: teal hair to the waist, a capelet closed with a light
  mira: { skin: '#eec7a6', hair: '#1f7480', tips: '#69d3cf', eye: '#35c4b6', outfit: '#37427a', dark: '#20264a', trim: '#4fcabe', soft: true, hairStyle: 'long', coat: 'robe', collar: 'none', sleeves: 'long', capelet: '#e6e9f5', wisp: true, build: { bulk: 0.9, shoulders: 0.88, waist: 0.9 } },
  // Kael Draven, the controller: black, buttoned to the chin, cyan along every seam
  kael: { skin: '#c99a74', hair: '#15151c', tips: '#3a4050', eye: '#49d0ff', outfit: '#23262f', dark: '#15171d', trim: '#38b4ee', hairStyle: 'swept', coat: 'long', collar: 'high', sleeves: 'gloves' },
  // Soren Vale, the summoner: pale, untidy, a violet robe hung with paper seals
  iris: { skin: '#e3cbbd', hair: '#2c2348', tips: '#7a5cc0', eye: '#b58cff', outfit: '#3b2f63', dark: '#1f1937', trim: '#9a74dc', hairStyle: 'messy', coat: 'robe', collar: 'none', sleeves: 'wide', charms: true, wisp: true, build: { bulk: 0.95, shoulders: 0.96 } },
  // Ashe Corvin, the blind master: white hair tied back, prayer beads, a cloth over the eyes
  ashe: { skin: '#d8b89c', hair: '#c9ccd8', tips: '#ffffff', eye: '#8fe3ff', outfit: '#2b3142', dark: '#171a25', trim: '#e0b85a', hairStyle: 'tied', coat: 'robe', collar: 'open', sleeves: 'wide', band: '#14151f', beads: '#5a3a2a' },
  // Hoca Thorne: grey, scarred, built like a door
  teacher: { skin: '#b98d6c', hair: '#7d828c', tips: '#c8ccd4', eye: '#6a7a8a', outfit: '#23242c', dark: '#131419', trim: '#a8322a', hairStyle: 'slick', coat: 'long', collar: 'open', sleeves: 'gloves', beard: '#8f949e', scar: true, build: { bulk: 1.13, shoulders: 1.12, waist: 1.05 } },
};

export const HOLLOW: Record<'shade' | 'malgrim' | 'eidolon', HumanLook> = {
  shade: {
    skin: '#2a2433', hair: '#0d0a14', tips: '#2b2140', eye: '#fff', outfit: '#1d1826', dark: '#120e1a', trim: '#cbb8ff', hairStyle: 'none', coat: 'tatters', collar: 'none', sleeves: 'long',
    build: { bulk: 0.86, shoulders: 1.02, waist: 0.86 }, blight: { mask: 'hollow' }, style: { rim: '#a58cff', rimPower: 0.8, ember: '#a06cff' },
  },
  malgrim: {
    skin: '#0e0b14', hair: '#000', tips: '#000', eye: '#fff', outfit: '#15121c', dark: '#0a080f', trim: '#ff2d55', hairStyle: 'none', coat: 'tatters', collar: 'none',
    build: { bulk: 1.12, shoulders: 1.16 }, blight: { mask: 'slit', crown: true, armour: true, slot: 'metal' }, style: { rim: '#ff2d55', rimPower: 0.9, ember: '#ff2d55', glow: 3 },
  },
  eidolon: {
    skin: '#cfeeee', hair: '#000', tips: '#000', eye: '#fff', outfit: '#cdeef0', dark: '#86b8bd', trim: '#3dfff0', hairStyle: 'none', coat: 'tatters', collar: 'none',
    build: { bulk: 0.96, shoulders: 1.08, waist: 0.88 }, blight: { mask: 'mirror', halo: true, slot: 'metal' }, style: { rim: '#7dfff6', rimPower: 1.1, ember: '#3dfff0', glow: 3 },
  },
};
