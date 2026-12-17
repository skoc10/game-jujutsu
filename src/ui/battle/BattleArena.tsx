import { Sparkles, Stars } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3, type Group } from 'three';
import { getUnitDef } from '../../data';
import type { BattleState, Uid } from '../../engine/types';
import type { ActionFx, HitFx } from '../../store/battleStore';
import { Figure } from '../three/Figure';

interface BattleArenaProps {
  battle: BattleState;
  hits: Record<Uid, HitFx>;
  lastAction: ActionFx | null;
  targets: Uid[];
  onSelect: (uid: Uid) => void;
}

const PARTY_Z = 3.2;
const ENEMY_Z = -3.4;
const SPACING = 2.6;
const ENEMY_SCALE = 1.7;

/** Spreads `count` units evenly around x = 0. */
const slotX = (index: number, count: number) => (index - (count - 1) / 2) * SPACING;

/** The HUD covers the lower part of the screen, so the scene is framed in the upper part. */
const VIEW_SHIFT = 0.1;
const CAMERA_HOME = new Vector3(0, 5, 12.5);
const LOOK_HOME = new Vector3(0, 1.2, -0.6);

/**
 * Battle camera: drifts gently, leans toward whoever is acting, and kicks on impacts.
 * `focusX` is the acting unit's x position; `impactSeq` changes on every hit.
 */
function Rig({ focusX, impactSeq, heavy }: { focusX: number; impactSeq: number; heavy: boolean }) {
  const { camera, size } = useThree();
  const look = useRef(LOOK_HOME.clone());
  const kick = useRef(0);
  const firstImpact = useRef(true);

  useEffect(() => {
    if ('setViewOffset' in camera) {
      camera.setViewOffset(size.width, size.height, 0, size.height * VIEW_SHIFT, size.width, size.height);
    }
  }, [camera, size]);

  useEffect(() => {
    if (!firstImpact.current && impactSeq) kick.current = heavy ? 1 : 0.45;
    firstImpact.current = false;
  }, [impactSeq, heavy]);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    kick.current = Math.max(0, kick.current - dt * 3.2);
    const ease = Math.min(1, dt * 2.5);
    const shake = kick.current * 0.22;

    camera.position.x += (CAMERA_HOME.x + focusX * 0.22 + Math.sin(t * 0.35) * 0.35 - camera.position.x) * ease;
    camera.position.y += (CAMERA_HOME.y + Math.sin(t * 0.5) * 0.12 - camera.position.y) * ease;
    camera.position.z += (CAMERA_HOME.z - kick.current * 0.5 - camera.position.z) * ease;
    camera.position.x += Math.sin(t * 90) * shake * 0.5;
    camera.position.y += Math.cos(t * 75) * shake * 0.5;

    look.current.x += (focusX * 0.12 - look.current.x) * ease;
    camera.lookAt(look.current);
  });
  return null;
}

