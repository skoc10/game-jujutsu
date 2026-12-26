import type { Box, Ruin, Tower } from '../../../world/layout';
import type { V3 } from '../model/build';
import type { Builder, Look } from './kit';

export const STONE: Look = { layer: 'masonry', tint: '#867d70', moss: 1 };
const BLOCK: Look = { layer: 'hewn', tint: '#8f8678', moss: 0.9 };
export const OAK: Look = { layer: 'timber', tint: '#6d4f36', moss: 0.25 };
export const PLANK: Look = { layer: 'plank', tint: '#8a6a4a', moss: 0.25 };
const DARK: Look = { layer: 'iron', tint: '#0b0c10' };
export const IRON: Look = { layer: 'iron', tint: '#4a4c55' };
const SLATE: Look = { layer: 'shingle', tint: '#6d6a72', moss: 1 };
const LIT: Look = { layer: 'plaster', tint: '#ffb35a', glow: 1.7 };
const RED: Look = { layer: 'timber', tint: '#9c3526', moss: 0 };
const TILE: Look = { layer: 'tile', tint: '#4a5468', moss: 0.45 };
const LIME: Look = { layer: 'plaster', tint: '#cfc3aa', moss: 0.35 };
const GOLD: Look = { layer: 'iron', tint: '#d8a94a' };

// ---------- Stone walls ----------

/** An opening in a wall: its centre along the wall, the height of its sill, and its size. */
export interface Hole {
  at: number;
  sill: number;
  w: number;
  h: number;
}

/**
 * A stone wall along x, centred on the origin and standing on y = 0. Its top follows `top(x)`, so it can crumble;
 * openings go right through it.
 */
export function masonry(b: Builder, long: number, thick: number, top: (x: number) => number, holes: Hole[], look: Look, step = 0.62): void {
  const cuts = new Set<number>([-long / 2, long / 2]);
  for (let x = -long / 2 + step; x < long / 2 - step * 0.4; x += step) cuts.add(x);
  for (const h of holes) {
    for (const x of [h.at - h.w / 2, h.at + h.w / 2]) if (Math.abs(x) < long / 2) cuts.add(x);
  }
  const xs = [...cuts].sort((p, q) => p - q);
  const columns = xs.slice(0, -1).map((x0, i) => {
    const x1 = xs[i + 1]!;
    const mid = (x0 + x1) / 2;
    const high = top(mid);
    let spans: [number, number][] = [[0, high]];
    for (const h of holes) {
      if (Math.abs(mid - h.at) >= h.w / 2) continue;
      spans = spans.flatMap(([a, c]): [number, number][] => [[a, Math.min(c, h.sill)] as [number, number], [Math.max(a, h.sill + h.h), c] as [number, number]].filter(([p, q]) => q - p > 0.02));
    }
    return { x0, x1, spans };
  });
  const z = thick / 2;
  const face = (p: V3, q: V3, r: V3, s: V3, uv: [number, number][], toward: V3) =>
    b.sheet(1, 1, (u, t) => (t === 0 ? (u === 0 ? p : q) : u === 0 ? s : r), look, { uv: (u, t) => (t === 0 ? (u === 0 ? uv[0]! : uv[1]!) : u === 0 ? uv[3]! : uv[2]!), toward, even: true });
  columns.forEach((c, i) => {
    const { x0, x1 } = c;
    for (const [y0, y1] of c.spans) {
      for (const s of [1, -1]) face([x0, y0, s * z], [x1, y0, s * z], [x1, y1, s * z], [x0, y1, s * z], [[x0 + s * 7, y0], [x1 + s * 7, y0], [x1 + s * 7, y1], [x0 + s * 7, y1]], [0, 0, s]);
      face([x0, y1, z], [x1, y1, z], [x1, y1, -z], [x0, y1, -z], [[x0, y1], [x1, y1], [x1, y1 + thick], [x0, y1 + thick]], [0, 1, 0]);
      if (y0 > 0.02) face([x0, y0, z], [x1, y0, z], [x1, y0, -z], [x0, y0, -z], [[x0, 0], [x1, 0], [x1, thick], [x0, thick]], [0, -1, 0]);
      for (const s of [-1, 1] as const) {
        // only the part of the side its neighbour does not cover
        let bare: [number, number][] = [[y0, y1]];
        for (const [a, d] of columns[i + s]?.spans ?? []) bare = bare.flatMap(([p, q]): [number, number][] => [[p, Math.min(q, a)] as [number, number], [Math.max(p, d), q] as [number, number]].filter(([m, k]) => k - m > 0.01));
        const x = s < 0 ? x0 : x1;
        for (const [p, q] of bare) face([x, p, z], [x, p, -z], [x, q, -z], [x, q, z], [[0, p], [thick, p], [thick, q], [0, q]], [s, 0, 0]);
      }
    }
  });
}

/** A stone surround for an opening, standing a little proud of the wall on both sides. */
function surround(b: Builder, h: Hole, thick: number, look: Look, wooden = false): void {
  const t = thick + 0.1;
  const [x0, x1] = [h.at - h.w / 2, h.at + h.w / 2];
  b.box([h.at, h.sill - 0.07, 0], [h.w + 0.5, 0.16, t + 0.12], look, { bevel: 0.03 });
  if (wooden) b.box([h.at, h.sill + h.h + 0.12, 0], [h.w + 0.7, 0.26, t], { ...OAK, grain: 0 }, { bevel: 0.03 });
  else for (const s of [-1, 0, 1]) b.box([h.at + s * (h.w / 3 + 0.03), h.sill + h.h + 0.14 + (s === 0 ? 0.05 : 0), 0], [h.w / 3 + 0.05, 0.3, t], look, { bevel: 0.03, rot: [0, 0, -s * 0.12] });
  for (const x of [x0 - 0.06, x1 + 0.06]) for (let y = 0; y < h.h; y += 0.42) b.box([x, h.sill + y + 0.21, 0], [b.between(0.2, 0.34), 0.4, t], look, { bevel: 0.03 });
}

/** One wall of a ruin. `door` marks an end that borders the doorway. */
export function ruinWall(b: Builder, w: Box, seed: number): void {
  const alongX = w.w > w.d;
  const [long, thick] = alongX ? [w.w, w.d] : [w.d, w.w];
  b.within([0, 0, 0], alongX ? 0 : Math.PI / 2, () => {
    const jag = [0, 1, 2, 3, 4].map(() => b.rnd());
    // broken by storms: whole near one corner, eaten away towards the other
    const top = (x: number) => {
      const t = x / long + 0.5;
      const bite = Math.sin(t * 5 + jag[0]! * 6) * 0.5 + Math.sin(t * 11 + jag[1]! * 6) * 0.3 + Math.sin(t * 27 + jag[2]! * 6) * 0.2;
      return w.h * (0.9 - 0.16 * Math.max(0, bite)) - 0.4 * Math.max(0, Math.sin(t * 61 + jag[3]! * 9)) * 0.5;
    };
    const holes: Hole[] = long > 6 ? [{ at: (jag[4]! - 0.5) * long * 0.3, sill: 1.25, w: 1.15, h: 1.45 }] : [];
    masonry(b, long, thick, top, holes, STONE);
    for (const h of holes) {
      surround(b, h, thick, BLOCK, seed % 2 === 0);
      // what is left of the frame
      b.box([h.at - 0.1, h.sill + h.h * 0.55, 0], [0.07, h.h * 0.95, 0.08], OAK, { rot: [0, 0, 0.06] });
      if (seed % 3) b.box([h.at + 0.1, h.sill + 0.8, 0.03], [h.w * 1.05, 0.2, 0.05], { ...PLANK, grain: 0 }, { rot: [0, 0, 0.32] });
    }
    // loose stones on the broken top
    for (let x = -long / 2 + 0.3; x < long / 2 - 0.2; x += b.between(0.42, 0.95)) {
      const s = b.between(0.22, 0.42);
      b.box([x, top(x) + s * 0.2, b.between(-0.05, 0.05)], [s * 1.5, s, thick * b.between(0.7, 1.02)], BLOCK, { bevel: 0.05, rot: [b.between(-0.1, 0.1), b.between(-0.2, 0.2), b.between(-0.16, 0.16)] });
    }
    // corner stones
    for (const s of [-1, 1]) for (let y = 0.02, k = 0; y < top((s * long) / 2 - s * 0.2) - 0.35; y += 0.42, k++) b.box([(s * long) / 2 - s * (k % 2 ? 0.2 : 0.29), y + 0.2, 0], [k % 2 ? 0.42 : 0.6, 0.39, thick + 0.09], BLOCK, { bevel: 0.035 });
    // stones that came down
    for (let i = 0; i < long * 1.4; i++) {
      const s = b.between(0.08, 0.24);
      b.rock([b.between(-long / 2, long / 2), s * 0.35, (b.rnd() < 0.5 ? -1 : 1) * (thick / 2 + b.between(0.05, 0.45))], [s * 1.2, s * 0.75, s], BLOCK, { facet: 0.7 });
    }
  });
}

