import { Vector3 } from 'three';
import { lerp, smooth, type V3 } from './build';
import { DAZED, LIMP, sample, THROWN, type Clip } from './clips';
import type { Pose, Rig } from './rig';

/**
 * How bodies move. Steps are driven by the distance covered, not by a clock, and the legs are solved so each foot
 * stays planted where it lands: nothing skates over the ground.
 */

const TAU = Math.PI * 2;
const target = new Vector3();
const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

/** Where one foot is in its stride. `cycle` metres are covered between two steps of the same foot. */
function footfall(phase: number, duty: number, cycle: number, lift: number) {
  const u = (((phase / TAU) % 1) + 1) % 1;
  const travel = cycle * duty;
  if (u < duty) {
    const s = u / duty;
    // heel first, flat, then up onto the toes
    const pitch = s < 0.18 ? lerp(-0.3, 0, s / 0.18) : s > 0.66 ? smooth(0.66, 1, s) * 0.65 : 0;
    return { z: travel * (0.5 - s), y: 0, pitch };
  }
  const s = (u - duty) / (1 - duty);
  const e = s * s * (3 - 2 * s);
  return { z: travel * (e - 0.5), y: Math.sin(s * Math.PI) ** 0.85 * lift, pitch: s < 0.5 ? lerp(0.65, 0.35, s * 2) : lerp(0.35, -0.3, (s - 0.5) * 2) };
}

export interface BodyIn {
  dt: number;
  t: number;
  /** Ground speed along the body's own left (x) and front (z), metres a second. */
  vx: number;
  vz: number;
  /** Where the eyes should go, relative to the body. */
  yaw?: number;
  pitch?: number;
  /** A blow in progress. */
  clip?: Clip;
  u?: number;
  /** 0..1: stunned, thrown back, dead. */
  dazed?: number;
  thrown?: number;
  limp?: number;
  /** A pose held while standing or walking. */
  stance?: Pose;
  /** Size of the whole model, so a giant takes giant steps. */
  scale?: number;
  /** Beasts: 0..1 through a bite, a peck or a lash of the tongue. */
  bite?: number;
  /** Birds: 0 on the ground with wings folded, 1 in the air. */
  aloft?: number;
  /** Where the body is in the world, for those that leave a trail behind them. */
  x?: number;
  z?: number;
  facing?: number;
}

export interface BipedShape {
  kind: 'biped';
  /** Resting height of the ankle, and where the feet stand. */
  ankle: number;
  footX: number;
  footZ: number;
  /** Leg length, hip to ankle. */
  leg: number;
  /** How the body carries itself when nothing else is going on. */
  carry?: Pose;
  /** 0 nimble, 1 ponderous: heavier bodies sway more and swing their arms less. */
  weight?: number;
  /** Toes turned out. */
  splay?: number;
  /** Legs are hidden or missing: it glides. */
  floats?: boolean;
  lift?: number;
  /** Parts with a life of their own: tentacles, gears, a crown that turns. */
  live?: (rig: Rig, t: number, i: BodyIn) => void;
}

/** Two legs: people, and every blight that stands like one. */
export class BipedMotion {
  private phase = Math.random() * TAU;
  private gait = 0;
  private run = 0;
  private leanX = 0;
  private leanZ = 0;
  private lookY = 0;
  private lookP = 0;
  private vz = 0;

  constructor(
    private readonly rig: Rig,
    private readonly shape: BipedShape,
  ) {}

