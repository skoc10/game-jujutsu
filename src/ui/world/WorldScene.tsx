import { Edges, Sparkles, Stars } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, Color, MeshStandardMaterial, Object3D, RepeatWrapping, SRGBColorSpace, type AmbientLight, type DirectionalLight, type Group, type HemisphereLight, type InstancedMesh, type Mesh } from 'three';
import { bosses } from '../../data/bosses';
import { quests, type QuestItem, type QuestStage } from '../../data/quests';
import { realms, type Realm } from '../../data/realms';
import { player, useGameStore } from '../../store/gameStore';
import {
  buildings,
  chests,
  EYE_HEIGHT,
  graves,
  graveyard,
  hash,
  ICE_PEAK,
  SCHOOL_PEAK,
  type Peak,
  PATH_HALF_WIDTH,
  paths,
  lived,
  LOG_HEIGHT,
  logs,
  ruins,
  school,
  SCHOOL_GATE,
  solids,
  START,
  surfaces,
  towers,
  trees,
  wreck,
  WORLD_HALF,
  type Chest,
} from '../../world/layout';
import { objectiveComplete } from '../../world/quest';
import { Blights } from './Blights';
import { Bursts } from './bursts';
import { CombatFx } from './CombatFx';
import { DomainDome } from './DomainDome';
import { Glow, LightPool } from './lights';
import { Lens, Reflections } from './Lens';
import { air, Particles } from './particles';
import { Tallies } from './tallies';
import { PlayerController } from './PlayerController';

const FRAGMENT_COLOR = '#5ad1ff';
const WARD_COLOR = '#b58cff';
const SKY = '#0c1420';

/** Mossy forest floor, drawn once onto a canvas and tiled across the ground. */
/** The face of the valley the current hunt takes place in. */
function useRealm(): Realm {
  const stage = useGameStore((s) => s.stage);
  return realms[(quests[stage] ?? quests[quests.length - 1]!).realm];
}

/** Re-renders (and returns a counter that changes) whenever something is smashed or mended. */
function useWreck(): number {
  const [rev, setRev] = useState(wreck.rev);
  useFrame(() => {
    if (wreck.rev !== rev) setRev(wreck.rev);
  });
  return rev;
}

/** What is left of a wall or a house: a low heap of broken stone. */
function RubbleHeap({ x, z, w, d }: { x: number; z: number; w: number; d: number }) {
  return (
    <group position={[x, 0, z]}>
      {Array.from({ length: Math.max(4, Math.round((w + d) * 0.9)) }, (_, i) => (
        <mesh key={i} position={[(hash(i, x) - 0.5) * (w + 1.5), 0.25 + hash(i, z) * 0.4, (hash(i, x + z) - 0.5) * (d + 1.5)]} rotation={[hash(i, 3) * 3, hash(i, 4) * 3, hash(i, 5) * 3]} castShadow>
          <boxGeometry args={[0.5 + hash(i, 6) * 0.9, 0.4 + hash(i, 7) * 0.5, 0.5 + hash(i, 8) * 0.8]} />
          <meshStandardMaterial color={WALL_TONES[i % WALL_TONES.length]} roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function useGroundTexture() {
  return useMemo(() => {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#26382f';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 5200; i++) {
      const tone = hash(i, 1);
      const g = 46 + Math.floor(tone * 46);
      ctx.fillStyle = tone > 0.82 ? `rgba(${g + 30}, ${g + 14}, ${g - 10}, 0.45)` : `rgba(${g - 22}, ${g + 8}, ${g - 12}, 0.5)`;
      ctx.fillRect(hash(i, 2) * size, hash(i, 3) * size, 1 + hash(i, 4) * 4, 1 + hash(i, 5) * 4);
    }
    const texture = new CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(26, 26);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }, []);
}

const DIRT = '#4a4038';

function Ground() {
  const moss = useGroundTexture();
  const realm = useRealm();
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[WORLD_HALF * 2 + 80, WORLD_HALF * 2 + 80]} />
        <meshStandardMaterial map={moss} roughness={1} emissive={realm.glow} emissiveIntensity={realm.tint} />
      </mesh>
      {/* the Batık Sazlık: standing water over everything */}
      {realm.id === 'marsh' && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
          <planeGeometry args={[WORLD_HALF * 2 + 80, WORLD_HALF * 2 + 80]} />
          <meshStandardMaterial color="#2f6f66" emissive="#0d3a36" emissiveIntensity={0.6} roughness={0.15} metalness={0.4} transparent opacity={0.72} />
        </mesh>
      )}
      {/* the trodden earth of the village */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2, 0.015, 18]} receiveShadow>
        <circleGeometry args={[27, 40]} />
        <meshStandardMaterial color={DIRT} roughness={1} transparent opacity={0.8} />
      </mesh>
      {/* the graveyard's pale gravel */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[graveyard.x, 0.02, graveyard.z]} receiveShadow>
        <planeGeometry args={[graveyard.w, graveyard.d]} />
        <meshStandardMaterial color="#3d4250" roughness={1} transparent opacity={0.85} />
      </mesh>
      {/* tracks through the forest */}
      {paths.map(([a, b], i) => {
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        return (
          <mesh key={i} position={[(a.x + b.x) / 2, 0.025, (a.z + b.z) / 2]} rotation={[-Math.PI / 2, 0, Math.atan2(b.x - a.x, b.z - a.z)]} receiveShadow>
            <planeGeometry args={[PATH_HALF_WIDTH * 1.5, length + 3]} />
            <meshStandardMaterial color={DIRT} roughness={1} transparent opacity={0.75} />
          </mesh>
        );
      })}
    </>
  );
}