/** The heap left when a wall or a house is brought down. */
export function rubble(b: Builder, w: number, d: number, house: boolean): void {
  const count = Math.round(6 + (w + d) * 1.5);
  for (let i = 0; i < count; i++) {
    const s = b.between(0.18, 0.62);
    const [x, z] = [b.between(-0.5, 0.5) * (w + 1.2), b.between(-0.5, 0.5) * (d + 1.2)];
    const y = s * 0.3 + (house ? Math.max(0, 0.7 - Math.hypot(x / w, z / d) * 1.4) * b.rnd() : 0);
    if (i % 3) b.rock([x, y, z], [s, s * 0.7, s * 0.85], BLOCK, { facet: 0.75 });
    else b.box([x, y, z], [s * 1.5, s * 0.8, s], STONE, { bevel: 0.05, rot: [b.between(-0.5, 0.5), b.rnd() * 3, b.between(-0.5, 0.5)] });
  }
  if (!house) return;
  for (let i = 0; i < 9; i++) {
    const a = b.rnd() * 3.14;
    const l = b.between(1.2, w * 0.42);
    const [x, z] = [b.between(-0.3, 0.3) * w, b.between(-0.3, 0.3) * d];
    b.beam([x - Math.cos(a) * l, b.between(0.1, 0.5), z - Math.sin(a) * l], [x + Math.cos(a) * l, b.between(0.3, 1.5), z + Math.sin(a) * l], 0.2, 0.18, OAK);
  }
}

// ---------- Houses ----------

/** A pitched roof with its ridge along x, over a body `w` by `d`. `ruin` 0..1 opens holes in it and lets it sag. */
function gable(b: Builder, w: number, d: number, y: number, rise: number, look: Look, ruin: number, wallLook: Look): void {
  const [ex, ez] = [w / 2 + 0.55, d / 2 + 0.65];
  const slope = rise / (d / 2);
  const low = y - 0.65 * slope;
  const salt = b.rnd() * 50;
  const nu = Math.round(w / 0.75);
  const nv = 6;
  for (const s of [1, -1]) {
    b.sheet(
      nu,
      nv,
      (u, t) => {
        const sag = ruin * (0.34 * Math.sin(u * Math.PI) * t + 0.07 * Math.sin(u * 13 + salt) * (1 - t * 0.6));
        // the eaves kick out a little
        const kick = 0.12 * (1 - t) ** 3;
        return [(u - 0.5) * 2 * ex, low + (y + rise - low) * t + kick - sag, s * ez * (1 - t)];
      },
      look,
      {
        uv: (u, t) => [u * 2 * ex + s * 3, t * Math.hypot(ez, y + rise - low)],
        toward: [0, 1, s],
        under: 0.13,
        underLook: { ...PLANK, tint: '#4d3b2b' },
        hole: ruin > 0 ? (i, j) => Math.sin(i * 12.9 + j * 78.2 + salt + s) * 0.5 + 0.5 < ruin * 0.13 && i > 0 && i < nu - 1 && j < nv - 1 : undefined,
      },
    );
    // barge boards along the gables, rafter ends under the eaves
    for (const e of [-1, 1]) b.beam([e * (ex - 0.02), low + 0.02, s * ez], [e * (ex - 0.02), y + rise - 0.02, 0], 0.07, 0.24, OAK);
    for (let x = -ex + 0.35; x < ex; x += 0.62) b.beam([x, low - 0.06, s * (ez - 0.08)], [x, y + rise - 0.22, 0], 0.1, 0.13, OAK, 0);
  }
  // ridge
  for (let x = -ex; x < ex - 0.1; x += 0.5) {
    const sag = ruin * 0.34 * Math.sin((x / ex / 2 + 0.5) * Math.PI);
    if (ruin > 0 && b.rnd() < ruin * 0.2) continue;
    b.box([x + 0.25, y + rise + 0.03 - sag, 0], [0.5, 0.13, 0.36], { ...look, layer: 'rock' }, { bevel: 0.05 });
  }
  // the triangular ends
  for (const e of [-1, 1]) b.within([e * (w / 2 - 0.09), 0, 0], Math.PI / 2, () => b.plate([[-d / 2, y - 0.05], [d / 2, y - 0.05], [0, y + rise - 0.16]], 0, 0.16, wallLook));
}

interface HouseLook {
  lived: boolean;
  wall: Look;
  roof: Look;
}

/** A window set into the +z face of a wall at z = 0. */
function pane(b: Builder, x: number, y: number, w: number, h: number, lived: boolean): void {
  const wood = OAK;
  b.box([x, y, 0.0], [w, h, 0.05], lived ? LIT : DARK, { bevel: 0 });
  for (const s of [-1, 1]) {
    b.box([x + s * (w / 2 + 0.05), y, 0.05], [0.12, h + 0.2, 0.16], wood);
    b.box([x, y + s * (h / 2 + 0.05), 0.05], [w + 0.22, 0.12, 0.16], { ...wood, grain: 0 });
  }
  b.box([x, y - h / 2 - 0.13, 0.11], [w + 0.4, 0.08, 0.28], { ...wood, grain: 0 });
  b.box([x, y, 0.04], [0.05, h, 0.06], wood, { bevel: 0.005 });
  for (const k of [-1, 1]) b.box([x, y + (k * h) / 6, 0.04], [w, 0.04, 0.05], { ...wood, grain: 0 }, { bevel: 0.005 });
  if (lived) {
    for (const s of [-1, 1]) b.box([x + s * (w * 0.75 + 0.15), y, 0.06], [w * 0.5, h + 0.1, 0.05], { ...PLANK, tint: '#5f7a72' });
    // a box of herbs on the sill
    b.box([x, y - h / 2 - 0.02, 0.22], [w * 0.9, 0.16, 0.18], { ...PLANK, grain: 0 });
    for (let i = 0; i < 6; i++) b.rock([x + (i - 2.5) * w * 0.14, y - h / 2 + 0.1, 0.22], [0.09, 0.1, 0.08], { layer: 'grass', tint: i % 3 ? '#5c8a3c' : '#c8584a' }, { rough: 0.8 });
    return;
  }
  // one shutter hangs, the other is gone; boards across
  const s = b.rnd() < 0.5 ? -1 : 1;
  b.box([x + s * (w * 0.72 + 0.12), y - 0.1, 0.08], [w * 0.48, h, 0.05], PLANK, { rot: [0, 0, s * b.between(0.06, 0.22)] });
  const boards = 1 + Math.floor(b.rnd() * 3);
  for (let i = 0; i < boards; i++) b.box([x + b.between(-0.05, 0.05), y + (i - (boards - 1) / 2) * 0.42, 0.13 + i * 0.012], [w + 0.45, 0.17, 0.035], { ...PLANK, grain: 0 }, { rot: [0, 0, b.between(-0.28, 0.28)] });
}