  step(i: BodyIn): void {
    const { rig, shape: s } = this;
    const { dt, t } = i;
    const size = i.scale ?? 1;
    const vx = i.vx / size;
    const vz = i.vz / size;
    const speed = Math.hypot(vx, vz);
    const heavy = s.weight ?? 0;
    this.gait = damp(this.gait, smooth(0.12, 0.8, speed), 9, dt);
    this.run = damp(this.run, smooth(2, 4.6, speed), 6, dt);
    const run = this.run;
    const gait = this.gait;
    const cycle = s.leg * lerp(1.45, 2.7, run) * (0.75 + 0.25 * Math.min(1, speed / 1.5));
    const duty = lerp(0.6, 0.38, run);
    this.phase += (speed * dt * TAU) / cycle;
    const ph = this.phase;

    rig.begin();
    if (s.carry) rig.blend(s.carry, 1);
    if (i.stance) rig.blend(i.stance, 1 - run * 0.6);

    // breathing, and the slow shift of weight from foot to foot
    const calm = 1 - gait;
    const breath = Math.sin(t * lerp(1.7, 3.4, run));
    rig.add('chest', breath * -0.022);
    rig.add('neck', breath * 0.014);
    rig.add('clavL', 0, 0, breath * 0.03);
    rig.add('clavR', 0, 0, breath * -0.03);
    const shift = Math.sin(t * 0.55) * calm;
    rig.add('off', shift * 0.022 * (1 + heavy), breath * 0.004, 0);
    rig.add('hips', 0, 0, shift * 0.025);
    rig.add('spine', 0, 0, -shift * 0.03);
    rig.add('head', Math.sin(t * 0.43) * 0.03 * calm, Math.sin(t * 0.31) * 0.09 * calm, 0);

    // the walk: hips turn with the leading leg, the shoulders turn against them, arms follow
    // (at phase 0 the left foot lands in front; half a turn later the right one does)
    const swing = Math.cos(ph) * gait;
    const bob = -Math.cos(ph * 2 - 0.6) * gait;
    const arm = lerp(0.42, 0.85, run) * (1 - heavy * 0.35);
    rig.add('off', Math.sin(ph) * 0.022 * gait * (1 + heavy * 1.6), bob * lerp(0.018, 0.045, run) - gait * lerp(0.015, 0.07, run), 0);
    rig.add('hips', run * 0.08 * gait, -swing * lerp(0.13, 0.2, run), Math.sin(ph) * 0.045 * gait * (1 + heavy));
    rig.add('spine', 0, swing * 0.12, -Math.sin(ph) * 0.04 * gait);
    rig.add('chest', 0, swing * lerp(0.16, 0.3, run), 0);
    rig.add('head', bob * -0.02, -swing * 0.12, 0);
    const free = i.stance ? 0.35 + run * 0.4 : 1;
    rig.add('upperArmL', -swing * arm * -1 * free, 0, run * 0.08);
    rig.add('upperArmR', swing * arm * -1 * free, 0, run * -0.08);
    if (!i.stance) {
      rig.add('foreArmL', -gait * lerp(0.2, 1.35, run) - Math.max(0, -swing) * 0.3);
      rig.add('foreArmR', -gait * lerp(0.2, 1.35, run) - Math.max(0, swing) * 0.3);
    }

    // lean into speed and into changes of speed
    const push = (vz - this.vz) / Math.max(dt, 0.004);
    this.vz = vz;
    this.leanX = damp(this.leanX, vz * 0.035 + run * 0.1 + Math.max(-0.2, Math.min(0.2, push * 0.012)), 7, dt);
    this.leanZ = damp(this.leanZ, -vx * 0.045, 7, dt);
    rig.add('hips', this.leanX * 0.4, 0, this.leanZ * 0.5);
    rig.add('spine', this.leanX * 0.6, 0, this.leanZ * 0.5);
    rig.add('head', -this.leanX * 0.8, 0, -this.leanZ * 0.6);

    if (i.clip) {
      const p = sample(i.clip, i.u ?? 0);
      rig.blend(p.pose, p.w);
    }
    if (i.dazed) {
      rig.blend(DAZED, i.dazed);
      rig.add('hips', 0, 0, Math.sin(t * 3.1) * 0.09 * i.dazed);
      rig.add('spine', Math.sin(t * 2.3) * 0.07 * i.dazed, 0, Math.sin(t * 3.1 + 0.7) * 0.12 * i.dazed);
      rig.add('head', 0, Math.sin(t * 2.7) * 0.3 * i.dazed, Math.sin(t * 3.1 + 1.4) * 0.22 * i.dazed);
      rig.add('off', Math.sin(t * 3.1) * 0.05 * i.dazed, 0, 0);
    }
    if (i.thrown) rig.blend(THROWN, i.thrown);
    if (i.limp) rig.blend(LIMP, i.limp);

    // the eyes stay on whatever it is watching, whatever the body does
    const watch = 1 - Math.max(i.dazed ?? 0, i.limp ?? 0, i.thrown ?? 0);
    this.lookY = damp(this.lookY, Math.max(-1.1, Math.min(1.1, i.yaw ?? 0)) * watch, 7, dt);
    this.lookP = damp(this.lookP, Math.max(-0.5, Math.min(0.6, i.pitch ?? 0)) * watch, 7, dt);
    rig.add('neck', this.lookP * 0.35, this.lookY * 0.35);
    rig.add('head', this.lookP * 0.65, this.lookY * 0.65);

    s.live?.(rig, t, i);
    rig.settle(dt);
    rig.hips('hips', rig.off.x, rig.off.y, rig.off.z);

    // legs last, so they reach the ground from wherever the hips ended up
    const limp = i.limp ?? 0;
    for (const side of [1, -1] as const) {
      const tag = side > 0 ? 'L' : 'R';
      const thigh = rig.bone(`thigh${tag}`);
      if (!thigh) break;
      const step = side > 0 ? rig.stepL : rig.stepR;
      const f = footfall(ph + (side > 0 ? 0 : Math.PI), duty, cycle, (s.lift ?? 0.12) * lerp(1, 2.4, run) * (s.leg / 0.85));
      const dirX = speed > 0.05 ? vx / speed : 0;
      const dirZ = speed > 0.05 ? vz / speed : 1;
      target.set(side * s.footX + f.z * dirX * gait + step.x, s.ankle + f.y * gait + step.y, s.footZ + f.z * dirZ * gait + step.z);
      let pitch = f.pitch * gait * (dirZ >= 0 ? 1 : -0.6) + step.y * 0.6;
      // up on the toes the ankle rises with the heel
      target.y += Math.max(0, Math.sin(pitch)) * 0.1 * s.leg;
      if (s.floats) {
        target.y += 0.3 * s.leg;
        target.z -= 0.25 * s.leg + Math.sin(t * 1.3 + side) * 0.05;
        pitch = 0.7;
      }
      rig.reach(`thigh${tag}`, `shin${tag}`, `foot${tag}`, target, 1, pitch, side * (s.splay ?? 0.16));
      if (limp > 0) {
        // knees fold and the feet let go
        thigh.rotation.x = lerp(thigh.rotation.x, side > 0 ? -0.5 : -0.15, limp);
        rig.bone(`shin${tag}`)!.rotation.x = lerp(rig.bone(`shin${tag}`)!.rotation.x, side > 0 ? 0.9 : 0.35, limp);
        rig.bone(`foot${tag}`)!.rotation.set(0.5 * limp, side * 0.3, 0);
      }
    }
    rig.sway(dt, i.vx, i.vz, t);
  }
}

