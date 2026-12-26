import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AdditiveBlending, CircleGeometry, Color, DoubleSide, ShaderMaterial, type Group, type Mesh } from 'three';
import { getOrb } from '../../data/orbs';
import { getSpirit } from '../../data/spirits';
import { getSword } from '../../data/swords';
import { traps, type TrapDef } from '../../data/traps';
import { combat, useGameStore } from '../../store/gameStore';
import { ARENA_RADIUS, VORTEX_RADIUS, type Drop, type Foe, type Pool, type Projectile, type Vortex } from '../../world/combat';
import { ACTOR_KEYS, createActor, getModel } from '../three/models';
import { CompanionActor, deathTime, FoeActor, SpiritActor, VillageHunters } from './Actors';
import { NOISE } from './bursts';
import { Glow } from './lights';
import { smoke, sparks } from './particles';

/** Re-renders the caller whenever anything in the fight is added or removed. */
function useRoster(): void {
  const [, setMark] = useState(0);
  const last = useRef(0);
  useFrame(() => {
    let h = 7;
    for (const list of [combat.foes, combat.allies, combat.drops, combat.projectiles, combat.vortices, combat.pools]) {
      h = (h * 31 + list.length) | 0;
      for (const it of list) h = (h * 31 + it.id) | 0;
    }
    if (h !== last.current) {
      last.current = h;
      setMark(h);
    }
  });
}

/** The dead stay long enough to fall and burn away. */
function useFallen(): Foe[] {
  const { clock } = useThree();
  const known = useRef(new Map<number, Foe>());
  const fallen = useRef<{ foe: Foe; until: number }[]>([]);
  const [, wake] = useState(0);
  const now = clock.elapsedTime;
  const alive = new Set(combat.foes.map((f) => f.id));
  for (const [id, foe] of known.current) {
    if (alive.has(id)) continue;
    known.current.delete(id);
    // only the slain leave a body; those sent away simply go
    if (foe.hp <= 0) fallen.current.push({ foe, until: now + deathTime(foe) + 0.25 });
  }
  for (const foe of combat.foes) known.current.set(foe.id, foe);
  useFrame(() => {
    const t = clock.elapsedTime;
    if (!fallen.current.some((f) => f.until < t)) return;
    fallen.current = fallen.current.filter((f) => f.until >= t);
    wake((n) => n + 1);
  });
  return fallen.current.map((f) => f.foe);
}

const DROP_COLOR: Record<Drop['kind'], string> = { scroll: '#ffd76a', rare: '#5ab8ff', epic: '#d07bff', tonic: '#5dffa0', relic: '#ff2d55' };

function DropMesh({ drop }: { drop: Drop }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.elapsedTime * 2;
    ref.current.position.y = 0.7 + Math.sin(clock.elapsedTime * 3 + drop.id) * 0.12;
  });
  const color = DROP_COLOR[drop.kind];
  const big = drop.kind === 'epic' ? 1.5 : drop.kind === 'rare' ? 1.25 : 1;
  return (
    <group position={[drop.x, 0, drop.z]}>
      <group ref={ref} position={[0, 0.7, 0]} scale={big}>
        {drop.kind === 'tonic' ? (
          <>
            <mesh>
              <sphereGeometry args={[0.2, 12, 12]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} transparent opacity={0.85} />
            </mesh>
            <mesh position={[0, 0.24, 0]}>
              <cylinderGeometry args={[0.06, 0.08, 0.16, 8]} />
              <meshStandardMaterial color="#d8dde8" />
            </mesh>
          </>
        ) : drop.kind === 'relic' ? (
          // a shard of dark horn bound in a red seal
          <>
            <mesh rotation={[0, 0, 0.3]}>
              <coneGeometry args={[0.12, 0.6, 5]} />
              <meshStandardMaterial color="#14101a" emissive={color} emissiveIntensity={0.6} roughness={0.3} flatShading />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.2, 0.02, 6, 20]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
            <Glow color={color} intensity={10} distance={8} />
          </>
        ) : (
          <>
            <mesh rotation={[0, 0, Math.PI / 2.4]}>
              <cylinderGeometry args={[0.1, 0.1, 0.55, 10]} />
              <meshStandardMaterial color="#f3e2b0" emissive={color} emissiveIntensity={0.9} />
            </mesh>
            {/* a coloured band tells the grade apart */}
            <mesh rotation={[0, 0, Math.PI / 2.4]}>
              <cylinderGeometry args={[0.11, 0.11, 0.14, 10]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
          </>
        )}
      </group>
      {big > 1 && <Glow position={[0, 0.8, 0]} color={color} intensity={5} distance={6} />}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <ringGeometry args={[0.35 * big, 0.45 * big, 20]} />
        <meshBasicMaterial color={color} transparent opacity={0.7} toneMapped={false} />
      </mesh>
    </group>
  );
}

