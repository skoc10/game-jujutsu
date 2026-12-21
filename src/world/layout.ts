import { quests } from '../data/quests';
import { traps } from '../data/traps';

/** An axis-aligned footprint. x/z are the centre; w spans x, d spans z. */
export interface Box {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** 'wall' boxes are the thin walls of a ruin; 'solid' ones are whole buildings. */
  kind?: 'solid' | 'wall';
}

export interface Circle {
  x: number;
  z: number;
  r: number;
}

export interface Point {
  x: number;
  z: number;
}

/** The playable area is a square from -WORLD_HALF to +WORLD_HALF on both axes. */
export const WORLD_HALF = 140;
export const PLAYER_RADIUS = 0.5;
export const EYE_HEIGHT = 1.7;

/** Yaw 0 looks down the -z axis (north). The player starts in the southern meadow. */
export const START = { x: 0, z: 62, yaw: 0 };

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Deterministic 0..1 noise from two numbers, so the world is the same every run. */
export function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ---------- The abandoned village ----------

export interface Ruin {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** Side with the doorway: n = -z, s = +z, e = +x, w = -x. */
  open: 'n' | 's' | 'e' | 'w';
  /** Walls still stand to their full height (the towers). */
  intact?: boolean;
}

/** Roofless houses you can walk into. Each hides a trap. */
export const ruins: Ruin[] = [
  { x: -14, z: 32, w: 9, d: 8, h: 5, open: 's' },
  { x: 14, z: 36, w: 9, d: 8, h: 5, open: 'w' },
  { x: -10, z: 10, w: 9, d: 8, h: 6, open: 'e' },
  { x: 14, z: 12, w: 10, d: 8, h: 5, open: 's' },
  { x: 2, z: -10, w: 9, d: 9, h: 6, open: 'n' },
  // Kül Köyü, the burnt village in the south-west
  { x: -108, z: -84, w: 9, d: 8, h: 5, open: 'e' },
  { x: -90, z: -78, w: 9, d: 8, h: 5, open: 's' },
  { x: -92, z: -98, w: 10, d: 8, h: 6, open: 'n' },
  // lone ruins far from any village
  { x: 60, z: 112, w: 9, d: 8, h: 5, open: 's' },
  { x: 110, z: -60, w: 9, d: 8, h: 6, open: 's' },
  { x: -110, z: 50, w: 9, d: 8, h: 6, open: 's' },
  { x: 20, z: -110, w: 9, d: 8, h: 6, open: 's' },
];

/** The other settlements, for the map and for keeping the forest out of them. */
export const villages = [
  { name: 'Terk Edilmiş Köy', x: 2, z: 18, r: 30 },
  { name: 'Sisli Köy', x: 100, z: 80, r: 24 },
  { name: 'Kül Köyü', x: -100, z: -92, r: 26 },
  { name: 'Cücesi Okulu', x: -44, z: 112, r: 24 },
];

const WALL = 0.5;
const DOOR = 3.6;

/** Four walls with a doorway in the open side; the side walls have crumbled lower. */
function ruinWalls(r: Ruin): Box[] {
  const walls: Box[] = [];
  const side = (name: Ruin['open'], height: number) => {
    const alongX = name === 'n' || name === 's';
    const length = alongX ? r.w : r.d;
    const cx = name === 'e' ? r.x + r.w / 2 : name === 'w' ? r.x - r.w / 2 : r.x;
    const cz = name === 's' ? r.z + r.d / 2 : name === 'n' ? r.z - r.d / 2 : r.z;
    const piece = (offset: number, len: number): Box =>
      alongX
        ? { x: cx + offset, z: cz, w: len, d: WALL, h: height, kind: 'wall' }
        : { x: cx, z: cz + offset, w: WALL, d: len, h: height, kind: 'wall' };
    if (name !== r.open) return walls.push(piece(0, length + WALL));
    const stub = (length - DOOR) / 2;
    walls.push(piece(-(DOOR + stub) / 2, stub), piece((DOOR + stub) / 2, stub));
  };
  const opposite = { n: 's', s: 'n', e: 'w', w: 'e' } as const;
  (['n', 's', 'e', 'w'] as const).forEach((name) =>
    side(name, r.intact || name === opposite[r.open] ? r.h : name === r.open ? r.h * 0.9 : r.h * 0.7),
  );
  return walls;
}