export interface QuadShape {
  kind: 'quad';
  /** Where the front and hind paws stand. */
  front: V3;
  hind: V3;
  /** Length of the lowest leg part, which stays nearly upright. */
  cannon: [number, number];
  leg: number;
  weight?: number;
  carry?: Pose;
  live?: (rig: Rig, t: number, i: BodyIn) => void;
}

/** Four legs: a trot at speed, a gallop when it really runs, with the back arching and stretching. */
export class QuadMotion {
  private phase = Math.random() * TAU;
  private gait = 0;
  private run = 0;
  private lookY = 0;

  constructor(
    private readonly rig: Rig,
    private readonly shape: QuadShape,
  ) {}

  step(i: BodyIn): void {
    const { rig, shape: s } = this;
    const { dt, t } = i;
    const size = i.scale ?? 1;
    const vz = i.vz / size;
    const vx = i.vx / size;
    const speed = Math.hypot(vx, vz);
    const heavy = s.weight ?? 0;
    this.gait = damp(this.gait, smooth(0.1, 0.7, speed), 9, dt);
    this.run = damp(this.run, smooth(3, 6.5, speed) * (1 - heavy), 6, dt);
    const { gait, run } = this;
    const cycle = s.leg * lerp(1.9, 4.6, run);
    const duty = lerp(0.58, 0.32, run);
    this.phase += (speed * dt * TAU) / cycle;
    const ph = this.phase;
    const bite = i.bite ?? 0;

    rig.begin();
    if (s.carry) rig.blend(s.carry, 1);
    const breath = Math.sin(t * lerp(1.8, 5, run));
    rig.add('chest', breath * 0.015);
    rig.add('neck', Math.sin(t * 0.7) * 0.05 * (1 - gait) + Math.sin(ph * 2) * 0.05 * gait, Math.sin(t * 0.37) * 0.2 * (1 - gait));
    rig.add('head', -Math.sin(t * 0.7) * 0.04, Math.sin(t * 0.53) * 0.16 * (1 - gait));
    // the back works: side to side in a trot, bending and stretching in a gallop
    const flex = Math.sin(ph) * run * gait;
    rig.add('hips', flex * 0.13, Math.sin(ph) * 0.05 * gait * (1 - run), Math.cos(ph) * 0.03 * gait * (1 + heavy * 2));
    rig.add('spine', -flex * 0.18, -Math.sin(ph) * 0.06 * gait * (1 - run));
    rig.add('chest', -flex * 0.2);
    rig.add('neck', flex * 0.2 + run * 0.25);
    rig.add('off', 0, -Math.cos(ph * 2) * 0.025 * gait * (1 - run) + Math.cos(ph) * 0.09 * run * gait - 0.03 * gait, 0);
    // a bite: rear back, then snap forward with the jaws open
    if (bite > 0) {
      const wind = smooth(0, 0.45, bite) * (1 - smooth(0.45, 0.62, bite));
      const snap = smooth(0.45, 0.62, bite) * (1 - smooth(0.7, 1, bite));
      rig.add('off', 0, wind * -0.05 + snap * 0.04, wind * -0.16 + snap * 0.3);
      rig.add('chest', wind * -0.12 + snap * 0.2);
      rig.add('neck', wind * -0.4 + snap * 0.55);
      rig.add('head', wind * -0.1 - snap * 0.35);
      rig.add('jaw', wind * 0.7 + snap * 0.12);
    }
    if (i.dazed) {
      rig.add('neck', 0.5 * i.dazed, Math.sin(t * 2.6) * 0.3 * i.dazed);
      rig.add('head', 0.3 * i.dazed, 0, Math.sin(t * 3) * 0.3 * i.dazed);
      rig.add('off', Math.sin(t * 3) * 0.05 * i.dazed, -0.1 * i.dazed, 0);
    }
    this.lookY = damp(this.lookY, Math.max(-0.9, Math.min(0.9, i.yaw ?? 0)), 6, dt);
    rig.add('neck', 0, this.lookY * 0.5);
    rig.add('head', 0, this.lookY * 0.5);
    if (i.limp) rig.add('off', 0, -s.leg * 0.75 * i.limp, 0);
    if (i.limp) rig.add('neck', 0.9 * i.limp, 0, 0.3 * i.limp);
    s.live?.(rig, t, i);

    rig.settle(dt);
    rig.hips('hips', rig.off.x, rig.off.y, rig.off.z);

    // trot: opposite corners together. gallop: hind pair, then front pair, each a little apart
    const offsets = { FL: lerp(0, Math.PI * 1.05, run), FR: lerp(Math.PI, Math.PI * 1.3, run), HL: lerp(Math.PI, 0, run), HR: lerp(0, 0.6, run) };
    for (const [leg, shift] of Object.entries(offsets)) {
      const front = leg[0] === 'F';
      const side = leg[1] === 'L' ? 1 : -1;
      const base = front ? s.front : s.hind;
      const cannon = s.cannon[front ? 0 : 1];
      const f = footfall(ph + shift, duty, cycle, s.leg * lerp(0.16, 0.32, run) * (1 - heavy * 0.5));
      const tilt = (front ? 0.05 : -0.34) + (f.y > 0 ? f.y / s.leg : 0) * (front ? 1.7 : -0.6) * gait;
      // the paw's place, then the joint above it: the lowest bone leans back from the hock
      target.set(side * base[0], base[1] + f.y * gait + Math.cos(tilt) * cannon, base[2] + f.z * gait + Math.sin(tilt) * cannon);
      if (i.limp) target.x += side * 0.4 * i.limp;
      rig.reach(`up${leg}`, `low${leg}`, `paw${leg}`, target, front ? -1 : 1, tilt);
    }
    rig.sway(dt, i.vx, i.vz, t);
  }
}

