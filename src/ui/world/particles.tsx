import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NormalBlending,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  type InstancedMesh,
} from 'three';

/**
 * Everything small that flies: sparks and motes that give off light, smoke and dust that soften the air,
 * and solid chips of stone and wood. Each sort is one draw call however many there are.
 */

/** How bright the open air is right now, 0 night to 1 noon. Smoke and dust are lit by it. */
export const air = { light: 0.5 };

export interface Spray {
  count: number;
  colors: string[];
  /** Metres a second as it leaves. */
  speed: number;
  /** Extra push upward. */
  up?: number;
  size?: number;
  /** Size at the end of its life, as a multiple of the start. */
  grow?: number;
  span?: number;
  /** How hard gravity pulls: sparks fall, spirit motes rise. */
  weight?: number;
  /** How quickly the air stops it. */
  drag?: number;
  /** Streaks along its path instead of a round dot. */
  stretch?: number;
  /** Thrown out flat along the ground instead of in every direction. */
  ring?: boolean;
  /** Mostly this way, instead of all round. */
  dir?: [number, number, number];
  cone?: number;
  /** Starts anywhere within this distance of the point. */
  scatter?: number;
  alpha?: number;
}

const tint = new Color();

class Cloud {
  readonly geometry = new InstancedBufferGeometry();
  readonly material: ShaderMaterial;
  private readonly pos: InstancedBufferAttribute;
  private readonly vel: InstancedBufferAttribute;
  private readonly col: InstancedBufferAttribute;
  private readonly info: InstancedBufferAttribute;
  /** life, span, size, grow, weight, drag, stretch, alpha, seed */
  private readonly more: Float32Array;
  private live = 0;

