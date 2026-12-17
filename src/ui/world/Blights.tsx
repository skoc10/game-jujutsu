import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Group, Mesh, MeshStandardMaterial } from 'three';
import { bosses, type BossKind } from '../../data/bosses';
import { getHero } from '../../data/heroes';
import { getOrb } from '../../data/orbs';
import { getSpirit, type SpiritKind } from '../../data/spirits';
import { traps, type TrapDef } from '../../data/traps';
import { combat, player, useGameStore } from '../../store/gameStore';
import { ARENA_RADIUS, FOES, isBoss, SLAM_RADIUS, spiritGrowth, type Ally, type Drop, type Foe, type Pool, type Projectile } from '../../world/combat';
import { Figure } from '../three/Figure';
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
  const king = foe.kind === 'malgrim';
  const glow = king ? bosses.malgrim.accent : '#e8e0ff';
  const dark = king ? '#0c0a12' : '#1a1622';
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
  const m = useRef({ x: at.x, z: at.z, yaw: 0, strikes: ally?.strikes ?? 0, act: 0 });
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
    const perched = kind === 'roc' && ally && !combat.riding;
    g.position.set(at.x, carried ? player.y - 0.5 : perched ? 0.9 : sunk + hover + (hover ? Math.sin(t * 2.5) * 0.25 : 0), at.z);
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

/** A fellow hunter walking with the player: their full model, turned toward where they are going. */
function CompanionMesh({ ally }: { ally: Ally }) {
  const root = useRef<Group>(null);
  const id = useGameStore((s) => s.companion);
  const [attackSeq, setAttackSeq] = useState(0);
  const last = useRef({ x: ally.x, z: ally.z, strikes: ally.strikes });
  useFrame(() => {
    const g = root.current;
    if (!g) return;
    const m = last.current;
    if (Math.hypot(ally.x - m.x, ally.z - m.z) > 0.002) g.rotation.y = Math.atan2(ally.x - m.x, ally.z - m.z);
    m.x = ally.x;
    m.z = ally.z;
    g.position.set(ally.x, 0, ally.z);
    if (ally.strikes !== m.strikes) {
      m.strikes = ally.strikes;
      setAttackSeq((n) => n + 1);
    }
  });
  if (id !== 'ren' && id !== 'victor' && id !== 'mira') return null;
  return (
    <group ref={root}>
      <Figure defId={id} accent={getHero(id).accent} position={[0, 0, 0]} facing={0} attackSeq={attackSeq} />
    </group>
  );
}

/** The hunters who live in Sisli Köy, waiting to be spoken to. Whoever is travelling with the player is not here. */
function VillageHunters() {
  const hero = useGameStore((s) => s.progress.hero);
  const companion = useGameStore((s) => s.companion);
  return (
    <>
      {villageHunters(hero)
        .filter((n) => n.id !== companion)
        .map((n) => (
          <group key={n.id} position={[n.x, 0, n.z]}>
            <Figure defId={n.id as 'ren' | 'victor' | 'mira'} accent={getHero(n.id).accent} position={[0, 0, 0]} facing={n.facing} />
            {/* a marker so they can be found from across the square */}
            <mesh position={[0, 2.6, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.14, 0.3, 4]} />
              <meshBasicMaterial color={getHero(n.id).accent} toneMapped={false} />
            </mesh>
          </group>
        ))}
    </>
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
          <SpiritMesh key={foe.id} kind={foe.spirit ?? 'hawk'} at={foe} foe={foe} />
        ) : foe.kind === 'shade' || foe.kind === 'malgrim' ? (
          <HumanBlight key={foe.id} foe={foe} />
        ) : isBoss(foe.kind) ? (
          <BossMesh key={foe.id} foe={foe as Foe & { kind: 'pyre' | 'vesper' }} />
        ) : (
          <BlightMesh key={foe.id} foe={foe as Foe & { kind: Lesser }} />
        ),
      )}
      {combat.allies.map((ally) =>
        ally.kind === 'hunter' ? <CompanionMesh key={ally.id} ally={ally} /> : ally.kind === 'stag' ? <BeastMesh key={ally.id} ally={ally} /> : <SpiritMesh key={ally.id} kind={ally.kind} at={ally} ally={ally} />,
      )}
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
