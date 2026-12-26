import { Sparkles } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { AdditiveBlending, Color, DoubleSide, ShaderMaterial, type Group, type Mesh } from 'three';
import { bosses } from '../../data/bosses';
import { quests, type QuestItem, type QuestStage } from '../../data/quests';
import { player, useGameStore } from '../../store/gameStore';
import { EYE_HEIGHT, hash, START, WORLD_HALF } from '../../world/layout';
import { objectiveComplete } from '../../world/quest';
import { menhir } from '../three/scenery/buildings';
import { once, type Builder } from '../three/scenery/kit';
import { built } from '../three/scenery/material';
import { Blights } from './Blights';
import { Bursts } from './bursts';
import { CombatFx } from './CombatFx';
import { DomainDome } from './DomainDome';
import { Glow, LightPool } from './lights';
import { Lens, Reflections } from './Lens';
import { Particles } from './particles';
import { PlayerController } from './PlayerController';
import { Chests, Graveyard, Lamps, Logs, School, Towers, Village } from './Settlement';
import { DayCycle, Moonlight, Motes, SKY, Snowfall, Surfaces } from './Sky';
import { Tallies } from './tallies';
import { Forest, Grass, Ground, Peaks } from './Terrain';
import { useRealm } from './useLand';

const FRAGMENT_COLOR = '#5ad1ff';
const WARD_COLOR = '#b58cff';

/** A low round altar of broken stone. */
const plinth = (b: Builder) => {
  b.tube([[0, 0, 0], [0, 0.16, 0], [0, 0.2, 0]], [0.92, 0.88, 0.7], { layer: 'rock', tint: '#7a7d90', moss: 0.8 }, { seg: 9, bump: [0.05, 2], caps: [null, { layer: 'flag', tint: '#7a7d90' }] });
  b.tube([[0, 0.16, 0], [0, 0.5, 0], [0, 0.62, 0]], [0.46, 0.38, 0.5], { layer: 'rock', tint: '#8a8da0', moss: 0.5 }, { seg: 8, caps: [null, { layer: 'flag', tint: '#8a8da0' }] });
  for (let i = 0; i < 9; i++) {
    const a = b.rnd() * 6.28;
    const r = b.between(0.85, 1.35);
    b.rock([Math.cos(a) * r, 0.04, Math.sin(a) * r], [0.16, 0.11, 0.14], { layer: 'rock', tint: '#7a7d90', moss: 0.6 }, { facet: 0.7 });
  }
};

/** A tall translucent pillar of light so objectives can be seen over rooftops. */
function Beam({ color, radius, height = 30 }: { color: string; radius: number; height?: number }) {
  const ref = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.x = ref.current.scale.z = 1 + Math.sin(clock.elapsedTime * 3) * 0.15;
  });
  return (
    <mesh ref={ref} position={[0, height / 2, 0]}>
      <cylinderGeometry args={[radius, radius, height, 12, 1, true]} />
      <meshBasicMaterial color={color} transparent opacity={0.3} depthWrite={false} toneMapped={false} fog={false} />
    </mesh>
  );
}

/** A floating shard on a broken plinth: collected by walking into it. */
function Fragment({ item }: { item: QuestItem }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.elapsedTime * 1.5;
    ref.current.position.y = 1.35 + Math.sin(clock.elapsedTime * 2 + item.x) * 0.18;
  });
  return (
    <group position={[item.x, item.y ?? 0, item.z]}>
      <mesh geometry={once('plinth', 4, plinth)} material={built} castShadow receiveShadow />
      <group ref={ref} position={[0, 1.35, 0]}>
        <mesh>
          <octahedronGeometry args={[0.42, 0]} />
          <meshStandardMaterial color={FRAGMENT_COLOR} emissive={FRAGMENT_COLOR} emissiveIntensity={2.2} toneMapped={false} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.7, 0.02, 6, 32]} />
          <meshBasicMaterial color={FRAGMENT_COLOR} toneMapped={false} />
        </mesh>
      </group>
      <Sparkles count={24} scale={[2.2, 3, 2.2]} position={[0, 1.6, 0]} size={3} speed={0.5} color={FRAGMENT_COLOR} />
      <Beam color={FRAGMENT_COLOR} radius={0.12} />
      <Glow position={[0, 1.4, 0]} color={FRAGMENT_COLOR} intensity={10} distance={10} />
    </group>
  );
}

