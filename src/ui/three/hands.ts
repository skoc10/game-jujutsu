import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Matrix4, MeshBasicMaterial, Mesh, Quaternion, ShaderMaterial, SkinnedMesh, Vector3 } from 'three';
import { getSword, type SwordId } from '../../data/swords';
import { buildArms, buildSword, FINGERS, FORE, SHIN, THIGH, THUMB, UPPER, type ArmsModel, type SwordModel } from './models/arms';
import { Rig } from './model/rig';

/**
 * The hunter's own hands, moved by key poses. A pose says where each wrist is and how the hand is turned;
 * elbows and shoulders are worked out from that, so the arms always look attached.
 * Everything is in the eye's space: x right, y up, looking along -z.
 */

interface Hand {
  p: Vector3;
  q: Quaternion;
  /** 0 an open hand, 1 a fist. */
  curl: number;
}

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const m4 = new Matrix4();

/** A hand by its wrist, then pitch (fingers up), yaw (toward the left) and roll, for the right hand. */
function hand(x: number, y: number, z: number, pitch: number, yaw: number, roll: number, curl: number): Hand {
  const q = new Quaternion().setFromAxisAngle(V(0, 1, 0), yaw).multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), pitch)).multiply(new Quaternion().setFromAxisAngle(V(0, 0, 1), roll));
  return { p: V(x, y, z), q, curl };
}

/** How the blade sits in the fist: standing out on the thumb's side, tipped a little forward. */
const IN_FIST = new Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2).multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), -0.42));
const FROM_FIST = IN_FIST.clone().invert();

/** The sword hand by where the blade points and which way its edge is travelling. */
function held(x: number, y: number, z: number, blade: [number, number, number], edge: [number, number, number]): Hand {
  const up = V(...blade).normalize();
  const back = V(...edge).negate();
  back.addScaledVector(up, -back.dot(up)).normalize();
  const side = V(0, 0, 0).crossVectors(up, back);
  return { p: V(x, y, z), q: new Quaternion().setFromRotationMatrix(m4.makeBasis(side, up, back)).multiply(FROM_FIST), curl: 1 };
}

const flip = (h: Hand): Hand => ({ p: V(-h.p.x, h.p.y, h.p.z), q: new Quaternion(h.q.x, -h.q.y, -h.q.z, h.q.w), curl: h.curl });

type Ease = 'in' | 'out' | 'both';
interface Key {
  t: number;
  ease?: Ease;
  /** The striking hand, and the other one. Left out, a hand stays where the last key put it. */
  a?: Hand;
  b?: Hand;
  /** The kicking foot: ankle and how far the toes point up. */
  foot?: [number, number, number, number];
  /** What the blow does to the view: pitch, yaw, roll. */
  view?: [number, number, number];
}
interface Move {
  keys: Key[];
  end: number;
  /** When it lands. */
  hit: number;
}

const FIST = hand(0.2, -0.19, -0.39, 0.55, 0.38, -0.95, 1);
const FIST_B = hand(0.165, -0.175, -0.45, 0.45, 0.42, -0.95, 1);
const TUCK = hand(0.17, -0.19, -0.36, 0.95, 0.35, -1.2, 1);
const READY = held(0.225, -0.225, -0.45, [-0.36, 0.72, -0.6], [-0.1, -0.5, -0.85]);
const STEADY = hand(0.24, -0.3, -0.42, 0.35, 0.35, -0.7, 0.4);
const PALM_UP = hand(0.19, -0.2, -0.46, 0.35, 0.25, 2.95, 0.3);

const move = (hit: number, end: number, keys: Key[]): Move => ({ hit, end, keys });

const JAB = move(0.075, 0.3, [
  { t: 0.075, ease: 'in', a: hand(0.045, -0.085, -0.7, 0.03, 0.12, -0.12, 1), b: TUCK, view: [0.004, -0.012, 0.01] },
  { t: 0.12, ease: 'out', a: hand(0.04, -0.09, -0.73, 0.0, 0.12, 0, 1) },
]);
const CROSS = move(0.09, 0.36, [
  { t: 0.035, a: hand(0.25, -0.2, -0.34, 0.5, 0.2, -1, 1) },
  { t: 0.09, ease: 'in', a: hand(0.03, -0.08, -0.75, 0.02, 0.13, 0, 1), b: TUCK, view: [0.006, 0.03, -0.018] },
  { t: 0.15, ease: 'out', a: hand(0.015, -0.09, -0.79, -0.03, 0.15, 0.1, 1), view: [0.004, 0.034, -0.02] },
]);
const HOOK = move(0.1, 0.4, [
  { t: 0.045, a: hand(0.36, -0.15, -0.36, 0.1, 0.35, -0.6, 1) },
  { t: 0.1, ease: 'in', a: hand(0.05, -0.075, -0.56, 0.02, 1.15, -0.25, 1), b: TUCK, view: [0, 0.045, -0.03] },
  { t: 0.18, ease: 'out', a: hand(-0.15, -0.1, -0.5, 0, 1.55, -0.15, 1), view: [0, 0.055, -0.035] },
]);
const UPPERCUT = move(0.11, 0.44, [
  { t: 0.05, a: hand(0.2, -0.36, -0.38, 0.5, 0.15, -2.2, 1), view: [-0.015, 0, 0] },
  { t: 0.11, ease: 'in', a: hand(0.05, -0.06, -0.5, 1.2, 0.2, -2.85, 1), b: TUCK, view: [0.03, 0.02, -0.02] },
  { t: 0.19, ease: 'out', a: hand(0.03, 0.05, -0.47, 1.45, 0.2, -2.95, 1), view: [0.04, 0.02, -0.02] },
]);
const COMBO: { m: Move; left: boolean }[] = [{ m: JAB, left: true }, { m: CROSS, left: false }, { m: HOOK, left: true }, { m: UPPERCUT, left: false }];