function doorway(b: Builder, x: number, lived: boolean): void {
  b.box([x, 0.08, 0.35], [2, 0.18, 0.75], BLOCK, { bevel: 0.05 });
  b.box([x, 1.3, 0.02], [1.24, 2.3, 0.08], { ...PLANK, tint: lived ? '#7d5230' : '#5b4735' });
  for (const s of [-1, 1]) b.box([x + s * 0.72, 1.32, 0.07], [0.2, 2.5, 0.24], OAK);
  b.box([x, 2.6, 0.08], [1.9, 0.24, 0.28], { ...OAK, grain: 0 });
  for (const y of [0.65, 1.95]) b.box([x - 0.1, y, 0.075], [0.95, 0.07, 0.02], IRON, { bevel: 0.006 });
  b.rock([x + 0.44, 1.25, 0.11], [0.05, 0.05, 0.05], IRON, { rough: 0.05, facet: 0 });
  if (lived) {
    // a small porch roof and a lantern beside the door
    b.box([x, 2.95, 0.62], [2.3, 0.09, 1.2], { ...SLATE, grain: 2 }, { rot: [0.36, 0, 0] });
    for (const s of [-1, 1]) b.beam([x + s * 0.95, 2.1, 0.06], [x + s * 0.95, 2.78, 0.95], 0.1, 0.1, OAK);
    lantern(b, [x + 1.15, 2.1, 0.34], 0.8);
    b.beam([x + 1.15, 2.42, 0.02], [x + 1.15, 2.42, 0.36], 0.04, 0.04, IRON, 0.005);
    return;
  }
  for (const [y, r] of [[0.9, 0.2], [1.5, -0.24], [2.05, 0.1]] as const) b.box([x, y, 0.16], [1.95, 0.2, 0.045], { ...PLANK, grain: 0 }, { rot: [0, 0, r] });
}

/** A caged light, hung at `at` (the middle of its glass). */
export function lantern(b: Builder, at: V3, s = 1): void {
  b.within(at, 0, () => {
    b.box([0, 0, 0], [0.2, 0.28, 0.2], { layer: 'plaster', tint: '#ffc27a', glow: 3.2 }, { bevel: 0.02 });
    b.box([0, -0.17, 0], [0.3, 0.05, 0.3], IRON);
    b.box([0, 0.17, 0], [0.3, 0.04, 0.3], IRON);
    b.box([0, 0.25, 0], [0.3, 0.14, 0.3], IRON, { taper: 0.3 });
    b.box([0, 0.35, 0], [0.04, 0.1, 0.04], IRON);
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box([x * 0.12, 0, z * 0.12], [0.028, 0.32, 0.028], IRON, { bevel: 0.004 });
  }, s);
}

/** A timber-framed house on a stone foot. The front looks towards +z. */
export function house(b: Builder, w: number, h: number, d: number, k: HouseLook): void {
  const foot = 0.62;
  const wall = k.wall;
  b.box([0, foot / 2, 0], [w + 0.14, foot, d + 0.14], STONE, { bevel: 0.05 });
  b.box([0, (foot + h) / 2, 0], [w - 0.06, h - foot, d - 0.06], { ...wall, grain: 1 }, { bevel: 0 });
  const floors = Math.max(1, Math.round((h - foot) / 3));
  const tall = (h - foot) / floors;
  const sides: { turn: number; long: number; deep: number; front: boolean }[] = [
    { turn: 0, long: w, deep: d / 2, front: true },
    { turn: Math.PI, long: w, deep: d / 2, front: false },
    { turn: Math.PI / 2, long: d, deep: w / 2, front: false },
    { turn: -Math.PI / 2, long: d, deep: w / 2, front: false },
  ];
  for (const s of sides) {
    b.within([0, 0, 0], s.turn, () =>
      b.within([0, 0, s.deep - 0.03], 0, () => {
        const bays = Math.max(3, Math.round(s.long / 2.2));
        const bay = s.long / bays;
        for (let i = 0; i <= bays; i++) b.box([-s.long / 2 + i * bay, (foot + h) / 2, 0.02], [i === 0 || i === bays ? 0.34 : 0.2, h - foot, i === 0 || i === bays ? 0.18 : 0.12], OAK, { bevel: 0.025 });
        for (let f = 0; f <= floors; f++) b.box([0, foot + f * tall + (f === 0 ? 0.1 : f === floors ? -0.12 : 0), 0.035], [s.long + 0.12, 0.26, 0.17], { ...OAK, grain: 0 }, { bevel: 0.025 });
        for (let f = 0; f < floors; f++) {
          const y = foot + f * tall;
          for (let i = 0; i < bays; i++) {
            const x = -s.long / 2 + (i + 0.5) * bay;
            const door = s.front && f === 0 && i === Math.floor(bays / 2);
            const edge = i === 0 || i === bays - 1;
            if (door) doorway(b, x, k.lived);
            else if ((s.front && edge) || (!s.front && (i + f) % 2 === 1)) pane(b, x, y + tall * 0.56, Math.min(0.95, bay * 0.5), 1.15, k.lived && (s.front || b.rnd() < 0.6));
            else {
              const flip = (i + f) % 2 ? 1 : -1;
              b.beam([x - (flip * bay) / 2 + flip * 0.1, y + 0.2, 0.015], [x + (flip * bay) / 2 - flip * 0.1, y + tall - 0.16, 0.015], 0.17, 0.1, OAK);
            }
          }
        }
      }),
    );
  }
  const wide = w >= d;
  const [a, c] = wide ? [w, d] : [d, w];
  b.within([0, 0, 0], wide ? 0 : Math.PI / 2, () => {
    gable(b, a, c, h, c * 0.46, k.roof, k.lived ? 0 : 1, { ...PLANK, tint: '#7a614a' });
    // the chimney leans on the back slope
    const [cx, cz] = [a * 0.27, -c * 0.2];
    b.box([cx, h + c * 0.36, cz], [0.85, c * 0.62, 0.75], STONE, { bevel: 0.04 });
    b.box([cx, h + c * 0.36 + c * 0.31, cz], [1.05, 0.18, 0.95], BLOCK, { bevel: 0.05 });
    for (const s of [-1, 1]) b.tube([[cx + s * 0.2, h + c * 0.68, cz], [cx + s * 0.2, h + c * 0.68 + 0.32, cz]], [0.13, 0.11], { layer: 'rock', tint: '#9a5a40' }, { seg: 8 });
  });
  // things left against the walls
  if (k.lived) {
    barrel(b, [-w / 2 + 0.7, 0, d / 2 + 0.34], 0.3, 0.82);
    crate(b, [w / 2 - 0.6, 0, d / 2 + 0.32], 0.55);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) b.tube([[w / 2 + 0.02, 0.12 + r * 0.19, -d / 2 + 0.6 + i * 0.2 + (r % 2) * 0.1], [w / 2 + 0.5, 0.12 + r * 0.19, -d / 2 + 0.6 + i * 0.2 + (r % 2) * 0.1]], [0.095, 0.095], { layer: 'bark', tint: '#6b5644' }, { seg: 6, caps: [null, { layer: 'rings', tint: '#b8935f' }] });
  } else {
    crate(b, [-w / 2 + 0.7, 0, d / 2 + 0.32], 0.5, 0.3);
    for (let i = 0; i < 4; i++) b.beam([w / 2 - 0.9 + i * 0.17, 0.05, d / 2 + 0.5], [w / 2 - 0.75 + i * 0.13, 2.3 - i * 0.2, d / 2 + 0.06], 0.16, 0.04, PLANK);
  }
}

