import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Group, Mesh, MeshStandardMaterial } from 'three';
import { bosses, type BossKind } from '../../data/bosses';
import { getHero, type HeroId } from '../../data/heroes';
import { TEACHER } from '../../data/npcs';
import { getOrb } from '../../data/orbs';
import { getSpirit, type SpiritKind } from '../../data/spirits';
import { traps, type TrapDef } from '../../data/traps';
import { combat, player, useGameStore } from '../../store/gameStore';
import { ARENA_RADIUS, FOES, isBoss, SLAM_RADIUS, spiritGrowth, VORTEX_RADIUS, type Vortex, type Ally, type Drop, type Foe, type Pool, type Projectile } from '../../world/combat';
import { Figure } from '../three/Figure';
import { floorHeight, SCHOOL_PEAK } from '../../world/layout';
import { villageHunters } from './PlayerController';

/** Re-renders the caller whenever blights, drops, projectiles or allies are added or removed. */
function useCombatRev(): number {
  const [rev, setRev] = useState(combat.rev);
  useFrame(() => {
    if (combat.rev !== rev) setRev(combat.rev);
  });
  return rev;
}

type Lesser = 'imp' | 'brute' | 'ember' | 'frost' | 'stalker' | 'spitter' | 'bulwark';

const SKIN: Record<Lesser, string> = { imp: '#3b2a55', brute: '#2a2338', ember: '#3a1408', frost: '#9fd8ee', stalker: '#14241c', spitter: '#3a3a12', bulwark: '#3c3c44' };
const GLOW: Record<Lesser, string> = { imp: '#ff4fd8', brute: '#ff7a3c', ember: '#ffb020', frost: '#d8f6ff', stalker: '#4dffb0', spitter: '#d6ff3a', bulwark: '#ff5a5a' };
/** New kinds borrow a body plan: stalkers and spitters are lean imps, bulwarks are bigger brutes. */
const SHAPE: Record<Lesser, 'imp' | 'brute' | 'ember' | 'frost'> = { imp: 'imp', brute: 'brute', ember: 'ember', frost: 'frost', stalker: 'imp', spitter: 'imp', bulwark: 'brute' };

/** A health bar that always faces the player, hidden while the blight is unhurt. */
function HealthBar({ foe, y, color, root }: { foe: Foe; y: number; color: string; root: React.RefObject<Group | null> }) {
  const bar = useRef<Mesh>(null);
  const holder = useRef<Group>(null);
  useFrame(() => {
    if (!bar.current || !holder.current) return;
    const ratio = Math.max(0, foe.hp / foe.maxHp);
    bar.current.scale.x = ratio;
    bar.current.position.x = -(1 - ratio) * 0.5;
    holder.current.rotation.y = -(root.current?.rotation.y ?? 0) + player.yaw;
    holder.current.visible = ratio < 1;
  });
  return (
    <group ref={holder} position={[0, y, 0]}>
      <mesh>
        <planeGeometry args={[1.04, 0.14]} />
        <meshBasicMaterial color="#000" transparent opacity={0.6} />
      </mesh>
      <mesh ref={bar} position={[0, 0, 0.01]}>
        <planeGeometry args={[1, 0.09]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * Original blight creatures built from primitives.
 * Imps are hunched one-eyed scuttlers; brutes are heavy slabs with a furnace maw;
 * ember blights are drifting coals wrapped in flame; frost blights are walking shards of ice.
 */
function BlightMesh({ foe }: { foe: Foe & { kind: Lesser } }) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const skin = useRef<MeshStandardMaterial>(null);
  const armL = useRef<Mesh>(null);
  const armR = useRef<Mesh>(null);
  const halo = useRef<Group>(null);
  const look = foe.kind;
  const kind = SHAPE[look];
  const phase = foe.id * 1.7;

  useFrame(({ clock }) => {
    const g = root.current;
    if (!g) return;
    const t = clock.elapsedTime + phase;
    // Crawl up out of the ground while rising.
    const sunk = foe.state === 'rise' ? -foe.timer * 1.8 : 0;
    g.position.set(foe.x, sunk, foe.z);
    g.rotation.y = Math.atan2(player.x - foe.x, player.z - foe.z);

    const winding = foe.state === 'windup' || foe.state === 'cast';
    const stunned = foe.state === 'stun';
    if (body.current) {
      const hover = kind === 'ember' ? 0.5 + Math.sin(t * 3) * 0.15 : 0;
      body.current.position.y = hover + Math.abs(Math.sin(t * (kind === 'brute' ? 4 : 9))) * (foe.state === 'chase' && kind !== 'ember' ? 0.12 : 0.03);
      body.current.rotation.x = winding ? -0.35 : stunned ? 0.4 : 0.12;
      body.current.rotation.z = stunned ? Math.sin(t * 20) * 0.08 : 0;
    }
    if (armL.current) armL.current.rotation.x = winding ? -1.9 : -0.5 + Math.sin(t * 6) * 0.25;
    if (armR.current) armR.current.rotation.x = winding ? -1.9 : -0.5 - Math.sin(t * 6) * 0.25;
    if (skin.current) skin.current.emissiveIntensity = foe.flash > 0 ? 3 : winding ? 1.2 : kind === 'ember' ? 0.8 : 0.15;
    if (halo.current) halo.current.rotation.y = t * (kind === 'ember' ? 3 : 0.6);
  });

  const s = look === 'bulwark' ? 2 : look === 'stalker' ? 0.7 : kind === 'brute' ? 1.5 : kind === 'frost' ? 1.2 : kind === 'ember' ? 0.95 : 0.8;
  const limb = <meshStandardMaterial color={SKIN[look]} roughness={kind === 'frost' ? 0.15 : 0.9} metalness={kind === 'frost' ? 0.4 : 0} flatShading />;
  return (
    <group ref={root}>
      <group ref={body} scale={s}>
        {/* torso */}
        <mesh position={[0, 0.85, 0]} castShadow>
          {kind === 'frost' ? <octahedronGeometry args={[0.6, 0]} /> : <dodecahedronGeometry args={[kind === 'brute' ? 0.62 : 0.5, 0]} />}
          <meshStandardMaterial
            ref={skin}
            color={SKIN[look]}
            emissive={GLOW[look]}
            emissiveIntensity={0.15}
            roughness={kind === 'frost' ? 0.1 : 0.9}
            metalness={kind === 'frost' ? 0.5 : 0}
            flatShading
          />
        </mesh>
        {/* head */}
        <mesh position={[0, kind === 'brute' ? 1.45 : 1.4, 0.18]} castShadow>
          {kind === 'frost' ? <tetrahedronGeometry args={[0.38, 0]} /> : <icosahedronGeometry args={[kind === 'brute' ? 0.3 : 0.36, 0]} />}
          {limb}
        </mesh>
        {kind !== 'frost' && kind !== 'ember' && (
          <group position={[0, kind === 'brute' ? 1.3 : 1.28, 0.42]}>
            {/* a torn mouth of crooked teeth, and an eye where no eye should be */}
            {[-0.2, -0.1, 0, 0.1, 0.2].map((x, i) => (
              <mesh key={x} position={[x, i % 2 ? 0.03 : -0.03, 0.06]} rotation={[i % 2 ? Math.PI : 0, 0, x * 2]}>
                <coneGeometry args={[0.035, 0.16 + (i % 3) * 0.05, 4]} />
                <meshStandardMaterial color="#e8e0c8" roughness={0.6} />
              </mesh>
            ))}
            <mesh position={[0.3, 0.32, -0.1]}>
              <sphereGeometry args={[0.09, 8, 8]} />
              <meshBasicMaterial color={GLOW[look]} toneMapped={false} />
            </mesh>
            <mesh position={[-0.34, -0.5, -0.05]}>
              <sphereGeometry args={[0.06, 8, 8]} />
              <meshBasicMaterial color={GLOW[look]} toneMapped={false} />
            </mesh>
          </group>
        )}
        {kind === 'brute' ? (
          // furnace maw
          <mesh position={[0, 0.9, 0.5]}>
            <boxGeometry args={[0.55, 0.22, 0.12]} />
            <meshBasicMaterial color={GLOW.brute} toneMapped={false} />
          </mesh>
        ) : kind === 'frost' ? (
          // two cold slits
          [-0.12, 0.12].map((x) => (
            <mesh key={x} position={[x, 1.42, 0.4]}>
              <boxGeometry args={[0.1, 0.03, 0.04]} />
              <meshBasicMaterial color="#ffffff" toneMapped={false} />
            </mesh>
          ))
        ) : (
          // single eye
          <mesh position={[0, 1.44, 0.48]}>
            <sphereGeometry args={[0.13, 10, 10]} />
            <meshBasicMaterial color={GLOW[look]} toneMapped={false} />
          </mesh>
        )}
        {/* what marks its element: tongues of flame, or a crown of ice spikes */}
        {(kind === 'ember' || kind === 'frost') && (
          <group ref={halo} position={[0, kind === 'ember' ? 0.9 : 1.1, 0]}>
            {[0, 1, 2, 3, 4].map((i) => {
              const a = (i / 5) * Math.PI * 2;
              return (
                <mesh key={i} position={[Math.cos(a) * 0.75, kind === 'ember' ? Math.sin(i * 2) * 0.3 : 0.3, Math.sin(a) * 0.75]} rotation={[0, -a, kind === 'frost' ? 0.5 : 0]}>
                  <coneGeometry args={[kind === 'ember' ? 0.14 : 0.1, kind === 'ember' ? 0.5 : 0.9, 4]} />
                  <meshBasicMaterial color={GLOW[look]} transparent opacity={kind === 'ember' ? 0.85 : 0.7} toneMapped={false} />
                </mesh>
              );
            })}
            {kind === 'ember' && <pointLight color={GLOW.ember} intensity={8} distance={8} />}
          </group>
        )}
        {/* arms, pivoting at the shoulder */}
        {[
          [-0.6, armL],
          [0.6, armR],
        ].map(([x, ref]) => (
          <mesh key={x as number} ref={ref as React.RefObject<Mesh>} position={[x as number, 1.1, 0]}>
            <boxGeometry args={[0.2, 0.2, 0.2]} />
            {limb}
            <mesh position={[0, -0.5, 0]} castShadow>
              <boxGeometry args={[0.2, 0.9, 0.2]} />
              {limb}
            </mesh>
          </mesh>
        ))}
        {/* legs: ember blights have none, they drift */}
        {kind !== 'ember' &&
          [-0.25, 0.25].map((x) => (
            <mesh key={x} position={[x, 0.22, 0]} castShadow>
              <boxGeometry args={[0.24, 0.45, 0.26]} />
              {limb}
            </mesh>
          ))}
      </group>
      {look === 'bulwark' && <SlamRing foe={foe} />}
      {/* stalkers wear two long back spines, spitters a swollen throat */}
      {look === 'stalker' && (
        <mesh position={[0, 1.2, -0.3]} rotation={[-0.7, 0, 0]}>
          <coneGeometry args={[0.08, 1, 4]} />
          <meshBasicMaterial color={GLOW.stalker} toneMapped={false} />
        </mesh>
      )}
      {look === 'spitter' && (
        <mesh position={[0, 0.85, 0.35]}>
          <sphereGeometry args={[0.28, 10, 10]} />
          <meshBasicMaterial color={GLOW.spitter} transparent opacity={0.8} toneMapped={false} />
        </mesh>
      )}
      <HealthBar foe={foe} y={look === 'bulwark' ? 3.8 : kind === 'brute' ? 3 : kind === 'frost' ? 2.5 : 1.9} color={GLOW[look]} root={root} />
    </group>
  );
}

/** The red ring a heavy blight shows on the ground before it slams. */
function SlamRing({ foe }: { foe: Foe }) {
  const ring = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    ring.current.visible = foe.state === 'slam';
    (ring.current.material as unknown as { opacity: number }).opacity = 0.35 + Math.sin(clock.elapsedTime * 18) * 0.2;
  });
  return (
    <mesh ref={ring} visible={false} position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.4, SLAM_RADIUS, 40]} />
      <meshBasicMaterial color="#ff2d4d" transparent opacity={0.4} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/**
 * A blight in the shape of a person. The relic guardians are lean and masked;
 * Malgrim, the strongest, is the same idea grown huge: black glass, a mantle, and a crown of shards that never touches his head.
 */