/** Pines: one instanced trunk and two instanced canopy tiers. */
function Forest() {
  const trunks = useRef<InstancedMesh>(null);
  const lower = useRef<InstancedMesh>(null);
  const upper = useRef<InstancedMesh>(null);
  const realm = useRealm();
  const broken = useWreck();
  useLayoutEffect(() => {
    const dummy = new Object3D();
    const tint = new Color();
    trees.forEach((tree, i) => {
      const place = (mesh: InstancedMesh | null, y: number, sx: number, sy: number) => {
        if (!mesh) return;
        // a felled tree leaves a stump and nothing else
        const down = wreck.trees.has(i);
        const stump = down && mesh === trunks.current;
        dummy.position.set(tree.x, stump ? 0.25 : y * tree.s, tree.z);
        dummy.rotation.set(0, hash(i, 9) * 6, 0);
        if (down && !stump) dummy.scale.set(0, 0, 0);
        else dummy.scale.set(sx * tree.s, stump ? 0.16 : sy * tree.s, sx * tree.s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      };
      place(trunks.current, 1.6, 1, 1);
      place(lower.current, 4.2, 1, 1);
      place(upper.current, 6.6, 0.72, 0.85);
      tint.setHSL(0.38 + hash(i, 4) * 0.08, 0.35, 0.13 + hash(i, 5) * 0.08);
      lower.current?.setColorAt(i, tint);
      upper.current?.setColorAt(i, tint);
    });
    for (const mesh of [trunks.current, lower.current, upper.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [broken]);
  return (
    <>
      <instancedMesh ref={trunks} args={[undefined, undefined, trees.length]} castShadow>
        <cylinderGeometry args={[0.28, 0.42, 3.2, 6]} />
        <meshStandardMaterial color="#2c221c" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={lower} args={[undefined, undefined, trees.length]} castShadow>
        <coneGeometry args={[2.3, 4.6, 7]} />
        <meshStandardMaterial roughness={1} flatShading emissive={realm.glow} emissiveIntensity={realm.tint * 0.8} />
      </instancedMesh>
      <instancedMesh ref={upper} args={[undefined, undefined, trees.length]} castShadow>
        <coneGeometry args={[2.3, 4.6, 7]} />
        <meshStandardMaterial roughness={1} flatShading emissive={realm.glow} emissiveIntensity={realm.tint * 0.8} />
      </instancedMesh>
    </>
  );
}

const WALL_TONES = ['#5d5a66', '#4f5360', '#625a58', '#545a66'];

/** The abandoned village: roofless ruins you can enter, and boarded-up houses you cannot. */
function Village() {
  useWreck();
  return (
    <>
      {buildings.map((b, i) =>
        wreck.boxes.has(i) ? (
          <RubbleHeap key={i} x={b.x} z={b.z} w={b.w} d={b.d} />
        ) : b.kind === 'wall' ? (
          <mesh key={i} position={[b.x, b.h / 2, b.z]} castShadow receiveShadow>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial color={WALL_TONES[i % WALL_TONES.length]} roughness={1} flatShading />
            <Edges color="#8f93a8" />
          </mesh>
        ) : null,
      )}
      {solids.map((b, i) => wreck.boxes.has(i) ? null : (
        <group key={i} position={[b.x, 0, b.z]}>
          <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial color={WALL_TONES[(i + 1) % WALL_TONES.length]} roughness={1} />
            <Edges color="#8f93a8" />
          </mesh>
          {/* sagging roof */}
          <mesh position={[0, b.h + 1.3, 0]} rotation={[0, Math.PI / 4, 0.03]} castShadow>
            <coneGeometry args={[Math.max(b.w, b.d) * 0.78, 2.6, 4]} />
            <meshStandardMaterial color="#2d2a33" roughness={1} flatShading />
          </mesh>
          {/* boarded door and windows on the south face */}
          <mesh position={[0, 1.2, b.d / 2 + 0.03]}>
            <planeGeometry args={[1.5, 2.4]} />
            <meshStandardMaterial color="#2b211b" roughness={1} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side} position={[side * b.w * 0.3, 2.4, b.d / 2 + 0.04]}>
              <mesh>
                <planeGeometry args={[1.1, 1.3]} />
                <meshBasicMaterial color="#0d0e14" />
              </mesh>
              <mesh position={[0, 0, 0.02]} rotation={[0, 0, 0.5 * side]}>
                <planeGeometry args={[1.5, 0.18]} />
                <meshStandardMaterial color="#4a3a2c" roughness={1} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {/* Sisli Köy is still lived in: warm light in the windows */}
      {lived.map((b, i) => wreck.boxes.has(solids.indexOf(b)) ? null : (
        <group key={`l${i}`} position={[b.x, 0, b.z]}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * b.w * 0.3, 2.4, b.d / 2 + 0.07]}>
              <planeGeometry args={[1, 1.2]} />
              <meshBasicMaterial color="#ffc977" toneMapped={false} />
            </mesh>
          ))}
          <mesh position={[0, 1.2, b.d / 2 + 0.06]}>
            <planeGeometry args={[1.4, 2.3]} />
            <meshStandardMaterial color="#6a4526" roughness={1} />
          </mesh>
        </group>
      ))}
      {/* fallen beams inside each ruin */}
      {ruins.map((r, i) => (
        <group key={i} position={[r.x, 0, r.z]}>
          <mesh position={[r.w * 0.22, 0.5, -r.d * 0.25]} rotation={[0.2, 0.7 + i, 0.3]} castShadow>
            <boxGeometry args={[0.3, 0.3, r.d * 0.7]} />
            <meshStandardMaterial color="#3a2d24" roughness={1} />
          </mesh>
          <mesh position={[-r.w * 0.3, 0.2, r.d * 0.2]} rotation={[0, 0.3 * i, 0]} castShadow>
            <boxGeometry args={[1.4, 0.4, 0.9]} />
            <meshStandardMaterial color="#4a4a54" roughness={1} flatShading />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** The towers' insides: every floor slab and ramp, plus dark window slots and a lintel over the door. */
function Towers() {
  return (
    <>
      {surfaces.map((s, i) => {
        const w = s.x1 - s.x0;
        const d = s.z1 - s.z0;
        const rise = s.yb - s.ya;
        const flat = rise === 0;
        return (
          <mesh
            key={i}
            position={[(s.x0 + s.x1) / 2, (s.ya + s.yb) / 2 - 0.12, (s.z0 + s.z1) / 2]}
            rotation={[flat ? 0 : -Math.atan2(rise, d), 0, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[w, 0.24, flat ? d : Math.hypot(d, rise)]} />
            <meshStandardMaterial color={flat ? '#4a4038' : '#5a4a3a'} roughness={1} />
          </mesh>
        );
      })}
      {towers.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]}>
          {/* lintel and wall above the doorway */}
          <mesh position={[0, (t.h + 3.2) / 2, t.d / 2]} castShadow>
            <boxGeometry args={[3.7, t.h - 3.2, 0.5]} />
            <meshStandardMaterial color="#545a66" roughness={1} flatShading />
          </mesh>
          {/* broken roof beams */}
          {[-3, 0, 3].map((x) => (
            <mesh key={x} position={[x, t.h + 0.15, 0]} rotation={[0, 0, x * 0.01]} castShadow>
              <boxGeometry args={[0.35, 0.3, t.d + 1]} />
              <meshStandardMaterial color="#2d2620" roughness={1} />
            </mesh>
          ))}
          {/* window slots on each floor, front and back */}
          {[0, 1, 2].flatMap((floor) =>
            [-1, 1].flatMap((side) =>
              [-3.6, 3.6].map((x) => (
                <mesh key={`${floor}${side}${x}`} position={[x, floor * 4 + 2.3, side * (t.d / 2 + 0.27)]} rotation={[0, side > 0 ? 0 : Math.PI, 0]}>
                  <planeGeometry args={[1.1, 1.5]} />
                  <meshBasicMaterial color="#07080d" />
                </mesh>
              )),
            ),
          )}
          <Glow position={[0, 5.5, 0]} color="#ffb070" intensity={18} distance={14} />
          <Glow position={[0, 9.5, 0]} color="#8fb7ff" intensity={18} distance={14} />
        </group>
      ))}
    </>
  );
}

/** A chest: closed and glowing until opened, then left with its lid thrown back. */
function ChestMesh({ chest, open }: { chest: Chest; open: boolean }) {
  const glow = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (glow.current) glow.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3 + chest.x) * 0.15);
  });
  return (
    <group position={[chest.x, chest.y, chest.z]}>
      <mesh position={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[1, 0.6, 0.65]} />
        <meshStandardMaterial color="#4a2f1c" roughness={0.9} />
      </mesh>
      {[-0.35, 0.35].map((x) => (
        <mesh key={x} position={[x, 0.3, 0]}>
          <boxGeometry args={[0.09, 0.64, 0.69]} />
          <meshStandardMaterial color="#b58a3a" metalness={0.7} roughness={0.4} />
        </mesh>
      ))}
      <group position={[0, 0.6, -0.325]} rotation={[open ? -1.9 : 0, 0, 0]}>
        <mesh position={[0, 0.1, 0.325]} castShadow>
          <boxGeometry args={[1.02, 0.2, 0.67]} />
          <meshStandardMaterial color="#5b3a22" roughness={0.9} />
        </mesh>
      </group>
      {!open && (
        <>
          <mesh ref={glow} position={[0, 0.38, 0.34]}>
            <sphereGeometry args={[0.07, 10, 10]} />
            <meshBasicMaterial color="#ffd76a" toneMapped={false} />
          </mesh>
          <Sparkles count={14} scale={[1.6, 1.6, 1.6]} position={[0, 1, 0]} size={3} speed={0.5} color="#ffd76a" />
          <Glow position={[0, 1, 0.4]} color="#ffd76a" intensity={7} distance={7} />
        </>
      )}
    </group>
  );
}