export function barrel(b: Builder, at: V3, r: number, h: number): void {
  b.tube([0, 0.18, 0.5, 0.82, 1].map((t): V3 => [at[0], at[1] + t * h, at[2]]), [r * 0.84, r * 0.95, r, r * 0.95, r * 0.84], { ...PLANK, tint: '#8a6238' }, { seg: 12, caps: [null, { ...PLANK, tint: '#5c4128' }] });
  for (const t of [0.14, 0.38, 0.64, 0.88]) b.tube([[at[0], at[1] + t * h - 0.03, at[2]], [at[0], at[1] + t * h + 0.03, at[2]]], [r * (t > 0.3 && t < 0.7 ? 1.0 : 0.95) + 0.012, r * (t > 0.3 && t < 0.7 ? 1.0 : 0.95) + 0.012], IRON, { seg: 12 });
}

export function crate(b: Builder, at: V3, s: number, turn = 0): void {
  b.within(at, turn, () => {
    b.box([0, s / 2, 0], [s * 0.94, s * 0.94, s * 0.94], { ...PLANK, grain: 0 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box([(x * s) / 2 - x * 0.03, s / 2, (z * s) / 2 - z * 0.03], [0.08, s, 0.08], OAK);
    for (const y of [0.05, s - 0.05]) for (const z of [-1, 1]) b.box([0, y, (z * s) / 2 - z * 0.02], [s, 0.09, 0.06], { ...OAK, grain: 0 });
  });
}

export const HOUSES: Record<'left' | 'lived' | 'lived2', HouseLook> = {
  left: { lived: false, wall: { layer: 'plaster', tint: '#b3a78f', moss: 0.9 }, roof: SLATE },
  lived: { lived: true, wall: { layer: 'plaster', tint: '#d9c8a4', moss: 0.3 }, roof: { layer: 'shingle', tint: '#8c5a44', moss: 0.5 } },
  lived2: { lived: true, wall: { layer: 'plaster', tint: '#c9b59a', moss: 0.3 }, roof: { layer: 'shingle', tint: '#5d6a72', moss: 0.5 } },
};

/** The chapel beside the graves: stone, buttressed, with a slim spire. */
export function chapel(b: Builder, w: number, h: number, d: number): void {
  b.box([0, 0.35, 0], [w + 0.3, 0.7, d + 0.3], BLOCK, { bevel: 0.08 });
  for (const s of [1, -1]) b.within([0, 0, s * (d / 2 - 0.2)], 0, () => masonry(b, w, 0.4, () => h, [], STONE, 4));
  for (const s of [1, -1]) b.within([s * (w / 2 - 0.2), 0, 0], Math.PI / 2, () => masonry(b, d, 0.4, () => h, [], STONE, 4));
  const arch = (cx: number, y: number, r: number, t: number): [number, number][] => [[cx - r, y], [cx + r, y], [cx + r, y + t], [cx + r * 0.72, y + t + r * 0.8], [cx, y + t + r * 1.45], [cx - r * 0.72, y + t + r * 0.8], [cx - r, y + t]];
  for (const s of [1, -1]) {
    b.within([0, 0, 0], s > 0 ? 0 : Math.PI, () => {
      // pointed windows with a cold light in them
      for (const x of [-w * 0.3, w * 0.3]) {
        b.plate(arch(x, 2.2, 0.62, 2.3), d / 2 + 0.01, 0.12, BLOCK);
        b.plate(arch(x, 2.32, 0.46, 2.2), d / 2 + 0.05, 0.12, { layer: 'plaster', tint: '#6f8fd8', glow: 0.9 });
        b.box([x, 3.7, d / 2 + 0.13], [0.06, 3, 0.05], IRON, { bevel: 0.005 });
        for (const y of [2.9, 3.6, 4.3]) b.box([x, y, d / 2 + 0.13], [0.9, 0.05, 0.05], IRON, { bevel: 0.005 });
      }
      for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) {
        b.box([x, h * 0.36, d / 2 + 0.22], [0.6, h * 0.72, 0.6], STONE, { bevel: 0.05 });
        b.box([x, h * 0.75, d / 2 + 0.18], [0.66, 0.6, 0.6], BLOCK, { bevel: 0.05, rot: [0.5, 0, 0] });
      }
    });
  }
  b.plate(arch(0, 0.1, 0.95, 2), d / 2 + 0.03, 0.2, BLOCK);
  b.plate(arch(0, 0.12, 0.74, 1.9), d / 2 + 0.09, 0.2, { ...PLANK, tint: '#5b4030' });
  for (const y of [0.8, 1.9]) b.box([0, y, d / 2 + 0.21], [1.3, 0.08, 0.03], IRON);
  gable(b, w, d, h, d * 0.62, SLATE, 0.5, STONE);
  b.within([-w * 0.3, h + 1.2, 0], 0, () => {
    b.box([0, 1.4, 0], [2, 3.4, 2], STONE, { bevel: 0.05 });
    b.box([0, 3.15, 0], [2.3, 0.25, 2.3], BLOCK, { bevel: 0.06 });
    b.box([0, 5.4, 0], [2.2, 4.4, 2.2], { ...SLATE, grain: 1 }, { taper: 0.03, bevel: 0.02 });
    b.box([0, 7.9, 0], [0.07, 1, 0.07], IRON);
    b.tube([[-0.28, 8, 0], [0.28, 8, 0]], [0.035, 0.035], IRON, { seg: 6 });
    for (const s of [0, 1, 2, 3]) b.within([0, 0, 0], (s * Math.PI) / 2, () => b.plate(arch(0, 1.3, 0.36, 0.8), 1.0, 0.06, DARK));
  });
}

// ---------- Towers ----------

/** An abandoned watchtower: walls, floors of boards on beams, ramps, and what is left of its roof. */
export function tower(b: Builder, t: Tower, floors: { x0: number; x1: number; z0: number; z1: number; ya: number; yb: number }[]): void {
  const holes = (door: boolean): Hole[] => [
    ...[0, 1, 2].flatMap((f) => [-3.7, 3.7].map((at): Hole => ({ at, sill: f * 4 + 1.55, w: 0.95, h: 1.5 }))),
    ...(door ? [{ at: 0, sill: 0, w: 3.6, h: 3.2 }] : []),
  ];
  const crown = (phase: number) => (x: number) => t.h - 0.1 - 0.55 * Math.max(0, Math.sin(x * 1.3 + phase)) - (Math.floor((x + 40) / 0.62) % 2) * 0.32;
  for (const s of [1, -1]) {
    b.within([0, 0, (s * t.d) / 2], s > 0 ? 0 : Math.PI, () => {
      const list = holes(s > 0);
      masonry(b, t.w + 0.5, 0.5, crown(s * 2), list, STONE);
      for (const h of list) if (h.w < 2) surround(b, h, 0.5, BLOCK);
      if (s < 0) return;
      // the doorway: heavy posts and a lintel
      b.box([0, 3.42, 0], [4.6, 0.5, 0.66], { ...OAK, grain: 0 }, { bevel: 0.05 });
      for (const x of [-1.98, 1.98]) for (let y = 0; y < 3.1; y += 0.52) b.box([x, y + 0.26, 0], [b.between(0.36, 0.52), 0.5, 0.64], BLOCK, { bevel: 0.05 });
    });
    b.within([(s * t.w) / 2, 0, 0], Math.PI / 2, () => {
      masonry(b, t.d + 0.5, 0.5, crown(s + 5), [], STONE);
    });
  }
  // buttressed corners
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (let y = 0, k = 0; y < t.h - 0.8; y += 0.5, k++) b.box([(x * t.w) / 2 + x * 0.05, y + 0.25, (z * t.d) / 2 + z * 0.05], [k % 2 ? 0.75 : 1.05, 0.49, k % 2 ? 1.05 : 0.75], BLOCK, { bevel: 0.045 });
  // a stone course marks each floor on the outside
  for (const f of [4, 8]) {
    for (const s of [-1, 1]) {
      b.box([0, f - 0.1, s * (t.d / 2 + 0.27)], [t.w + 0.76, 0.26, 0.2], BLOCK, { bevel: 0.05 });
      b.box([s * (t.w / 2 + 0.27), f - 0.1, 0], [0.2, 0.26, t.d + 0.76], BLOCK, { bevel: 0.05 });
    }
  }
  for (const s of floors) {
    const [w, d, rise] = [s.x1 - s.x0, s.z1 - s.z0, s.yb - s.ya];
    const [cx, cy, cz] = [(s.x0 + s.x1) / 2 - t.x, (s.ya + s.yb) / 2, (s.z0 + s.z1) / 2 - t.z];
    const long = Math.hypot(d, rise);
    const tip = rise === 0 ? 0 : -Math.atan2(rise, d);
    b.box([cx, cy - 0.06, cz], [w, 0.12, long], { ...PLANK, grain: rise === 0 ? 2 : 0 }, { rot: [tip, 0, 0], bevel: 0 });
    b.within([cx, cy, cz], [tip, 0, 0], () => {
      if (rise === 0) for (let z = -d / 2 + 0.4; z < d / 2; z += 1.4) b.box([0, -0.24, z], [w, 0.24, 0.2], { ...OAK, grain: 0 });
      else {
        for (const x of [-1, 1]) b.box([(x * w) / 2 - x * 0.08, -0.2, 0], [0.16, 0.3, long], { ...OAK, grain: 2 });
        // slats to climb by
        for (let z = -long / 2 + 0.3; z < long / 2; z += 0.55) b.box([0, 0.025, z], [w - 0.3, 0.05, 0.09], { ...OAK, grain: 0 });
      }
    });
  }
  // bare rafters where the roof was
  for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) {
    b.beam([x, t.h - 0.15, -t.d / 2 - 0.5], [x + 0.1, t.h + 2.1, 0], 0.2, 0.24, OAK);
    if (x !== 2.2) b.beam([x, t.h - 0.15, t.d / 2 + 0.5], [x + 0.1, t.h + 2.1, 0], 0.2, 0.24, OAK);
  }
  b.beam([-5.4, t.h + 2.1, 0], [3.6, t.h + 2.05, 0], 0.24, 0.26, OAK);
  b.sheet(6, 4, (u, v) => [-5.8 + u * 4.4, t.h - 0.2 + v * 2.4, -(t.d / 2 + 0.6) * (1 - v)], SLATE, { uv: (u, v) => [u * 4.4, v * 6], toward: [0, 1, -1], under: 0.1, hole: (i, j) => i > 3 && (i + j) % 2 === 0 });
}

