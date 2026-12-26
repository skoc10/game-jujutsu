import { Bone, Euler, Group, Matrix4, Quaternion, Skeleton, SkinnedMesh, Vector3, type Material } from 'three';
import type { ModelData, V3 } from './build';
import { makeDials, makeMaterial, type SurfaceDials, type SurfaceStyle } from './material';

/** Bone angles, plus three special entries: `off` moves the hips, `stepL` / `stepR` move the feet. */
export type Pose = Record<string, V3>;

/** Hair, coat tails, tassels: a chain of bones that lags behind the body and swings to rest. */
export interface Dangle {
  bones: string[];
  /** Higher returns to rest faster. */
  stiff: number;
  /** How far it streams back as the body moves. */
  drag: number;
  /** Cloth over a leg: this thigh pushes it out of the way. */
  over?: { thigh: string; side: 1 | -1 };
}

export interface CharModel extends ModelData {
  dangles: Dangle[];
  style: SurfaceStyle;
  /** Rough height, for health bars and markers. */
  height: number;
}

interface Swing {
  x: number;
  z: number;
  vx: number;
  vz: number;
}

const X = new Vector3(1, 0, 0);
const tmpV = new Vector3();
const tmpP = new Vector3();
const tmpQ = new Quaternion();
const tmpQ2 = new Quaternion();
const tmpS = new Vector3();
const tmpM = new Matrix4();
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** One living copy of a model: its own skeleton and surface, posed anew every frame. */
export class Rig {
  readonly root = new Group();
  readonly mesh: SkinnedMesh;
  readonly dials: SurfaceDials;
  readonly model: CharModel;
  private readonly bones = new Map<string, Bone>();
  private readonly rest = new Map<string, Vector3>();
  private readonly goal = new Map<string, Vector3>();
  private readonly now = new Map<string, Vector3>();
  private readonly swings: Swing[][];
  private readonly materials: Material[];
  /** Where the hips and the feet are pushed to by the pose, on top of the walk. */
  readonly off = new Vector3();
  readonly stepL = new Vector3();
  readonly stepR = new Vector3();
  /** A blow still shaking through the body. */
  private readonly jolt: Swing = { x: 0, z: 0, vx: 0, vz: 0 };
  private fresh = true;