function Chests() {
  const opened = useGameStore((s) => s.opened);
  return (
    <>
      {chests.map((chest) => (
        <ChestMesh key={chest.id} chest={chest} open={opened.includes(chest.id)} />
      ))}
    </>
  );
}

/** Headstones in rows, with a broken gate and a few old lanterns. */
function Graveyard() {
  const stones = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = stones.current;
    if (!mesh) return;
    const dummy = new Object3D();
    graves.forEach((g, i) => {
      const h = 0.8 + hash(i, 3) * 0.6;
      dummy.position.set(g.x, h / 2, g.z);
      dummy.rotation.set((hash(i, 4) - 0.5) * 0.25, 0, (hash(i, 5) - 0.5) * 0.3);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, []);
  const gateZ = graveyard.z + graveyard.d / 2;
  return (
    <>
      <instancedMesh ref={stones} args={[undefined, undefined, graves.length]} castShadow receiveShadow>
        <boxGeometry args={[0.9, 1, 0.3]} />
        <meshStandardMaterial color="#7c8092" roughness={1} flatShading />
      </instancedMesh>
      {/* gate posts and a leaning lintel on the village side */}
      {[-2, 2].map((dx) => (
        <mesh key={dx} position={[graveyard.x - 8 + dx, 1.6, gateZ]} castShadow>
          <boxGeometry args={[0.5, 3.2, 0.5]} />
          <meshStandardMaterial color="#4c4f5e" roughness={1} flatShading />
        </mesh>
      ))}
      <mesh position={[graveyard.x - 8, 3.3, gateZ]} rotation={[0, 0, 0.08]} castShadow>
        <boxGeometry args={[5, 0.35, 0.5]} />
        <meshStandardMaterial color="#3b3e4c" roughness={1} flatShading />
      </mesh>
      <Glow position={[graveyard.x, 3, graveyard.z]} color="#7fa6ff" intensity={40} distance={26} />
    </>
  );
}

/** A few old lamps that still burn in the village. */
const LAMPS: [number, number][] = [
  [0, 48],
  [-4, 24],
  [6, 2],
  [24, 12],
  [-22, 12],
];

/** Steep peaks ringing the valley. They stand beyond the fog, so they are always on the horizon; the tallest carry snow. */
const PEAKS = Array.from({ length: 13 }, (_, i) => {
  const a = (i / 13) * Math.PI * 2 + hash(i, 40) * 0.3;
  const d = WORLD_HALF + 34 + hash(i, 41) * 46;
  const h = 45 + hash(i, 42) * 65;
  return { x: Math.cos(a) * d, z: Math.sin(a) * d, h, r: 26 + hash(i, 43) * 20, snow: h > 78, turn: hash(i, 44) * 3 };
});

/** The colour of the far air, kept the same as the sky. */
const haze = { value: new Color(SKY) };

/** Far rock: it fades into the air towards its foot, the way a real range does. */
function farRock(color: string, glow = '#000000'): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color, emissive: glow, emissiveIntensity: 0.35, roughness: 1, flatShading: true, fog: false });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uHaze = haze;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vHigh;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHigh = (modelMatrix * vec4(transformed, 1.)).y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHigh; uniform vec3 uHaze;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uHaze, .3 + .65 * smoothstep(75., 4., vHigh));\n#include <opaque_fragment>');
  };
  return m;
}
const ROCKS = [farRock('#2b3350'), farRock('#242b45'), farRock('#1f2640'), farRock('#eef3ff', '#8ea4d8')] as const;