/** Loose beams and boards on the floor of a ruin. */
export function debris(b: Builder, r: Ruin): void {
  b.beam([r.w * 0.1, 0.12, -r.d * 0.42], [r.w * 0.36, 2.1, r.d * 0.05], 0.26, 0.24, OAK);
  b.beam([-r.w * 0.36, 0.14, r.d * 0.1], [-r.w * 0.2, 0.16, r.d * 0.42], 0.24, 0.22, OAK);
  for (let i = 0; i < 9; i++) b.box([b.between(-0.4, 0.4) * r.w, 0.04 + i * 0.004, b.between(-0.4, 0.4) * r.d], [0.22, 0.045, b.between(0.8, 1.9)], { ...PLANK, grain: 2 }, { rot: [0, b.rnd() * 3, b.between(-0.04, 0.04)] });
  for (let i = 0; i < 16; i++) {
    const s = b.between(0.08, 0.3);
    const a = b.rnd() * 6.28;
    b.rock([Math.cos(a) * r.w * b.between(0.24, 0.42), s * 0.3, Math.sin(a) * r.d * b.between(0.24, 0.42)], [s * 1.3, s * 0.8, s], BLOCK, { facet: 0.75 });
  }
}

// ---------- The school ----------

/** A curved roof between two rectangles: hipped, with corners that lift. */
function sweep(b: Builder, outer: [number, number], inner: [number, number], y: number, rise: number, lift: number, look: Look): void {
  const curve = (t: number) => t * 0.62 + t * t * 0.38;
  const at = (side: number, u: number, t: number): V3 => {
    const k = u * 2 - 1;
    const [ox, oz] = outer;
    const [ix, iz] = inner;
    const [hx, hz] = [ox + (ix - ox) * t, oz + (iz - oz) * t];
    const h = y + rise * curve(t) + lift * Math.abs(k) ** 5 * (1 - t) ** 2;
    if (side === 0) return [hx * k, h, hz];
    if (side === 1) return [hx, h, -hz * k];
    if (side === 2) return [-hx * k, h, -hz];
    return [-hx, h, hz * k];
  };
  const out: V3[] = [[0, 1, 1], [1, 1, 0], [0, 1, -1], [-1, 1, 0]];
  for (let s = 0; s < 4; s++) {
    const long = s % 2 ? outer[1] : outer[0];
    const run = s % 2 ? outer[0] - inner[0] : outer[1] - inner[1];
    b.sheet(20, 7, (u, t) => at(s, u, t), look, { uv: (u, t) => [(u * 2 - 1) * (s % 2 ? outer[1] + (inner[1] - outer[1]) * t : outer[0] + (inner[0] - outer[0]) * t), t * Math.hypot(run, rise)], toward: out[s], under: 0.16, underLook: { ...PLANK, tint: '#6b3a2a' }, even: true });
    // the row of round tile ends along the eaves, and the rafters under them
    const count = Math.round((long * 2) / 0.62);
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      const p = at(s, u, 0);
      const q = at(s, 0.5 + (u - 0.5) * 0.94, 0.42);
      b.rock([p[0], p[1] - 0.03, p[2]], [0.13, 0.13, 0.13], { ...look, layer: 'rock' }, { rough: 0, facet: 0 });
      b.beam([p[0] * 0.985, p[1] - 0.25, p[2] * 0.985], [q[0], q[1] - 0.26, q[2]], 0.1, 0.12, RED, 0);
    }
    // hips: a raised roll of tiles down each corner
    const hip = [0, 0.15, 0.35, 0.6, 0.85, 1].map((t): V3 => {
      const p = at(s, 1, t);
      return [p[0], p[1] + 0.09, p[2]];
    });
    b.tube(hip, [0.2, 0.18, 0.17, 0.16, 0.16, 0.16], { ...look, layer: 'rock' }, { seg: 7, caps: [GOLD, null] });
    const end = hip[0]!;
    b.tube([end, [end[0] * 1.012, end[1] + 0.3, end[2] * 1.012], [end[0] * 1.005, end[1] + 0.55, end[2] * 1.005]], [0.12, 0.08, 0.02], { ...look, layer: 'rock' }, { seg: 6 });
  }
  if (inner[0] > 0.2 && inner[1] < 0.2) {
    const top = y + rise;
    b.box([0, top + 0.2, 0], [inner[0] * 2 + 0.8, 0.46, 0.42], { ...look, layer: 'rock' }, { bevel: 0.08 });
    for (const s of [-1, 1]) b.tube([[s * (inner[0] + 0.3), top + 0.2, 0], [s * (inner[0] + 0.65), top + 0.7, 0], [s * (inner[0] + 0.35), top + 1.15, 0]], [0.26, 0.17, 0.04], GOLD, { seg: 8 });
  } else if (inner[0] <= 0.2) b.tube([[0, y + rise - 0.1, 0], [0, y + rise + 0.4, 0], [0, y + rise + 0.7, 0], [0, y + rise + 1.5, 0]], [0.36, 0.3, 0.14, 0.03], GOLD, { seg: 10 });
}