const KICK = move(0.14, 0.52, [
  { t: 0.07, foot: [0.14, -0.62, -0.42, 0.2], a: hand(0.25, -0.24, -0.4, 0.5, 0.3, -1, 1), b: TUCK, view: [-0.012, 0, 0] },
  { t: 0.14, ease: 'in', foot: [0.05, -0.2, -0.9, 0.12], a: hand(0.29, -0.3, -0.36, 0.3, 0.1, -1, 1), view: [0.018, 0.012, 0.028] },
  { t: 0.23, ease: 'out', foot: [0.04, -0.17, -0.94, 0.05], view: [0.02, 0.012, 0.03] },
  { t: 0.42, foot: [0.16, -1, -0.35, 0.3], view: [0, 0, 0] },
]);
const ROUND = move(0.15, 0.55, [
  { t: 0.07, foot: [0.42, -0.6, -0.4, -0.5], view: [0, -0.02, 0.01] },
  { t: 0.15, ease: 'in', foot: [0.06, -0.2, -0.86, -1.1], a: hand(0.3, -0.28, -0.34, 0.3, -0.2, -1, 1), b: TUCK, view: [0, 0.05, -0.035] },
  { t: 0.25, ease: 'out', foot: [-0.32, -0.26, -0.74, -1.3], view: [0, 0.07, -0.04] },
  { t: 0.45, foot: [0.1, -1, -0.35, -0.2], view: [0, 0, 0] },
]);

// Down across the body, back up the other way, then straight over the top
const CUT_1: Key[] = [
  { t: 0.06, a: held(0.33, 0.02, -0.4, [0.35, 0.8, 0.35], [-0.6, -0.3, -0.7]), b: hand(0.2, -0.24, -0.42, 0.5, 0.4, -0.9, 0.5), view: [0.008, -0.02, 0.012] },
  { t: 0.12, ease: 'in', a: held(0.1, -0.09, -0.6, [0.12, 0.42, -0.9], [-0.75, -0.62, -0.2]), view: [-0.004, 0.012, -0.012] },
  { t: 0.19, ease: 'out', a: held(-0.2, -0.24, -0.5, [-0.85, -0.12, -0.5], [-0.35, -0.7, 0.6]), view: [-0.012, 0.03, -0.022] },
  { t: 0.27, a: held(-0.25, -0.28, -0.44, [-0.95, -0.3, 0.05], [0, -0.7, 0.7]) },
];
const CUT_2: Key[] = [
  { t: 0.05, a: held(-0.22, -0.23, -0.44, [-0.9, 0.1, 0.35], [0.4, 0.2, -0.9]), view: [-0.004, 0.02, -0.01] },
  { t: 0.12, ease: 'in', a: held(0.03, -0.12, -0.62, [-0.15, 0.22, -0.96], [0.95, 0.28, 0]), b: hand(0.24, -0.26, -0.36, 0.5, 0.2, -0.9, 0.5), view: [0.004, -0.012, 0.012] },
  { t: 0.19, ease: 'out', a: held(0.34, -0.05, -0.46, [0.85, 0.42, -0.3], [0.35, 0.4, 0.85]), view: [0.01, -0.032, 0.022] },
  { t: 0.27, a: held(0.37, -0.05, -0.4, [0.85, 0.52, 0.1], [0, 0.3, 0.9]) },
];
const CUT_3: Key[] = [
  { t: 0.08, a: held(0.12, 0.13, -0.36, [0.1, 0.75, 0.65], [0, 0.6, -0.8]), b: hand(0.05, 0.03, -0.36, 0.9, 0.2, -1.3, 0.9), view: [0.022, 0, 0] },
  { t: 0.14, ease: 'in', a: held(0.05, -0.07, -0.64, [0.02, 0.35, -0.94], [0, -0.94, -0.35]), b: hand(0.0, -0.13, -0.55, 0.3, 0.2, -1.3, 0.9), view: [-0.014, 0, 0] },
  { t: 0.21, ease: 'out', a: held(0.02, -0.27, -0.55, [-0.05, -0.55, -0.83], [0, -0.83, 0.55]), view: [-0.034, 0, 0] },
  { t: 0.29, a: held(0.02, -0.3, -0.5, [-0.08, -0.72, -0.68], [0, -0.68, 0.72]) },
];
const shift = (keys: Key[], by: number, pace = 1): Key[] => keys.map((k) => ({ ...k, t: k.t * pace + by }));