// ---------- Balls of power ----------

const orbSkins = new Map<string, ShaderMaterial>();

/** Living light: bands of noise turning inside a sphere, brighter at the rim. */
function orbSkin(color: string): ShaderMaterial {
  let m = orbSkins.get(color);
  if (!m) {
    m = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColor: { value: new Color(color) } },
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uTime; uniform vec3 uColor;
        ${NOISE}
        void main(){
          vec3 q = normalize(vP); float a = uTime * 2.6 + q.y * 4.; q.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * q.xz;
          float n = fbm(q * 2.6 + vec3(0., uTime * .9, 0.));
          float f = pow(1. - max(dot(vN, vV), 0.), 2.);
          float vein = smoothstep(.5, .72, n);
          vec3 c = uColor * (.45 + n * .9) + mix(uColor, vec3(1.), .75) * (vein * 1.5 + f * 1.3);
          gl_FragColor = vec4(c * .72, 1.);
        }`,
    });
    orbSkins.set(color, m);
  }
  return m;
}

const orbHalo = new Map<string, ShaderMaterial>();
function haloSkin(color: string): ShaderMaterial {
  let m = orbHalo.get(color);
  if (!m) {
    m = new ShaderMaterial({
      uniforms: { uColor: { value: new Color(color) } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vN; varying vec3 vV; uniform vec3 uColor; void main(){ float f = pow(max(dot(vN, vV), 0.), 2.6); gl_FragColor = vec4(uColor * .8, f * .45); }',
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    orbHalo.set(color, m);
  }
  return m;
}

/** A ball of gathered power with a soft glow about it. */
export function OrbBall({ color, size }: { color: string; size: number }) {
  // black light has no glow of its own, so its halo is violet
  const glow = color === '#2a2233' ? '#7a4bff' : color;
  useFrame(({ clock }) => void (orbSkin(color).uniforms.uTime!.value = clock.elapsedTime));
  return (
    <>
      <mesh scale={size} material={orbSkin(color)}>
        <sphereGeometry args={[1, 28, 20]} />
      </mesh>
      <mesh scale={size * 2.1} material={haloSkin(glow)}>
        <sphereGeometry args={[1, 20, 14]} />
      </mesh>
    </>
  );
}

/** Arcs of a cutting wave: hot at the front edge, torn at the back. */
const waveSkin = new ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uColor: { value: new Color('#ffe9a8') } },
  vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 vP; uniform float uTime; uniform vec3 uColor;
    ${NOISE}
    void main(){
      vec2 q = vP.xy; float r = length(q); float t = atan(q.y, q.x);
      float inner = length(q + vec2(0., .34));
      float body = smoothstep(1., .97, r) * smoothstep(.86, 1.02, inner);
      float tear = fbm(vec3(t * 5., r * 9. - uTime * 7., 2.));
      float edge = smoothstep(.86, .985, r);
      vec3 c = mix(uColor, vec3(1.), edge * .8) * 1.9;
      gl_FragColor = vec4(c, body * (edge + tear * .9) * smoothstep(-.12, .28, vP.y));
    }`,
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  side: DoubleSide,
});