/** Sisli Köy: houses people still live in. Lamps burn in the windows. */
export const lived: Box[] = [
  { x: 88, z: 70, w: 8, d: 7, h: 6, kind: 'solid' },
  { x: 112, z: 70, w: 8, d: 7, h: 7, kind: 'solid' },
  { x: 86, z: 92, w: 7, d: 8, h: 6, kind: 'solid' },
  { x: 114, z: 92, w: 9, d: 7, h: 6, kind: 'solid' },
  { x: 100, z: 98, w: 8, d: 6, h: 8, kind: 'solid' },
];

/** A table of rock with a flight of stairs or a ramp up its south or north face. */
export interface Peak {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  h: number;
  /** The way up: `foot` is the z where it meets the ground, `top` where it meets the table. */
  stairs: { x0: number; x1: number; foot: number; top: number };
}

/** The great mountain Cücesi Okulu stands on: a long stair climbs its south face. */
export const SCHOOL_PEAK: Peak = { x0: -78, x1: -10, z0: 92, z1: 140, h: 16, stairs: { x0: -49, x1: -39, foot: 52, top: 92 } };
/** Kartal Tepesi in the east; in the Buz Diyarı it freezes into a glacier. Its ramp comes down the south side. */
export const ICE_PEAK: Peak = { x0: 94, x1: 126, z0: -32, z1: -8, h: 10, stairs: { x0: 106, x1: 114, foot: 16, top: -8 } };
export const peaks: Peak[] = [SCHOOL_PEAK, ICE_PEAK];

/** Cücesi Okulu, on top of the mountain: the great hall, two wings, a bell tower and a dormitory around a wide yard. */
export const school: Box[] = [
  { x: -44, z: 125, w: 36, d: 10, h: 12, kind: 'solid' },
  { x: -68, z: 108, w: 8, d: 18, h: 7, kind: 'solid' },
  { x: -20, z: 108, w: 8, d: 18, h: 7, kind: 'solid' },
  { x: -70, z: 128, w: 8, d: 8, h: 20, kind: 'solid' },
  { x: -18, z: 128, w: 8, d: 8, h: 9, kind: 'solid' },
];
export const SCHOOL_GATE = { x: -44, z: 94 };

/** Buildings that are still standing: boarded up, no way in. */
export const solids: Box[] = [
  { x: 26, z: -2, w: 8, d: 8, h: 11, kind: 'solid' },
  { x: -22, z: -4, w: 7, d: 7, h: 6, kind: 'solid' },
  { x: 58, z: -27, w: 8, d: 6, h: 9, kind: 'solid' }, // the chapel
  ...lived,
  ...school,
];

// ---------- Abandoned towers: three floors joined by ramps ----------

export const FLOOR_HEIGHT = 4;