/** A standing stone: stays in the world and lights up once activated. */
function WardStone({ item, active }: { item: QuestItem; active: boolean }) {
  const rune = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (rune.current) rune.current.rotation.z = clock.elapsedTime * (active ? 1.2 : 0.15);
  });
  return (
    <group position={[item.x, item.y ?? 0, item.z]}>
      <mesh
        geometry={once('ward', 14, (b) => {
          b.tube([[0, 0, 0], [0, 0.22, 0], [0, 0.3, 0]], [1.3, 1.2, 1.02], { layer: 'rock', tint: '#6d7086', moss: 0.9 }, { seg: 10, bump: [0.06, 1.6], caps: [null, { layer: 'flag', tint: '#777a90', moss: 0.6 }] });
          b.within([0, 0.24, 0], [0, 0.5, 0.04], () => menhir(b, 2.7, 0.5, 2));
        })}
        material={built}
        castShadow
        receiveShadow
      />
      <group position={[0, 1.6, 0]} rotation={[0, 0.5, 0]}>
        <mesh ref={rune} position={[0, 0, 0.24]}>
          <ringGeometry args={[0.2, 0.28, 6]} />
          <meshBasicMaterial color={active ? WARD_COLOR : '#5b5f7a'} toneMapped={false} />
        </mesh>
      </group>
      {active ? (
        <>
          <Sparkles count={30} scale={[2.5, 3.5, 2.5]} position={[0, 1.8, 0]} size={4} speed={0.7} color={WARD_COLOR} />
          <Glow position={[0, 1.8, 0.6]} color={WARD_COLOR} intensity={16} distance={13} />
        </>
      ) : (
        <Beam color={WARD_COLOR} radius={0.1} />
      )}
    </group>
  );
}

/** The battle site: hidden until the objective is done, then marked by a seal, a beam and the enemy itself. */
function BattleSite({ stage }: { stage: QuestStage }) {
  const seal = useRef<Group>(null);
  const enemy = bosses[stage.enemy];
  const r = stage.site.radius;
  useFrame(({ clock }) => {
    if (seal.current) seal.current.rotation.y = clock.elapsedTime * 0.5;
  });
  return (
    <group position={[stage.site.x, 0, stage.site.z]}>
      <group ref={seal} position={[0, 0.06, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[r - 0.3, r, 6]} />
          <meshBasicMaterial color={enemy.accent} transparent opacity={0.9} toneMapped={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, Math.PI / 6]}>
          <ringGeometry args={[r * 0.55, r * 0.62, 3]} />
          <meshBasicMaterial color={enemy.accent} transparent opacity={0.6} toneMapped={false} />
        </mesh>
      </group>
      {/* standing stones around the seal */}
      {Array.from({ length: 6 }, (_, i) => {
        const angle = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} geometry={once(`stone-${i}`, i + 70, (b) => menhir(b, 2 + (i % 2) * 0.8, 0.34, i * 1.7))} material={built} position={[Math.cos(angle) * (r + 0.7), 0, Math.sin(angle) * (r + 0.7)]} rotation={[0, -angle, 0.06]} castShadow receiveShadow />
        );
      })}
      <Beam color={enemy.accent} radius={0.5} height={44} />
      <Sparkles count={60} scale={[r * 2, 5, r * 2]} position={[0, 2.5, 0]} size={5} speed={0.6} color={enemy.accent} />
      <Glow position={[0, 3, 0]} color={enemy.accent} intensity={34} distance={24} />
    </group>
  );
}

/** The mouth of a portal: light wound into a spiral that falls towards its middle. */
const mouth = new ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uEdge: { value: new Color() }, uCore: { value: new Color() } },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy / 2.1; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vP; uniform float uTime; uniform vec3 uEdge, uCore;
    float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){
      float r = length(vP); if (r > 1.) discard;
      float a = atan(vP.y, vP.x) + 3.4 / (r + .18) - uTime * 1.6;
      vec2 q = vec2(cos(a), sin(a)) * (1.2 + r * 2.4);
      float s = n(q * 1.7 + uTime * .3) * .6 + n(q * 4.1 - uTime * .5) * .4;
      float arms = smoothstep(.42, .78, s) * smoothstep(0., .5, r);
      float rim = pow(r, 7.);
      vec3 c = uCore * (.5 + s) + uEdge * (arms * .9 + rim * 1.5) + uEdge * smoothstep(.16, .0, r) * .8;
      gl_FragColor = vec4(c, .96);
    }`,
  transparent: true,
  side: DoubleSide,
});
/** Ragged light licking outward from the ring. */
const corona = new ShaderMaterial({
  uniforms: { uTime: mouth.uniforms.uTime!, uEdge: mouth.uniforms.uEdge! },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vP; uniform float uTime; uniform vec3 uEdge;
    void main(){ float r = length(vP), a = atan(vP.y, vP.x);
      float tongue = .5 + .25 * sin(a * 7. + uTime * 2.) + .25 * sin(a * 13. - uTime * 3.1);
      float f = smoothstep(2.05, 2.2, r) * smoothstep(2.25 + tongue * .85, 2.12, r);
      gl_FragColor = vec4(uEdge * f * 1.1, f); }`,
  transparent: true,
  depthWrite: false,
  side: DoubleSide,
  blending: AdditiveBlending,
});