/** One hall of the school: a stone terrace, red posts, white walls, paper windows, one or two roofs. */
export function hall(b: Builder, s: Box, lit: 1 | -1 | 0, tiers: 1 | 2): void {
  const { w, d, h } = s;
  b.box([0, 0.2, 0], [w + 0.9, 0.4, d + 0.9], { layer: 'flag', tint: '#7f786c', moss: 0.6 }, { bevel: 0.06 });
  b.box([0, h / 2 + 0.2, 0], [w - 0.1, h - 0.2, d - 0.1], LIME, { bevel: 0 });
  const split = tiers === 2 ? h * 0.52 : h;
  for (const f of [0, 1, 2, 3]) {
    const [long, deep] = f % 2 ? [d, w / 2] : [w, d / 2];
    const bays = Math.max(3, Math.round(long / 3.1) | 1);
    const bay = long / bays;
    // the long sides that face the yard are the ones people see lit
    const bright = lit !== 0 && (f === (lit > 0 ? 0 : 2) || f % 2 === 1);
    b.within([0, 0, 0], (f * Math.PI) / 2, () =>
      b.within([0, 0, deep - 0.05], 0, () => {
        for (let i = 0; i <= bays; i++) {
          const x = -long / 2 + i * bay;
          b.tube([[x, 0.4, 0.08], [x, h, 0.08]], [0.21, 0.19], RED, { seg: 10 });
          b.tube([[x, 0.38, 0.08], [x, 0.62, 0.08]], [0.33, 0.26], BLOCK, { seg: 10 });
          for (const y of tiers === 2 ? [split, h] : [h]) {
            // brackets carrying the eaves
            b.box([x, y - 0.34, 0.24], [0.9, 0.18, 0.24], { ...RED, grain: 0 });
            b.box([x, y - 0.16, 0.36], [0.24, 0.2, 0.75], { ...RED, grain: 2 });
          }
        }
        for (const y of tiers === 2 ? [0.62, split - 0.55, h - 0.55] : [0.62, h - 0.55]) b.box([0, y, 0.06], [long, 0.24, 0.16], { ...RED, grain: 0 });
        for (let i = 0; i < bays; i++) {
          const x = -long / 2 + (i + 0.5) * bay;
          const rows: [number, number][] = tiers === 2 ? [[0.95, split - 1.75], [split + 1.7, h - split - 2.6]] : [[1.15, Math.min(3, h - 2.3)]];
          rows.forEach(([y, tall], r) => {
            if (tall < 0.7) return;
            const door = r === 0 && i === (bays - 1) / 2 && f === (lit >= 0 ? 0 : 2);
            const wide = bay - 0.75;
            b.box([x, y + tall / 2, 0.03], [wide, tall, 0.05], door ? { ...PLANK, tint: '#6b2f22' } : bright || r === 1 ? { ...LIT, tint: '#ffc98a', glow: 0.5 } : { layer: 'plaster', tint: '#c9b48e' }, { bevel: 0 });
            if (door) {
              for (const k of [-1, 1]) b.tube([[x + k * 0.22, y + tall * 0.45, 0.1], [x + k * 0.22, y + tall * 0.45 + 0.02, 0.16]], [0.1, 0.09], GOLD, { seg: 10, caps: [null, GOLD] });
              b.box([x, y + tall / 2, 0.07], [0.05, tall, 0.05], OAK);
              return;
            }
            // lattice over the paper
            const n = Math.max(2, Math.round(wide / 0.55));
            for (let k = 0; k <= n; k++) b.box([x - wide / 2 + (k * wide) / n, y + tall / 2, 0.075], [k % n ? 0.045 : 0.11, tall, 0.06], OAK, { bevel: 0.006 });
            const m = Math.max(2, Math.round(tall / 0.6));
            for (let k = 0; k <= m; k++) b.box([x, y + (k * tall) / m, 0.075], [wide, k % m ? 0.045 : 0.11, 0.06], { ...OAK, grain: 0 }, { bevel: 0.006 });
          });
        }
      }),
    );
  }
  if (tiers === 2) sweep(b, [w / 2 + 1.9, d / 2 + 1.9], [w / 2 - 0.1, d / 2 - 0.1], split - 0.1, 1.25, 0.5, TILE);
  const [a, c] = w >= d ? [w, d] : [d, w];
  b.within([0, 0, 0], w >= d ? 0 : Math.PI / 2, () => sweep(b, [a / 2 + 1.9, c / 2 + 1.9], [(a - c) / 2 + 0.01, 0.01], h - 0.12, c * 0.42 + 0.9, 0.75, TILE));
}

/** The bell tower: a tall shaft, an open loft, a bronze bell. */
export function bellTower(b: Builder, s: Box): void {
  const { w, d, h } = s;
  const loft = h - 5;
  b.box([0, 0.25, 0], [w + 0.9, 0.5, d + 0.9], { layer: 'flag', tint: '#7f786c', moss: 0.6 }, { bevel: 0.06 });
  b.box([0, 2.6, 0], [w, 5, d], STONE, { taper: 0.96, bevel: 0.06 });
  b.box([0, (5 + loft) / 2, 0], [w - 0.5, loft - 5, d - 0.5], LIME, { bevel: 0 });
  for (const f of [0, 1, 2, 3]) {
    b.within([0, 0, 0], (f * Math.PI) / 2, () => {
      for (const x of [-w / 2 + 0.35, -w / 6, w / 6, w / 2 - 0.35]) b.box([x, (5 + loft) / 2, d / 2 - 0.23], [0.3, loft - 5, 0.2], RED);
      for (const y of [5.2, 8.4, 11.6, loft - 0.2]) b.box([0, y, d / 2 - 0.2], [w - 0.2, 0.3, 0.26], { ...RED, grain: 0 });
      for (const y of [6.8, 10, 13.1]) {
        b.box([0, y, d / 2 - 0.22], [1.7, 1.6, 0.05], { ...LIT, tint: '#ffc98a', glow: 0.5 }, { bevel: 0 });
        for (let k = -2; k <= 2; k++) b.box([k * 0.4, y, d / 2 - 0.18], [0.05, 1.6, 0.06], OAK, { bevel: 0.005 });
      }
      // the loft's posts and rail
      for (const x of [-w / 2 + 0.45, w / 2 - 0.45]) b.tube([[x, loft, d / 2 - 0.45], [x, h, d / 2 - 0.45]], [0.24, 0.21], RED, { seg: 10 });
      b.box([0, loft + 1, d / 2 - 0.4], [w - 0.8, 0.14, 0.14], { ...RED, grain: 0 });
      for (let x = -w / 2 + 0.9; x < w / 2 - 0.6; x += 0.5) b.box([x, loft + 0.5, d / 2 - 0.4], [0.08, 1, 0.08], RED);
    });
  }
  sweep(b, [w / 2 + 1.2, d / 2 + 1.2], [w / 2 - 0.2, d / 2 - 0.2], loft - 0.9, 0.9, 0.4, TILE);
  b.box([0, loft + 0.02, 0], [w - 0.3, 0.12, d - 0.3], { ...PLANK, grain: 0 });
  b.beam([-w / 2 + 0.3, h - 0.5, 0], [w / 2 - 0.3, h - 0.5, 0], 0.34, 0.34, OAK);
  b.tube([0, 0.12, 0.5, 1.2, 1.65, 1.75].map((y): V3 => [0, h - 2.75 + y, 0]), [1.02, 0.98, 0.84, 0.74, 0.5, 0.12], { layer: 'iron', tint: '#b98a45' }, { seg: 18 });
  b.tube([[0, h - 1.05, 0], [0, h - 0.5, 0]], [0.09, 0.09], IRON, { seg: 6 });
  sweep(b, [w / 2 + 1.8, d / 2 + 1.8], [0.05, 0.05], h - 0.1, 4.4, 0.8, TILE);
}