function HumanBlight({ foe }: { foe: Foe }) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const armR = useRef<Group>(null);
  const crown = useRef<Group>(null);
  const skin = useRef<MeshStandardMaterial>(null);
  const king = foe.kind === 'malgrim' || foe.kind === 'eidolon';
  const glow = foe.kind === 'eidolon' ? bosses.eidolon.accent : king ? bosses.malgrim.accent : '#e8e0ff';
  // Eidolon is a figure of mirror: pale where Malgrim is black
  const dark = foe.kind === 'eidolon' ? '#cfeeee' : king ? '#0c0a12' : '#1a1622';
  const scale = king ? 2.3 : 1.25;

  useFrame(({ clock }) => {
    const g = root.current;
    if (!g || !body.current) return;
    const t = clock.elapsedTime + foe.id;
    g.position.set(foe.x, foe.state === 'rise' ? -foe.timer * 2.4 : 0, foe.z);
    g.rotation.y = Math.atan2(player.x - foe.x, player.z - foe.z);
    const striking = foe.state === 'windup';
    const casting = foe.state === 'cast';
    const slamming = foe.state === 'slam';
    body.current.position.y = Math.sin(t * 2) * 0.04 + (slamming ? (1.3 - foe.timer) * 0.5 : 0);
    body.current.rotation.x = striking ? -0.25 : foe.state === 'stun' ? 0.35 : 0;
    if (armR.current) armR.current.rotation.x = striking ? -2.4 : casting ? -1.5 : slamming ? -2.9 : Math.sin(t * (foe.state === 'chase' ? 7 : 2)) * 0.5;
    if (armL.current) armL.current.rotation.x = casting ? -1.5 : slamming ? -2.9 : -Math.sin(t * (foe.state === 'chase' ? 7 : 2)) * 0.5;
    if (crown.current) crown.current.rotation.y = t * 0.9;
    if (skin.current) skin.current.emissiveIntensity = foe.flash > 0 ? 2.5 : striking || slamming ? 0.9 : 0.25;
  });

  const cloth = <meshStandardMaterial color={dark} roughness={king ? 0.2 : 0.85} metalness={king ? 0.7 : 0} flatShading />;
  return (
    <group ref={root}>
      <group ref={body} scale={scale}>
        {/* legs */}
        {[-0.14, 0.14].map((x) => (
          <mesh key={x} position={[x, 0.42, 0]} castShadow>
            <boxGeometry args={[0.17, 0.84, 0.19]} />
            {cloth}
          </mesh>
        ))}
        {/* torso */}
        <mesh position={[0, 1.15, 0]} castShadow>
          <boxGeometry args={[0.5, 0.68, 0.26]} />
          <meshStandardMaterial ref={skin} color={dark} emissive={glow} emissiveIntensity={0.25} roughness={king ? 0.2 : 0.85} metalness={king ? 0.7 : 0} flatShading />
        </mesh>
        {/* a seam of light down the chest */}
        <mesh position={[0, 1.15, 0.135]}>
          <boxGeometry args={[0.04, 0.6, 0.01]} />
          <meshBasicMaterial color={glow} toneMapped={false} />
        </mesh>
        {/* head with a pale mask: one vertical slit for the king, two hollow eyes for a guardian */}
        <mesh position={[0, 1.7, 0]} castShadow>
          <boxGeometry args={[0.26, 0.3, 0.26]} />
          {cloth}
        </mesh>
        <mesh position={[0, 1.7, 0.135]}>
          <planeGeometry args={[0.22, 0.27]} />
          <meshStandardMaterial color="#e9e4dc" roughness={0.6} />
        </mesh>
        {king ? (
          <mesh position={[0, 1.7, 0.14]}>
            <planeGeometry args={[0.035, 0.2]} />
            <meshBasicMaterial color={glow} toneMapped={false} />
          </mesh>
        ) : (
          [-0.055, 0.055].map((x) => (
            <mesh key={x} position={[x, 1.73, 0.14]}>
              <circleGeometry args={[0.028, 10]} />
              <meshBasicMaterial color="#000" />
            </mesh>
          ))
        )}
        {/* arms */}
        {[
          [-0.33, armL],
          [0.33, armR],
        ].map(([x, ref]) => (
          <group key={x as number} ref={ref as React.RefObject<Group>} position={[x as number, 1.43, 0]}>
            <mesh position={[0, -0.36, 0]} castShadow>
              <boxGeometry args={[0.13, 0.76, 0.14]} />
              {cloth}
            </mesh>
            <mesh position={[0, -0.78, 0]}>
              <boxGeometry args={[0.11, 0.12, 0.12]} />
              <meshBasicMaterial color={glow} toneMapped={false} />
            </mesh>
          </group>
        ))}
        {king && (
          <>
            {/* mantle */}
            <mesh position={[0, 1.0, -0.2]} rotation={[0.12, 0, 0]} castShadow>
              <boxGeometry args={[0.7, 1.3, 0.05]} />
              <meshStandardMaterial color="#3a0612" roughness={0.9} />
            </mesh>
            {/* a broken crown that hovers above the head */}
            <group ref={crown} position={[0, 2.08, 0]}>
              {[0, 1, 2, 3, 4, 5, 6].map((i) => {
                const a = (i / 7) * Math.PI * 2;
                return (
                  <mesh key={i} position={[Math.cos(a) * 0.24, (i % 3) * 0.04, Math.sin(a) * 0.24]} rotation={[0, -a, 0]}>
                    <coneGeometry args={[0.04, 0.2 + (i % 2) * 0.1, 4]} />
                    <meshBasicMaterial color={glow} toneMapped={false} />
                  </mesh>
                );
              })}
            </group>
          </>
        )}
      </group>
      <SlamRing foe={foe} />
      {!king && <HealthBar foe={foe} y={2.6} color={glow} root={root} />}
      <pointLight position={[0, 2.5, 0]} color={glow} intensity={king ? 40 : 10} distance={king ? 22 : 10} />
    </group>
  );
}