const MOVES = {
  slash: [move(0.12, 0.52, CUT_1), move(0.12, 0.52, CUT_2), move(0.14, 0.58, CUT_3)],
  lunge: move(0.12, 0.6, [
    { t: 0.06, a: held(0.27, -0.16, -0.26, [-0.05, 0.08, -1], [0, -1, 0]), view: [0, -0.02, 0] },
    { t: 0.12, ease: 'in', a: held(0.04, -0.1, -0.78, [-0.02, 0.06, -1], [0, -1, 0]), b: hand(0.3, -0.24, -0.3, 0.2, -0.3, -0.8, 0.4), view: [0.006, 0.03, -0.02] },
    { t: 0.28, ease: 'out', a: held(0.03, -0.11, -0.8, [-0.02, 0.05, -1], [0, -1, 0]) },
  ]),
  storm: move(0.12, 1.12, [...shift(CUT_1, 0, 0.85).slice(0, 3), ...shift(CUT_2, 0.17, 0.85).slice(0, 3), ...shift(CUT_1, 0.34, 0.85).slice(0, 3), ...shift(CUT_2, 0.51, 0.85).slice(0, 3), ...shift(CUT_3, 0.69)]),
  bladeThrow: move(0.14, 0.55, [
    { t: 0.07, a: held(0.3, 0.06, -0.32, [0.2, 0.7, 0.6], [-0.3, 0.3, -0.9]), view: [0.014, -0.02, 0] },
    { t: 0.14, ease: 'in', a: { ...hand(0.04, -0.06, -0.72, 0.1, 0.2, -0.5, 0.15) }, view: [-0.012, 0.03, -0.01] },
    { t: 0.24, ease: 'out', a: { ...hand(-0.04, -0.14, -0.7, -0.2, 0.3, -0.2, 0.1) } },
  ]),
  // the fist drawn right back, held a breath, and driven through
  shock: move(0.24, 0.72, [
    { t: 0.15, ease: 'out', a: hand(0.3, -0.2, -0.24, 0.35, 0.1, -1.4, 1), b: hand(0.06, -0.12, -0.58, 1.1, 0.1, -0.3, 0.1), view: [-0.01, -0.05, 0.02] },
    { t: 0.19, a: hand(0.31, -0.2, -0.22, 0.35, 0.1, -1.5, 1) },
    { t: 0.24, ease: 'in', a: hand(0.02, -0.07, -0.8, 0, 0.1, 0.1, 1), b: TUCK, view: [0.012, 0.05, -0.035] },
    { t: 0.42, ease: 'out', a: hand(0.01, -0.08, -0.84, 0, 0.1, 0.2, 1) },
  ]),
  barrage: move(0.05, 0.86, Array.from({ length: 10 }, (_, i): Key => {
    const [x, y] = [[0.06, -0.06], [0.0, -0.13], [0.09, -0.1], [0.03, -0.03], [0.05, -0.15]][Math.floor(i / 2)]!;
    const out = hand(x!, y!, -0.74, 0.03, 0.12, -0.05, 1);
    return i % 2 ? { t: 0.05 + i * 0.07, ease: 'in', a: out, b: TUCK, view: [0, 0.016, -0.01] } : { t: 0.05 + i * 0.07, ease: 'in', a: TUCK, b: out, view: [0, -0.016, 0.01] };
  })),
  // an open hand reaches out, closes, and tears back
  undertow: move(0.26, 0.7, [
    { t: 0.12, ease: 'out', a: hand(0.09, -0.08, -0.66, 1.15, 0.1, 0.15, 0), b: FIST_B, view: [0.004, 0.01, 0] },
    { t: 0.2, a: hand(0.08, -0.07, -0.69, 1.2, 0.05, 0.2, 0.25) },
    { t: 0.25, a: hand(0.08, -0.08, -0.66, 1.0, 0.1, -0.3, 1) },
    { t: 0.36, ease: 'in', a: hand(0.22, -0.2, -0.32, 1.0, 0.4, -1.2, 1), view: [-0.016, -0.03, 0.02] },
  ]),
  burst: move(0.17, 0.62, [
    { t: 0.09, a: hand(0.25, -0.26, -0.28, 1.1, 0.1, -0.5, 0.35), b: hand(0.02, -0.24, -0.38, 0.6, 0.9, -1.4, 0.5), view: [-0.008, -0.03, 0.01] },
    { t: 0.17, ease: 'in', a: hand(0.04, -0.09, -0.7, 1.3, 0.05, 0.1, 0.04), b: hand(0.02, -0.19, -0.56, 0.7, 0.35, -1.3, 0.7), view: [0.01, 0.03, -0.016] },
    { t: 0.36, ease: 'out', a: hand(0.05, -0.075, -0.67, 1.45, 0.05, 0.1, 0) },
  ]),
  collapse: move(0.22, 1.15, [
    { t: 0.13, a: hand(0.14, -0.22, -0.34, 1.0, 0.3, -0.8, 0.4), b: hand(0.14, -0.22, -0.34, 1.0, 0.3, -0.8, 0.4), view: [-0.014, 0, 0] },
    { t: 0.22, ease: 'in', a: hand(0.055, -0.1, -0.68, 1.3, 0.12, 0.45, 0.05), b: hand(0.055, -0.1, -0.68, 1.3, 0.12, 0.45, 0.05), view: [0.02, 0, 0] },
    { t: 0.8, a: hand(0.06, -0.085, -0.63, 1.42, 0.12, 0.45, 0), b: hand(0.06, -0.085, -0.63, 1.42, 0.12, 0.45, 0), view: [0.03, 0, 0] },
  ]),
  flow: move(0.2, 0.8, [
    { t: 0.14, a: hand(0.05, -0.18, -0.42, 1.1, 0.7, -1.4, 1), b: hand(0.05, -0.15, -0.46, 1.1, 0.7, -1.4, 1), view: [-0.012, 0, 0] },
    { t: 0.26, ease: 'in', a: hand(0.31, -0.13, -0.5, 0.8, -0.2, -1.3, 1), b: hand(0.31, -0.13, -0.5, 0.8, -0.2, -1.3, 1), view: [0.016, 0, 0] },
    { t: 0.5, ease: 'out', a: hand(0.3, -0.16, -0.48, 0.7, -0.1, -1.3, 1), b: hand(0.3, -0.16, -0.48, 0.7, -0.1, -1.3, 1) },
  ]),
  // palms brought together, held, then thrown apart
  domain: move(0.5, 1.25, [
    { t: 0.2, ease: 'out', a: hand(0.02, -0.19, -0.44, 1.35, 0.08, -1.5, 0.02), b: hand(0.02, -0.19, -0.44, 1.35, 0.08, -1.5, 0.02), view: [-0.012, 0, 0] },
    { t: 0.5, a: hand(0.02, -0.17, -0.44, 1.4, 0.08, -1.5, 0), b: hand(0.02, -0.17, -0.44, 1.4, 0.08, -1.5, 0) },
    { t: 0.62, ease: 'in', a: hand(0.34, -0.1, -0.52, 1.2, -0.4, -0.6, 0.1), b: hand(0.34, -0.1, -0.52, 1.2, -0.4, -0.6, 0.1), view: [0.025, 0, 0] },
  ]),
  signature: move(0.24, 0.8, [
    { t: 0.13, ease: 'out', a: hand(0.17, 0.04, -0.42, 1.25, 0.1, -0.5, 0.2), b: hand(0.2, -0.22, -0.42, 0.6, 0.3, -1, 0.7), view: [0.022, 0, 0] },
    { t: 0.24, ease: 'in', a: hand(0.05, -0.17, -0.66, 0.35, 0.15, 0, 0.15), view: [-0.024, 0, 0] },
    { t: 0.42, ease: 'out', a: hand(0.05, -0.2, -0.64, 0.25, 0.15, 0, 0.2) },
  ]),
  // the ground takes the blow
  quake: move(0.24, 0.82, [
    { t: 0.14, ease: 'out', a: hand(0.12, 0.08, -0.38, 1.4, 0.15, -1.3, 1), b: hand(0.12, 0.05, -0.36, 1.4, 0.15, -1.3, 1), view: [0.035, 0, 0] },
    { t: 0.24, ease: 'in', a: hand(0.07, -0.3, -0.62, -0.35, 0.1, -1.2, 1), b: hand(0.07, -0.3, -0.6, -0.35, 0.1, -1.2, 1), view: [-0.07, 0, 0] },
    { t: 0.4, ease: 'out', a: hand(0.07, -0.32, -0.6, -0.4, 0.1, -1.2, 1), view: [-0.05, 0, 0] },
  ]),
  toss: move(0.12, 0.46, [
    { t: 0.055, a: hand(0.32, -0.04, -0.28, 1.2, -0.1, 2.4, 0.4), view: [0.01, -0.03, 0.01] },
    { t: 0.12, ease: 'in', a: hand(0.05, -0.06, -0.74, 0.25, 0.1, 0.2, 0.05), view: [-0.012, 0.03, -0.012] },
    { t: 0.22, ease: 'out', a: hand(-0.02, -0.15, -0.7, -0.35, 0.25, 0.1, 0.15) },
  ]),
  sign: move(0.14, 0.6, [
    { t: 0.14, ease: 'out', a: hand(0.07, -0.13, -0.42, 1.25, 0.2, -1.1, 0.35), view: [-0.006, 0, 0] },
    { t: 0.36, a: hand(0.07, -0.12, -0.43, 1.3, 0.2, -1.1, 0.3) },
  ]),
} as const;
export type HandMove = keyof typeof MOVES | 'punch' | 'kick';

