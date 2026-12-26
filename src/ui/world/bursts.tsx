import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  FrontSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  type BufferGeometry,
} from 'three';

/**
 * The large, short-lived shapes of a fight: fireballs, shock rings, scorched ground, beams, cuts in the air.
 * Every one is drawn by a small shader and taken from a pool made once, so nothing is built mid-fight.
 */

export type BurstKind = 'fire' | 'ring' | 'scorch' | 'flash' | 'slash' | 'claw' | 'swirl' | 'beam' | 'dome' | 'pillar';

export interface BurstOpts {
  x: number;
  y?: number;
  z: number;
  /** Final size in metres. */
  size: number;
  life: number;
  color?: string;
  /** The hotter colour at the heart of it. */
  core?: string;
  yaw?: number;
  roll?: number;
  /** Only for beams. */
  length?: number;
}

export const NOISE = /* glsl */ `
float h3(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p); vec3 f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return n3(p) * .5 + n3(p * 2.1) * .28 + n3(p * 4.3) * .15 + n3(p * 8.7) * .07; }`;

const HEAD = /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
uniform float uP; uniform float uSeed; uniform float uTime; uniform vec3 uColor; uniform vec3 uCore;
${NOISE}`;

const VERTEX = (move = '') => /* glsl */ `
${HEAD}
void main(){
  vec3 p = position; vUv = uv; vP = position;
  ${move}
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

interface Recipe {
  geometry: () => BufferGeometry;
  /** Where the surface goes, as shader code that changes `p`. */
  move?: string;
  /** Sets `vec3 c` and `float a`. */
  paint: string;
  additive: boolean;
  double?: boolean;
  count: number;
  /** Lies flat on the ground, always faces the eyes, or stands as it is turned. */
  lie: 'flat' | 'face' | 'stand';
  /** Size through its life: from this fraction of the full size, growing fast and then slowing. */
  from: number;
  order?: number;
}

const RECIPES: Record<BurstKind, Recipe> = {
  // a rolling ball of fire that breaks up into holes as it cools
  fire: {
    geometry: () => new IcosahedronGeometry(1, 12),
    move: 'float d = fbm(position * 1.7 + vec3(0., -uTime * 1.6, uSeed)); p *= .72 + d * .62;',
    paint: `
      float d = fbm(vP * 2.1 + vec3(0., -uTime * 2.4, uSeed));
      float heat = clamp(d * 1.9 - uP * 1.15 + pow(max(dot(vN, vV), 0.), 1.5) * .35 * (1. - uP), 0., 1.);
      if (d < uP * uP * .95 - .06) discard;
      c = mix(vec3(.07,.045,.05), uColor, smoothstep(.12, .5, heat));
      c = mix(c, uCore * 2.4, smoothstep(.45, .95, heat));
      a = smoothstep(1., .75, uP) * .96;`,
    additive: false,
    count: 8,
    lie: 'stand',
    from: 0.25,
  },
  ring: {
    geometry: () => new CircleGeometry(1, 64),
    paint: `
      float r = length(vP.xy); float t = atan(vP.y, vP.x);
      float w = fbm(vec3(cos(t) * 3., sin(t) * 3., uSeed + uTime * .8));
      float edge = smoothstep(.62 + w * .22, .97, r) * smoothstep(1., .985, r);
      c = mix(uColor * 1.4, uCore * 1.5, smoothstep(.93, .995, r));
      a = edge * pow(1. - uP, 1.4);`,
    additive: true,
    double: true,
    count: 14,
    lie: 'flat',
    from: 0.1,
  },
  // the ground after a blast: soot, and cracks that stay hot for a while
  scorch: {
    geometry: () => new CircleGeometry(1, 48),
    paint: `
      float r = length(vP.xy); float t = atan(vP.y, vP.x);
      float w = fbm(vec3(vP.xy * 2.6, uSeed));
      float soot = smoothstep(.98, .3, r + (w - .5) * .7);
      float vein = 1. - abs(n3(vec3(vP.xy * 5.5, uSeed)) * 2. - 1.);
      float hot = pow(vein, 9.) * smoothstep(.85, .2, r) * pow(1. - uP, 2.6);
      c = mix(vec3(.018,.014,.016), uColor * 2.6, hot);
      a = max(soot * .74, hot) * smoothstep(1., .7, uP);`,
    additive: false,
    double: true,
    count: 10,
    lie: 'flat',
    from: 0.9,
    order: 1,
  },
  // the instant of contact: a white star with uneven points
  flash: {
    geometry: () => new PlaneGeometry(2, 2),
    paint: `
      float r = length(vP.xy); float t = atan(vP.y, vP.x) + uSeed;
      float rays = pow(abs(sin(t * 3. + sin(t * 2. + uSeed) * 1.4)), 14.) * .9 + pow(abs(cos(t * 5. + uSeed * 2.)), 26.) * .6;
      float body = smoothstep(.42 * (1. - uP * .6), 0., r);
      float star = rays * smoothstep(1., .05, r) * (1. - uP);
      c = mix(uColor, uCore, body) * 2.;
      a = (body + star) * pow(1. - uP, 1.5);`,
    additive: true,
    double: true,
    count: 18,
    lie: 'face',
    from: 0.45,
  },
  // one clean cut hanging in the air
  slash: {
    geometry: () => new PlaneGeometry(2, 2),
    paint: `
      vec2 q = vP.xy; q.y += q.x * q.x * .32;
      float along = smoothstep(-1., -1. + .02 + uP * .2, q.x) * smoothstep(1., .55, abs(q.x));
      float w = .055 * (1. - q.x * q.x) * (1. - uP * .85);
      float line = smoothstep(w, 0., abs(q.y));
      float halo = smoothstep(w * 5. + .02, 0., abs(q.y)) * .4;
      c = mix(uColor * uColor, uCore, line) * 1.7;
      a = (line + halo) * along * pow(1. - uP, 1.1);`,
    additive: true,
    double: true,
    count: 12,
    lie: 'face',
    from: 0.8,
  },
  // three raking lines
  claw: {
    geometry: () => new PlaneGeometry(2, 2),
    paint: `
      vec2 q = vP.xy; float s = 0.; float k = 0.;
      for (int i = -1; i <= 1; i++) {
        float o = float(i) * .34; float y = q.y - o + q.x * q.x * .3;
        float w = .07 * (1. - q.x * q.x) * (1. - uP * .8);
        float open = smoothstep(-1. , -1. + uP * 2.4 + .5, -q.x * 1. + uP * 1.4);
        s += smoothstep(w, 0., abs(y)) * open; k += smoothstep(w * 4., 0., abs(y)) * .35 * open;
      }
      c = mix(uColor, uCore, clamp(s, 0., 1.)) * 2.;
      a = (s + k) * smoothstep(1., .7, abs(q.x)) * pow(1. - uP, 1.2);`,
    additive: true,
    double: true,
    count: 6,
    lie: 'face',
    from: 0.8,
  },
  // the ground drawn round and inward
  swirl: {
    geometry: () => new CircleGeometry(1, 64),
    paint: `
      float r = length(vP.xy); float t = atan(vP.y, vP.x);
      float arms = fbm(vec3(cos(t * 3. + r * 9. + uTime * 9.) * 1.4, r * 5. + uP * 7., uSeed));
      float band = smoothstep(.45, .75, arms);
      c = mix(uColor, uCore, band * smoothstep(.6, 0., r)) * 1.7;
      a = band * smoothstep(1., .55, r) * smoothstep(0., .12, uP) * (1. - uP);`,
    additive: true,
    double: true,
    count: 5,
    lie: 'flat',
    from: 1,
  },
  beam: {
    geometry: () => new CylinderGeometry(1, 1, 1, 40, 1, true),
    paint: `
      float f = abs(dot(vN, vV));
      float t = atan(vP.z, vP.x);
      float run = fbm(vec3(cos(t) * 2.2, sin(t) * 2.2, vP.y * 26. + uTime * 34.));
      float body = pow(f, 1.6);
      c = mix(uColor, uCore * 1.6, smoothstep(.35, .9, body + run * .35)) * 1.8;
      a = clamp(body * .9 + run * .55 * f, 0., 1.) * (1. - uP * uP) * smoothstep(.5, .44, abs(vP.y));`,
    additive: true,
    double: true,
    count: 4,
    lie: 'stand',
    from: 1,
  },
  // a shell of force racing outward
  dome: {
    geometry: () => new IcosahedronGeometry(1, 6),
    paint: `
      float f = 1. - abs(dot(vN, vV));
      float w = fbm(vP * 3. + vec3(uSeed, -uTime, 0.));
      c = mix(uColor, uCore, pow(f, 6.)) * 1.7;
      a = (pow(f, 3.2) + w * .12) * pow(1. - uP, 1.6);`,
    additive: true,
    double: true,
    count: 8,
    lie: 'stand',
    from: 0.12,
  },
  // light standing up out of the ground
  pillar: {
    geometry: () => new CylinderGeometry(1, 1.15, 1, 40, 1, true),
    paint: `
      float t = atan(vP.z, vP.x);
      float run = fbm(vec3(cos(t) * 2.6, sin(t) * 2.6, vP.y * 2.4 - uTime * 3.));
      float f = abs(dot(vN, vV));
      c = mix(uColor, uCore, smoothstep(.4, .8, run)) * 1.7;
      a = smoothstep(.3, .7, run) * pow(f, 1.2) * smoothstep(.5, -.45, vP.y) * smoothstep(0., .15, uP) * (1. - uP);`,
    additive: true,
    double: true,
    count: 6,
    lie: 'stand',
    from: 0.7,
  },
};

interface Item {
  mesh: Mesh;
  m: ShaderMaterial;
  recipe: Recipe;
  t: number;
  life: number;
  size: number;
  length: number;
  roll: number;
}

const pools = new Map<BurstKind, { items: Item[]; next: number }>();

function pool(kind: BurstKind) {
  let p = pools.get(kind);
  if (!p) {
    const recipe = RECIPES[kind];
    const geometry = recipe.geometry();
    p = {
      next: 0,
      items: Array.from({ length: recipe.count }, () => {
        const m = new ShaderMaterial({
          vertexShader: VERTEX(recipe.move),
          fragmentShader: `${HEAD}\nvoid main(){ vec3 c = vec3(1.); float a = 1.; ${recipe.paint}\n gl_FragColor = vec4(c * ${recipe.additive ? '.5' : '.72'}, clamp(a, 0., 1.)); }`,
          uniforms: { uP: { value: 1 }, uSeed: { value: 0 }, uTime: { value: 0 }, uColor: { value: new Color() }, uCore: { value: new Color() } },
          transparent: true,
          depthWrite: false,
          blending: recipe.additive ? AdditiveBlending : NormalBlending,
          side: recipe.double ? DoubleSide : FrontSide,
          polygonOffset: recipe.lie === 'flat',
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const mesh = new Mesh(geometry, m);
        mesh.frustumCulled = false;
        mesh.renderOrder = recipe.order ?? 6;
        // tiny and far below at first: drawn once so its shader is ready before the first blow
        mesh.scale.setScalar(0.001);
        mesh.position.y = -20;
        return { mesh, m, recipe, t: 0, life: 0.05, size: 0.001, length: 1, roll: 0 };
      }),
    };
    pools.set(kind, p);
  }
  return p;
}

export function burst(kind: BurstKind, o: BurstOpts): void {
  const p = pool(kind);
  const it = p.items[p.next]!;
  p.next = (p.next + 1) % p.items.length;
  const u = it.m.uniforms;
  it.t = 0;
  it.life = o.life;
  it.size = o.size;
  it.length = o.length ?? 1;
  it.roll = o.roll ?? 0;
  u.uSeed!.value = Math.random() * 50;
  (u.uColor!.value as Color).set(o.color ?? '#ffb347');
  (u.uCore!.value as Color).set(o.core ?? '#ffffff');
  it.mesh.position.set(o.x, o.y ?? 0.1, o.z);
  it.mesh.rotation.set(0, 0, 0, 'YXZ');
  if (it.recipe.lie === 'flat') it.mesh.rotation.set(-Math.PI / 2, o.yaw ?? 0, 0, 'YXZ');
  else if (kind === 'beam') it.mesh.rotation.set(-Math.PI / 2, o.yaw ?? 0, 0, 'YXZ');
  else it.mesh.rotation.y = o.yaw ?? 0;
  it.mesh.visible = true;
}

/** Made once and kept: the pools are shared, so a second group would take the shapes away from the first. */
let stage: Group | null = null;

function onStage(): Group {
  if (!stage) {
    stage = new Group();
    for (const kind of Object.keys(RECIPES) as BurstKind[]) for (const it of pool(kind).items) stage.add(it.mesh);
  }
  return stage;
}

export function Bursts() {
  useFrame(({ camera, clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    for (const p of pools.values()) {
      for (const it of p.items) {
        if (!it.mesh.visible) continue;
        it.t += dt;
        const k = Math.min(1, it.t / it.life);
        if (k >= 1) {
          it.mesh.visible = false;
          continue;
        }
        it.m.uniforms.uP!.value = k;
        it.m.uniforms.uTime!.value = clock.elapsedTime;
        const s = it.size * (it.recipe.from + (1 - it.recipe.from) * (1 - (1 - k) ** 3));
        if (it.length !== 1) it.mesh.scale.set(it.size * (1 + k * 0.35), it.length, it.size * (1 + k * 0.35));
        else it.mesh.scale.setScalar(s);
        if (it.recipe.lie === 'face') {
          it.mesh.quaternion.copy(camera.quaternion);
          it.mesh.rotateZ(it.roll);
        }
      }
    }
  });
  return <primitive object={onStage()} />;
}