/** A red gate: two leaning posts on stone shoes under a curved beam. `drop` lets the posts reach down to a sloping stair. */
export function gate(b: Builder, half: number, tall: number, drop = 0): void {
  for (const s of [-1, 1]) {
    const x = s * half;
    b.tube([[x * 1.02, -drop, 0], [x, 0, 0], [x * 0.985, tall, 0]], [0.36, 0.34, 0.28], RED, { seg: 12 });
    b.tube([[x * 1.01, -drop - 0.1, 0], [x * 1.01, 0.5, 0], [x * 1.01, 0.62, 0]], [0.5, 0.46, 0.38], BLOCK, { seg: 12 });
    b.tube([[x, tall - 0.16, 0], [x, tall + 0.05, 0]], [0.4, 0.44], { ...IRON, tint: '#2c2d36' }, { seg: 12 });
    b.tube([[x, tall * 0.8 - 0.22, 0], [x, tall * 0.8 + 0.2, 0]], [0.325, 0.32], { ...IRON, tint: '#2c2d36' }, { seg: 12 });
  }
  const bar = (y: number, over: number, thick: number, deep: number, curve: number, look: Look) =>
    b.sheet(14, 1, (u, t) => { const k = u * 2 - 1; return [k * (half + over), y + curve * k * k * k * k + (t - 0.5) * thick, deep / 2]; }, look, { uv: (u, t) => [t * thick, u * (half + over) * 2], toward: [0, 0, 1], under: deep, even: true })
      .sheet(14, 1, (u, t) => { const k = u * 2 - 1; return [k * (half + over), y + curve * k * k * k * k + thick / 2, (t - 0.5) * deep]; }, look, { uv: (u, t) => [t * deep, u * (half + over) * 2], toward: [0, 1, 0], under: thick, even: true });
  bar(tall + 0.24, 1.35, 0.42, 0.62, 0.34, RED);
  bar(tall + 0.56, 1.6, 0.24, 0.98, 0.42, { layer: 'rock', tint: '#31343f' });
  b.box([0, tall * 0.8, 0], [half * 2 + 1.1, 0.4, 0.3], { ...RED, grain: 0 }, { bevel: 0.03 });
  b.box([0, tall * 0.9 + 0.06, 0], [0.34, tall * 0.17, 0.26], RED);
  for (const s of [-1, 1]) {
    b.tube([[s * half * 0.55, tall * 0.8 - 0.2, 0], [s * half * 0.55, tall * 0.8 - 0.55, 0]], [0.018, 0.018], IRON, { seg: 4 });
    lantern(b, [s * half * 0.55, tall * 0.8 - 0.95, 0], 1.25);
  }
}

// ---------- Small things ----------

/** A street lamp: a post with a bracket, the light hanging from it. */
export function lamp(b: Builder): void {
  b.box([0, 0.12, 0], [0.46, 0.26, 0.46], BLOCK, { bevel: 0.05 });
  b.box([0, 1.75, 0], [0.15, 3.3, 0.15], OAK, { taper: 0.8 });
  b.beam([0, 3.2, 0], [0.62, 3.42, 0], 0.09, 0.1, OAK);
  b.beam([0.02, 2.75, 0], [0.42, 3.3, 0], 0.07, 0.08, OAK);
  b.tube([[0.55, 3.38, 0], [0.55, 3.18, 0]], [0.015, 0.015], IRON, { seg: 4 });
  lantern(b, [0.55, 2.82, 0], 1.1);
  b.box([0, 3.45, 0], [0.24, 0.1, 0.24], IRON, { taper: 0.4 });
}

/** A headstone; there are four shapes. */
export function headstone(b: Builder, kind: number, h: number): void {
  const look: Look = { layer: 'hewn', tint: ['#8d8f9a', '#7d808c', '#98948e', '#85888f'][kind % 4]!, moss: 1 };
  b.box([0, 0.06, 0.04], [1.06, 0.16, 0.52], look, { bevel: 0.05 });
  if (kind === 0) {
    const top: [number, number][] = Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI) * 0.4, h - 0.4 + Math.sin((i / 8) * Math.PI) * 0.4]);
    b.plate([[-0.4, 0], [0.4, 0], ...top], 0, 0.2, look);
    b.plate([[-0.3, 0.3], [0.3, 0.3], ...top.map(([x, y]): [number, number] => [x * 0.75, h - 0.4 + (y - h + 0.4) * 0.75])], 0.1, 0.04, { ...look, tint: '#6d707c' });
  } else if (kind === 1) {
    b.box([0, h * 0.52, 0], [0.2, h * 1.05, 0.18], look, { bevel: 0.03 });
    b.box([0, h * 0.74, 0], [0.72, 0.2, 0.17], look, { bevel: 0.03 });
    b.box([0, 0.24, 0], [0.5, 0.26, 0.36], look, { bevel: 0.05 });
  } else if (kind === 2) {
    // snapped across, its upper half fallen against it
    b.plate([[-0.42, 0], [0.42, 0], [0.42, h * 0.62], [0.12, h * 0.48], [-0.12, h * 0.66], [-0.42, h * 0.5]], 0, 0.2, look);
    b.box([0.12, 0.17, 0.42], [0.76, 0.14, 0.46], look, { bevel: 0.05, rot: [0.18, 0.4, 0.06] });
  } else {
    b.box([0, h * 0.46, 0], [0.5, h * 0.92, 0.3], look, { taper: 0.72, bevel: 0.04 });
    b.box([0, h * 0.95, 0], [0.42, 0.22, 0.26], look, { taper: 0.15, bevel: 0.01 });
  }
}

/** The graveyard's gate: two stone piers and an iron arch. */
export function graveGate(b: Builder): void {
  for (const s of [-1, 1]) {
    b.box([s * 2, 0.25, 0], [0.95, 0.5, 0.95], BLOCK, { bevel: 0.06 });
    b.box([s * 2, 1.75, 0], [0.66, 2.7, 0.66], STONE, { bevel: 0.05 });
    b.box([s * 2, 3.14, 0], [0.92, 0.2, 0.92], BLOCK, { bevel: 0.05 });
    b.rock([s * 2, 3.5, 0], [0.3, 0.32, 0.3], BLOCK, { rough: 0.12, facet: 0.1, detail: 2 });
  }
  for (const [y, k] of [[3.05, 1.05], [2.7, 0.92]] as const) {
    b.tube(Array.from({ length: 11 }, (_, i): V3 => { const a = (i / 10) * Math.PI; return [Math.cos(a) * 1.72, y + Math.sin(a) * k, 0]; }), Array(11).fill(0.045) as number[], IRON, { seg: 6 });
  }
  for (let i = 1; i < 10; i++) {
    const a = (i / 10) * Math.PI;
    b.beam([Math.cos(a) * 1.72, 2.7 + Math.sin(a) * 0.92, 0], [Math.cos(a) * 1.72, 3.05 + Math.sin(a) * 1.05 + 0.22, 0], 0.03, 0.03, IRON, 0.004);
  }
  // one leaf of the gate still hangs, thrown wide
  b.within([-1.66, 0, 0], -1.15, () => {
    for (let i = 0; i < 8; i++) b.box([0.1 + i * 0.21, 1.15, 0], [0.035, 2 + Math.sin(i * 0.5) * 0.24, 0.035], IRON, { bevel: 0.005 });
    for (const y of [0.35, 1.9]) b.box([0.84, y, 0], [1.6, 0.06, 0.05], IRON, { bevel: 0.008 });
  });
}

/** A standing stone carved for a seal. `h` is its height. */
export function menhir(b: Builder, h: number, w: number, seed: number): void {
  const look: Look = { layer: 'rock', tint: '#7a7d90', moss: 0.8 };
  b.sheet(12, 8, (u, t) => {
    const a = -u * Math.PI * 2;
    const n = 1 + (Math.sin(a * 3 + seed) * 0.5 + Math.sin(a * 5 + t * 7 + seed) * 0.5) * 0.12;
    const k = (t > 0.94 ? 0 : 1 - t * 0.34) * n;
    return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6 * w * k + Math.sin(seed) * t * 0.12, Math.min(1, t * 1.04) * h - 0.05, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.6 * w * 0.55 * k];
  }, look, { uv: (u, t) => [u * w * 5, t * h] });
}