function Mountains() {
  return (
    <>
      {PEAKS.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]} rotation={[0, p.turn, 0]}>
          <mesh position={[0, p.h / 2 - 2, 0]} material={ROCKS[i % 2 ? 0 : 1]}>
            <coneGeometry args={[p.r, p.h, 6]} />
          </mesh>
          {/* a shoulder beside the summit, so the range does not look like a row of cones */}
          <mesh position={[p.r * 0.55, p.h * 0.3 - 2, p.r * 0.2]} material={ROCKS[2]}>
            <coneGeometry args={[p.r * 0.7, p.h * 0.6, 5]} />
          </mesh>
          {p.snow && (
            <>
              <mesh position={[0, p.h * 0.84 - 2, 0]} material={ROCKS[3]}>
                <coneGeometry args={[p.r * 0.33, p.h * 0.33, 6]} />
              </mesh>
              {/* snow falling around the summit */}
              <Sparkles count={70} scale={[p.r * 1.6, p.h * 0.5, p.r * 1.6]} position={[0, p.h * 0.7, 0]} size={26} speed={0.6} opacity={0.9} color="#ffffff" />
            </>
          )}
        </group>
      ))}
    </>
  );
}

/** Snow drifting down over the high ground at the edges of the valley. */
function Snowfall() {
  const ref = useRef<Group>(null);
  const realm = useRealm();
  useFrame(() => {
    if (!ref.current) return;
    // follows the hunter; shows near the mountains, and everywhere in the Buz Diyarı
    ref.current.position.set(player.x, 0, player.z);
    ref.current.visible = realm.snow || player.y > 8 || Math.max(Math.abs(player.x), Math.abs(player.z)) > WORLD_HALF - 45;
    ref.current.position.y = player.y;
  });
  return (
    <group ref={ref}>
      <Sparkles count={260} scale={[50, 16, 50]} position={[0, 8, 0]} size={5} speed={1.4} opacity={0.9} color="#ffffff" />
    </group>
  );
}