const eased = (t: number, e: Ease = 'both'): number => (e === 'in' ? t * t * t : e === 'out' ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t));

export interface HandsIn {
  dt: number;
  t: number;
  /** Metres a second over the ground. */
  speed: number;
  /** Radians a second the view is turning. */
  turnX: number;
  turnY: number;
  /** Metres a second up or down. */
  rise: number;
  armed: boolean;
  guarding: boolean;
  riding: boolean;
  /** An orb waits over the palm. */
  orb: boolean;
  /** 0..1 */
  crowned: number;
  flow: number;
  /** The blade has been thrown and is still away. */
  away: boolean;
}

const TRAIL = 72;
/** Extra points laid along the arc between two frames, so a fast cut stays round. */
const FILL = 6;

/** Follows the edge of the blade and leaves a sheet of light where it has been. */
class Trail {
  readonly mesh: Mesh;
  private readonly pts: { a: Vector3; b: Vector3; w: number }[] = Array.from({ length: TRAIL }, () => ({ a: V(0, 0, 0), b: V(0, 0, 0), w: 0 }));
  private readonly pos = new BufferAttribute(new Float32Array(TRAIL * 6), 3);
  private readonly fade = new BufferAttribute(new Float32Array(TRAIL * 4), 2);
  readonly color = new Color('#cfe0ff');

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('fade', this.fade);
    const index: number[] = [];
    for (let i = 0; i < TRAIL - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(index);
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        uniforms: { uColor: { value: this.color } },
        vertexShader: 'attribute vec2 fade; varying vec2 vF; void main(){ vF = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 vF; uniform vec3 uColor; void main(){ float tip = smoothstep(.1, 1., vF.y); float a = vF.x * vF.x * (tip * .3 + pow(tip, 9.) * .85); gl_FragColor = vec4(mix(uColor * uColor, vec3(1.), pow(tip, 12.) * .8) * .8, a); }',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
  }