/** A chest's body and its lid (hinged along its back edge). */
export function chestBody(b: Builder): void {
  const wood: Look = { layer: 'plank', tint: '#8a5a34', grain: 0 };
  const trim: Look = { layer: 'iron', tint: '#b08a48' };
  b.box([0, 0.32, 0], [0.98, 0.5, 0.62], wood, { bevel: 0.02 });
  b.box([0, 0.05, 0], [1.06, 0.1, 0.7], { ...OAK, grain: 0 }, { bevel: 0.02 });
  for (const x of [-0.49, 0.49]) for (const z of [-0.31, 0.31]) b.box([x, 0.32, z], [0.09, 0.56, 0.09], trim);
  for (const x of [-0.2, 0.2]) b.box([x, 0.32, 0], [0.07, 0.53, 0.66], trim, { bevel: 0.01 });
  b.box([0, 0.56, 0], [1.03, 0.05, 0.67], trim, { bevel: 0.01 });
  b.box([0, 0.46, 0.33], [0.2, 0.22, 0.05], trim);
  for (const s of [-1, 1]) b.tube(Array.from({ length: 6 }, (_, i): V3 => [s * (0.53 + Math.sin((i / 5) * Math.PI) * 0.07), 0.38, -0.12 + i * 0.048]), Array(6).fill(0.016) as number[], IRON, { seg: 5 });
}
export function chestLid(b: Builder): void {
  const wood: Look = { layer: 'plank', tint: '#94633a' };
  const trim: Look = { layer: 'iron', tint: '#b08a48' };
  const arc = (w: number, r: number, look: Look, x: number) => b.sheet(2, 9, (u, t) => [x + (u - 0.5) * w, Math.sin(t * Math.PI) * r * 0.82, 0.325 - Math.cos(t * Math.PI) * r], look, { uv: (u, t) => [t * 1.1, u * w], toward: [0, 1, 0], under: 0.03 });
  arc(1, 0.32, wood, 0);
  for (const x of [-0.47, -0.2, 0.2, 0.47]) arc(0.08, 0.342, trim, x);
  for (const s of [-1, 1]) b.within([s * 0.49, 0, 0.325], Math.PI / 2, () => b.plate(Array.from({ length: 9 }, (_, i): [number, number] => [Math.cos((i / 8) * Math.PI) * 0.32, Math.sin((i / 8) * Math.PI) * 0.32 * 0.82]), 0, 0.03, wood));
  b.box([0, 0.0, 0.66], [0.16, 0.16, 0.04], trim);
}

// ---------- Nests ----------

export type NestKind = 'wood' | 'stone' | 'shrine';
const NEST: Record<NestKind, { body: Look; roof: Look; frame: Look }> = {
  wood: { body: { layer: 'plank', tint: '#7a5634', moss: 0.3 }, roof: { layer: 'shingle', tint: '#5a4632', moss: 0.9 }, frame: { layer: 'timber', tint: '#54391f' } },
  stone: { body: { layer: 'hewn', tint: '#3a3542' }, roof: { layer: 'rock', tint: '#2a2632' }, frame: { layer: 'iron', tint: '#3a2228' } },
  shrine: { body: { layer: 'plank', tint: '#8a3a2a' }, roof: { layer: 'tile', tint: '#4a5468', moss: 0.5 }, frame: { layer: 'timber', tint: '#5a261c' } },
};

/** A sealed nest without its doors: a post, a little house with an open front, a pitched roof. The box floor is at y = 1.5. */
export function nestBody(b: Builder, kind: NestKind): void {
  const { body, roof, frame } = NEST[kind];
  // a foot of stones, a post with braces
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28;
    b.rock([Math.cos(a) * 0.32, 0.06, Math.sin(a) * 0.32], [0.17, 0.14, 0.15], { layer: 'hewn', tint: kind === 'stone' ? '#3a3542' : '#8f8678', moss: 0.8 }, { facet: 0.6 });
  }
  b.tube([[0, 0, 0], [0.02, 0.8, 0], [0, 1.5, 0]], [0.13, 0.1, 0.11], { ...frame, layer: kind === 'stone' ? 'rock' : 'bark' }, { seg: 8, bump: [0.1, 3] });
  for (const s of [-1, 1]) b.beam([0, 1.12, 0], [s * 0.3, 1.5, 0], 0.07, 0.07, frame);
  b.within([0, 1.5, 0], 0, () => {
    b.box([0, 0.02, 0.02], [0.92, 0.08, 0.86], { ...frame, grain: 0 });
    b.box([0, 0.4, -0.33], [0.78, 0.72, 0.05], body);
    for (const x of [-1, 1]) {
      b.box([x * 0.38, 0.4, 0], [0.05, 0.72, 0.66], body);
      for (const z of [-0.33, 0.33]) b.box([x * 0.39, 0.4, z], [0.09, 0.78, 0.09], frame);
    }
    b.box([0, 0.77, 0.34], [0.84, 0.08, 0.08], { ...frame, grain: 0 });
    // black within
    b.box([0, 0.4, -0.29], [0.7, 0.7, 0.02], DARK, { bevel: 0 });
    for (const z of [-0.34, 0.34]) b.plate([[-0.41, 0.78], [0.41, 0.78], [0, 1.1]], z, 0.05, body);
    for (const s of [-1, 1]) {
      b.sheet(5, 4, (u, t) => [s * (0.62 * (1 - t)), 0.68 + t * 0.49 + 0.05 * (1 - t) ** 3, (u - 0.5) * 1.02], roof, { uv: (u, t) => [u * 1.6, t * 1.2], toward: [s, 1, 0], under: 0.05, underLook: frame });
      for (const z of [-0.51, 0.51]) b.beam([s * 0.62, 0.7, z], [0, 1.17, z], 0.05, 0.08, frame);
    }
    b.tube([[0, 1.18, -0.54], [0, 1.18, 0.54]], [0.05, 0.05], kind === 'shrine' ? GOLD : frame, { seg: 7, caps: [frame, frame] });
    b.tube([[0, 0.14, 0.42], [0, 0.14, 0.62]], [0.025, 0.022], frame, { seg: 6 });
    if (kind === 'stone') for (const x of [-1, 1]) for (const z of [-1, 1]) b.tube([[x * 0.44, 0.75, z * 0.4], [x * 0.55, 0.95, z * 0.5], [x * 0.52, 1.2, z * 0.48]], [0.06, 0.04, 0.008], IRON, { seg: 6 });
    if (kind === 'shrine') lantern(b, [0.58, 0.42, 0.38], 0.5);
  });
}

/** One door of a nest, hinged at x = 0 and reaching towards `dir`; half of the round hole is painted by the caller. */
export function nestDoor(b: Builder, kind: NestKind, dir: 1 | -1): void {
  const { body, frame } = NEST[kind];
  b.box([dir * 0.18, 0, 0], [0.355, 0.68, 0.035], body);
  for (const y of [-0.27, 0.27]) b.box([dir * 0.16, y, 0.022], [0.3, 0.05, 0.015], { ...frame, layer: 'iron', tint: '#4a4c55' }, { bevel: 0.004 });
}

/** One upthrust slab of the arena wall, torn out of the ground. */
export function slab(b: Builder, h: number, seed: number): void {
  const look: Look = { layer: 'rock', tint: '#6f5a46', moss: 0.2 };
  b.sheet(12, 9, (u, t) => {
    const a = -u * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const n = 1 + Math.sin(a * 3 + seed + t * 4) * 0.12 + Math.sin(a * 7 + seed * 2 + t * 9) * 0.07;
    const k = (t > 0.97 ? 0.15 : 1 - t * 0.32) * n;
    return [Math.sign(c) * Math.abs(c) ** 0.55 * 1.42 * k + Math.sin(seed + t * 3) * 0.12, t * h * (1 + Math.sin(a * 2 + seed) * 0.07), Math.sign(s) * Math.abs(s) ** 0.55 * 0.7 * k];
  }, look, { uv: (u, t) => [u * 4.2, t * h], even: true });
  for (let i = 0; i < 5; i++) {
    const r = b.between(0.18, 0.46);
    b.rock([b.between(-1.3, 1.3), r * 0.3, (i % 2 ? 1 : -1) * b.between(0.7, 1.15)], [r, r * 0.8, r], look, { facet: 0.7 });
  }
}