export interface Tower {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

export const towers: Tower[] = [
  { x: 30, z: 28, w: 12, d: 10, h: FLOOR_HEIGHT * 3 },
  { x: -34, z: 26, w: 12, d: 10, h: FLOOR_HEIGHT * 3 },
];

/** A walkable patch above the ground. Height runs from `ya` at z0 to `yb` at z1 (equal for a flat floor). */
export interface Surface {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  ya: number;
  yb: number;
  /** Solid rock all the way down: nothing walks under it. */
  solid?: boolean;
}

function towerSurfaces(t: Tower): Surface[] {
  const F = FLOOR_HEIGHT;
  const [w0, w1] = [t.x - t.w / 2 + 0.25, t.x + t.w / 2 - 0.25];
  const [d0, d1] = [t.z - t.d / 2, t.z + t.d / 2];
  const [rampTop, rampFoot] = [t.z - 2.5, t.z + 3.5];
  const [west, east] = [t.x - 3.5, t.x + 3.5];
  return [
    // ground → first floor, climbing north along the west wall
    { x0: w0, x1: west, z0: rampTop, z1: rampFoot, ya: F, yb: 0 },
    { x0: w0, x1: west, z0: d0, z1: rampTop, ya: F, yb: F },
    { x0: west, x1: w1, z0: d0, z1: d1, ya: F, yb: F },
    // first → second floor, climbing south along the east wall
    { x0: east, x1: w1, z0: rampTop, z1: rampFoot, ya: F, yb: F * 2 },
    { x0: east, x1: w1, z0: rampFoot, z1: d1, ya: F * 2, yb: F * 2 },
    { x0: w0, x1: east, z0: d0, z1: d1, ya: F * 2, yb: F * 2 },
  ];
}

/** Fallen trunks lying across the meadows and roads: too high to step over, low enough to jump. */
export const LOG_HEIGHT = 0.9;
export const logs: { x: number; z: number; length: number; alongX: boolean }[] = [
  { x: 6, z: 54, length: 6, alongX: true },
  { x: -8, z: 46, length: 5, alongX: true },
  { x: 20, z: 48, length: 5, alongX: false },
  { x: -20, z: 58, length: 6, alongX: true },
  { x: 30, z: 60, length: 5, alongX: true },
  { x: 40, z: 22, length: 6, alongX: false },
  { x: -22, z: -20, length: 6, alongX: true },
  { x: 30, z: -20, length: 5, alongX: true },
  { x: 56, z: 52, length: 6, alongX: true },
  { x: -20, z: 78, length: 6, alongX: true },
  { x: 80, z: 62, length: 6, alongX: false },
  { x: -70, z: -40, length: 6, alongX: true },
];
const logSurface = (l: (typeof logs)[number]): Surface => {
  const hx = l.alongX ? l.length / 2 : 0.45;
  const hz = l.alongX ? 0.45 : l.length / 2;
  return { x0: l.x - hx, x1: l.x + hx, z0: l.z - hz, z1: l.z + hz, ya: LOG_HEIGHT, yb: LOG_HEIGHT };
};

const peakSurfaces = (p: Peak): Surface[] => {
  const st = p.stairs;
  const up = st.foot < st.top;
  return [
    { x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, ya: p.h, yb: p.h, solid: true },
    { x0: st.x0, x1: st.x1, z0: Math.min(st.foot, st.top), z1: Math.max(st.foot, st.top), ya: up ? 0 : p.h, yb: up ? p.h : 0, solid: true },
  ];
};

export const surfaces: Surface[] = [...towers.flatMap(towerSurfaces), ...logs.map(logSurface), ...peaks.flatMap(peakSurfaces)];

/** True on a peak or its stairs: no trees grow there and no blight climbs it. */
export function onPeak(p: Point, pad = 0): boolean {
  return peaks.some((k) => {
    const st = k.stairs;
    const inTable = p.x > k.x0 - pad && p.x < k.x1 + pad && p.z > k.z0 - pad && p.z < k.z1 + pad;
    const inStairs = p.x > st.x0 - pad && p.x < st.x1 + pad && p.z > Math.min(st.foot, st.top) - pad && p.z < Math.max(st.foot, st.top) + pad;
    return inTable || inStairs;
  });
}

/** How high you can step up without a ramp. */
export const STEP_UP = 0.7;
const BODY_HEIGHT = 1.9;

const heightAt = (s: Surface, z: number) => s.ya + ((s.yb - s.ya) * (z - s.z0)) / (s.z1 - s.z0);
const over = (s: Surface, p: Point) => p.x >= s.x0 && p.x <= s.x1 && p.z >= s.z0 && p.z <= s.z1;

/** The floor under a player standing at `p` whose feet are at height `y`: the highest surface they can step onto. */
export function floorHeight(p: Point, y: number, list: Surface[] = surfaces): number {
  let best = 0;
  for (const s of list) {
    if (!over(s, p)) continue;
    const h = heightAt(s, p.z);
    if (h <= y + STEP_UP && h > best) best = h;
  }
  return best;
}

/** True when something at `p` is too high to step onto but too low to walk under (the side of a ramp, a floor edge). */
export function blockedBySurface(p: Point, y: number, list: Surface[] = surfaces): boolean {
  return list.some((s) => {
    if (!over(s, p)) return false;
    const h = heightAt(s, p.z);
    return h > y + STEP_UP && (s.solid || h < y + BODY_HEIGHT);
  });
}

// ---------- Chests ----------

export interface Chest extends Point {
  id: string;
  /** Height of the floor it stands on. */
  y: number;
}

export const chests: Chest[] = [
  ...towers.flatMap((t, i) => [
    { id: `chest-tower${i}-1`, x: t.x + 1, z: t.z - 3.6, y: FLOOR_HEIGHT },
    { id: `chest-tower${i}-2`, x: t.x - 4.3, z: t.z + 3.4, y: FLOOR_HEIGHT * 2 },
  ]),
  { id: 'chest-graves', x: 61, z: 3, y: 0 },
  { id: 'chest-forest', x: -62, z: 40, y: 0 },
  // one inside each lone ruin
  { id: 'chest-east', x: 110, z: -62, y: 0 },
  { id: 'chest-west', x: -110, z: 48, y: 0 },
  { id: 'chest-north', x: 20, z: -112, y: 0 },
];

export const CHEST_REACH = 2.2;

/** The closest unopened chest within reach, on the player's own floor. */
export function chestInReach(p: Point, y: number, opened: readonly string[]): Chest | undefined {
  return chests.find((c) => !opened.includes(c.id) && Math.abs(c.y - y) < 1.5 && distance(c, p) <= CHEST_REACH);
}

export const buildings: Box[] = [
  ...solids,
  ...ruins.flatMap(ruinWalls),
  ...towers.flatMap((t) => ruinWalls({ ...t, open: 's', intact: true })),
];

// ---------- The graveyard ----------

export const graveyard = { x: 48, z: -8, w: 26, d: 22 };

/** Rows of headstones; a few are missing. */
export const graves: Point[] = [];
for (let gx = 38; gx <= 58; gx += 4) {
  for (let gz = -16; gz <= 0; gz += 4) {
    if (hash(gx, gz) > 0.12) graves.push({ x: gx, z: gz });
  }
}
const graveBoxes: Box[] = graves.map((g) => ({ x: g.x, z: g.z, w: 0.9, d: 0.35, h: 1.1 }));

// ---------- The forest ----------

/** Spots the forest must leave open: objectives, battle sites, traps, and the paths between them. */
const clearings: Circle[] = [
  { ...START, r: 10 },
  ...quests.flatMap((q) => [...q.objective.items.map((i) => ({ x: i.x, z: i.z, r: 5 })), { x: q.site.x, z: q.site.z, r: 8 }]),
  ...traps.map((t) => ({ x: t.x, z: t.z, r: 6 })),
  ...towers.map((t) => ({ x: t.x, z: t.z + 4, r: 12 })),
  ...chests.map((c) => ({ x: c.x, z: c.z, r: 4 })),
  ...villages.slice(1).map((v) => ({ x: v.x, z: v.z, r: v.r })),
  ...ruins.slice(5).map((r) => ({ x: r.x, z: r.z + 4, r: 11 })),
  ...traps.filter((t) => t.guardian).map((t) => ({ x: t.x, z: t.z, r: 14 })),
  ...traps.map((t) => ({ x: t.x, z: t.z, r: 7 })),
];

/** Dirt tracks cut through the forest to the far objectives. */
export const paths: [Point, Point][] = [
  [{ x: -20, z: 10 }, { x: -48, z: -10 }],
  [{ x: -30, z: 6 }, { x: -38, z: -2 }],
  [{ x: 0, z: -14 }, { x: -10, z: -52 }],
  [{ x: -12, z: -44 }, { x: -48, z: -10 }],
  [{ x: 26, z: -10 }, { x: 48, z: -27 }],
  [{ x: -22, z: 34 }, { x: -62, z: 40 }],
  // the long roads out to the other villages and the lone ruins
  [{ x: 60, z: 44 }, { x: 100, z: 80 }],
  [{ x: 100, z: 100 }, { x: 60, z: 118 }],
  [{ x: -48, z: -10 }, { x: -100, z: -80 }],
  [{ x: -62, z: 40 }, { x: -110, z: 60 }],
  [{ x: -10, z: -52 }, { x: 20, z: -98 }],
  [{ x: 60, z: -30 }, { x: 110, z: -50 }],
  [{ x: 110, z: -62 }, { x: 112, z: -108 }],
  [{ x: 0, z: 62 }, { x: -44, z: 50 }],
  [{ x: 100, z: 60 }, { x: 110, z: 18 }],
];
export const PATH_HALF_WIDTH = 2.6;

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / (abx * abx + abz * abz)));
  return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
}