const ROCK = '#4b4f5e';
const ICE = '#bfe6ff';

/** A table of rock (or, in the Buz Diyarı, of ice) with its stair. Everything on top stands at `peak.h`. */
function PeakMesh({ peak, icy, steps }: { peak: Peak; icy: boolean; steps: boolean }) {
  const st = peak.stairs;
  const w = peak.x1 - peak.x0;
  const d = peak.z1 - peak.z0;
  const dir = Math.sign(st.top - st.foot);
  const count = Math.round(peak.h / 0.5);
  const run = Math.abs(st.top - st.foot) / count;
  const sw = st.x1 - st.x0;
  const sx = (st.x0 + st.x1) / 2;
  const body = icy ? ICE : ROCK;
  return (
    <>
      <mesh position={[(peak.x0 + peak.x1) / 2, peak.h / 2, (peak.z0 + peak.z1) / 2]} castShadow receiveShadow>
        <boxGeometry args={[w, peak.h, d]} />
        <meshStandardMaterial color={body} roughness={icy ? 0.2 : 1} metalness={icy ? 0.3 : 0} emissive={icy ? '#5aa8d8' : '#000000'} emissiveIntensity={icy ? 0.35 : 0} flatShading />
      </mesh>
      {/* ledges of harder stone banding the cliff */}
      {[0.3, 0.62].map((f) => (
        <mesh key={f} position={[(peak.x0 + peak.x1) / 2, peak.h * f, (peak.z0 + peak.z1) / 2]}>
          <boxGeometry args={[w + 0.5, 0.6, d + 0.5]} />
          <meshStandardMaterial color={icy ? '#e8f6ff' : '#3a3e4c'} roughness={1} flatShading />
        </mesh>
      ))}
      {/* the top: flagstones, or packed snow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(peak.x0 + peak.x1) / 2, peak.h + 0.02, (peak.z0 + peak.z1) / 2]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={icy ? '#f2f8ff' : steps ? '#8e8a80' : '#4a5a44'} roughness={1} />
      </mesh>
      {/* the way up */}
      {Array.from({ length: count }, (_, i) => {
        const top = (i + 0.75) * (peak.h / count);
        return (
          <mesh key={i} position={[sx, top / 2, st.foot + dir * (i + 0.5) * run]} castShadow receiveShadow>
            <boxGeometry args={[sw, top, run + 0.02]} />
            <meshStandardMaterial color={icy ? '#d6efff' : i % 2 ? '#7c7a74' : '#86847c'} roughness={icy ? 0.25 : 1} flatShading={!steps} />
          </mesh>
        );
      })}
      {icy &&
        [0.15, 0.4, 0.7, 0.9].map((f, i) => (
          <mesh key={f} position={[peak.x0 + w * f, peak.h + 3 + i, peak.z0 + d * (i % 2 ? 0.8 : 0.25)]}>
            <coneGeometry args={[1.6, 6 + i * 2, 5]} />
            <meshStandardMaterial color="#e2f4ff" emissive="#6ec0ff" emissiveIntensity={0.5} roughness={0.15} transparent opacity={0.85} flatShading />
          </mesh>
        ))}
    </>
  );
}