/** The way to the next realm: a standing ring with a turning disc of light inside it. Blue, or black for the darker realms. */
function PortalMesh() {
  const portal = useGameStore((s) => s.portal);
  const ring = useRef<Group>(null);
  useFrame(({ clock }) => {
    mouth.uniforms.uTime!.value = clock.elapsedTime;
    if (ring.current) {
      ring.current.rotation.y = Math.atan2(player.x - (portal?.x ?? 0), player.z - (portal?.z ?? 0));
      ring.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.03);
    }
  });
  if (!portal) return null;
  const edge = { blue: '#4db8ff', purple: '#c46bff', black: '#6a6a88' }[portal.tone];
  const core = { blue: '#0a3a8a', purple: '#2a0a4a', black: '#050508' }[portal.tone];
  (mouth.uniforms.uEdge!.value as Color).set(edge);
  (mouth.uniforms.uCore!.value as Color).set(core);
  return (
    <group position={[portal.x, 0, portal.z]}>
      <group ref={ring} position={[0, 2.4, 0]}>
        {/* broken blocks of an older arch, drawn into the ring */}
        <mesh
          geometry={once('portal-ring', 12, (b) => {
            for (let i = 0; i < 15; i++) {
              const a = (i / 15) * Math.PI * 2 + b.between(-0.06, 0.06);
              const r = 2.42 + b.between(-0.04, 0.16);
              b.box([Math.cos(a) * r, Math.sin(a) * r, b.between(-0.08, 0.08)], [b.between(0.36, 0.56), b.between(0.72, 0.94), b.between(0.4, 0.6)], { layer: 'rock', tint: '#4b4d60' }, { bevel: 0.06, rot: [0, 0, a] });
            }
          })}
          material={built}
          castShadow
        />
        <mesh material={mouth}>
          <circleGeometry args={[2.1, 48]} />
        </mesh>
        <mesh material={corona} position={[0, 0, 0.05]}>
          <ringGeometry args={[2, 3.2, 64]} />
        </mesh>
        <mesh>
          <torusGeometry args={[2.12, 0.05, 10, 64]} />
          <meshBasicMaterial color={edge} toneMapped={false} />
        </mesh>
      </group>
      <Beam color={edge} radius={1.2} />
      <Glow position={[0, 2.5, 0]} color={edge} intensity={90} distance={30} />
      <Sparkles count={60} scale={[5, 6, 5]} position={[0, 3, 0]} size={6} speed={1.2} color={edge} />
    </group>
  );
}

/** The İllüzyon Evreni: great shards of mirror hang turning in the air over the whole valley. */
function MirrorShards() {
  const realm = useRealm();
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    group.current?.children.forEach((c, i) => {
      c.rotation.y = clock.elapsedTime * (0.2 + (i % 5) * 0.08);
      c.position.y = 14 + (i % 7) * 3 + Math.sin(clock.elapsedTime * 0.6 + i) * 1.5;
    });
  });
  if (realm.id !== 'illusion') return null;
  return (
    <group ref={group}>
      {Array.from({ length: 46 }, (_, i) => (
        <mesh key={i} position={[(hash(i, 71) - 0.5) * WORLD_HALF * 2, 16, (hash(i, 72) - 0.5) * WORLD_HALF * 2]} scale={[1, 2.4 + hash(i, 73) * 2, 0.12]}>
          <octahedronGeometry args={[1.6 + hash(i, 74) * 2, 0]} />
          <meshStandardMaterial color="#dffffb" emissive="#3dfff0" emissiveIntensity={0.7} roughness={0.05} metalness={0.9} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function QuestObjects() {
  const stageIndex = useGameStore((s) => s.stage);
  const done = useGameStore((s) => s.done);
  const stage = quests[stageIndex];
  if (!stage) return null;

  return (
    <>
      {stage.objective.items.map((item) =>
        stage.objective.verb === 'collect' ? (
          !done.includes(item.id) && <Fragment key={item.id} item={item} />
        ) : (
          <WardStone key={item.id} item={item} active={done.includes(item.id)} />
        ),
      )}
      {objectiveComplete(stage, done) && <BattleSite stage={stage} />}
    </>
  );
}

export function WorldScene() {
  const pixel = useGameStore((s) => s.pixel);
  // steps down by itself on a machine that cannot keep up
  const [quality, setQuality] = useState(0);
  return (
    <Canvas
      shadows
      // the picture is antialiased where it is composed, not here
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      // small square pixels: draw at a fraction of the size and scale up without smoothing
      style={{ imageRendering: pixel ? 'pixelated' : 'auto' }}
      camera={{ fov: 72, near: 0.1, far: 560, position: [START.x, EYE_HEIGHT, START.z] }}
      dpr={pixel ? 0.4 : [1, [1.75, 1.3, 1][quality]!]}
      data-testid="world-canvas"
    >
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={[SKY, 24, 110]} />
      <Reflections />
      <Surfaces />
      <DayCycle />
      <Moonlight />

      <Ground />
      <Grass quality={quality} />
      <Forest />
      <Peaks />
      <Village />
      <Towers />
      <School />
      <Chests />
      <Graveyard />
      <Lamps />
      <Logs />
      <Snowfall />
      <Motes />
      <PortalMesh />
      <MirrorShards />
      <QuestObjects />
      <Blights />
      <DomainDome />
      <PlayerController />
      <CombatFx />
      <Bursts />
      <Particles />
      <Tallies />
      <LightPool />
      <Lens quality={quality} onSlow={() => setQuality((q) => Math.min(2, q + 1))} />
    </Canvas>
  );
}