function ProjectileMesh({ shot }: { shot: Projectile }) {
  const ref = useRef<Group>(null);
  const spill = useRef(0);
  const sword = getSword(useGameStore((s) => s.progress.sword));
  const color = shot.kind === 'orb' ? getOrb(shot.orb!).color : shot.kind === 'hostile' ? '#ff3b2d' : shot.kind === 'blade' ? sword.color : shot.kind === 'wave' ? '#ffd98a' : '#ff9a3c';
  const size = shot.kind === 'orb' ? (shot.orb === 'purple' ? 1.15 : 0.34) : shot.kind === 'hostile' ? 0.26 : 0.38;
  const age = useRef(0);
  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    const t = clock.elapsedTime;
    g.position.set(shot.x, 1.3, shot.z);
    // swells to its full size as it leaves the hand
    age.current += dt;
    g.scale.setScalar(Math.min(1, 0.15 + age.current * 4.5));
    if (shot.kind === 'blade') g.rotation.set(0, t * 26, 0);
    else if (shot.kind === 'wave') {
      g.rotation.y = Math.atan2(shot.dx, shot.dz);
      waveSkin.uniforms.uTime!.value = t;
    }
    // light and embers shed along the way
    spill.current += dt * (shot.kind === 'wave' ? 90 : 60);
    while (spill.current > 1) {
      spill.current -= 1;
      const across = shot.kind === 'wave' ? (Math.random() - 0.5) * 5.4 : 0;
      sparks(shot.x + shot.dz * across, shot.kind === 'wave' ? 0.3 + Math.random() * 2.6 : 1.3, shot.z - shot.dx * across, { count: 1, colors: [color === '#2a2233' ? '#7a4bff' : color], speed: 0.8, up: 0.2, size: size * 0.75, span: 0.4, weight: -0.02, scatter: size * 0.5 });
      if (shot.kind === 'burst' && Math.random() < 0.25) smoke(shot.x, 1.3, shot.z, { count: 1, colors: ['#2a2220'], speed: 0.4, size: 0.4, span: 0.8 });
    }
  });
  return (
    <group ref={ref} position={[shot.x, 1.3, shot.z]}>
      {shot.kind === 'blade' ? (
        <>
          <mesh scale={[1, 0.16, 0.5]} rotation={[0, 0, 0]}>
            <octahedronGeometry args={[0.85, 0]} />
            <meshStandardMaterial color="#dfe8ff" emissive={color} emissiveIntensity={1.2} metalness={0.8} roughness={0.2} />
          </mesh>
          {/* the disc of light its spin leaves */}
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.35, 0.95, 40]} />
            <meshBasicMaterial color={color} transparent opacity={0.28} depthWrite={false} blending={AdditiveBlending} side={DoubleSide} toneMapped={false} />
          </mesh>
        </>
      ) : shot.kind === 'wave' ? (
        <mesh scale={3.1} position={[0, -1.2, 0]} material={waveSkin}>
          <circleGeometry args={[1, 64]} />
        </mesh>
      ) : (
        <OrbBall color={color} size={size} />
      )}
      <Glow color={color === '#2a2233' ? '#7a4bff' : color} intensity={shot.kind === 'burst' ? 30 : 15} distance={shot.kind === 'burst' ? 14 : 10} />
    </group>
  );
}

/**
 * A sealed nest: a little wooden house on a post, like the ones hung for birds.
 * Its two front flaps swing open when the hunter opens it, and stay open until it seals again.
 * Guardian nests are the same shape cut from dark stone.
 */