function Floor({ accent }: { accent: string }) {
  const seal = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (seal.current) seal.current.rotation.y = clock.elapsedTime * 0.12;
  });
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[11, 64]} />
        <meshStandardMaterial color="#2a3050" roughness={0.9} metalness={0.1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[40, 48]} />
        <meshStandardMaterial color="#141728" roughness={1} />
      </mesh>

      {/* the seal carved into the arena floor */}
      <group ref={seal} position={[0, 0.02, 0]}>
        {[4.2, 7.6, 10.6].map((r) => (
          <mesh key={r} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[r, r + 0.07, 72]} />
            <meshBasicMaterial color={accent} transparent opacity={0.4} toneMapped={false} />
          </mesh>
        ))}
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[5.6, 5.75, 6]} />
          <meshBasicMaterial color={accent} transparent opacity={0.5} toneMapped={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, Math.PI / 6]}>
          <ringGeometry args={[5.6, 5.75, 6]} />
          <meshBasicMaterial color={accent} transparent opacity={0.3} toneMapped={false} />
        </mesh>
        {Array.from({ length: 12 }, (_, i) => {
          const angle = (i / 12) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(angle) * 9.1, 0, Math.sin(angle) * 9.1]} rotation={[-Math.PI / 2, 0, -angle]}>
              <planeGeometry args={[0.9, 0.1]} />
              <meshBasicMaterial color={accent} transparent opacity={0.55} toneMapped={false} />
            </mesh>
          );
        })}
      </group>

      {/* broken pillars ringing the arena, each capped with a dim brazier */}
      {Array.from({ length: 10 }, (_, i) => {
        const angle = (i / 10) * Math.PI * 2 + 0.3;
        const height = 2.5 + ((i * 7) % 5);
        const x = Math.cos(angle) * 12.5;
        const z = Math.sin(angle) * 12.5;
        return (
          <group key={i} position={[x, 0, z]}>
            <mesh position={[0, height / 2, 0]} rotation={[0, angle, 0]} castShadow>
              <boxGeometry args={[1.2, height, 1.2]} />
              <meshStandardMaterial color="#3b4166" roughness={1} flatShading />
            </mesh>
            <mesh position={[0, 0.2, 0]} rotation={[0, angle, 0]}>
              <boxGeometry args={[1.6, 0.4, 1.6]} />
              <meshStandardMaterial color="#2c3152" roughness={1} />
            </mesh>
            <mesh position={[0, height + 0.18, 0]}>
              <octahedronGeometry args={[0.22, 0]} />
              <meshBasicMaterial color={accent} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

/** The 3D battlefield: the party in the foreground facing the enemy across the arena. */
export function BattleArena({ battle, hits, lastAction, targets, onSelect }: BattleArenaProps) {
  const party = battle.units.filter((u) => u.team === 'player');
  const enemies = battle.units.filter((u) => u.team === 'enemy');
  const accent = enemies[0] ? getUnitDef(enemies[0].defId).accent : '#ffffff';

  const positions = new Map<Uid, [number, number, number]>();
  party.forEach((u, i) => positions.set(u.uid, [slotX(i, party.length), 0, PARTY_Z]));
  enemies.forEach((u, i) => positions.set(u.uid, [slotX(i, enemies.length) * 1.6, 0, ENEMY_Z]));

  const focusX = (battle.activeUid && positions.get(battle.activeUid)?.[0]) || 0;
  const latestHit = Object.values(hits).reduce<HitFx | undefined>(
    (latest, h) => (h.kind === 'damage' && (!latest || h.seq > latest.seq) ? h : latest),
    undefined,
  );

  const figure = (uid: Uid, facing: number, scale: number) => {
    const unit = battle.units.find((u) => u.uid === uid)!;
    const def = getUnitDef(unit.defId);
    return (
      <Figure
        key={uid}
        defId={def.id}
        accent={def.accent}
        position={positions.get(uid)!}
        facing={facing}
        scale={scale}
        active={battle.activeUid === uid}
        targetable={targets.includes(uid)}
        defeated={unit.hp <= 0}
        hit={hits[uid]}
        attackSeq={lastAction?.uid === uid ? lastAction.seq : 0}
        onSelect={() => onSelect(uid)}
      />
    );
  };

  return (
    <Canvas
      shadows
      camera={{ fov: 42, near: 0.1, far: 200, position: CAMERA_HOME.toArray() }}
      dpr={[1, 1.75]}
      data-testid="battle-canvas"
    >
      <color attach="background" args={['#0b0f20']} />
      <fog attach="fog" args={['#0b0f20', 20, 52]} />
      <Stars radius={90} depth={30} count={1400} factor={4} fade speed={0.3} />
      <Rig focusX={focusX} impactSeq={latestHit?.seq ?? 0} heavy={latestHit?.crit ?? false} />

      <ambientLight intensity={1.1} color="#aab6e8" />
      <hemisphereLight args={['#a9b8ff', '#20233a', 1.1]} />
      <pointLight position={[0, 4, PARTY_Z + 4]} color="#ffffff" intensity={45} distance={16} />
      <directionalLight
        position={[6, 12, 8]}
        intensity={2.6}
        color="#dfe6ff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0004}
      />
      <pointLight position={[0, 5, ENEMY_Z]} color={accent} intensity={45} distance={18} />
      <pointLight position={[0, 0.6, 0]} color={accent} intensity={10} distance={12} />

      <Floor accent={accent} />
      {/* embers / motes rising off the arena, tinted by the enemy */}
      <Sparkles count={90} scale={[20, 7, 20]} position={[0, 3.5, 0]} size={4} speed={0.5} color={accent} />
      <Sparkles count={60} scale={[5, 5, 4]} position={[0, 2.5, ENEMY_Z]} size={6} speed={0.9} color={accent} />

      {party.map((u) => figure(u.uid, Math.PI, 1))}
      {enemies.map((u) => figure(u.uid, 0, ENEMY_SCALE))}
    </Canvas>
  );
}