/** Wings: each part follows the one before it a little late, so the wing ripples instead of hinging. */
export function flap(rig: Rig, t: number, opts: { rate: number; reach: number; fold: number; glide: number }): number {
  const ph = t * opts.rate;
  const beat = Math.sin(ph);
  const lagged = Math.sin(ph - 0.9);
  const tip = Math.sin(ph - 1.7);
  const live = 1 - opts.fold;
  const a = opts.reach * live * (1 - opts.glide * 0.85);
  for (const side of [1, -1] as const) {
    const tag = side > 0 ? 'L' : 'R';
    // open: spread out; folded: swept back along the body
    rig.add(`wing0${tag}`, opts.fold * 0.75, side * (opts.fold * 1.3 + 0.05), side * (beat * a + 0.12 * live - opts.fold * 0.35));
    rig.add(`wing1${tag}`, 0, side * (opts.fold * 0.1 + Math.max(0, beat) * 0.25 * live), side * (lagged * a * 0.75 - Math.max(0, beat) * 0.35 * live));
    rig.add(`wing2${tag}`, 0, side * (opts.fold * 0.12 + Math.max(0, lagged) * 0.3 * live), side * (tip * a * 0.7 - Math.max(0, lagged) * 0.4 * live));
  }
  return Math.cos(ph) * a;
}