  constructor(model: CharModel, style: SurfaceStyle = {}) {
    this.model = model;
    const look = { ...model.style, ...style };
    this.dials = makeDials(look);
    this.materials = model.slots.map((s) => makeMaterial(s, this.dials, look.spectral));
    this.mesh = new SkinnedMesh(model.geometry, this.materials);
    const list = model.bones.map((def) => {
      const bone = new Bone();
      bone.name = def.name;
      const parent = def.parent ? this.bones.get(def.parent)! : null;
      const from = def.parent ? model.bones.find((b) => b.name === def.parent)!.at : ([0, 0, 0] as V3);
      bone.position.set(def.at[0] - from[0], def.at[1] - from[1], def.at[2] - from[2]);
      this.rest.set(def.name, bone.position.clone());
      this.goal.set(def.name, new Vector3());
      this.now.set(def.name, new Vector3());
      (parent ?? this.root).add(bone);
      this.bones.set(def.name, bone);
      return bone;
    });
    this.root.updateMatrixWorld(true);
    this.root.add(this.mesh);
    this.mesh.bind(new Skeleton(list), new Matrix4());
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.boundingSphere = model.sphere;
    this.swings = model.dangles.map((d) => d.bones.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 })));
  }

  dispose(): void {
    this.mesh.skeleton.dispose();
    for (const m of this.materials) m.dispose();
  }

  bone(name: string): Bone | undefined {
    return this.bones.get(name);
  }

  /** Starts a new pose from rest. */
  begin(): void {
    for (const g of this.goal.values()) g.set(0, 0, 0);
    this.off.set(0, 0, 0);
    this.stepL.set(0, 0, 0);
    this.stepR.set(0, 0, 0);
  }

  private slot(name: string): Vector3 | undefined {
    return name === 'off' ? this.off : name === 'stepL' ? this.stepL : name === 'stepR' ? this.stepR : this.goal.get(name);
  }

  add(name: string, x: number, y = 0, z = 0): void {
    const g = this.slot(name);
    if (g) g.set(g.x + x, g.y + y, g.z + z);
  }

  /** Moves the pose toward another by `w` (0..1); bones the other pose does not name are left alone. */
  blend(pose: Pose, w: number): void {
    if (w <= 0) return;
    for (const name in pose) {
      const g = this.slot(name);
      const p = pose[name]!;
      if (g) g.set(g.x + (p[0] - g.x) * w, g.y + (p[1] - g.y) * w, g.z + (p[2] - g.z) * w);
    }
  }

  /** Shakes the body: `x` pitches it back, `z` tips it sideways. */
  hit(x: number, z: number): void {
    this.jolt.vx += x;
    this.jolt.vz += z;
  }

  /** Eases every bone toward the pose, so nothing ever snaps. */
  settle(dt: number, rate = 22): void {
    const k = this.fresh ? 1 : 1 - Math.exp(-rate * dt);
    this.fresh = false;
    const j = this.jolt;
    const step = Math.min(dt, 0.033);
    j.vx += (-190 * j.x - 15 * j.vx) * step;
    j.vz += (-190 * j.z - 15 * j.vz) * step;
    j.x = clamp(j.x + j.vx * step, -0.9, 0.9);
    j.z = clamp(j.z + j.vz * step, -0.7, 0.7);
    for (const [name, g] of this.goal) {
      const c = this.now.get(name)!;
      c.lerp(g, k);
      const bone = this.bones.get(name)!;
      const share = JOLT[name] ?? 0;
      bone.rotation.set(c.x + j.x * share, c.y, c.z + j.z * share);
    }
  }

  /** Puts the hips where the pose wants them, `y` metres from rest. */
  hips(name: string, x: number, y: number, z: number): void {
    const r = this.rest.get(name)!;
    this.bones.get(name)!.position.set(r.x + x, r.y + y, r.z + z);
  }

  scaleBone(name: string, x: number, y = x, z = x): void {
    this.bones.get(name)?.scale.set(x, y, z);
  }

  /** The bone's transform relative to the character's own root. */
  private toRoot(bone: Bone, out: Matrix4): Matrix4 {
    out.identity();
    let b: Bone | null = bone;
    while (b && (b as unknown) !== this.root) {
      b.updateMatrix();
      out.premultiply(b.matrix);
      b = b.parent as Bone | null;
    }
    return out;
  }

  /** Where a bone is, in the character's own space. */
  spot(name: string, out: Vector3): Vector3 {
    return out.setFromMatrixPosition(this.toRoot(this.bones.get(name)!, tmpM));
  }

  /**
   * Bends a two-part limb so its end reaches `target` (character space). `bend` 1 points the knee forward, -1 back.
   * The foot keeps its own pitch whatever the leg does, so it stays flat on the ground.
   */
  reach(upper: string, lower: string, foot: string, target: Vector3, bend: 1 | -1, pitch: number, yaw = 0): void {
    const U = this.bones.get(upper)!;
    const L = this.bones.get(lower)!;
    const F = this.bones.get(foot)!;
    const parent = U.parent as Bone;
    this.toRoot(parent, tmpM).decompose(tmpP, tmpQ, tmpS);
    tmpQ2.copy(tmpQ).invert();
    const v = tmpV.copy(target).sub(tmpP).applyQuaternion(tmpQ2).sub(U.position);
    const a = L.position.length();
    const b = F.position.length();
    const d = clamp(v.length(), Math.abs(a - b) + 0.001, (a + b) * 0.9995);
    const hip = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    const knee = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
    const z = Math.asin(clamp(v.x / (v.length() || 1), -0.9, 0.9));
    U.rotation.set(Math.atan2(-v.z, -v.y) - hip * bend, 0, z);
    L.rotation.set(knee * bend, 0, 0);
    // chain so far, then whatever turn gives the foot its wanted pitch
    tmpQ.multiply(U.quaternion).multiply(L.quaternion).invert();
    F.quaternion.setFromEuler(footEuler.set(pitch, yaw, 0, 'YXZ')).premultiply(tmpQ);
  }

  /** Swings hair and cloth: they hang down, stream away from the motion, and overshoot before they rest. */
  sway(dt: number, vx: number, vz: number, t: number): void {
    const step = Math.min(dt, 0.033);
    this.model.dangles.forEach((d, i) => {
      const chain = this.swings[i]!;
      const first = this.bones.get(d.bones[0]!)!;
      // how far the body above it leans, so the cloth can still hang straight
      const lean = this.lean(first.parent as Bone);
      let px = lean.x;
      let pz = lean.z;
      d.bones.forEach((name, k) => {
        const s = chain[k]!;
        const flutter = Math.sin(t * (5.5 + i * 0.7) - k * 1.1 + i) * (0.02 + Math.min(0.12, Math.hypot(vx, vz) * 0.02)) * d.drag;
        let wantX = clamp(vz * 0.13 * d.drag, -0.9, 1.15) + flutter - px;
        const wantZ = clamp(-vx * 0.1 * d.drag, -0.6, 0.6) + flutter * 0.4 - pz;
        if (d.over && k === 0) {
          const thigh = this.bones.get(d.over.thigh)!.rotation.x;
          wantX = d.over.side > 0 ? Math.min(wantX, thigh * 0.92 - 0.04) : Math.max(wantX, thigh * 0.85 + 0.03);
        }
        s.vx += ((wantX - s.x) * d.stiff - s.vx * (d.stiff * 0.11)) * step;
        s.vz += ((wantZ - s.z) * d.stiff - s.vz * (d.stiff * 0.11)) * step;
        s.x = clamp(s.x + s.vx * step, -1.6, 1.6);
        s.z = clamp(s.z + s.vz * step, -1, 1);
        this.bones.get(name)!.rotation.set(s.x, 0, s.z);
        // the next link only makes up what this one has not
        px += s.x;
        pz += s.z;
      });
    });
  }

  private lean(bone: Bone): { x: number; z: number } {
    this.toRoot(bone, tmpM).decompose(tmpP, tmpQ, tmpS);
    const down = tmpV.set(0, -1, 0).applyQuaternion(tmpQ);
    return { x: Math.atan2(-down.z, -down.y), z: Math.asin(clamp(down.x, -1, 1)) };
  }
}

const footEuler = new Euler();

/** How much of a blow each part of the body takes up. */
const JOLT: Record<string, number> = { spine: 0.35, chest: 0.45, neck: 0.35, head: 0.7, hips: 0.12, jaw: 0.5, clavL: 0.2, clavR: 0.2, upperArmL: -0.5, upperArmR: -0.5 };

export const pitchOf = (angle: number, out: Quaternion): Quaternion => out.setFromAxisAngle(X, angle);