  /** Adds the newest place the blade has been. */
  lay(a: Vector3, b: Vector3, power: number): void {
    const last = this.pts.pop()!;
    last.a.copy(a);
    last.b.copy(b);
    last.w = power;
    this.pts.unshift(last);
  }

  step(dt: number): void {
    this.pts.forEach((p, i) => {
      if (i >= FILL) p.w = Math.max(0, p.w - dt * 6.5);
      this.pos.setXYZ(i * 2, p.a.x, p.a.y, p.a.z);
      this.pos.setXYZ(i * 2 + 1, p.b.x, p.b.y, p.b.z);
      this.fade.setXY(i * 2, p.w, 0);
      this.fade.setXY(i * 2 + 1, p.w, 1);
    });
    this.pos.needsUpdate = true;
    this.fade.needsUpdate = true;
    this.mesh.visible = this.pts.some((p) => p.w > 0.02);
  }
}

const tmp = V(0, 0, 0);
const dir = V(0, 0, 0);
const pole = V(0, 0, 0);
const elbow = V(0, 0, 0);
const xa = V(0, 0, 0);
const ya = V(0, 0, 0);
const za = V(0, 0, 0);
const X = V(1, 0, 0);
const qa = new Quaternion();
const qb = new Quaternion();
const qt = new Quaternion();

/** Puts a limb segment at `from` pointing to `to`, with its own x axis as near `side` as it can be. */
function aim(out: Quaternion, from: Vector3, to: Vector3, side: Vector3): void {
  za.copy(from).sub(to).normalize();
  ya.crossVectors(za, side).normalize();
  xa.crossVectors(ya, za);
  out.setFromRotationMatrix(m4.makeBasis(xa, ya, za));
}

const thumbOpen = V(...THUMB).normalize();
/** Where the three bones of the right thumb point in a fist: down, then across the curled fingers. */
const thumbShut = [V(-0.34, -0.52, -0.78), V(0.2, -0.62, -0.74), V(0.93, -0.32, -0.1)].map((v) => v.normalize());

export class Hands {
  readonly root = new Group();
  readonly rig: Rig;
  private readonly marks: SkinnedMesh;
  private readonly inkMat = new MeshBasicMaterial({ vertexColors: true });
  private sword: Rig | null = null;
  private swordModel: SwordModel | null = null;
  private readonly grip = new Group();
  private readonly trail = new Trail();
  private readonly now = { R: { ...flip(flip(FIST)) }, L: flip(FIST_B) };
  private readonly start = { R: flip(flip(FIST)), L: flip(FIST_B), foot: [0.16, -1.1, -0.3, 0.3] as [number, number, number, number], view: [0, 0, 0] as [number, number, number] };
  private readonly foot: [number, number, number, number] = [0.16, -1.1, -0.3, 0.3];
  private current: { m: Move; left: boolean; t: number; stop: number } | null = null;
  private combo = 0;
  private lastPunch = -9;
  private cut = 0;
  private kicks = 0;
  private time = 0;
  private walk = 0;
  private stride = 0;
  private readonly lag = V(0, 0, 0);
  private draw = 0;
  private guard = 0;
  private ride = 0;
  private bear = 0;
  private ink = 0;
  /** Added to the view: pitch, yaw, roll. */
  readonly view: [number, number, number] = [0, 0, 0];
  private readonly before = { p: V(0, 0, 0), q: new Quaternion() };

  constructor(readonly hero: string) {
    const model: ArmsModel = buildArms(hero);
    this.rig = new Rig(model);
    this.rig.mesh.frustumCulled = false;
    this.rig.mesh.castShadow = false;
    this.rig.mesh.receiveShadow = false;
    this.marks = new SkinnedMesh(model.marks, this.inkMat);
    this.marks.frustumCulled = false;
    this.marks.visible = false;
    this.rig.root.add(this.marks);
    this.marks.bind(this.rig.mesh.skeleton, new Matrix4());
    this.root.add(this.rig.root, this.trail.mesh);
    const palm = this.rig.bone('handR')!;
    this.grip.quaternion.copy(IN_FIST);
    this.grip.position.set(-0.004, -0.0335, -0.098);
    palm.add(this.grip);
  }