/** The old village, its graveyard and the meadows between them stay open. */
const OPEN = { x0: -30, x1: 66, z0: -36, z1: 70 };

export interface Tree extends Point {
  /** Size multiplier. */
  s: number;
}

/** Forest covers everything that is not a settlement, a clearing or a road. */
export const trees: Tree[] = [];
{
  const span = (WORLD_HALF - 2) * 2;
  const count = Math.floor((span * span) / 85);
  for (let i = 0; i < count; i++) {
    const p = { x: (hash(i, 1) - 0.5) * span, z: (hash(i, 2) - 0.5) * span };
    if (p.x > OPEN.x0 && p.x < OPEN.x1 && p.z > OPEN.z0 && p.z < OPEN.z1) continue;
    if (clearings.some((c) => distance(c, p) < c.r)) continue;
    if (onPeak(p, 3)) continue;
    if (paths.some(([a, b]) => distanceToSegment(p, a, b) < PATH_HALF_WIDTH)) continue;
    if (buildings.some((b) => Math.abs(p.x - b.x) < b.w / 2 + 1.5 && Math.abs(p.z - b.z) < b.d / 2 + 1.5)) continue;
    trees.push({ ...p, s: 0.8 + hash(i, 3) * 0.9 });
  }
}

// ---------- Collision ----------