  constructor(
    private readonly max: number,
    private readonly glowing: boolean,
  ) {
    const quad = new PlaneGeometry(1, 1);
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.getAttribute('position'));
    const make = (n: number) => new InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.pos = make(3);
    this.vel = make(3);
    this.col = make(4);
    this.info = make(3);
    this.more = new Float32Array(max * 9);
    this.geometry.setAttribute('aPos', this.pos);
    this.geometry.setAttribute('aVel', this.vel);
    this.geometry.setAttribute('aCol', this.col);
    this.geometry.setAttribute('aInfo', this.info);
    this.geometry.instanceCount = 0;
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: glowing ? AdditiveBlending : NormalBlending,
      uniforms: { uLight: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 aPos; attribute vec3 aVel; attribute vec4 aCol; attribute vec3 aInfo;
        varying vec2 vUv; varying vec4 vCol; varying float vSeed; varying float vDepth;
        void main() {
          vUv = position.xy * 2.; vCol = aCol; vSeed = aInfo.z;
          vec4 mv = viewMatrix * vec4(aPos, 1.);
          vec2 q = position.xy;
          if (aInfo.y > 0.) {
            vec2 v = (viewMatrix * vec4(aVel, 0.)).xy;
            float s = length(v);
            vec2 a = s > .01 ? v / s : vec2(0., 1.);
            mv.xy += a * q.y * (aInfo.x + min(s * aInfo.y, 1.4)) + vec2(-a.y, a.x) * q.x * aInfo.x;
          } else {
            float r = aInfo.z * 6.28; float c = cos(r); float s = sin(r);
            mv.xy += mat2(c, s, -s, c) * q * aInfo.x;
          }
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: glowing
        ? /* glsl */ `
        varying vec2 vUv; varying vec4 vCol;
        void main() {
          float r = length(vUv);
          float a = smoothstep(1., 0., r);
          float core = smoothstep(.45, 0., r);
          gl_FragColor = vec4(vCol.rgb * (a * a * .9 + core * 1.6) + core * core * .6 * vCol.a, 1.) * vCol.a;
        }`
        : /* glsl */ `
        varying vec2 vUv; varying vec4 vCol; varying float vSeed; varying float vDepth;
        uniform float uLight;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 q = vUv * 1.6 + vSeed * 37.;
          float k = n(q) * .55 + n(q * 2.3) * .3 + n(q * 5.) * .15;
          float a = smoothstep(1., .25, length(vUv) + (k - .5) * .7);
          float near = smoothstep(.4, 1.6, vDepth);
          gl_FragColor = vec4(vCol.rgb * uLight * (.72 + k * .56 + vUv.y * .1), a * vCol.a * near);
        }`,
    });
  }

  add(x: number, y: number, z: number, o: Spray): void {
    for (let i = 0; i < o.count; i++) {
      // when full, the oldest slot gives way
      const n = this.live < this.max ? this.live++ : Math.floor(Math.random() * this.max);
      const a = Math.random() * Math.PI * 2;
      const tilt = o.ring ? Math.random() * 0.25 : Math.asin(Math.random() * 2 - 1);
      const v = o.speed * (0.35 + Math.random() * 0.9);
      let [dx, dy, dz] = [Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt)];
      if (o.dir) {
        const c = o.cone ?? 0.5;
        [dx, dy, dz] = [o.dir[0] + dx * c, o.dir[1] + dy * c, o.dir[2] + dz * c];
      }
      const s = o.scatter ?? 0.12;
      this.pos.setXYZ(n, x + (Math.random() - 0.5) * 2 * s, y + (Math.random() - 0.5) * 2 * (o.ring ? 0.1 : s), z + (Math.random() - 0.5) * 2 * s);
      this.vel.setXYZ(n, dx * v, dy * v + (o.up ?? 0), dz * v);
      tint.set(o.colors[i % o.colors.length]!);
      const lift = this.glowing ? 1.7 : 1;
      this.col.setXYZW(n, tint.r * lift, tint.g * lift, tint.b * lift, 0);
      const span = (o.span ?? 0.7) * (0.55 + Math.random() * 0.75);
      this.more.set([span, span, (o.size ?? 0.1) * (0.55 + Math.random() * 0.9), o.grow ?? (this.glowing ? 0.2 : 2.4), o.weight ?? 1, o.drag ?? 0.6, o.stretch ?? 0, o.alpha ?? 1, Math.random()], n * 9);
    }
  }

  step(dt: number): void {
    const [p, v, c, f, m] = [this.pos.array, this.vel.array, this.col.array, this.info.array, this.more];
    for (let i = 0; i < this.live; i++) {
      const k = i * 9;
      m[k]! -= dt;
      if (m[k]! <= 0) {
        // fill the gap with the last one alive
        const last = --this.live;
        if (last !== i) {
          p.copyWithin(i * 3, last * 3, last * 3 + 3);
          v.copyWithin(i * 3, last * 3, last * 3 + 3);
          c.copyWithin(i * 4, last * 4, last * 4 + 4);
          m.copyWithin(k, last * 9, last * 9 + 9);
          i--;
        }
        continue;
      }
      const j = i * 3;
      const hold = Math.exp(-m[k + 5]! * dt);
      v[j]! *= hold;
      v[j + 1] = v[j + 1]! * hold - 14 * m[k + 4]! * dt;
      v[j + 2]! *= hold;
      p[j]! += v[j]! * dt;
      p[j + 1]! += v[j + 1]! * dt;
      p[j + 2]! += v[j + 2]! * dt;
      if (this.glowing && m[k + 4]! > 0 && p[j + 1]! < 0.04) {
        p[j + 1] = 0.04;
        v[j + 1] = Math.abs(v[j + 1]!) * 0.4;
        v[j]! *= 0.6;
        v[j + 2]! *= 0.6;
      }
      const left = m[k]! / m[k + 1]!;
      f[j] = m[k + 2]! * (m[k + 3]! + (1 - m[k + 3]!) * (this.glowing ? left : left * left));
      f[j + 1] = m[k + 6]!;
      f[j + 2] = m[k + 8]!;
      c[i * 4 + 3] = m[k + 7]! * (this.glowing ? Math.min(1, left * 2.2) : Math.min(1, left * 1.6) * Math.min(1, (1 - left) * 9));
    }
    this.geometry.instanceCount = this.live;
    for (const a of [this.pos, this.vel, this.col, this.info]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.live * a.itemSize);
      a.needsUpdate = true;
    }
    this.material.uniforms.uLight!.value = 0.25 + air.light * 0.75;
  }
}

const bright = new Cloud(1100, true);
const soft = new Cloud(260, false);