  dispose(): void {
    this.rig.dispose();
    this.rig.model.geometry.dispose();
    (this.rig.model as ArmsModel).marks.dispose();
    this.sword?.dispose();
    this.inkMat.dispose();
    (this.trail.mesh.material as ShaderMaterial).dispose();
    this.trail.mesh.geometry.dispose();
  }

  carry(id: SwordId): void {
    if (this.sword) {
      this.grip.remove(this.sword.root);
      this.sword.dispose();
      this.swordModel?.geometry.dispose();
    }
    this.swordModel = buildSword(id);
    this.sword = new Rig(this.swordModel);
    this.sword.mesh.frustumCulled = false;
    this.sword.mesh.castShadow = false;
    this.grip.add(this.sword.root);
    this.trail.color.set(getSword(id).color);
  }

  /** Starts a blow, and says how many seconds it takes to land. */
  play(id: HandMove): number {
    let m: Move;
    let left = false;
    if (id === 'punch') {
      // blows close together chain: jab, cross, hook, uppercut
      this.combo = this.time - this.lastPunch < 0.75 ? (this.combo + 1) % COMBO.length : 0;
      this.lastPunch = this.time;
      ({ m, left } = COMBO[this.combo]!);
    } else if (id === 'kick') m = this.kicks++ % 2 ? ROUND : KICK;
    else if (id === 'slash') m = MOVES.slash[this.cut++ % 3]!;
    else m = MOVES[id] as Move;
    if (id === 'undertow') left = true;
    for (const T of ['R', 'L'] as const) {
      this.start[T].p.copy(this.now[T].p);
      this.start[T].q.copy(this.now[T].q);
      this.start[T].curl = this.now[T].curl;
    }
    this.start.foot = [...this.foot];
    this.start.view = [...this.view];
    this.current = { m, left, t: 0, stop: 0 };
    return m.hit;
  }

  /** Holds the blow for an instant where it landed, so it feels as if it met something. */
  stick(seconds: number): void {
    if (this.current && this.current.t < this.current.m.hit + 0.12) this.current.stop = Math.max(this.current.stop, seconds);
  }

  /** Where the right hand would hold an orb, in the eye's space. */
  palm(out: Vector3, left = false): Vector3 {
    const h = left ? this.now.L : this.now.R;
    return out.set(0, -0.075, -0.085).applyQuaternion(h.q).add(h.p);
  }