function Nest({ trap }: { trap: TrapDef }) {
  const flapL = useRef<Group>(null);
  const flapR = useRef<Group>(null);
  const hole = useRef<Mesh>(null);
  const rune = useRef<Mesh>(null);
  const open = useRef(0);
  const stone = trap.guardian;
  const wood = stone ? '#2a2630' : '#6a4a2c';
  const trim = stone ? '#ff2d55' : trap.spirit ? getSpirit(trap.spirit).color : '#b06cff';

  useFrame(({ clock }, dt) => {
    const state = combat.traps[trap.id]?.state ?? 'armed';
    open.current = Math.max(0, Math.min(1, open.current + (state === 'armed' ? -dt : dt) * 3));
    if (flapL.current) flapL.current.rotation.y = -open.current * 2;
    if (flapR.current) flapR.current.rotation.y = open.current * 2;
    if (hole.current) (hole.current.material as unknown as { opacity: number }).opacity = state === 'sprung' ? 0.9 + Math.sin(clock.elapsedTime * 12) * 0.1 : 0.25 * open.current;
    if (rune.current) {
      rune.current.rotation.z = clock.elapsedTime * (state === 'sprung' ? 1.5 : 0.3);
      (rune.current.material as unknown as { opacity: number }).opacity = state === 'cleared' ? 0.06 : state === 'sprung' ? 0.8 : 0.28 + Math.sin(clock.elapsedTime * 2 + trap.x) * 0.1;
    }
  });

  return (
    <group position={[trap.x, 0, trap.z]}>
      <mesh ref={rune} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[trap.radius - 0.3, trap.radius, 5]} />
        <meshBasicMaterial color={trim} transparent opacity={0.3} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* post */}
      <mesh position={[0, 0.75, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.11, 1.5, 6]} />
        <meshStandardMaterial color={stone ? '#1c1a22' : '#4a3520'} roughness={1} />
      </mesh>
      <group position={[0, 1.5, 0]} scale={stone ? 1.35 : 1}>
        {/* box: floor, back and sides; the front is the two flaps */}
        <mesh position={[0, 0.03, 0]} castShadow>
          <boxGeometry args={[0.8, 0.06, 0.7]} />
          <meshStandardMaterial color={wood} roughness={1} />
        </mesh>
        <mesh position={[0, 0.4, -0.32]} castShadow>
          <boxGeometry args={[0.8, 0.74, 0.06]} />
          <meshStandardMaterial color={wood} roughness={1} />
        </mesh>
        {[-0.37, 0.37].map((x) => (
          <mesh key={x} position={[x, 0.4, 0]} castShadow>
            <boxGeometry args={[0.06, 0.74, 0.7]} />
            <meshStandardMaterial color={wood} roughness={1} />
          </mesh>
        ))}
        {/* pitched roof */}
        <mesh position={[-0.24, 0.92, 0]} rotation={[0, 0, 0.6]} castShadow>
          <boxGeometry args={[0.62, 0.05, 0.86]} />
          <meshStandardMaterial color={stone ? '#17151c' : '#3a2a1c'} roughness={1} />
        </mesh>
        <mesh position={[0.24, 0.92, 0]} rotation={[0, 0, -0.6]} castShadow>
          <boxGeometry args={[0.62, 0.05, 0.86]} />
          <meshStandardMaterial color={stone ? '#17151c' : '#3a2a1c'} roughness={1} />
        </mesh>
        {/* the dark inside, lit while blights are out */}
        <mesh ref={hole} position={[0, 0.4, 0.3]}>
          <planeGeometry args={[0.66, 0.68]} />
          <meshBasicMaterial color={trim} transparent opacity={0} toneMapped={false} />
        </mesh>
        {/* two flaps hinged at the outer edges, each with half of the round entrance and a sealing band */}
        {[
          [-0.37, flapL, 1],
          [0.37, flapR, -1],
        ].map(([x, ref, dir]) => (
          <group key={x as number} ref={ref as React.RefObject<Group>} position={[x as number, 0.4, 0.35]}>
            <mesh position={[(dir as number) * 0.185, 0, 0]} castShadow>
              <boxGeometry args={[0.37, 0.72, 0.04]} />
              <meshStandardMaterial color={wood} roughness={1} />
            </mesh>
            <mesh position={[(dir as number) * 0.31, 0.05, 0.022]}>
              <circleGeometry args={[0.1, 12, (dir as number) > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI]} />
              <meshBasicMaterial color="#050508" />
            </mesh>
            <mesh position={[(dir as number) * 0.185, -0.2, 0.024]}>
              <planeGeometry args={[0.36, 0.07]} />
              <meshBasicMaterial color={trim} toneMapped={false} />
            </mesh>
          </group>
        ))}
        {/* perch */}
        <mesh position={[0, 0.16, 0.45]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 0.2, 6]} />
          <meshStandardMaterial color="#2a1d12" roughness={1} />
        </mesh>
      </group>
      {stone && <Glow position={[0, 2.4, 0.6]} color={trim} intensity={8} distance={9} />}
    </group>
  );
}