/** The two peaks one can climb: the school's mountain with its gated stair, and the eastern hill that freezes over. */
function Peaks() {
  const realm = useRealm();
  const st = SCHOOL_PEAK.stairs;
  const sx = (st.x0 + st.x1) / 2;
  return (
    <>
      <PeakMesh peak={SCHOOL_PEAK} icy={false} steps />
      <PeakMesh peak={ICE_PEAK} icy={realm.id === 'ice'} steps={false} />
      {/* red gates over the stair, climbing with it */}
      {[0.12, 0.38, 0.64, 0.9].map((f) => (
        <group key={f} position={[sx, SCHOOL_PEAK.h * f, st.foot + (st.top - st.foot) * f]}>
          {[-5.4, 5.4].map((x) => (
            <mesh key={x} position={[x, 3.2 - SCHOOL_PEAK.h * f * 0.5, 0]} castShadow>
              <cylinderGeometry args={[0.28, 0.32, 6.4 + SCHOOL_PEAK.h * f, 8]} />
              <meshStandardMaterial color="#8a2b22" roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[0, 6.6, 0]} castShadow>
            <boxGeometry args={[12.6, 0.5, 0.8]} />
            <meshStandardMaterial color="#2a2f3d" roughness={1} />
          </mesh>
          <mesh position={[0, 5.7, 0]}>
            <boxGeometry args={[11.4, 0.35, 0.5]} />
            <meshStandardMaterial color="#8a2b22" roughness={0.9} />
          </mesh>
        </group>
      ))}
      {[0.25, 0.75].map((f) => (
        <Glow key={f} position={[sx, SCHOOL_PEAK.h * f + 4, st.foot + (st.top - st.foot) * f]} color="#ffcf8a" intensity={40} distance={26} />
      ))}
      {/* snow-capped crags behind the school */}
      {[-70, -57, -44, -31, -18].map((x, i) => (
        <group key={x} position={[x, SCHOOL_PEAK.h, 138]}>
          <mesh position={[0, 9 + (i % 2) * 4, 0]} castShadow>
            <coneGeometry args={[8, 18 + (i % 2) * 8, 6]} />
            <meshStandardMaterial color={ROCK} roughness={1} flatShading />
          </mesh>
          <mesh position={[0, 15 + (i % 2) * 7.4, 0]}>
            <coneGeometry args={[3.2, 7.2, 6]} />
            <meshStandardMaterial color="#eef3ff" emissive="#8ea4d8" emissiveIntensity={0.35} roughness={0.9} flatShading />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** The school's name, painted once. */
function paintSign(): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [768, 192];
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#1a0f12';
  g.fillRect(0, 0, 768, 192);
  g.strokeStyle = '#c99a3f';
  g.lineWidth = 6;
  g.strokeRect(12, 12, 744, 168);
  g.font = '800 92px "Avenir Next Condensed", "Arial Narrow", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffd98a';
  g.fillText('CÜCESİ OKULU', 384, 100);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Cücesi Okulu: tiered roofs over the hall and wings, a gate with its name, lanterns along the yard. */
function School() {
  const sign = useMemo(paintSign, []);
  return (
    <group position={[0, SCHOOL_PEAK.h, 0]}>
      {school.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]}>
          <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial color="#d8cdb8" roughness={1} />
            <Edges color="#5a3a2a" />
          </mesh>
          {/* two tiers of wide dark roof */}
          <mesh position={[0, b.h + 0.5, 0]} castShadow>
            <boxGeometry args={[b.w + 3, 0.5, b.d + 3]} />
            <meshStandardMaterial color="#2a2f3d" roughness={1} />
          </mesh>
          <mesh position={[0, b.h + 1.9, 0]} scale={[b.w / b.d > 1 ? b.w / b.d : 1, 1, b.d / b.w > 1 ? b.d / b.w : 1]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[Math.min(b.w, b.d) * 0.75, 2.6, 4]} />
            <meshStandardMaterial color="#232733" roughness={1} flatShading />
          </mesh>
          {/* lit paper windows */}
          {i === 0 &&
            [-14, -8.5, -3, 3, 8.5, 14].map((x) => (
              <mesh key={x} position={[x, 3.4, -b.d / 2 - 0.06]} rotation={[0, Math.PI, 0]}>
                <planeGeometry args={[3, 3.4]} />
                <meshBasicMaterial color="#ffd9a0" toneMapped={false} />
              </mesh>
            ))}
        </group>
      ))}
      {/* the gate */}
      <group position={[SCHOOL_GATE.x, 0, SCHOOL_GATE.z]}>
        {[-3.5, 3.5].map((x) => (
          <mesh key={x} position={[x, 3, 0]} castShadow>
            <cylinderGeometry args={[0.3, 0.35, 6, 8]} />
            <meshStandardMaterial color="#8a2b22" roughness={0.9} />
          </mesh>
        ))}
        <mesh position={[0, 6.1, 0]} castShadow>
          <boxGeometry args={[9.5, 0.5, 0.8]} />
          <meshStandardMaterial color="#2a2f3d" roughness={1} />
        </mesh>
        <mesh position={[0, 5.2, 0]}>
          <boxGeometry args={[7.6, 0.35, 0.5]} />
          <meshStandardMaterial color="#8a2b22" roughness={0.9} />
        </mesh>
        {/* its name on a board, read from either side */}
        {[0, Math.PI].map((turn) => (
          <group key={turn} position={[0, 7.15, 0]} rotation={[0, turn, 0]}>
            <mesh position={[0, 0, 0.09]}>
              <planeGeometry args={[4.6, 1.15]} />
              <meshStandardMaterial map={sign} emissiveMap={sign} emissive="#ffffff" emissiveIntensity={0.18} roughness={0.8} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 7.15, 0]} castShadow>
          <boxGeometry args={[4.8, 1.35, 0.16]} />
          <meshStandardMaterial color="#3a1712" roughness={0.9} />
        </mesh>
        <Glow position={[0, 4.5, 2]} color="#ffcf8a" intensity={30} distance={20} />
      </group>
      {/* training posts in the yard */}
      {[-56, -50, -38, -32].map((x) => (
        <group key={x} position={[x, 0, 116]}>
          <mesh position={[0, 1, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.2, 2, 8]} />
            <meshStandardMaterial color="#6a4a2c" roughness={1} />
          </mesh>
          <mesh position={[0, 1.5, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.07, 0.07, 1.2, 6]} />
            <meshStandardMaterial color="#6a4a2c" roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Fallen trunks to jump over or onto. */
function Logs() {
  return (
    <>
      {logs.map((l, i) => (
        <mesh key={i} position={[l.x, LOG_HEIGHT / 2, l.z]} rotation={[0, l.alongX ? 0 : Math.PI / 2, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[LOG_HEIGHT / 2, LOG_HEIGHT / 2 + 0.04, l.length, 9]} />
          <meshStandardMaterial color="#4a3524" roughness={1} flatShading />
        </mesh>
      ))}
    </>
  );
}

function Lamps() {
  return (
    <>
      {([...LAMPS, [100, 80], [94, 74], [106, 88], [-100, -90], [60, 106], [110, -52], [-110, 58], [20, -102]] as [number, number][]).map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 1.6, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.11, 3.2, 6]} />
            <meshStandardMaterial color="#2a2420" roughness={0.9} />
          </mesh>
          <mesh position={[0, 3.35, 0]}>
            <boxGeometry args={[0.34, 0.4, 0.34]} />
            <meshBasicMaterial color="#ffd9a0" toneMapped={false} />
          </mesh>
          <Glow position={[0, 3.2, 0]} color="#ffcf8a" intensity={26} distance={17} />
        </group>
      ))}
    </>
  );
}

/** Loose stones around the ruins and along the tracks. */
function Rubble() {
  const ref = useRef<InstancedMesh>(null);
  const count = 140;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new Object3D();
    for (let i = 0; i < count; i++) {
      const s = 0.15 + hash(i, 7) * 0.4;
      dummy.position.set(2 + (hash(i, 1) - 0.5) * 70, s * 0.4, 16 + (hash(i, 2) - 0.5) * 70);
      dummy.rotation.set(hash(i, 3) * 3, hash(i, 4) * 3, hash(i, 5) * 3);
      dummy.scale.set(s, s * 0.7, s * 1.3);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} castShadow receiveShadow>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color="#55565f" roughness={1} flatShading />
    </instancedMesh>
  );
}

/** One full day, in seconds. It starts in the evening so the first minutes are dusk, then night. */
const DAY_LENGTH = 300;
const DUSK_SKY = new Color('#d9825a');

/** 0 at midnight, 1 at noon. */
export const daylight = { value: 0 };

/** Turns the sky: sun and moon trade places, and the fog, background and lights follow. */
function DayCycle() {
  const ambient = useRef<AmbientLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const stars = useRef<Group>(null);
  const sun = useRef<Mesh>(null);
  const moon = useRef<Mesh>(null);
  const tint = useMemo(() => new Color(), []);
  const realm = useRealm();
  const [NIGHT_SKY, DAY_SKY] = useMemo(() => [new Color(realm.night), new Color(realm.day)], [realm]);
  useFrame(({ clock, scene, gl }) => {
    const phase = (clock.elapsedTime / DAY_LENGTH + 0.7) % 1; // 0 = sunrise, 0.25 = noon, 0.5 = sunset
    const height = Math.sin(phase * Math.PI * 2);
    const day = Math.max(0, Math.min(1, height * 2.5 + 0.5));
    daylight.value = day;
    air.light = 0.25 + day * 0.75;
    // the whole picture goes through the tone curve, sky included, so the night is lifted and the noon held back
    gl.toneMappingExposure = 1.6 - day * 0.5;
    // warm band at sunrise and sunset
    const dusk = Math.max(0, 1 - Math.abs(height) * 4);
    tint.copy(NIGHT_SKY).lerp(DAY_SKY, day).lerp(DUSK_SKY, dusk * 0.6);
    (scene.background as Color).copy(tint);
    scene.fog?.color.copy(tint);
    haze.value.copy(tint);
    if (scene.fog && 'far' in scene.fog) scene.fog.far = realm.fog + player.y * 6;
    if (ambient.current) ambient.current.intensity = 0.85 + day * 0.9;
    if (hemi.current) hemi.current.intensity = 1.1 + day * 0.9;
    if (stars.current) stars.current.visible = day < 0.4 || realm.id === 'spirit';
    const a = phase * Math.PI * 2;
    sun.current?.position.set(player.x + Math.cos(a) * 240, Math.sin(a) * 200, player.z - 120);
    moon.current?.position.set(player.x - Math.cos(a) * 240, -Math.sin(a) * 200, player.z - 120);
  });
  return (
    <>
      <ambientLight ref={ambient} intensity={0.85} color="#aab6e8" />
      <hemisphereLight ref={hemi} args={['#93a8ff', '#1b2420', 1.1]} />
      <group ref={stars}>
        <Stars radius={150} depth={40} count={2200} factor={4.5} fade speed={0.4} />
      </group>
      <mesh ref={sun}>
        <sphereGeometry args={[16, 24, 24]} />
        <meshBasicMaterial color="#fff2c4" toneMapped={false} fog={false} />
      </mesh>
      <mesh ref={moon}>
        <sphereGeometry args={[10, 24, 24]} />
        <meshBasicMaterial color="#dfe6ff" toneMapped={false} fog={false} />
      </mesh>
    </>
  );
}

/** Moonlight by night, sunlight by day. It follows the player, so shadows stay sharp across the whole map. */
function Moonlight() {
  const light = useRef<DirectionalLight>(null);
  useFrame(() => {
    const l = light.current;
    if (!l) return;
    l.intensity = 2.2 + daylight.value * 2.4;
    l.color.set(daylight.value > 0.5 ? '#fff1d6' : '#cdd6ff');
    l.position.set(player.x - 30, 45, player.z - 40);
    l.target.position.set(player.x, 0, player.z);
    l.target.updateMatrixWorld();
  });
  return (
    <directionalLight
      ref={light}
      intensity={2.2}
      color="#cdd6ff"
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-34}
      shadow-camera-right={34}
      shadow-camera-top={34}
      shadow-camera-bottom={-34}
      shadow-camera-far={150}
      shadow-bias={-0.0004}
      shadow-normalBias={0.03}
    />
  );
}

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
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.5, 0.65, 0.5, 6]} />
        <meshStandardMaterial color="#3a3f5c" roughness={1} flatShading />
      </mesh>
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
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[1.1, 1.25, 0.3, 8]} />
        <meshStandardMaterial color="#33374f" roughness={1} flatShading />
      </mesh>
      <mesh position={[0, 1.4, 0]} rotation={[0, 0.5, 0.04]} castShadow>
        <boxGeometry args={[0.8, 2.4, 0.45]} />
        <meshStandardMaterial color="#4a4e66" roughness={1} flatShading />
      </mesh>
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
          <mesh key={i} position={[Math.cos(angle) * (r + 0.7), 0.9, Math.sin(angle) * (r + 0.7)]} rotation={[0, -angle, 0.06]} castShadow>
            <boxGeometry args={[0.4, 1.8 + (i % 2) * 0.7, 0.4]} />
            <meshStandardMaterial color="#3d4160" roughness={1} flatShading />
          </mesh>
        );
      })}
      <Beam color={enemy.accent} radius={0.5} height={44} />
      <Sparkles count={60} scale={[r * 2, 5, r * 2]} position={[0, 2.5, 0]} size={5} speed={0.6} color={enemy.accent} />
      <Glow position={[0, 3, 0]} color={enemy.accent} intensity={34} distance={24} />
    </group>
  );
}