/** Bends a chain like a rope in water. */
export function ripple(rig: Rig, names: string[], t: number, speed: number, amount: number, lag: number, axis: 'x' | 'y' | 'z' = 'y'): void {
  names.forEach((n, i) => {
    const v = Math.sin(t * speed - i * lag) * amount * (0.4 + (0.6 * i) / names.length);
    rig.add(n, axis === 'x' ? v : 0, axis === 'y' ? v : 0, axis === 'z' ? v : 0);
  });
}

export interface BirdShape {
  kind: 'bird';
  /** Height of the body over its feet. */
  stand: number;
  foot: V3;
  ankle: number;
  leg: number;
  rate: number;
}

/** Wings and talons: flies on a loose beat, stoops on its prey, and folds up to walk. */
export class BirdMotion {
  private aloft = 1;
  private bank = 0;
  private phase = Math.random() * TAU;
  private beat = Math.random() * TAU;
  private stoop = 0;

  constructor(
    private readonly rig: Rig,
    private readonly shape: BirdShape,
  ) {
    // the wing turns back first, then rolls about its own arm, so folded feathers lie over the back
    for (const n of ['wing0L', 'wing0R']) rig.bone(n)!.rotation.order = 'YXZ';
  }

  step(i: BodyIn): void {
    const { rig, shape: s } = this;
    const { dt, t } = i;
    const size = i.scale ?? 1;
    const speed = Math.hypot(i.vx, i.vz) / size;
    this.aloft = damp(this.aloft, i.aloft ?? 1, 4, dt);
    this.stoop = damp(this.stoop, i.bite ? Math.sin(Math.min(1, i.bite) * Math.PI) : 0, 14, dt);
    this.bank = damp(this.bank, Math.max(-0.6, Math.min(0.6, -i.vx * 0.12)), 4, dt);
    const { aloft, stoop } = this;
    const down = 1 - aloft;
    // a few strong beats, then a glide
    const glide = aloft * smooth(0.1, 0.8, Math.sin(t * 0.6)) * smooth(1, 5, speed);
    this.beat += dt * s.rate * lerp(1, 0.45, glide) * (1 + stoop * 0.6);
    this.phase += (speed * dt * TAU) / (s.leg * 1.7);
    const walk = down * smooth(0.1, 0.6, speed);

    rig.begin();
    const fold = Math.max(down * 0.98, stoop * 0.55);
    const heave = flap(rig, this.beat, { rate: 1, reach: 0.62, fold, glide });
    for (const n of ['wing0L', 'wing0R']) rig.scaleBone(n, lerp(1, 0.56, fold), 1, lerp(1, 0.6, fold));
    rig.add('off', 0, heave * 0.16 * aloft - down * 0.04 + Math.abs(Math.sin(this.phase)) * 0.03 * walk, 0);
    rig.add('hips', lerp(-0.55, 0.08, aloft) + stoop * 0.55, 0, this.bank * aloft);
    rig.add('neck', lerp(0.3, -0.05, aloft) - stoop * 0.3 + Math.sin(this.phase * 2) * 0.14 * walk, (i.yaw ?? 0) * 0.5 + Math.sin(t * 0.7) * 0.3 * down);
    rig.add('head', lerp(0.2, 0.04, aloft) - stoop * 0.15, (i.yaw ?? 0) * 0.4 + Math.sin(t * 1.3) * 0.18 * down, Math.sin(t * 0.9) * 0.12 * down);
    rig.add('jaw', stoop * 0.6);
    rig.add('tail0', lerp(0.35, 0, aloft) + heave * 0.2 * aloft - stoop * 0.4);
    if (i.dazed) {
      rig.add('hips', 0, 0, Math.sin(t * 5) * 0.4 * i.dazed);
      rig.add('head', 0.4 * i.dazed, Math.sin(t * 4) * 0.4 * i.dazed);
    }
    if (i.limp) rig.add('hips', 0.5 * i.limp, 0, 1.3 * i.limp);
    rig.settle(dt);
    rig.hips('hips', rig.off.x, rig.off.y, rig.off.z);
    for (const side of [1, -1] as const) {
      const tag = side > 0 ? 'L' : 'R';
      const f = footfall(this.phase + (side > 0 ? 0 : Math.PI), 0.6, s.leg * 1.7, 0.12);
      // standing: on the ground. flying: tucked back. stooping: talons first
      target.set(side * s.foot[0], s.ankle + f.y * walk + aloft * s.stand * 0.62, s.foot[2] + f.z * walk + aloft * lerp(-0.32, 0.4, stoop) * s.stand);
      rig.reach(`thigh${tag}`, `shin${tag}`, `foot${tag}`, target, 1, f.pitch * walk + aloft * lerp(1.1, -0.9, stoop), side * 0.2);
    }
    rig.sway(dt, i.vx, i.vz, t);
  }
}