/** The wall of earth that rises around a guardian's nest and holds the hunter in. */
function ArenaWall() {
  const root = useRef<Group>(null);
  const rise = useRef(0);
  useFrame((_, dt) => {
    const g = root.current;
    if (!g) return;
    rise.current = Math.max(0, Math.min(1, rise.current + (combat.arena ? dt : -dt) * 2.5));
    g.visible = rise.current > 0;
    if (combat.arena) g.position.set(combat.arena.x, 0, combat.arena.z);
    g.scale.y = Math.max(0.001, rise.current);
  });
  const slabs = 30;
  return (
    <group ref={root} visible={false}>
      {Array.from({ length: slabs }, (_, i) => {
        const a = (i / slabs) * Math.PI * 2;
        const h = 4 + ((i * 7) % 5) * 0.5;
        return (
          <mesh key={i} position={[Math.cos(a) * (ARENA_RADIUS + 0.6), h / 2, Math.sin(a) * (ARENA_RADIUS + 0.6)]} rotation={[0, -a + Math.PI / 2, ((i % 3) - 1) * 0.06]} castShadow>
            <boxGeometry args={[2.6, h, 1.1]} />
            <meshStandardMaterial color={i % 2 ? '#4a3a2a' : '#3d3024'} roughness={1} flatShading />
          </mesh>
        );
      })}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <ringGeometry args={[ARENA_RADIUS - 0.25, ARENA_RADIUS, 48]} />
        <meshBasicMaterial color="#ff2d55" transparent opacity={0.7} toneMapped={false} />
      </mesh>
    </group>
  );
}

const funnel = new ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uFade: { value: 1 } },
  vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uTime; uniform float uFade;
    ${NOISE}
    void main(){
      float t = atan(vP.z, vP.x) + uTime * 5. + vP.y * 3.2;
      float n = fbm(vec3(cos(t) * 2., sin(t) * 2., vP.y * 3. - uTime * 1.6));
      float band = smoothstep(.42, .72, n);
      float f = .35 + .65 * abs(dot(vN, vV));
      vec3 c = mix(vec3(.36,.62,.95), vec3(.92,.98,1.), band) * 1.25;
      gl_FragColor = vec4(c, band * f * .75 * smoothstep(.5, .3, abs(vP.y)) * uFade);
    }`,
  transparent: true,
  depthWrite: false,
  side: DoubleSide,
  blending: AdditiveBlending,
});

/** A vortex opened by the flying spirits: a turning funnel of air that draws blights in. */
function VortexMesh({ vortex }: { vortex: Vortex }) {
  const ref = useRef<Group>(null);
  const spill = useRef(0);
  useFrame(({ clock }, dt) => {
    if (!ref.current) return;
    const s = Math.min(1, vortex.life * 2, (4.5 - vortex.life) * 4 + 0.2);
    ref.current.scale.setScalar(Math.max(0.01, s));
    ref.current.rotation.z = Math.sin(clock.elapsedTime * 1.7) * 0.06;
    funnel.uniforms.uTime!.value = clock.elapsedTime;
    spill.current += dt * 40;
    while (spill.current > 1) {
      spill.current -= 1;
      const a = Math.random() * 6.28;
      const r = 1.5 + Math.random() * 3.5;
      smoke(vortex.x + Math.cos(a) * r, 0.3, vortex.z + Math.sin(a) * r, { count: 1, colors: ['#9fb4c8'], speed: 5, dir: [-Math.cos(a) - Math.sin(a), 0.3, -Math.sin(a) + Math.cos(a)], cone: 0.2, size: 0.4, span: 0.7, alpha: 0.28, scatter: 0.1 });
    }
  });
  return (
    <group position={[vortex.x, 0, vortex.z]}>
      <group ref={ref}>
        {[1, 0.66].map((w) => (
          <mesh key={w} position={[0, 3.6, 0]} scale={[w, 7.2, w]} material={funnel} renderOrder={6}>
            <cylinderGeometry args={[3.6, 0.7, 1, 40, 12, true]} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[VORTEX_RADIUS - 0.18, VORTEX_RADIUS, 64]} />
        <meshBasicMaterial color="#7fc4ff" transparent opacity={0.3} depthWrite={false} toneMapped={false} />
      </mesh>
      <Glow position={[0, 3, 0]} color="#9fd4ff" intensity={25} distance={16} />
    </group>
  );
}

const lava = new ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vP; uniform float uTime;
    ${NOISE}
    void main(){
      float r = length(vP); float n = fbm(vec3(vP * 5., uTime * .45)); float m = fbm(vec3(vP * 9. + 4., -uTime * .8));
      float edge = smoothstep(1., .72, r + (n - .5) * .6);
      float hot = smoothstep(.38, .68, n * .6 + m * .5);
      vec3 c = mix(vec3(.16,.03,.01), vec3(1.,.32,.05), hot); c = mix(c, vec3(1.,.86,.45), smoothstep(.75, 1., hot) * .9);
      gl_FragColor = vec4(c * 1.5, edge * .92);
    }`,
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
});
const disc = new CircleGeometry(1, 48);