/** The way to the next realm: a standing ring with a turning disc of light inside it. Blue, or black for the darker realms. */
function PortalMesh() {
  const portal = useGameStore((s) => s.portal);
  const disc = useRef<Mesh>(null);
  const ring = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (disc.current) disc.current.rotation.z = clock.elapsedTime * 2.5;
    if (ring.current) {
      ring.current.rotation.y = Math.atan2(player.x - (portal?.x ?? 0), player.z - (portal?.z ?? 0));
      ring.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.03);
    }
  });
  if (!portal) return null;
  const edge = { blue: '#4db8ff', purple: '#c46bff', black: '#5a5a70' }[portal.tone];
  const core = { blue: '#0a3a8a', purple: '#2a0a4a', black: '#000000' }[portal.tone];
  return (
    <group position={[portal.x, 0, portal.z]}>
      <group ref={ring} position={[0, 2.4, 0]}>
        <mesh>
          <torusGeometry args={[2.1, 0.16, 10, 40]} />
          <meshBasicMaterial color={edge} toneMapped={false} />
        </mesh>
        <mesh ref={disc}>
          <circleGeometry args={[2, 7]} />
          <meshBasicMaterial color={core} transparent opacity={0.92} side={2} />
        </mesh>
        {[1.5, 1, 0.5].map((r, i) => (
          <mesh key={r} position={[0, 0, 0.02 + i * 0.01]} rotation={[0, 0, i * 1.1]}>
            <ringGeometry args={[r - 0.06, r, 5 + i * 2]} />
            <meshBasicMaterial color={edge} transparent opacity={0.6} side={2} toneMapped={false} />
          </mesh>
        ))}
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

/** Fireflies in the valley; frost, marsh light, spirit sparks or cinders elsewhere. */
function Motes() {
  const realm = useRealm();
  return <Sparkles key={realm.id} count={realm.id === 'valley' ? 320 : 700} scale={[WORLD_HALF * 2, 9, WORLD_HALF * 2]} position={[0, 4.5, 0]} size={realm.id === 'valley' ? 2.4 : 4} speed={0.25} opacity={0.6} color={realm.motes} />;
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
      <DayCycle />
      <Moonlight />

      <Ground />
      <Forest />
      <Village />
      <Towers />
      <Chests />
      <Graveyard />
      <Lamps />
      <Mountains />
      <Snowfall />
      <Peaks />
      <School />
      <Logs />
      <Rubble />
      {/* fireflies and drifting mist */}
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