/** Everything the player cannot walk through. */
/** The crags behind the school: nobody walks off the back of the mountain. */
const crags: Box[] = [{ x: -44, z: 137.5, w: 68, d: 5, h: 30, kind: 'solid' }];
export const colliderBoxes: Box[] = [...buildings, ...graveBoxes, ...crags];
export const colliderCircles: Circle[] = [
  ...trees.map((t) => ({ x: t.x, z: t.z, r: 0.45 * t.s })),
  // a nest's post, so nobody can stand inside the box on top of it
  ...traps.map((t) => ({ x: t.x, z: t.z, r: 0.75 })),
];

// ---------- Wreckage ----------

/** What has been smashed in the fighting: indexes into `trees` and into `colliderBoxes`. `rev` changes with every break. */
export const wreck = { rev: 0, trees: new Set<number>(), boxes: new Set<number>() };

const towerWallCount = towers.flatMap((t) => ruinWalls({ ...t, open: 's', intact: true })).length;
const schoolFrom = solids.length - school.length;
/** Ruin walls and houses can be knocked down. The towers (their floors would hang in the air), the school, graves and crags cannot. */
export const breakableBox = (i: number): boolean =>
  i < buildings.length - towerWallCount && !(i >= schoolFrom && i < solids.length);

const whole = colliderBoxes.map((b) => ({ w: b.w, d: b.d }));
const girth = trees.map((_, i) => colliderCircles[i]!.r);

/** Fells tree `i`: it stops blocking anyone. */
export function breakTree(i: number): void {
  if (wreck.trees.has(i)) return;
  wreck.trees.add(i);
  colliderCircles[i]!.r = -10;
  wreck.rev += 1;
}

/** Knocks down wall or house `i`. */
export function breakBox(i: number): void {
  if (wreck.boxes.has(i) || !breakableBox(i)) return;
  wreck.boxes.add(i);
  Object.assign(colliderBoxes[i]!, { w: -10, d: -10 });
  wreck.rev += 1;
}

/** Puts everything back up, for a new hunt. */
export function mendAll(): void {
  for (const i of wreck.trees) colliderCircles[i]!.r = girth[i]!;
  for (const i of wreck.boxes) Object.assign(colliderBoxes[i]!, whole[i]!);
  wreck.trees.clear();
  wreck.boxes.clear();
  wreck.rev += 1;
}

/** What a body of `radius` flying through `p` would smash into: a standing tree, a breakable wall, or something that will not give. */
export function obstacleAt(p: Point, radius: number): { tree: number } | { box: number } | 'solid' | null {
  for (let i = 0; i < trees.length; i++) {
    const c = colliderCircles[i]!;
    if (Math.abs(p.x - c.x) < 3 && Math.hypot(p.x - c.x, p.z - c.z) < c.r + radius) return { tree: i };
  }
  for (let i = 0; i < colliderBoxes.length; i++) {
    const b = colliderBoxes[i]!;
    if (Math.abs(p.x - b.x) < b.w / 2 + radius && Math.abs(p.z - b.z) < b.d / 2 + radius) return breakableBox(i) ? { box: i } : 'solid';
  }
  if (Math.abs(p.x) > WORLD_HALF - radius || Math.abs(p.z) > WORLD_HALF - radius) return 'solid';
  return colliderCircles.some((c, i) => i >= trees.length && Math.hypot(p.x - c.x, p.z - c.z) < c.r + radius) ? 'solid' : null;
}