/** Pyre and Vesper: their full-size models, stalking the player. */
function BossMesh({ foe }: { foe: Foe & { kind: 'pyre' | 'vesper' } }) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const [attackSeq, setAttackSeq] = useState(0);
  const last = useRef(foe.state);
  const accent = bosses[foe.kind].accent;

  useFrame(() => {
    const g = root.current;
    if (!g || !body.current) return;
    g.position.set(foe.x, foe.state === 'rise' ? -foe.timer * 2.2 : 0, foe.z);
    body.current.rotation.y = Math.atan2(player.x - foe.x, player.z - foe.z);
    // flinch when struck, rear up before a slam
    const flinch = foe.flash > 0 ? 0.92 : 1;
    const rear = foe.state === 'slam' ? 1 + (1.3 - foe.timer) * 0.12 : 1;
    body.current.scale.set(flinch, flinch * rear, flinch);
    if (foe.state !== last.current) {
      if (foe.state === 'windup') setAttackSeq((n) => n + 1);
      last.current = foe.state;
    }
  });

  return (
    <group ref={root}>
      <group ref={body}>
        <Figure defId={foe.kind} accent={accent} position={[0, 0, 0]} facing={0} scale={2.1} attackSeq={attackSeq} />
      </group>
      <SlamRing foe={foe} />
      <pointLight position={[0, 3, 0]} color={accent} intensity={30} distance={18} />
    </group>
  );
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
            <pointLight color={color} intensity={10} distance={8} />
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
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <ringGeometry args={[0.35 * big, 0.45 * big, 20]} />
        <meshBasicMaterial color={color} transparent opacity={0.7} toneMapped={false} />
      </mesh>
    </group>
  );
}

function ProjectileMesh({ shot }: { shot: Projectile }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.position.set(shot.x, 1.3, shot.z);
    ref.current.rotation.y = shot.kind === 'blade' ? clock.elapsedTime * 22 : shot.kind === 'wave' ? Math.atan2(shot.dx, shot.dz) : 0;
  });
  return (
    <group ref={ref} position={[shot.x, 1.3, shot.z]}>
      {shot.kind === 'blade' ? (
        <mesh>
          <boxGeometry args={[1.7, 0.04, 0.14]} />
          <meshStandardMaterial color="#dfe8ff" emissive="#9fc0ff" emissiveIntensity={1.5} metalness={0.8} roughness={0.2} />
        </mesh>
      ) : shot.kind === 'orb' ? (
        <>
          <mesh scale={shot.orb === 'purple' ? 3.2 : 1}>
            <sphereGeometry args={[0.36, 18, 18]} />
            <meshBasicMaterial color={getOrb(shot.orb!).color} toneMapped={false} />
          </mesh>
          <mesh scale={shot.orb === 'purple' ? 3.2 : 1} rotation={[1, 0, 0]}>
            <torusGeometry args={[0.5, 0.03, 6, 24]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.7} toneMapped={false} />
          </mesh>
          <pointLight color={getOrb(shot.orb!).color} intensity={14} distance={9} />
        </>
      ) : shot.kind === 'wave' ? (
        // a wide crescent, standing on edge
        <mesh rotation={[0, 0, 0]}>
          <torusGeometry args={[3, 0.09, 6, 24, Math.PI]} />
          <meshBasicMaterial color="#ffe9a8" toneMapped={false} />
        </mesh>
      ) : (
        <>
          <mesh>
            <sphereGeometry args={[shot.kind === 'hostile' ? 0.3 : 0.42, 16, 16]} />
            <meshBasicMaterial color={shot.kind === 'hostile' ? '#ff3b2d' : '#ffb347'} toneMapped={false} />
          </mesh>
          <pointLight color={shot.kind === 'hostile' ? '#ff3b2d' : '#ff9a3c'} intensity={shot.kind === 'hostile' ? 12 : 30} distance={shot.kind === 'hostile' ? 8 : 14} />
        </>
      )}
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
      {stone && <pointLight position={[0, 2.4, 0.6]} color={trim} intensity={8} distance={9} />}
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

/** A summoned spirit beast: a low, antlered shape of light that runs on four legs. Original to this game. */
function BeastMesh({ ally }: { ally: Ally }) {
  const root = useRef<Group>(null);
  const legs = useRef<(Mesh | null)[]>([]);
  const head = useRef<Group>(null);
  const last = useRef({ x: ally.x, z: ally.z, yaw: 0, strikes: ally.strikes, lunge: 0 });
  const grow = useGameStore((st) => spiritGrowth(st.progress.level)) ** 0.6;
  useFrame(({ clock }, dt) => {
    const g = root.current;
    if (!g) return;
    const m = last.current;
    const moving = Math.hypot(ally.x - m.x, ally.z - m.z) > 0.002;
    if (moving) m.yaw = Math.atan2(ally.x - m.x, ally.z - m.z);
    m.x = ally.x;
    m.z = ally.z;
    if (ally.strikes !== m.strikes) {
      m.strikes = ally.strikes;
      m.lunge = 0.25;
    }
    m.lunge = Math.max(0, m.lunge - dt);
    g.position.set(ally.x, Math.min(1, (25 - ally.life) * 3) * 0 + Math.sin(clock.elapsedTime * 3 + ally.id) * 0.03, ally.z);
    g.rotation.y = m.yaw;
    g.scale.setScalar(Math.min(1, Math.max(0.1, ally.life)) * grow);
    legs.current.forEach((leg, i) => {
      if (leg) leg.rotation.x = moving ? Math.sin(clock.elapsedTime * 16 + (i % 2) * Math.PI) * 0.7 : 0;
    });
    if (head.current) head.current.rotation.x = m.lunge > 0 ? 0.6 : -0.1;
  });
  const glow = '#b48cff';
  const hide = <meshStandardMaterial color="#1b1230" emissive={glow} emissiveIntensity={0.7} roughness={0.6} flatShading />;
  return (
    <group ref={root}>
      <mesh position={[0, 0.75, 0]} castShadow>
        <boxGeometry args={[0.42, 0.42, 1.1]} />
        {hide}
      </mesh>
      {[
        [-0.17, 0.4],
        [0.17, 0.4],
        [-0.17, -0.4],
        [0.17, -0.4],
      ].map(([x, z], i) => (
        <mesh
          key={i}
          ref={(m) => {
            legs.current[i] = m;
          }}
          position={[x!, 0.5, z!]}
        >
          <boxGeometry args={[0.1, 0.1, 0.1]} />
          {hide}
          <mesh position={[0, -0.25, 0]}>
            <boxGeometry args={[0.1, 0.5, 0.1]} />
            {hide}
          </mesh>
        </mesh>
      ))}
      <group ref={head} position={[0, 0.95, 0.6]}>
        <mesh position={[0, 0.08, 0.16]}>
          <boxGeometry args={[0.26, 0.26, 0.42]} />
          {hide}
        </mesh>
        {/* antlers of light */}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.1, 0.22, 0.05]} rotation={[0, 0, -side * 0.5]}>
            <mesh position={[0, 0.2, 0]}>
              <boxGeometry args={[0.03, 0.4, 0.03]} />
              <meshBasicMaterial color={glow} toneMapped={false} />
            </mesh>
            <mesh position={[side * 0.08, 0.3, 0]} rotation={[0, 0, -side * 0.9]}>
              <boxGeometry args={[0.025, 0.2, 0.025]} />
              <meshBasicMaterial color={glow} toneMapped={false} />
            </mesh>
          </group>
        ))}
        {[-0.08, 0.08].map((x) => (
          <mesh key={x} position={[x, 0.12, 0.375]}>
            <sphereGeometry args={[0.03, 8, 8]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
        ))}
      </group>
      {/* a tail of light */}
      <mesh position={[0, 0.9, -0.7]} rotation={[0.7, 0, 0]}>
        <coneGeometry args={[0.07, 0.6, 5]} />
        <meshBasicMaterial color={glow} transparent opacity={0.8} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 1, 0]} color={glow} intensity={5} distance={6} />
    </group>
  );
}

const HOVER: Partial<Record<SpiritKind, number>> = { hawk: 2.6, roc: 3, koi: 1.3 };
const PACK: SpiritKind[] = ['wolf', 'serpent', 'bear'];
const SPIRIT_SCALE: Partial<Record<SpiritKind, number>> = { roc: 2, elephant: 1.3 };

/**
 * The other spirits, as allies or as the wild ones guarding their shrines (those glow red until tamed).
 * Hawk and roc fly, the koi swims through the air, the frog squats and lashes its tongue, the elephant sprays from its trunk.
 */