export interface FishShape {
  kind: 'fish';
  spine: string[];
  fins: string[];
}

/** Swims through the air: a wave runs from head to tail and grows on the way. */
export class FishMotion {
  private beat = Math.random() * TAU;
  private bank = 0;

  constructor(
    private readonly rig: Rig,
    private readonly shape: FishShape,
  ) {}

  step(i: BodyIn): void {
    const { rig, shape } = this;
    const { dt, t } = i;
    const speed = Math.hypot(i.vx, i.vz);
    this.beat += dt * (2.6 + Math.min(6, speed) * 1.1);
    this.bank = damp(this.bank, Math.max(-0.5, Math.min(0.5, -i.vx * 0.15)), 4, dt);
    rig.begin();
    shape.spine.forEach((n, k) => rig.add(n, 0, Math.sin(this.beat - k * 0.75) * (0.05 + k * 0.055) * (1 + Math.min(1, speed * 0.2))));
    shape.fins.forEach((n, k) => rig.add(n, Math.sin(this.beat * 0.8 - k * 0.5) * 0.22, 0, (n.endsWith('L') ? 1 : n.endsWith('R') ? -1 : 0) * (Math.sin(this.beat * 0.8) * 0.3 - 0.1)));
    rig.add('hips', Math.sin(t * 0.8) * 0.1, 0, this.bank + Math.sin(t * 1.1) * 0.06);
    rig.add('jaw', 0.12 + Math.sin(t * 2.2) * 0.1);
    if (i.limp) rig.add('hips', 0, 0, 2.4 * i.limp);
    rig.settle(dt);
    rig.hips('hips', 0, rig.off.y + Math.sin(t * 1.4) * 0.05, 0);
    rig.sway(dt, i.vx, i.vz, t);
  }
}