/** Points and streaks of light. */
export const sparks = (x: number, y: number, z: number, o: Spray): void => bright.add(x, y, z, o);
/** Rolling smoke, dust and mist. */
export const smoke = (x: number, y: number, z: number, o: Spray): void => soft.add(x, y, z, { weight: -0.03, drag: 2.2, alpha: 0.4, ...o });

/** One flake of a body burning away. */
export function ash(x: number, y: number, z: number, color: Color): void {
  const hex = `#${color.getHexString()}`;
  bright.add(x, y, z, { count: 1, colors: [hex], speed: 0.5, up: 0.9, weight: -0.09, drag: 0.9, size: 0.06, span: 1.3 });
  if (Math.random() < 0.16) soft.add(x, y, z, { count: 1, colors: ['#17141c'], speed: 0.3, up: 0.7, weight: -0.04, drag: 1, size: 0.45, span: 1.5, alpha: 0.42 });
}

// ---------- Solid pieces ----------

const MAX_CHIPS = 150;
interface Chip {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  size: number;
  spin: number;
  long: number;
}
const chipList: Chip[] = Array.from({ length: MAX_CHIPS }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0, spin: 0, long: 1 }));
const chipColor: string[] = Array<string>(MAX_CHIPS).fill('#888888');
let chipNext = 0;
let chipDirty = true;

/** Broken stone or splintered wood, which bounces, skids and lies still a moment. `long` makes splinters. */
export function chips(x: number, y: number, z: number, colors: string[], count: number, speed: number, size = 0.14, long = 1): void {
  for (let i = 0; i < count; i++) {
    const c = chipList[chipNext]!;
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    Object.assign(c, { x: x + Math.cos(a) * 0.25, y: y * (0.4 + Math.random() * 0.8), z: z + Math.sin(a) * 0.25, vx: Math.cos(a) * v, vy: speed * (0.35 + Math.random() * 0.75), vz: Math.sin(a) * v, life: 1.2 + Math.random() * 1.4, size: size * (0.4 + Math.random()), spin: Math.random() * 14 - 7, long });
    chipColor[chipNext] = colors[i % colors.length]!;
    chipNext = (chipNext + 1) % MAX_CHIPS;
  }
  chipDirty = true;
}

const dummy = new Object3D();

function Chips() {
  const ref = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => {
    const g = new IcosahedronGeometry(0.5, 0);
    // knocked out of round, so no two sides match
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.15, p.getY(i) * 0.7 + Math.sin(p.getX(i) * 9) * 0.06, p.getZ(i) * 0.9);
    g.computeVertexNormals();
    return g;
  }, []);
  useFrame((_, rawDt) => {
    const m = ref.current;
    if (!m) return;
    const dt = Math.min(rawDt, 0.05);
    chipList.forEach((c, i) => {
      if (c.life > 0) {
        c.life -= dt;
        c.vy -= 17 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        if (c.y < c.size * 0.3) {
          c.y = c.size * 0.3;
          c.vy = Math.abs(c.vy) * 0.3;
          c.vx *= 0.55;
          c.vz *= 0.55;
          c.spin *= 0.4;
        }
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(c.spin * c.life + i, i * 2.1, c.spin * c.life * 0.7);
        const s = c.size * Math.min(1, c.life * 3);
        dummy.scale.set(s * c.long, s / Math.sqrt(c.long), s / Math.sqrt(c.long));
      } else dummy.scale.setScalar(0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (chipDirty) m.setColorAt(i, tint.set(chipColor[i]!));
    });
    m.instanceMatrix.needsUpdate = true;
    if (chipDirty && m.instanceColor) m.instanceColor.needsUpdate = true;
    chipDirty = false;
  });
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, MAX_CHIPS]} frustumCulled={false} castShadow>
      <meshStandardMaterial roughness={0.95} flatShading />
    </instancedMesh>
  );
}

export function Particles() {
  const layers = useMemo(
    () =>
      [soft, bright].map((c, i) => {
        const mesh = new Mesh(c.geometry, c.material);
        mesh.frustumCulled = false;
        mesh.renderOrder = 8 + i;
        return mesh;
      }),
    [],
  );
  useEffect(() => {
    chipDirty = true;
  }, []);
  useFrame((_, dt) => {
    soft.step(Math.min(dt, 0.05));
    bright.step(Math.min(dt, 0.05));
  });
  return (
    <>
      {layers.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
      <Chips />
    </>
  );
}