  step(i: HandsIn): void {
    const dt = Math.min(i.dt, 0.05);
    this.time += dt;
    const ease = (from: number, to: number, rate: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
    this.draw = ease(this.draw, i.armed && !i.away ? 1 : 0, 14);
    this.guard = ease(this.guard, i.guarding ? 1 : 0, 20);
    this.ride = ease(this.ride, i.riding ? 1 : 0, 9);
    this.bear = ease(this.bear, i.orb ? 1 : 0, 12);
    this.ink = ease(this.ink, i.crowned, 5);
    this.stride = ease(this.stride, Math.min(1, i.speed / 5), 8);
    this.walk += dt * (3 + i.speed * 1.25);
    this.lag.set(ease(this.lag.x, Math.max(-0.05, Math.min(0.05, i.turnX * 0.012)), 10), ease(this.lag.y, Math.max(-0.05, Math.min(0.05, -i.turnY * 0.012 - i.rise * 0.006)), 9), 0);

    // ---------- Where the hands rest ----------
    const run = this.stride;
    const sway = Math.sin(this.walk);
    const lift = Math.abs(Math.cos(this.walk));
    const breath = Math.sin(this.time * 1.7);
    const rest = (T: 'R' | 'L'): Hand => {
      const right = T === 'R';
      let h = i.armed ? (right ? READY : STEADY) : right ? FIST : FIST_B;
      let p = tmpHand[T].p.copy(h.p);
      const q = tmpHand[T].q.copy(h.q);
      let curl = h.curl;
      const mix = (to: Hand, w: number) => {
        if (w < 0.001) return;
        p = p.lerp(to.p, w);
        q.slerp(to.q, w);
        curl += (to.curl - curl) * w;
      };
      if (right) mix(PALM_UP, this.bear);
      mix(REINS, this.ride);
      const s = right ? 1 : -1;
      const loose = (1 - this.guard) * (1 - this.ride * 0.7);
      p.x += (sway * 0.012 * s + this.lag.x * s) * loose;
      p.y += (breath * 0.004 - lift * 0.014 * run + this.lag.y + s * sway * 0.02 * run * run) * loose;
      p.z += (s * sway * 0.05 * run * run + run * 0.02) * loose;
      if (i.armed && !right) mix(LOW, run * 0.6);
      mix(right ? CROSSED_R : CROSSED_L, this.guard);
      if (i.armed && right) mix(PARRY, this.guard);
      return { p, q, curl };
    };
    const idle = { R: rest('R'), L: rest('L') };
    // the left hand's poses are written as if it were the right
    const real = { R: idle.R, L: mirror(idle.L) };

    // ---------- The blow in progress ----------
    const c = this.current;
    let slashing = 0;
    const lead = c?.left ? 'L' : 'R';
    let footGoal: [number, number, number, number] = [0.16, -1.1, -0.3, 0.3];
    let viewGoal: [number, number, number] = [0, 0, 0];
    if (c) {
      if (c.stop > 0 && c.t >= c.m.hit) c.stop -= dt;
      else c.t += dt;
      for (const T of ['R', 'L'] as const) {
        const part = T === lead ? 'a' : 'b';
        const at = (k: Key): Hand | undefined => (T === 'L' ? k[part] && mirror(k[part]!) : k[part]);
        const named = c.m.keys.filter((k) => k[part]);
        let from: Hand = this.start[T];
        let t0 = 0;
        let to: Hand = real[T];
        let t1 = c.m.end;
        let e: Ease = 'both';
        for (const k of named) {
          if (c.t < k.t) {
            [to, t1, e] = [at(k)!, k.t, k.ease ?? 'both'];
            break;
          }
          [from, t0] = [at(k)!, k.t];
        }
        const w = eased(Math.max(0, Math.min(1, (c.t - t0) / Math.max(0.001, t1 - t0))), e);
        this.now[T].p.lerpVectors(from.p, to.p, w);
        this.now[T].q.slerpQuaternions(from.q, to.q, w);
        this.now[T].curl = from.curl + (to.curl - from.curl) * Math.min(1, w * 1.6);
      }
      const track = <N extends 'foot' | 'view'>(name: N, home: NonNullable<Key[N]>): NonNullable<Key[N]> => {
        const named = c.m.keys.filter((k) => k[name]);
        if (named.length === 0) return home;
        let from = this.start[name] as number[];
        let t0 = 0;
        let to = home as number[];
        let t1 = c.m.end;
        let e: Ease = 'both';
        for (const k of named) {
          if (c.t < k.t) {
            [to, t1, e] = [k[name] as number[], k.t, k.ease ?? 'both'];
            break;
          }
          [from, t0] = [k[name] as number[], k.t];
        }
        const w = eased(Math.max(0, Math.min(1, (c.t - t0) / Math.max(0.001, t1 - t0))), e);
        return from.map((v, n) => v + (to[n]! - v) * w) as NonNullable<Key[N]>;
      };
      footGoal = track('foot', footGoal);
      viewGoal = track('view', viewGoal);
      if (i.armed && c.m.keys.some((k) => k.a) && c.t > 0.03 && c.t < c.m.end - 0.22) slashing = 1;
      if (c.t >= c.m.end) this.current = null;
    } else {
      for (const T of ['R', 'L'] as const) {
        this.now[T].p.lerp(real[T].p, 1 - Math.exp(-20 * dt));
        this.now[T].q.slerp(real[T].q, 1 - Math.exp(-20 * dt));
        this.now[T].curl = ease(this.now[T].curl, real[T].curl, 18);
      }
    }
    for (let n = 0; n < 4; n++) this.foot[n] = footGoal[n]!;
    for (let n = 0; n < 3; n++) this.view[n] = viewGoal[n]!;

    // ---------- Bones ----------
    for (const T of ['R', 'L'] as const) this.arm(T);
    this.leg();
    if (this.sword) {
      this.grip.visible = this.draw > 0.03;
      this.grip.scale.setScalar(Math.max(0.01, this.draw));
      this.sword.dials.time.value = this.time;
      this.sword.dials.glow.value = 2.4 + Math.sin(this.time * 3) * 0.4 + slashing * 1.4;
      // the trail runs along the outer half of the blade
      const [lo, hi] = this.swordModel!.reach;
      const power = slashing * (this.draw > 0.5 ? 1 : 0);
      for (let k = 1; k <= FILL; k++) {
        qa.slerpQuaternions(this.before.q, this.now.R.q, k / FILL);
        const base = tmp.copy(this.grip.position).applyQuaternion(qa).add(elbow.lerpVectors(this.before.p, this.now.R.p, k / FILL));
        qt.copy(qa).multiply(IN_FIST);
        this.trail.lay(dir.set(0, lo + (hi - lo) * 0.25, 0).applyQuaternion(qt).add(base), pole.set(0, hi, 0).applyQuaternion(qt).add(base), power);
      }
      this.before.p.copy(this.now.R.p);
      this.before.q.copy(this.now.R.q);
      this.trail.step(dt);
    }
    this.rig.dials.time.value = this.time;
    // flow runs along the skin as light
    this.rig.dials.rim.value.set(i.flow > 0 ? '#b48cff' : '#c8d4ff').multiplyScalar(i.flow > 0 ? 1.6 + Math.sin(this.time * 12) * 0.4 : 0.22);
    this.marks.visible = this.ink > 0.02;
    // the bands pulse red as they settle
    this.inkMat.color.setRGB(1 + (1 - this.ink) * 60 + Math.max(0, Math.sin(this.time * 2.4)) * 7, 1, 1);
  }

  private arm(T: 'R' | 'L'): void {
    const s = T === 'R' ? 1 : -1;
    const h = this.now[T];
    const S = tmp.set(s * 0.2, -0.33, 0.04);
    dir.copy(h.p).sub(S);
    const far = dir.length();
    const reach = (UPPER + FORE) * 0.985;
    // a real punch comes with the shoulder behind it
    if (far > reach) S.addScaledVector(dir.normalize(), far - reach);
    dir.copy(h.p).sub(S);
    const d = Math.max(0.08, dir.length());
    dir.divideScalar(d);
    const a = Math.min(1, Math.max(-1, (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d)));
    pole.set(s * 0.75, -1, 0.15);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    elbow.copy(S).addScaledVector(dir, UPPER * a).addScaledVector(pole, UPPER * Math.sqrt(1 - a * a));
    const side = xa.crossVectors(dir, pole).negate().clone();
    const U = this.rig.bone(`upperArm${T}`)!;
    const F = this.rig.bone(`foreArm${T}`)!;
    const H = this.rig.bone(`hand${T}`)!;
    U.position.copy(S);
    aim(U.quaternion, S, elbow, side);
    // the forearm turns most of the way with the hand, as the two bones in it do
    aim(qa, elbow, h.p, side);
    aim(qb, elbow, h.p, X.set(1, 0, 0).applyQuaternion(h.q));
    F.position.copy(elbow);
    F.quaternion.slerpQuaternions(qa, qb, 0.72);
    H.position.copy(h.p);
    H.quaternion.copy(h.q);

    const c = h.curl;
    FINGERS.forEach((_, i) => {
      // a loose hand curls more toward the little finger
      const k = Math.min(1, c + (1 - c) * i * 0.05);
      this.rig.bone(`fing${i}a${T}`)!.rotation.set(-(0.1 + 1.42 * k), s * (1.5 - i) * 0.075 * (1 - k), 0);
      this.rig.bone(`fing${i}b${T}`)!.rotation.set(-(0.14 + 1.74 * k), 0, 0);
      this.rig.bone(`fing${i}c${T}`)!.rotation.set(-(0.08 + 1.2 * k), 0, 0);
    });
    qb.identity();
    ['a', 'b', 'c'].forEach((n, i) => {
      dir.copy(thumbOpen).lerp(thumbShut[i]!, c).normalize();
      qa.setFromUnitVectors(thumbOpen, dir);
      const bone = this.rig.bone(`thumb${n}${T}`)!;
      bone.quaternion.copy(qb.invert()).multiply(qa);
      if (s < 0) bone.quaternion.set(bone.quaternion.x, -bone.quaternion.y, -bone.quaternion.z, bone.quaternion.w);
      qb.copy(qa);
    });
  }

  private leg(): void {
    const [fx, fy, fz, toes] = this.foot;
    const H = tmp.set(0.12, -0.85, 0.05);
    const ankle = elbow.set(fx, fy, fz);
    dir.copy(ankle).sub(H);
    const far = dir.length();
    const reach = (THIGH + SHIN) * 0.985;
    if (far > reach) H.addScaledVector(dir.normalize(), far - reach);
    dir.copy(ankle).sub(H);
    const d = Math.max(0.1, dir.length());
    dir.divideScalar(d);
    const a = Math.min(1, Math.max(-1, (THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d)));
    pole.set(0.1, 1, -0.3);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const knee = za.copy(H).addScaledVector(dir, THIGH * a).addScaledVector(pole, THIGH * Math.sqrt(1 - a * a)).clone();
    const side = xa.crossVectors(dir, pole).clone();
    const at = ankle.clone();
    const [t, s, f] = [this.rig.bone('thigh')!, this.rig.bone('shin')!, this.rig.bone('foot')!];
    t.position.copy(H);
    aim(t.quaternion, H, knee, side);
    s.position.copy(knee);
    aim(s.quaternion, knee, at, side);
    f.position.copy(at);
    f.quaternion.copy(s.quaternion);
    // positive tips the toes toward the shin; far below zero turns the foot on its side for a round kick
    f.rotateX(toes > -0.2 ? toes : 0);
    if (toes <= -0.2) f.rotateZ(-toes);
  }
}

const REINS = hand(0.12, -0.27, -0.5, 0.15, 0.2, -1.1, 1);
const LOW = hand(0.3, -0.34, -0.36, 0.1, 0.1, -0.8, 0.5);
const CROSSED_R = hand(-0.02, -0.09, -0.42, 0.95, 0.85, -2.5, 1);
const CROSSED_L = hand(-0.02, -0.12, -0.36, 0.95, 0.85, -2.5, 1);
/** Blade held flat across the body, the off hand braced behind it. */
const PARRY = held(0.2, -0.13, -0.48, [-0.95, 0.28, -0.1], [0, 0.1, -1]);

const tmpHand = { R: hand(0, 0, 0, 0, 0, 0, 0), L: hand(0, 0, 0, 0, 0, 0, 0) };
function mirror(h: Hand): Hand {
  return flip(h);
}