export interface FrogShape {
  kind: 'frog';
  front: V3;
  hind: V3;
  leg: number;
}

/** Gathers itself, springs, and lands on its hands. */
export class FrogMotion {
  private phase = Math.random();
  private gait = 0;

  constructor(
    private readonly rig: Rig,
    private readonly shape: FrogShape,
  ) {}

  step(i: BodyIn): void {
    const { rig, shape: s } = this;
    const { dt, t } = i;
    const speed = Math.hypot(i.vx, i.vz) / (i.scale ?? 1);
    this.gait = damp(this.gait, smooth(0.15, 0.8, speed), 8, dt);
    this.phase = (this.phase + (dt * Math.max(0.9, speed / 2.4)) * smooth(0.05, 0.3, this.gait)) % 1;
    const p = this.phase;
    const air = p > 0.42 ? Math.sin(((p - 0.42) / 0.58) * Math.PI) * this.gait : 0;
    const gather = smooth(0.1, 0.36, p) * (1 - smooth(0.4, 0.48, p)) * this.gait;
    const lash = i.bite ? Math.sin(Math.min(1, i.bite) * Math.PI) : 0;
    const fall = p > 0.71 ? 1 : 0;
    rig.begin();
    rig.add('off', 0, air * 0.75 - gather * 0.12 + Math.sin(t * 2.2) * 0.008, 0);
    rig.add('hips', -air * (fall ? -0.25 : 0.4) + gather * 0.12 - lash * 0.12);
    rig.add('chest', Math.sin(t * 2.2) * 0.02 - 0.05);
    rig.add('head', air * 0.2 - lash * 0.3, (i.yaw ?? 0) * 0.6);
    rig.add('jaw', lash * 0.65);
    rig.add('sac', 0);
    if (i.dazed) rig.add('hips', 0, 0, Math.sin(t * 3) * 0.2 * i.dazed);
    if (i.limp) rig.add('hips', 0, 0, 2.6 * i.limp);
    rig.settle(dt, 26);
    rig.hips('hips', rig.off.x, rig.off.y, rig.off.z);
    const pump = 1 + Math.max(0, Math.sin(t * 2.2)) * 0.22;
    rig.scaleBone('sac', pump, pump, pump);
    rig.scaleBone('tongue', 1, 1, 0.02 + lash * 9);
    for (const side of [1, -1] as const) {
      const tag = side > 0 ? 'L' : 'R';
      target.set(side * s.hind[0], s.hind[1] + air * 0.5, s.hind[2] - air * (fall ? 0.05 : 0.75));
      rig.reach(`upH${tag}`, `lowH${tag}`, `pawH${tag}`, target, 1, air * (fall ? -0.1 : 1), side * 0.5);
      target.set(side * s.front[0], s.front[1] + air * 0.62, s.front[2] + air * (fall ? 0.35 : -0.25));
      rig.reach(`upF${tag}`, `lowF${tag}`, `pawF${tag}`, target, -1, air * 0.3, side * 0.35);
    }
    rig.sway(dt, i.vx, i.vz, t);
  }
}