function SpiritMesh({ kind, at, ally, foe }: { kind: SpiritKind; at: { x: number; z: number }; ally?: Ally; foe?: Foe }) {
  const root = useRef<Group>(null);
  const wingL = useRef<Mesh>(null);
  const wingR = useRef<Mesh>(null);
  const reach = useRef<Mesh>(null);
  const tail = useRef<Mesh>(null);
  const m = useRef({ x: at.x, z: at.z, yaw: 0, strikes: ally?.strikes ?? 0, act: 0, y: 1.15 });
  const color = foe ? '#ff4a5a' : getSpirit(kind).color;
  const grow = useGameStore((st) => spiritGrowth(st.progress.level)) ** 0.6;
  const hover = HOVER[kind] ?? 0;

  useFrame(({ clock }, dt) => {
    const g = root.current;
    if (!g) return;
    const t = clock.elapsedTime + (ally?.id ?? foe?.id ?? 0);
    const s = m.current;
    if (foe) s.yaw = Math.atan2(player.x - at.x, player.z - at.z);
    else if (Math.hypot(at.x - s.x, at.z - s.z) > 0.002) s.yaw = Math.atan2(at.x - s.x, at.z - s.z);
    s.x = at.x;
    s.z = at.z;
    if (ally && ally.strikes !== s.strikes) {
      s.strikes = ally.strikes;
      s.act = 0.35;
    }
    if (foe && (foe.state === 'windup' || foe.state === 'cast')) s.act = 0.2;
    s.act = Math.max(0, s.act - dt);
    const sunk = foe?.state === 'rise' ? -foe.timer * 2 : 0;
    // the mount stands on the ground until it is ridden, then flies just under the hunter
    const carried = kind === 'roc' && ally && combat.riding;
    // with no blight about it comes down and stands on its own feet; otherwise it flies beside the hunter
    const perched = kind === 'roc' && ally && !combat.riding && combat.foes.length === 0;
    const want = carried ? player.y - 0.5 : perched ? 1.15 : sunk + hover + (hover ? Math.sin(t * 2.5) * 0.25 : 0);
    // glide between ground and air instead of snapping
    s.y = kind === 'roc' && ally && !carried ? s.y + (want - s.y) * Math.min(1, dt * 3) : want;
    g.position.set(at.x, s.y, at.z);
    if (carried) s.yaw = player.yaw + Math.PI;
    if (ally) g.scale.setScalar(grow);
    g.rotation.y = s.yaw;
    const flap = perched ? Math.sin(t * 2) * 0.15 : Math.sin(t * (kind === 'koi' ? 5 : 11));
    if (wingL.current) wingL.current.rotation.z = 0.2 + flap * 0.7;
    if (wingR.current) wingR.current.rotation.z = -0.2 - flap * 0.7;
    if (tail.current) tail.current.rotation.y = flap * 0.6;
    // the frog's tongue and the elephant's jet shoot out for a moment when they act
    if (reach.current) {
      const out = s.act > 0 ? 1 : 0.02;
      reach.current.scale.z += (out - reach.current.scale.z) * Math.min(1, dt * 25);
    }
  });

  const skin = <meshStandardMaterial color={foe ? '#2a0a12' : '#161226'} emissive={color} emissiveIntensity={foe?.flash ? 2 : 0.8} roughness={0.6} flatShading />;
  const light = <meshBasicMaterial color={color} toneMapped={false} />;
  return (
    <group ref={root}>
      <group scale={SPIRIT_SCALE[kind] ?? 1}>
        {(kind === 'hawk' || kind === 'roc') && (
          <>
            {/* legs and talons, to stand on */}
            {[-0.14, 0.14].map((x) => (
              <group key={x} position={[x, -0.2, -0.05]}>
                <mesh position={[0, -0.18, 0]}>
                  <cylinderGeometry args={[0.025, 0.035, 0.36, 5]} />
                  {light}
                </mesh>
                {[-0.5, 0, 0.5].map((a) => (
                  <mesh key={a} position={[Math.sin(a) * 0.08, -0.37, 0.07]} rotation={[Math.PI / 2, 0, -a]}>
                    <coneGeometry args={[0.02, 0.16, 4]} />
                    {light}
                  </mesh>
                ))}
              </group>
            ))}
            <mesh scale={[0.5, 0.45, 1]}>
              <sphereGeometry args={[0.5, 10, 8]} />
              {skin}
            </mesh>
            <mesh position={[0, 0.12, 0.55]}>
              <sphereGeometry args={[0.2, 8, 8]} />
              {skin}
            </mesh>
            <mesh position={[0, 0.08, 0.8]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.07, 0.25, 5]} />
              {light}
            </mesh>
            {[
              [-1, wingL],
              [1, wingR],
            ].map(([side, ref]) => (
              <mesh key={side as number} ref={ref as React.RefObject<Mesh>} position={[(side as number) * 0.2, 0.1, 0]}>
                <mesh position={[(side as number) * 0.75, 0, 0]}>
                  <boxGeometry args={[1.5, 0.04, 0.6]} />
                  {skin}
                </mesh>
                <mesh position={[(side as number) * 1.45, 0, -0.1]}>
                  <boxGeometry args={[0.3, 0.03, 0.5]} />
                  {light}
                </mesh>
              </mesh>
            ))}
            <mesh position={[0, 0, -0.6]} rotation={[-Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.2, 0.6, 4]} />
              {light}
            </mesh>
          </>
        )}
        {kind === 'frog' && (
          <>
            <mesh position={[0, 0.4, 0]} scale={[1, 0.7, 1.1]} castShadow>
              <sphereGeometry args={[0.6, 12, 10]} />
              {skin}
            </mesh>
            {[-0.25, 0.25].map((x) => (
              <mesh key={x} position={[x, 0.82, 0.3]}>
                <sphereGeometry args={[0.16, 8, 8]} />
                {light}
              </mesh>
            ))}
            {[-0.5, 0.5].map((x) => (
              <mesh key={x} position={[x, 0.2, -0.3]} rotation={[0, 0, x > 0 ? -0.5 : 0.5]}>
                <boxGeometry args={[0.3, 0.3, 0.8]} />
                {skin}
              </mesh>
            ))}
            {/* tongue: stretches ten metres toward its prey */}
            <mesh ref={reach} position={[0, 0.4, 0.55]} scale={[1, 1, 0.02]}>
              <mesh position={[0, 0, 4.5]}>
                <boxGeometry args={[0.1, 0.06, 9]} />
                <meshBasicMaterial color="#ff7aa8" toneMapped={false} />
              </mesh>
            </mesh>
          </>
        )}
        {kind === 'elephant' && (
          <>
            <mesh position={[0, 1.2, 0]} castShadow>
              <boxGeometry args={[1.2, 1.1, 1.8]} />
              {skin}
            </mesh>
            {[
              [-0.42, 0.6],
              [0.42, 0.6],
              [-0.42, -0.6],
              [0.42, -0.6],
            ].map(([x, z], i) => (
              <mesh key={i} position={[x!, 0.35, z!]} castShadow>
                <cylinderGeometry args={[0.2, 0.22, 0.7, 8]} />
                {skin}
              </mesh>
            ))}
            <mesh position={[0, 1.5, 1.1]} castShadow>
              <boxGeometry args={[0.8, 0.8, 0.7]} />
              {skin}
            </mesh>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * 0.6, 1.55, 0.95]} rotation={[0, side * 0.5, 0]}>
                <boxGeometry args={[0.6, 0.8, 0.06]} />
                {light}
              </mesh>
            ))}
            {[-0.25, 0.25].map((x) => (
              <mesh key={x} position={[x, 1.2, 1.55]} rotation={[Math.PI / 2.4, 0, 0]}>
                <coneGeometry args={[0.06, 0.5, 5]} />
                <meshBasicMaterial color="#fff" toneMapped={false} />
              </mesh>
            ))}
            {/* trunk, raised and level */}
            <mesh position={[0, 1.35, 1.75]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.1, 0.16, 0.9, 8]} />
              {skin}
            </mesh>
            {/* the jet of water */}
            <mesh ref={reach} position={[0, 1.35, 2.2]} scale={[1, 1, 0.02]}>
              <mesh position={[0, 0, 7]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.22, 0.08, 14, 8]} />
                <meshBasicMaterial color="#8fd0ff" transparent opacity={0.75} toneMapped={false} />
              </mesh>
            </mesh>
          </>
        )}
        {kind === 'koi' && (
          <>
            <mesh scale={[0.4, 0.55, 1.1]}>
              <sphereGeometry args={[0.5, 12, 10]} />
              {skin}
            </mesh>
            <mesh ref={tail} position={[0, 0, -0.5]}>
              <mesh position={[0, 0, -0.35]} rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.35, 0.7, 3]} />
                {light}
              </mesh>
            </mesh>
            <mesh position={[0, 0.32, 0]}>
              <boxGeometry args={[0.03, 0.25, 0.5]} />
              {light}
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.9, 0.02, 6, 28]} />
              <meshBasicMaterial color={color} transparent opacity={0.5} toneMapped={false} />
            </mesh>
          </>
        )}
      </group>
      {foe && <HealthBar foe={foe} y={2.4} color={color} root={root} />}
      <pointLight position={[0, 1, 0]} color={color} intensity={5} distance={6} />
    </group>
  );
}

/** Fire left burning on the ground by an orange orb. */
/** A vortex opened by the flying spirits: stacked rings turning in the air, drawing blights in. */
function VortexMesh({ vortex }: { vortex: Vortex }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.elapsedTime * 7;
    ref.current.scale.setScalar(Math.min(1, vortex.life * 2, (4.5 - vortex.life) * 4 + 0.2));
  });
  return (
    <group position={[vortex.x, 0, vortex.z]}>
      <group ref={ref}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i} position={[Math.sin(i * 1.3) * 0.3, 0.5 + i * 1.1, Math.cos(i * 1.3) * 0.3]} rotation={[Math.PI / 2 + 0.12 * (i % 2 ? 1 : -1), 0, 0]}>
            <torusGeometry args={[0.8 + i * 0.55, 0.09, 6, 22, Math.PI * 1.6]} />
            <meshBasicMaterial color={i % 2 ? '#cfe8ff' : '#7fc4ff'} transparent opacity={0.75} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[VORTEX_RADIUS - 0.25, VORTEX_RADIUS, 48]} />
        <meshBasicMaterial color="#7fc4ff" transparent opacity={0.35} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 3, 0]} color="#9fd4ff" intensity={25} distance={16} />
    </group>
  );
}