/** Fire left burning on the ground by an orange orb. */
function PoolMesh({ pool }: { pool: Pool }) {
  const ref = useRef<Mesh>(null);
  const spill = useRef(0);
  useFrame(({ clock }, dt) => {
    lava.uniforms.uTime!.value = clock.elapsedTime;
    const s = 4 * Math.min(1, pool.life * 1.5);
    ref.current?.scale.setScalar(Math.max(0.01, s));
    spill.current += dt * 34;
    while (spill.current > 1) {
      spill.current -= 1;
      const a = Math.random() * 6.28;
      const r = Math.sqrt(Math.random()) * s * 0.85;
      sparks(pool.x + Math.cos(a) * r, 0.15, pool.z + Math.sin(a) * r, { count: 1, colors: ['#ff8a1e', '#ffd070'], speed: 0.3, up: 1.6, weight: -0.1, drag: 0.6, size: Math.random() < 0.3 ? 0.5 : 0.08, span: 0.7 });
    }
  });
  return (
    <group position={[pool.x, 0.07, pool.z]}>
      <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} geometry={disc} material={lava} renderOrder={2} />
      <Glow position={[0, 1, 0]} color="#ff8a1e" intensity={22} distance={12} />
    </group>
  );
}

/** Sculpts the characters one by one while nothing else is happening, and draws one of each surface out of sight, so nobody's first entrance costs a stutter. */
function Warmup() {
  const gang = useMemo(() => ['victor', 'imp', 'golem', 'frost'].flatMap((k) => [createActor(k), createActor(k, { spectral: true })]), []);
  for (const a of gang) a.rig.mesh.frustumCulled = false;
  const [done, setDone] = useState(false);
  useEffect(() => {
    const queue = [...ACTOR_KEYS];
    let timer = 0;
    const next = () => {
      const key = queue.shift();
      if (key) getModel(key);
      if (queue.length > 0) timer = window.setTimeout(next, 60);
    };
    timer = window.setTimeout(next, 400);
    const off = window.setTimeout(() => setDone(true), 3000);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(off);
      gang.forEach((a) => a.rig.dispose());
    };
  }, [gang]);
  if (done) return null;
  return (
    <group position={[0, -30, 0]} scale={0.001}>
      {gang.map((a, i) => (
        <primitive key={i} object={a.rig.root} />
      ))}
      <OrbBall color="#ff3b3b" size={1} />
      <mesh material={waveSkin} frustumCulled={false} geometry={disc} />
      <mesh material={funnel} frustumCulled={false} geometry={disc} />
      <mesh material={lava} frustumCulled={false} geometry={disc} />
    </group>
  );
}

export function Blights() {
  useRoster();
  const fallen = useFallen();
  return (
    <>
      <Warmup />
      {traps.map((trap) => (
        <Nest key={trap.id} trap={trap} />
      ))}
      <ArenaWall />
      <VillageHunters />
      {[...combat.foes, ...fallen].map((foe) => (
        <FoeActor key={foe.id} foe={foe} />
      ))}
      {combat.allies.map((ally) => (ally.kind === 'hunter' ? <CompanionActor key={ally.id} ally={ally} /> : <SpiritActor key={ally.id} ally={ally} />))}
      {combat.vortices.map((v) => (
        <VortexMesh key={v.id} vortex={v} />
      ))}
      {combat.pools.map((pool) => (
        <PoolMesh key={pool.id} pool={pool} />
      ))}
      {combat.drops.map((drop) => (
        <DropMesh key={drop.id} drop={drop} />
      ))}
      {combat.projectiles.map((shot) => (
        <ProjectileMesh key={shot.id} shot={shot} />
      ))}
    </>
  );
}