export interface SnakeShape {
  kind: 'snake';
  /** Bones from head to tail, all hanging from the root, and the distance between them. */
  bones: string[];
  link: number;
  radius: number;
}

/** Every part of the body passes where the head has passed. The front third is held up, ready to strike. */
export class SnakeMotion {
  private pts: { x: number; z: number }[] = [];
  private beat = Math.random() * TAU;
  private readonly here = new Vector3();
  private readonly next = new Vector3();

  constructor(
    private readonly rig: Rig,
    private readonly shape: SnakeShape,
  ) {}

  step(i: BodyIn): void {
    const { rig, shape: s } = this;
    const { dt, t } = i;
    const size = i.scale ?? 1;
    const yaw = i.facing ?? 0;
    const speed = Math.hypot(i.vx, i.vz);
    const [ox, oz] = [i.x ?? 0, i.z ?? 0];
    const link = s.link * size;
    this.beat += dt * (1.2 + speed * 1.6);
    const lash = i.bite ? Math.sin(Math.min(1, i.bite) * Math.PI) : 0;
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const side = Math.sin(this.beat) * 0.24 * size;
    const reach = (0.75 + lash * 0.9) * size;
    const head = { x: ox + fx * reach + fz * side, z: oz + fz * reach - fx * side };
    if (!this.pts.length || Math.hypot(this.pts[0]!.x - head.x, this.pts[0]!.z - head.z) > 6) this.pts = s.bones.map((_, k) => ({ x: head.x - fx * link * k + fz * Math.sin(k * 0.8) * 0.25 * size, z: head.z - fz * link * k - fx * Math.sin(k * 0.8) * 0.25 * size }));
    this.pts[0] = head;
    for (let k = 1; k < this.pts.length; k++) {
      const a = this.pts[k - 1]!;
      const b = this.pts[k]!;
      const d = Math.hypot(b.x - a.x, b.z - a.z) || 1e-4;
      if (d > link || k < 4) {
        b.x = a.x + ((b.x - a.x) / d) * link;
        b.z = a.z + ((b.z - a.z) / d) * link;
      }
    }
    rig.begin();
    rig.settle(dt);
    const n = this.pts.length;
    const lift = (1 - lash * 0.55) * (1 - (i.limp ?? 0)) * (1 - (i.dazed ?? 0) * 0.5);
    const place = (k: number, out: Vector3) => {
      const p = this.pts[Math.max(0, Math.min(n - 1, k))]!;
      const [dx, dz] = [(p.x - ox) / size, (p.z - oz) / size];
      const rise = Math.max(0, 1 - k / 5);
      return out.set(dx * fz - dz * fx, s.radius + rise * rise * (3 - 2 * rise) * 0.85 * lift + Math.sin(t * 1.7 + k * 0.5) * 0.012, dx * fx + dz * fz);
    };
    s.bones.forEach((name, k) => {
      const bone = rig.bone(name)!;
      place(k, this.here);
      place(k + 1, this.next);
      if (k === n - 1) this.next.copy(this.here).multiplyScalar(2).sub(place(k - 1, new Vector3()));
      bone.position.copy(this.here);
      const v = this.here.clone().sub(this.next);
      const flat = Math.hypot(v.x, v.z) || 1e-4;
      bone.rotation.set(k === 0 ? (lash * -0.1) : -Math.atan2(v.y, flat), Math.atan2(v.x, v.z), 0, 'YXZ');
      if (k === 0) bone.rotation.y = Math.atan2(-side * 0.3, 1) + (i.dazed ? Math.sin(t * 4) * 0.5 : 0);
    });
    const jaw = rig.bone('jaw');
    if (jaw) jaw.rotation.x = 0.08 + lash * 0.9;
  }
}