/** A spirit-touched blight: a pale violet shell and light around whatever body it has. */
function Ghost({ foe }: { foe: Foe }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    g.position.set(foe.x, 1.2 * FOES[foe.kind].radius * 2, foe.z);
    g.rotation.y = clock.elapsedTime * 1.5;
    g.scale.setScalar(1 + Math.sin(clock.elapsedTime * 4 + foe.id) * 0.08);
  });
  const r = FOES[foe.kind].radius * 2 + 0.5;
  return (
    <group ref={ref}>
      <mesh scale={[1, 1.5, 1]}>
        <icosahedronGeometry args={[r, 1]} />
        <meshBasicMaterial color="#c46bff" transparent opacity={0.16} wireframe toneMapped={false} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[Math.cos(i * 2.1) * r, Math.sin(i * 1.7) * r * 0.8, Math.sin(i * 2.1) * r]}>
          <octahedronGeometry args={[0.14, 0]} />
          <meshBasicMaterial color="#e9c8ff" toneMapped={false} />
        </mesh>
      ))}
      <pointLight color="#c46bff" intensity={6} distance={7} />
    </group>
  );
}

function PoolMesh({ pool }: { pool: Pool }) {
  const ref = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) (ref.current.material as unknown as { opacity: number }).opacity = Math.min(0.7, pool.life * 0.4) * (0.8 + Math.sin(clock.elapsedTime * 14) * 0.2);
  });
  return (
    <mesh ref={ref} position={[pool.x, 0.07, pool.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[4, 28]} />
      <meshBasicMaterial color="#ff8a1e" transparent opacity={0.6} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Shared motion for the creatures below: stand at the foe, face the hunter, rise from the ground, arc through a leap. */
function useCreature(foe: Foe, root: React.RefObject<Group | null>, each?: (t: number, winding: boolean) => void) {
  useFrame(({ clock }) => {
    const g = root.current;
    if (!g) return;
    const t = clock.elapsedTime + foe.id * 1.3;
    const air = foe.state === 'leap' ? Math.sin(Math.PI * Math.min(1, 1 - foe.timer / 0.8)) * 4.5 : 0;
    g.position.set(foe.x, (foe.state === 'rise' ? -foe.timer * 2.4 : 0) + air, foe.z);
    g.rotation.y = Math.atan2(player.x - foe.x, player.z - foe.z);
    g.rotation.z = foe.state === 'stun' ? Math.sin(t * 20) * 0.08 : 0;
    each?.(t, foe.state === 'windup' || foe.state === 'cast' || foe.state === 'slam' || foe.state === 'leap');
  });
}

const TOOTH = <meshStandardMaterial color="#e9e2c6" roughness={0.5} />;

/** Ağız: nothing but a gaping mouth, with tiny hands and stubby legs. It hops more than it walks. */
function MawMesh({ foe }: { foe: Foe }) {
  const root = useRef<Group>(null);
  const jaw = useRef<Group>(null);
  const lid = useRef<Group>(null);
  useCreature(foe, root, (t, winding) => {
    const open = winding ? 1.25 : 0.75 + Math.sin(t * 3) * 0.12;
    if (lid.current) lid.current.rotation.x = -open;
    if (jaw.current) jaw.current.rotation.x = open * 0.25;
  });
  const flesh = <meshStandardMaterial color="#3a1626" emissive="#ff3a6a" emissiveIntensity={foe.flash > 0 ? 2.5 : 0.12} roughness={0.8} flatShading side={2} />;
  const ring = (y: number, flip: boolean) =>
    Array.from({ length: 11 }, (_, i) => {
      const a = (-0.5 + i / 10) * Math.PI * 0.95;
      return (
        <mesh key={i} position={[Math.sin(a) * 0.84, y, Math.cos(a) * 0.84]} rotation={[flip ? Math.PI : 0, 0, 0]}>
          <coneGeometry args={[0.07, 0.3 + (i % 3) * 0.12, 4]} />
          {TOOTH}
        </mesh>
      );
    });
  return (
    <group ref={root}>
      <group scale={1.35} position={[0, 0.55, 0]}>
        <group ref={jaw} position={[0, 0.8, -0.3]}>
          <group position={[0, 0, 0.3]}>
            <mesh castShadow>
              <sphereGeometry args={[0.9, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
              {flesh}
            </mesh>
            {ring(0.12, false)}
            {/* the tongue */}
            <mesh position={[0, -0.2, 0.35]} rotation={[0.3, 0, 0]} scale={[1, 0.35, 1.6]}>
              <sphereGeometry args={[0.35, 10, 8]} />
              <meshStandardMaterial color="#c2304e" emissive="#ff2d55" emissiveIntensity={0.5} roughness={0.4} />
            </mesh>
          </group>
        </group>
        <group ref={lid} position={[0, 0.8, -0.6]}>
          <group position={[0, 0, 0.6]}>
            <mesh castShadow>
              <sphereGeometry args={[0.9, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
              {flesh}
            </mesh>
            {ring(-0.12, true)}
            {/* too many small eyes */}
            {[-0.45, -0.15, 0.2, 0.5].map((x, i) => (
              <mesh key={x} position={[x, 0.62 - Math.abs(x) * 0.5, 0.45 + (i % 2) * 0.12]}>
                <sphereGeometry args={[0.07 + (i % 2) * 0.04, 8, 8]} />
                <meshBasicMaterial color="#fff36a" toneMapped={false} />
              </mesh>
            ))}
          </group>
        </group>
        {/* tiny useless hands */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.92, 0.6, 0.2]} rotation={[0.6, 0, side * -0.9]}>
            <cylinderGeometry args={[0.035, 0.05, 0.4, 5]} />
            {flesh}
          </mesh>
        ))}
        {/* stubby legs */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.4, -0.18, 0]}>
            <cylinderGeometry args={[0.16, 0.22, 0.5, 6]} />
            {flesh}
          </mesh>
        ))}
      </group>
      <HealthBar foe={foe} y={3.4} color="#ff3a6a" root={root} />
    </group>
  );
}

/** Sırık: twice a person's height, stick-thin, arms hanging past its knees. */
function LankMesh({ foe }: { foe: Foe }) {
  const root = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const armR = useRef<Group>(null);
  const top = useRef<Group>(null);
  useCreature(foe, root, (t, winding) => {
    if (armL.current) armL.current.rotation.x = winding ? -1.7 : Math.sin(t * 2.4) * 0.3;
    if (armR.current) armR.current.rotation.x = winding ? -1.7 : -Math.sin(t * 2.4) * 0.3;
    if (top.current) top.current.rotation.x = 0.28 + Math.sin(t * 1.3) * 0.06;
  });
  const hide = <meshStandardMaterial color="#c9c2b4" emissive="#7dffcf" emissiveIntensity={foe.flash > 0 ? 2.5 : 0.08} roughness={0.9} flatShading />;
  return (
    <group ref={root}>
      {[-0.22, 0.22].map((x) => (
        <mesh key={x} position={[x, 1.15, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.1, 2.3, 6]} />
          {hide}
        </mesh>
      ))}
      <group ref={top} position={[0, 2.3, 0]}>
        {/* ribs showing through a narrow chest */}
        <mesh position={[0, 0.75, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.3, 1.5, 7]} />
          {hide}
        </mesh>
        {[0.4, 0.65, 0.9, 1.15].map((y) => (
          <mesh key={y} position={[0, y, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.27, 0.025, 4, 10]} />
            <meshStandardMaterial color="#6a6458" roughness={1} />
          </mesh>
        ))}
        {/* a small head, split by a mouth that runs top to bottom */}
        <group position={[0, 1.85, 0.12]}>
          <mesh castShadow scale={[0.8, 1.25, 0.9]}>
            <sphereGeometry args={[0.3, 10, 8]} />
            {hide}
          </mesh>
          <mesh position={[0, -0.02, 0.26]} scale={[0.25, 1, 0.3]}>
            <sphereGeometry args={[0.3, 8, 8]} />
            <meshBasicMaterial color="#1a0508" />
          </mesh>
          {[-0.2, -0.08, 0.04, 0.16].map((y, i) => (
            <mesh key={y} position={[i % 2 ? 0.07 : -0.07, y, 0.3]} rotation={[0, 0, i % 2 ? Math.PI / 2 : -Math.PI / 2]}>
              <coneGeometry args={[0.025, 0.12, 4]} />
              {TOOTH}
            </mesh>
          ))}
          <mesh position={[0.17, 0.2, 0.2]}>
            <sphereGeometry args={[0.07, 8, 8]} />
            <meshBasicMaterial color="#7dffcf" toneMapped={false} />
          </mesh>
        </group>
        {[
          [armL, -1],
          [armR, 1],
        ].map(([ref, side]) => (
          <group key={side as number} ref={ref as React.RefObject<Group | null>} position={[(side as number) * 0.36, 1.4, 0]}>
            <mesh position={[0, -1.4, 0]} castShadow>
              <cylinderGeometry args={[0.045, 0.07, 2.8, 5]} />
              {hide}
            </mesh>
            {[-0.08, 0, 0.08].map((x) => (
              <mesh key={x} position={[x, -2.95, 0.03]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[0.03, 0.4, 4]} />
                <meshStandardMaterial color="#2a2a2a" roughness={0.4} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <HealthBar foe={foe} y={4.9} color="#7dffcf" root={root} />
    </group>
  );
}

/** Çark: a blight grown round old machinery. Riveted plates, a turning gear, one red lens, flesh bulging at the seams. */
function GolemMesh({ foe }: { foe: Foe }) {
  const root = useRef<Group>(null);
  const gear = useRef<Group>(null);
  const armL = useRef<Mesh>(null);
  const armR = useRef<Mesh>(null);
  useCreature(foe, root, (t, winding) => {
    if (gear.current) gear.current.rotation.z = t * (winding ? 9 : 2);
    if (armL.current) armL.current.rotation.x = winding ? -1.6 : Math.sin(t * 3) * 0.2;
    if (armR.current) armR.current.rotation.x = winding ? -1.6 : -Math.sin(t * 3) * 0.2;
  });
  const plate = <meshStandardMaterial color="#4a4640" emissive="#ff5a2a" emissiveIntensity={foe.flash > 0 ? 2 : 0.05} roughness={0.7} metalness={0.25} flatShading />;
  const meat = <meshStandardMaterial color="#5a1a3a" emissive="#ff2d7a" emissiveIntensity={0.35} roughness={0.7} />;
  return (
    <group ref={root}>
      <group scale={1.25}>
        {[-0.38, 0.38].map((x) => (
          <mesh key={x} position={[x, 0.45, 0]} castShadow>
            <boxGeometry args={[0.34, 0.9, 0.4]} />
            {plate}
          </mesh>
        ))}
        <mesh position={[0, 1.45, 0]} castShadow>
          <boxGeometry args={[1.3, 1.2, 0.85]} />
          {plate}
        </mesh>
        {/* flesh pushing out between the plates */}
        {[
          [0.5, 1.0, 0.4],
          [-0.55, 1.6, 0.35],
          [0.1, 0.85, 0.42],
          [-0.2, 2.05, 0.2],
        ].map(([x, y, z], i) => (
          <mesh key={i} position={[x!, y!, z!]}>
            <sphereGeometry args={[0.16 + (i % 2) * 0.07, 8, 8]} />
            {meat}
          </mesh>
        ))}
        {/* rivets */}
        {[-0.5, 0, 0.5].flatMap((x) => [1.05, 1.85].map((y) => (
          <mesh key={`${x}${y}`} position={[x, y, 0.44]}>
            <sphereGeometry args={[0.05, 6, 6]} />
            <meshStandardMaterial color="#8a8278" metalness={0.9} roughness={0.3} />
          </mesh>
        )))}
        {/* the lens */}
        <mesh position={[0, 2.3, 0.1]} castShadow>
          <boxGeometry args={[0.6, 0.45, 0.55]} />
          {plate}
        </mesh>
        <mesh position={[0, 2.3, 0.4]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.13, 0.13, 0.08, 12]} />
          <meshBasicMaterial color="#ff3a2a" toneMapped={false} />
        </mesh>
        {/* the gear on its back, and two pipes */}
        <group ref={gear} position={[0, 1.5, -0.5]}>
          <mesh>
            <torusGeometry args={[0.5, 0.09, 6, 14]} />
            <meshStandardMaterial color="#8a6a3a" metalness={0.8} roughness={0.4} />
          </mesh>
          {Array.from({ length: 8 }, (_, i) => (
            <mesh key={i} position={[Math.cos((i / 8) * Math.PI * 2) * 0.62, Math.sin((i / 8) * Math.PI * 2) * 0.62, 0]} rotation={[0, 0, (i / 8) * Math.PI * 2]}>
              <boxGeometry args={[0.16, 0.14, 0.12]} />
              <meshStandardMaterial color="#8a6a3a" metalness={0.8} roughness={0.4} />
            </mesh>
          ))}
        </group>
        {[-0.45, 0.45].map((x) => (
          <mesh key={x} position={[x, 2.35, -0.35]}>
            <cylinderGeometry args={[0.07, 0.07, 0.7, 6]} />
            <meshStandardMaterial color="#2a2826" metalness={0.8} roughness={0.5} />
          </mesh>
        ))}
        {[
          [armL, -1],
          [armR, 1],
        ].map(([ref, side]) => (
          <mesh key={side as number} ref={ref as React.RefObject<Mesh | null>} position={[(side as number) * 0.85, 1.75, 0]}>
            <boxGeometry args={[0.3, 0.3, 0.3]} />
            {plate}
            <mesh position={[0, -0.6, 0]}>
              <cylinderGeometry args={[0.09, 0.09, 1, 6]} />
              <meshStandardMaterial color="#9a9488" metalness={0.9} roughness={0.25} />
            </mesh>
            <mesh position={[0, -1.25, 0]}>
              <boxGeometry args={[0.42, 0.5, 0.42]} />
              {plate}
            </mesh>
          </mesh>
        ))}
      </group>
      <SlamRing foe={foe} />
      <HealthBar foe={foe} y={3.8} color="#ff5a2a" root={root} />
    </group>
  );
}

type Titan = 'hrimm' | 'morrow' | 'aurel';

/** The body of one of the three later great blights; also worn, smaller, when one walks with the team. */
function TitanBody({ kind, flash, t0 }: { kind: Titan; flash: boolean; t0: number }) {
  const spin = useRef<Group>(null);
  const sway = useRef<Group>(null);
  const accent = bosses[kind].accent;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + t0;
    if (spin.current) spin.current.rotation.y = t * 0.7;
    if (sway.current) {
      sway.current.position.y = kind === 'aurel' ? 0.8 + Math.sin(t * 1.6) * 0.3 : Math.sin(t * 1.2) * 0.06;
      sway.current.rotation.z = Math.sin(t * 0.9) * 0.04;
    }
  });
  const glow = flash ? 2.5 : 0.5;
  if (kind === 'hrimm') {
    const ice = <meshStandardMaterial color="#cfeeff" emissive={accent} emissiveIntensity={glow} roughness={0.12} metalness={0.4} flatShading transparent opacity={0.92} />;
    return (
      <group ref={sway}>
        {[-0.5, 0.5].map((x) => (
          <mesh key={x} position={[x, 1.1, 0]} castShadow>
            <coneGeometry args={[0.42, 2.4, 5]} />
            {ice}
          </mesh>
        ))}
        <mesh position={[0, 3.1, 0]} scale={[1.3, 1.6, 0.9]} castShadow>
          <octahedronGeometry args={[1, 0]} />
          {ice}
        </mesh>
        {/* a cloak of icicles */}
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} position={[Math.cos((i / 8) * Math.PI) * 1.25, 2.6, -0.2 - Math.sin((i / 8) * Math.PI) * 0.8]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.16, 1.6 + (i % 3) * 0.5, 4]} />
            {ice}
          </mesh>
        ))}
        {/* a frozen ram's skull, horns swept back */}
        <mesh position={[0, 4.9, 0.25]} scale={[0.8, 1, 1.2]} castShadow>
          <dodecahedronGeometry args={[0.5, 0]} />
          <meshStandardMaterial color="#e8e4d8" roughness={0.7} flatShading />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.55, 5.05, -0.05]} rotation={[0.3, 0, side * 0.5]}>
            <torusGeometry args={[0.42, 0.1, 5, 10, Math.PI * 1.3]} />
            <meshStandardMaterial color="#b9b3a2" roughness={0.8} flatShading />
          </mesh>
        ))}
        {[-0.18, 0.18].map((x) => (
          <mesh key={x} position={[x, 4.95, 0.72]}>
            <sphereGeometry args={[0.08, 8, 8]} />
            <meshBasicMaterial color={accent} toneMapped={false} />
          </mesh>
        ))}
        {/* the shepherd's crook */}
        <group position={[1.7, 0, 0.4]}>
          <mesh position={[0, 2.9, 0]}>
            <cylinderGeometry args={[0.07, 0.09, 5.8, 6]} />
            <meshStandardMaterial color="#5a6a78" roughness={0.6} />
          </mesh>
          <mesh position={[-0.35, 5.8, 0]} rotation={[0, 0, 0]}>
            <torusGeometry args={[0.35, 0.07, 5, 10, Math.PI]} />
            <meshStandardMaterial color="#cfeeff" emissive={accent} emissiveIntensity={1} />
          </mesh>
        </group>
      </group>
    );
  }
  if (kind === 'morrow') {
    const drowned = <meshStandardMaterial color="#1f3a36" emissive={accent} emissiveIntensity={glow * 0.5} roughness={0.25} metalness={0.2} flatShading />;
    return (
      <group ref={sway}>
        {/* a bloated body that has been under too long */}
        <mesh position={[0, 2.4, 0]} scale={[1.25, 1.45, 1.1]} castShadow>
          <icosahedronGeometry args={[1.3, 1]} />
          {drowned}
        </mesh>
        <mesh position={[0, 4.6, 0.3]} scale={[1, 0.85, 1]} castShadow>
          <icosahedronGeometry args={[0.7, 1]} />
          {drowned}
        </mesh>
        {/* hollow eyes and a slack jaw */}
        {[-0.28, 0.28].map((x) => (
          <mesh key={x} position={[x, 4.75, 0.88]}>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshBasicMaterial color={accent} toneMapped={false} />
          </mesh>
        ))}
        <mesh position={[0, 4.3, 0.85]} scale={[1, 1.5, 0.5]}>
          <sphereGeometry args={[0.24, 10, 8]} />
          <meshBasicMaterial color="#03100e" />
        </mesh>
        {/* too many arms, hanging like weed */}
        <group ref={spin} position={[0, 3.2, 0]}>
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return (
              <group key={i} position={[Math.cos(a) * 1.5, 0, Math.sin(a) * 1.3]} rotation={[0, -a, 0.35]}>
                <mesh position={[0.3, -1.1, 0]}>
                  <cylinderGeometry args={[0.1, 0.05, 2.6 + (i % 3) * 0.5, 5]} />
                  {drowned}
                </mesh>
              </group>
            );
          })}
        </group>
        {/* the rusted badges of the first hunters */}
        {[-0.7, 0, 0.7].map((x, i) => (
          <mesh key={x} position={[x, 2.6 + i * 0.3, 1.45 - Math.abs(x) * 0.3]}>
            <cylinderGeometry args={[0.16, 0.16, 0.04, 6]} />
            <meshStandardMaterial color="#8a5a2a" metalness={0.8} roughness={0.5} />
          </mesh>
        ))}
        {[-0.6, 0.6].map((x) => (
          <mesh key={x} position={[x, 0.55, 0]}>
            <cylinderGeometry args={[0.4, 0.55, 1.1, 7]} />
            {drowned}
          </mesh>
        ))}
      </group>
    );
  }
  const robe = <meshStandardMaterial color="#f4ecd4" emissive={accent} emissiveIntensity={glow * 0.6} roughness={0.5} flatShading />;
  return (
    <group ref={sway}>
      {/* Aurel floats: a long robe with nothing under it */}
      <mesh position={[0, 2.3, 0]} castShadow>
        <coneGeometry args={[1.2, 4.6, 8, 1, true]} />
        {robe}
      </mesh>
      <mesh position={[0, 4.9, 0]} castShadow>
        <sphereGeometry args={[0.5, 12, 10]} />
        <meshStandardMaterial color="#1a1626" roughness={0.4} />
      </mesh>
      {/* a blank mask with one vertical eye, and antlers */}
      <mesh position={[0, 4.9, 0.42]} scale={[0.75, 1, 0.3]}>
        <sphereGeometry args={[0.46, 12, 10]} />
        <meshStandardMaterial color="#fff8e4" roughness={0.3} />
      </mesh>
      <mesh position={[0, 4.95, 0.58]} scale={[0.3, 1, 0.3]}>
        <sphereGeometry args={[0.2, 8, 8]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.3, 5.3, 0]} rotation={[0, 0, side * -0.5]}>
          <mesh position={[0, 0.5, 0]}>
            <cylinderGeometry args={[0.03, 0.06, 1.1, 5]} />
            {robe}
          </mesh>
          <mesh position={[side * 0.2, 0.75, 0]} rotation={[0, 0, side * -0.9]}>
            <cylinderGeometry args={[0.02, 0.04, 0.6, 5]} />
            {robe}
          </mesh>
        </group>
      ))}
      {/* six blades of light for wings */}
      {[-1, 1].flatMap((side) =>
        [0, 1, 2].map((i) => (
          <mesh key={`${side}${i}`} position={[side * (1.3 + i * 0.5), 3.9 + i * 0.6, -0.4]} rotation={[0, 0, side * (-0.5 - i * 0.3)]}>
            <boxGeometry args={[0.16, 2.2 + i * 0.3, 0.05]} />
            <meshBasicMaterial color={accent} transparent opacity={0.8} toneMapped={false} />
          </mesh>
        )),
      )}
      {/* the lanterns of the spirits it keeps */}
      <group ref={spin} position={[0, 3.2, 0]}>
        {Array.from({ length: 6 }, (_, i) => (
          <mesh key={i} position={[Math.cos((i / 6) * Math.PI * 2) * 2.2, Math.sin(i * 2) * 0.5, Math.sin((i / 6) * Math.PI * 2) * 2.2]}>
            <octahedronGeometry args={[0.2, 0]} />
            <meshBasicMaterial color="#fff2c4" toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function TitanMesh({ foe }: { foe: Foe & { kind: Titan } }) {
  const root = useRef<Group>(null);
  useCreature(foe, root);
  const accent = bosses[foe.kind].accent;
  return (
    <group ref={root}>
      <group scale={1.15}>
        <TitanBody kind={foe.kind} flash={foe.flash > 0} t0={foe.id} />
      </group>
      <SlamRing foe={foe} />
      <pointLight position={[0, 4, 1]} color={accent} intensity={40} distance={22} />
    </group>
  );
}

/** Kemik Kurdu, Düğüm Yılanı and Taş Ayısı: spirits that look half like the blights they hunt. */
function PackMesh({ kind, at, ally, foe }: { kind: SpiritKind; at: { x: number; z: number }; ally?: Ally; foe?: Foe }) {
  const root = useRef<Group>(null);
  const parts = useRef<(Group | null)[]>([]);
  const m = useRef({ x: at.x, z: at.z, yaw: 0, strikes: ally?.strikes ?? 0, act: 0 });
  const color = foe ? '#ff4a5a' : getSpirit(kind).color;
  const grow = useGameStore((st) => spiritGrowth(st.progress.level)) ** 0.6;
  useFrame(({ clock }, dt) => {
    const g = root.current;
    if (!g) return;
    const t = clock.elapsedTime + (ally?.id ?? foe?.id ?? 0);
    const s = m.current;
    const moved = Math.hypot(at.x - s.x, at.z - s.z);
    if (foe) s.yaw = Math.atan2(player.x - at.x, player.z - at.z);
    else if (moved > 0.002) s.yaw = Math.atan2(at.x - s.x, at.z - s.z);
    s.x = at.x;
    s.z = at.z;
    if (ally && ally.strikes !== s.strikes) {
      s.strikes = ally.strikes;
      s.act = 0.3;
    }
    if (foe && (foe.state === 'windup' || foe.state === 'cast')) s.act = 0.2;
    s.act = Math.max(0, s.act - dt);
    g.position.set(at.x, foe?.state === 'rise' ? -foe.timer * 2 : 0, at.z);
    g.rotation.y = s.yaw;
    g.scale.setScalar((ally ? grow : 1.2) * (1 + s.act * 0.5));
    const pace = moved > 0.002 || foe ? 1 : 0.2;
    parts.current.forEach((part, i) => {
      if (!part) return;
      if (kind === 'serpent') {
        part.position.x = Math.sin(t * 5 - i * 0.8) * 0.25;
        part.position.y = 0.3 + (i === 0 ? 0.5 + s.act * 2 : 0);
      } else part.rotation.x = Math.sin(t * (kind === 'wolf' ? 14 : 6) + i * Math.PI) * 0.6 * pace;
    });
  });
  const skin = <meshStandardMaterial color={foe ? '#2a0a12' : '#161226'} emissive={color} emissiveIntensity={foe?.flash ? 2 : 0.7} roughness={0.6} flatShading />;
  const bone = <meshStandardMaterial color="#e8e2d0" emissive={color} emissiveIntensity={0.25} roughness={0.6} flatShading />;
  const eye = <meshBasicMaterial color={color} toneMapped={false} />;
  const part = (i: number) => (el: Group | null) => void (parts.current[i] = el);
  return (
    <group ref={root}>
      {kind === 'wolf' && (
        <group position={[0, 0.85, 0]}>
          {/* a spine and bare ribs */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.07, 0.09, 1.5, 6]} />
            {bone}
          </mesh>
          {[-0.4, -0.15, 0.1, 0.35].map((z) => (
            <mesh key={z} position={[0, -0.12, z]}>
              <torusGeometry args={[0.24, 0.03, 4, 10, Math.PI * 1.5]} />
              {bone}
            </mesh>
          ))}
          <mesh position={[0, -0.1, 0]} scale={[0.5, 0.5, 1.3]}>
            <sphereGeometry args={[0.4, 8, 8]} />
            {skin}
          </mesh>
          {/* skull with a long jaw */}
          <mesh position={[0, 0.22, 0.95]} scale={[0.7, 0.7, 1.3]}>
            <dodecahedronGeometry args={[0.26, 0]} />
            {bone}
          </mesh>
          <mesh position={[0, 0.06, 1.2]} rotation={[0.25, 0, 0]}>
            <boxGeometry args={[0.2, 0.06, 0.45]} />
            {bone}
          </mesh>
          {[-0.1, 0.1].map((x) => (
            <mesh key={x} position={[x, 0.3, 1.12]}>
              <sphereGeometry args={[0.05, 6, 6]} />
              {eye}
            </mesh>
          ))}
          {[-0.12, 0.12].map((x) => (
            <mesh key={x} position={[x, 0.5, 0.85]}>
              <coneGeometry args={[0.06, 0.22, 4]} />
              {bone}
            </mesh>
          ))}
          {[
            [-0.2, 0.55],
            [0.2, 0.55],
            [-0.2, -0.55],
            [0.2, -0.55],
          ].map(([x, z], i) => (
            <group key={i} ref={part(i)} position={[x!, -0.1, z!]}>
              <mesh position={[0, -0.38, 0]}>
                <cylinderGeometry args={[0.04, 0.03, 0.75, 5]} />
                {bone}
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.15, -0.95]} rotation={[-0.9, 0, 0]}>
            <coneGeometry args={[0.06, 0.6, 5]} />
            {skin}
          </mesh>
        </group>
      )}
      {kind === 'serpent' && (
        <>
          {Array.from({ length: 9 }, (_, i) => (
            <group key={i} ref={part(i)} position={[0, 0.3, 0.9 - i * 0.42]}>
              <mesh scale={i === 0 ? [1.2, 0.8, 1.5] : 1}>
                <sphereGeometry args={[0.3 - i * 0.022, 8, 8]} />
                {skin}
              </mesh>
              {i === 0 && (
                <>
                  {[-0.14, 0.14].map((x) => (
                    <mesh key={x} position={[x, 0.12, 0.3]}>
                      <sphereGeometry args={[0.06, 6, 6]} />
                      {eye}
                    </mesh>
                  ))}
                  {[-0.1, 0.1].map((x) => (
                    <mesh key={x} position={[x, -0.16, 0.38]} rotation={[Math.PI, 0, 0]}>
                      <coneGeometry args={[0.03, 0.22, 4]} />
                      {bone}
                    </mesh>
                  ))}
                </>
              )}
              {i > 0 && i % 2 === 0 && (
                <mesh position={[0, 0.28, 0]}>
                  <coneGeometry args={[0.05, 0.25, 4]} />
                  {eye}
                </mesh>
              )}
            </group>
          ))}
        </>
      )}
      {kind === 'bear' && (
        <group position={[0, 1, 0]} scale={1.25}>
          <mesh scale={[1, 0.95, 1.35]} castShadow>
            <dodecahedronGeometry args={[0.75, 0]} />
            {skin}
          </mesh>
          {/* slabs of stone grown over its back */}
          {[-0.4, 0, 0.4].map((z, i) => (
            <mesh key={z} position={[0, 0.62, z]} rotation={[0.2 * (i - 1), 0.5 * i, 0]}>
              <boxGeometry args={[0.9 - i * 0.15, 0.22, 0.5]} />
              <meshStandardMaterial color="#6a665e" roughness={1} flatShading />
            </mesh>
          ))}
          <mesh position={[0, 0.25, 1.05]} scale={[1, 0.9, 1.1]} castShadow>
            <dodecahedronGeometry args={[0.42, 0]} />
            {skin}
          </mesh>
          <mesh position={[0, 0.12, 1.45]}>
            <boxGeometry args={[0.3, 0.22, 0.3]} />
            {skin}
          </mesh>
          {[-0.17, 0.17].map((x) => (
            <mesh key={x} position={[x, 0.38, 1.38]}>
              <sphereGeometry args={[0.06, 6, 6]} />
              {eye}
            </mesh>
          ))}
          {[-0.3, 0.3].map((x) => (
            <mesh key={x} position={[x, 0.62, 0.95]}>
              <sphereGeometry args={[0.13, 6, 6]} />
              {skin}
            </mesh>
          ))}
          {[
            [-0.45, 0.6],
            [0.45, 0.6],
            [-0.45, -0.6],
            [0.45, -0.6],
          ].map(([x, z], i) => (
            <group key={i} ref={part(i)} position={[x!, -0.3, z!]}>
              <mesh position={[0, -0.3, 0]}>
                <cylinderGeometry args={[0.2, 0.24, 0.7, 6]} />
                {skin}
              </mesh>
            </group>
          ))}
        </group>
      )}
      <pointLight position={[0, 1.2, 0]} color={color} intensity={5} distance={6} />
    </group>
  );
}

const BODIED = ['ren', 'victor', 'mira', 'kael', 'iris', 'ashe'];

/** A member of the team: a fellow hunter, or a great blight talked round, walking beside the player. */
function CompanionMesh({ ally }: { ally: Ally }) {
  const root = useRef<Group>(null);
  const id = ally.who ?? '';
  const [attackSeq, setAttackSeq] = useState(0);
  const last = useRef({ x: ally.x, z: ally.z, strikes: ally.strikes });
  useFrame(() => {
    const g = root.current;
    if (!g) return;
    const m = last.current;
    if (Math.hypot(ally.x - m.x, ally.z - m.z) > 0.002) g.rotation.y = Math.atan2(ally.x - m.x, ally.z - m.z);
    m.x = ally.x;
    m.z = ally.z;
    // up on a peak they stand on the rock with the hunter
    g.position.set(ally.x, player.y > 2 ? floorHeight(ally, player.y) : 0, ally.z);
    if (ally.strikes !== m.strikes) {
      m.strikes = ally.strikes;
      setAttackSeq((n) => n + 1);
    }
  });
  const boss = id in bosses ? (id as BossKind) : null;
  if (!boss && !BODIED.includes(id)) return null;
  return (
    <group ref={root}>
      {boss === 'hrimm' || boss === 'morrow' || boss === 'aurel' ? (
        <group scale={0.55}>
          <TitanBody kind={boss} flash={false} t0={ally.id} />
        </group>
      ) : (
        <Figure defId={id} accent={boss ? bosses[boss].accent : getHero(id as HeroId).accent} position={[0, 0, 0]} facing={0} scale={boss ? 0.8 : 1} attackSeq={attackSeq} />
      )}
      {/* a green mark: this one is on your side */}
      <mesh position={[0, boss ? 3.6 : 2.5, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.14, 0.3, 4]} />
        <meshBasicMaterial color="#5dffa0" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The people of the school, up on the mountain: the teacher, and the hunters who are not in the team. */
function VillageHunters() {
  const hero = useGameStore((s) => s.progress.hero);
  const team = useGameStore((s) => s.team);
  const waiting = useGameStore((s) => s.jobs);
  return (
    <group position={[0, SCHOOL_PEAK.h, 0]}>
      <group position={[TEACHER.x, 0, TEACHER.z]}>
        <Figure defId="teacher" accent="#b03a2e" position={[0, 0, 0]} facing={TEACHER.facing} scale={1.15} />
        <mesh position={[0, 3, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.18, 0.4, 4]} />
          <meshBasicMaterial color="#ffd76a" toneMapped={false} />
        </mesh>
      </group>
      {villageHunters(hero)
        .filter((n) => !team.includes(n.id))
        .map((n) => (
          <group key={n.id} position={[n.x, 0, n.z]}>
            <Figure defId={n.id} accent={getHero(n.id).accent} position={[0, 0, 0]} facing={n.facing} />
            {/* a marker so they can be found from across the yard; gold while they still have a task */}
            <mesh position={[0, 2.6, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.14, 0.3, 4]} />
              <meshBasicMaterial color={Object.keys(waiting).some((j) => j.startsWith(n.id) && waiting[j]!.claimed) ? getHero(n.id).accent : '#ffd76a'} toneMapped={false} />
            </mesh>
          </group>
        ))}
    </group>
  );
}

export function Blights() {
  useCombatRev();
  return (
    <>
      {traps.map((trap) => (
        <Nest key={trap.id} trap={trap} />
      ))}
      <ArenaWall />
      <VillageHunters />
      {combat.foes.map((foe) =>
        foe.kind === 'wild' ? (
          PACK.includes(foe.spirit ?? 'hawk') ? (
            <PackMesh key={foe.id} kind={foe.spirit!} at={foe} foe={foe} />
          ) : (
            <SpiritMesh key={foe.id} kind={foe.spirit ?? 'hawk'} at={foe} foe={foe} />
          )
        ) : foe.kind === 'shade' || foe.kind === 'malgrim' || foe.kind === 'eidolon' ? (
          <HumanBlight key={foe.id} foe={foe} />
        ) : foe.kind === 'hrimm' || foe.kind === 'morrow' || foe.kind === 'aurel' ? (
          <TitanMesh key={foe.id} foe={foe as Foe & { kind: Titan }} />
        ) : isBoss(foe.kind) ? (
          <BossMesh key={foe.id} foe={foe as Foe & { kind: 'pyre' | 'vesper' }} />
        ) : foe.kind === 'maw' ? (
          <MawMesh key={foe.id} foe={foe} />
        ) : foe.kind === 'lank' ? (
          <LankMesh key={foe.id} foe={foe} />
        ) : foe.kind === 'golem' ? (
          <GolemMesh key={foe.id} foe={foe} />
        ) : (
          <BlightMesh key={foe.id} foe={foe as Foe & { kind: Lesser }} />
        ),
      )}
      {combat.allies.map((ally) =>
        ally.kind === 'hunter' ? (
          <CompanionMesh key={ally.id} ally={ally} />
        ) : ally.kind === 'stag' ? (
          <BeastMesh key={ally.id} ally={ally} />
        ) : PACK.includes(ally.kind) ? (
          <PackMesh key={ally.id} kind={ally.kind} at={ally} ally={ally} />
        ) : (
          <SpiritMesh key={ally.id} kind={ally.kind} at={ally} ally={ally} />
        ),
      )}
      {combat.foes.map((foe) => foe.spectral && <Ghost key={`g${foe.id}`} foe={foe} />)}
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

export type { BossKind };
export const rankOfFoe = (foe: Foe) => FOES[foe.kind].rank;
