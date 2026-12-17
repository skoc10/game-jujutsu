import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { Group, Mesh, MeshBasicMaterial } from 'three';
import type { UnitDefId } from '../../engine/types';

/**
 * Original low-poly 3D characters built from primitives; no external models.
 * Every model faces +z in its own space and stands with its feet at y = 0.
 */

/** Animation state shared from the Figure wrapper to its model. */
interface Pose {
  /** 0..1 progress of the attack swing, peaking mid-attack. */
  swing: number;
  /** Phase offset so figures do not idle in sync. */
  phase: number;
}

interface HumanLook {
  skin: string;
  hair: string;
  outfit: string;
  dark: string;
  trim: string;
  hairStyle: 'spiky' | 'crop' | 'long';
  extra?: 'blade' | 'spirit';
  /** A cloth tied over the eyes. */
  band?: string;
}

const humans: Record<UnitDefId, HumanLook> = {
  ren: { skin: '#e9c9a8', hair: '#3a418a', outfit: '#3a4488', dark: '#232a5c', trim: '#ff5d73', hairStyle: 'spiky' },
  victor: { skin: '#8a5a3c', hair: '#e3e7ee', outfit: '#6a7088', dark: '#3d4254', trim: '#e8c15a', hairStyle: 'crop', extra: 'blade' },
  mira: { skin: '#f0d5bd', hair: '#2f8a94', outfit: '#4a4f9a', dark: '#2c3068', trim: '#4fd1c5', hairStyle: 'long', extra: 'spirit' },
  kael: { skin: '#d9b08c', hair: '#1c1c22', outfit: '#2a2d36', dark: '#16181e', trim: '#4fc3ff', hairStyle: 'crop' },
  // Soren Vale, the summoner: pale, dark violet, a spirit at his shoulder
  iris: { skin: '#ead9cf', hair: '#2a2440', outfit: '#3a2f5c', dark: '#1f1936', trim: '#b58cff', hairStyle: 'spiky', extra: 'spirit' },
  // Ashe Corvin, the blind master: white hair, a dark cloth over the eyes
  ashe: { skin: '#e6cdb8', hair: '#f1f1f4', outfit: '#1d2130', dark: '#10121c', trim: '#ffd76a', hairStyle: 'spiky', band: '#0e0f16' },
  // Hoca Thorne: grey, in a black coat
  teacher: { skin: '#c9a688', hair: '#a4a8b0', outfit: '#22242c', dark: '#121318', trim: '#b03a2e', hairStyle: 'crop' },
};

function Human({ look, pose }: { look: HumanLook; pose: RefObject<Pose> }) {
  const spirit = useRef<Mesh>(null);
  const torso = useRef<Group>(null);
  const armR = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const head = useRef<Group>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + pose.current.phase;
    const swing = pose.current.swing;
    const breathe = Math.sin(t * 2) * 0.03;

    if (torso.current) {
      torso.current.rotation.x = swing * 0.35;
      torso.current.rotation.y = -swing * 0.5;
      torso.current.position.y = breathe;
    }
    // Right arm winds back, then drives forward; left arm guards.
    if (armR.current) armR.current.rotation.set(-0.25 + Math.sin(t * 2) * 0.05 - swing * 2.3, 0, -0.12 - swing * 0.25);
    if (armL.current) armL.current.rotation.set(-0.25 - Math.sin(t * 2) * 0.05 - swing * 0.7, 0, 0.12 + swing * 0.4);
    if (head.current) head.current.rotation.y = Math.sin(t * 0.7) * 0.12;
    if (spirit.current) spirit.current.position.set(0.75 + Math.sin(t * 1.3) * 0.12, 1.8 + Math.sin(t * 2.1) * 0.1, 0.1 + swing * 1.2);
  });

  const cloth = <meshStandardMaterial color={look.outfit} roughness={0.75} />;
  const darkCloth = <meshStandardMaterial color={look.dark} roughness={0.85} />;
  const skin = <meshStandardMaterial color={look.skin} roughness={0.6} />;
  const trim = <meshStandardMaterial color={look.trim} emissive={look.trim} emissiveIntensity={0.6} />;

  const arm = (side: 1 | -1, ref: RefObject<Group | null>) => (
    <group ref={ref} position={[side * 0.36, 1.4, 0]}>
      <mesh position={[0, -0.16, 0]} castShadow>
        <capsuleGeometry args={[0.09, 0.22, 4, 8]} />
        {cloth}
      </mesh>
      <mesh position={[0, -0.45, 0.03]} castShadow>
        <capsuleGeometry args={[0.075, 0.22, 4, 8]} />
        {darkCloth}
      </mesh>
      {/* wrist band + hand */}
      <mesh position={[0, -0.6, 0.03]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.08, 0.025, 6, 14]} />
        {trim}
      </mesh>
      <mesh position={[0, -0.68, 0.04]}>
        <sphereGeometry args={[0.09, 10, 10]} />
        {skin}
      </mesh>
      {side === 1 && look.extra === 'blade' && (
        <group position={[0, -0.68, 0.06]} rotation={[1.35, 0, 0]}>
          <mesh position={[0, 0.58, 0]}>
            <boxGeometry args={[0.055, 1.05, 0.016]} />
            <meshStandardMaterial color="#eef3fb" metalness={0.9} roughness={0.18} emissive={look.trim} emissiveIntensity={0.35} />
          </mesh>
          <mesh position={[0, 0.03, 0]}>
            <boxGeometry args={[0.2, 0.04, 0.05]} />
            {trim}
          </mesh>
        </group>
      )}
    </group>
  );

  return (
    <>
      {/* legs + shoes, in a slight fighting stance */}
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * 0.17, 0, side * 0.08]} rotation={[0, side * -0.15, 0]}>
          <mesh position={[0, 0.5, 0]} castShadow>
            <capsuleGeometry args={[0.115, 0.56, 4, 8]} />
            {darkCloth}
          </mesh>
          <mesh position={[0, 0.07, 0.06]} castShadow>
            <boxGeometry args={[0.2, 0.14, 0.34]} />
            <meshStandardMaterial color="#14161f" roughness={0.6} />
          </mesh>
        </group>
      ))}

      <group ref={torso}>
        <mesh position={[0, 1.16, 0]} castShadow>
          <capsuleGeometry args={[0.27, 0.4, 4, 12]} />
          {cloth}
        </mesh>
        {/* collar + sash */}
        <mesh position={[0, 1.52, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.15, 0.05, 8, 18]} />
          {darkCloth}
        </mesh>
        <mesh position={[0, 0.9, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.27, 0.055, 8, 22]} />
          {trim}
        </mesh>
        <mesh position={[0.2, 0.72, 0.16]} rotation={[0.1, 0, -0.1]}>
          <boxGeometry args={[0.09, 0.36, 0.02]} />
          {trim}
        </mesh>

        {arm(1, armR)}
        {arm(-1, armL)}

        <group ref={head} position={[0, 1.76, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.23, 20, 20]} />
            {skin}
          </mesh>
          {[-0.085, 0.085].map((x) => (
            <group key={x}>
              <mesh position={[x, 0.02, 0.205]}>
                <sphereGeometry args={[0.03, 8, 8]} />
                <meshStandardMaterial color="#15121a" />
              </mesh>
              <mesh position={[x, 0.085, 0.2]} rotation={[0, 0, x > 0 ? 0.25 : -0.25]}>
                <boxGeometry args={[0.085, 0.02, 0.02]} />
                <meshStandardMaterial color={look.hair} />
              </mesh>
            </group>
          ))}

          {look.band && (
            <mesh position={[0, 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.238, 0.238, 0.09, 20, 1, true]} />
              <meshStandardMaterial color={look.band} roughness={0.9} side={2} />
            </mesh>
          )}

          {look.hairStyle === 'spiky' && (
            <group position={[0, 0.08, -0.02]}>
              {[
                [0, 0.14, 0, 0, 0],
                [-0.15, 0.08, 0.02, 0, 0.65],
                [0.15, 0.08, 0.02, 0, -0.65],
                [0, 0.07, -0.15, -0.75, 0],
                [0.07, 0.12, 0.12, 0.5, -0.2],
                [-0.08, 0.11, -0.06, -0.3, 0.3],
              ].map(([x, y, z, rx, rz], i) => (
                <mesh key={i} position={[x!, y!, z!]} rotation={[rx!, 0, rz!]}>
                  <coneGeometry args={[0.1, 0.32, 6]} />
                  <meshStandardMaterial color={look.hair} roughness={0.9} flatShading />
                </mesh>
              ))}
            </group>
          )}
          {look.hairStyle === 'crop' && (
            <mesh position={[0, 0.01, -0.02]}>
              <sphereGeometry args={[0.245, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2.1]} />
              <meshStandardMaterial color={look.hair} roughness={0.9} />
            </mesh>
          )}
          {look.hairStyle === 'long' && (
            <>
              <mesh position={[0, 0.01, -0.03]}>
                <sphereGeometry args={[0.255, 18, 12, 0, Math.PI * 2, 0, Math.PI / 1.9]} />
                <meshStandardMaterial color={look.hair} roughness={0.9} />
              </mesh>
              <mesh position={[0, -0.42, -0.2]} rotation={[0.08, 0, 0]}>
                <boxGeometry args={[0.42, 0.9, 0.1]} />
                <meshStandardMaterial color={look.hair} roughness={0.9} />
              </mesh>
              <mesh position={[0.22, -0.3, 0.06]} rotation={[0, 0, -0.08]}>
                <capsuleGeometry args={[0.04, 0.5, 4, 6]} />
                {trim}
              </mesh>
            </>
          )}
        </group>
      </group>

      {look.extra === 'spirit' && (
        <mesh ref={spirit} position={[0.75, 1.8, 0.1]}>
          <sphereGeometry args={[0.15, 16, 16]} />
          <meshStandardMaterial color={look.trim} emissive={look.trim} emissiveIntensity={2} transparent opacity={0.85} toneMapped={false} />
          <pointLight color={look.trim} intensity={2.5} distance={4} />
        </mesh>
      )}
    </>
  );
}

/** Pyre: a hulking basalt body split by glowing seams, crowned with horns. */
function Pyre({ accent, pose }: { accent: string; pose: RefObject<Pose> }) {
  const armR = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const chest = useRef<Group>(null);
  const seams = useRef<Group>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const swing = pose.current.swing;
    if (armR.current) armR.current.rotation.set(-swing * 2.1, 0, -0.5 + Math.sin(t * 1.4) * 0.05);
    if (armL.current) armL.current.rotation.set(-swing * 1.2, 0, 0.5 - Math.sin(t * 1.4) * 0.05);
    if (chest.current) chest.current.rotation.x = swing * 0.3 + Math.sin(t * 1.4) * 0.02;
    // The seams smoulder: brighter while attacking.
    const heat = 1 + Math.sin(t * 3) * 0.12 + swing * 0.5;
    seams.current?.scale.set(heat, 1, heat);
  });

  const rock = <meshStandardMaterial color="#3a2d33" roughness={1} flatShading />;
  const glow = <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={2.6} toneMapped={false} />;

  const arm = (side: 1 | -1, ref: RefObject<Group | null>) => (
    <group ref={ref} position={[side * 0.66, 1.62, 0.05]}>
      <mesh position={[0, -0.42, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.14, 0.9, 6]} />
        {rock}
      </mesh>
      <mesh position={[0, -0.95, 0.04]} castShadow>
        <dodecahedronGeometry args={[0.24, 0]} />
        {rock}
      </mesh>
      <mesh position={[0, -0.5, 0.15]}>
        <boxGeometry args={[0.04, 0.5, 0.04]} />
        {glow}
      </mesh>
    </group>
  );

  return (
    <>
      {[-0.3, 0.3].map((x) => (
        <mesh key={x} position={[x, 0.42, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.28, 0.84, 6]} />
          {rock}
        </mesh>
      ))}
      <group ref={chest}>
        <mesh position={[0, 1.25, 0]} castShadow>
          <dodecahedronGeometry args={[0.66, 0]} />
          {rock}
        </mesh>
        {/* shoulder plates */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.62, 1.7, 0]} rotation={[0, 0, side * -0.4]} castShadow>
            <coneGeometry args={[0.3, 0.42, 5]} />
            {rock}
          </mesh>
        ))}
        {arm(1, armR)}
        {arm(-1, armL)}

        <mesh position={[0, 2.08, 0.05]} castShadow>
          <icosahedronGeometry args={[0.35, 0]} />
          {rock}
        </mesh>
        {[
          [-0.27, 2.46, 0, 0.5],
          [0.27, 2.46, 0, -0.5],
          [0, 2.56, -0.05, 0],
        ].map(([x, y, z, rz], i) => (
          <mesh key={i} position={[x!, y!, z!]} rotation={[0, 0, rz!]} castShadow>
            <coneGeometry args={[0.09, 0.56, 5]} />
            {rock}
          </mesh>
        ))}
        {[-0.13, 0.13].map((x) => (
          <mesh key={x} position={[x, 2.1, 0.33]}>
            <sphereGeometry args={[0.06, 8, 8]} />
            {glow}
          </mesh>
        ))}
        <mesh position={[0, 1.93, 0.33]}>
          <boxGeometry args={[0.26, 0.035, 0.03]} />
          {glow}
        </mesh>

        <group ref={seams} position={[0, 1.25, 0]}>
          <mesh position={[0, 0, 0.62]} rotation={[0, 0, 0.25]}>
            <boxGeometry args={[0.05, 0.85, 0.04]} />
            {glow}
          </mesh>
          <mesh position={[0.2, 0.15, 0.56]} rotation={[0, 0, -0.9]}>
            <boxGeometry args={[0.04, 0.42, 0.04]} />
            {glow}
          </mesh>
          <mesh position={[-0.22, -0.18, 0.54]} rotation={[0, 0, 1.1]}>
            <boxGeometry args={[0.04, 0.34, 0.04]} />
            {glow}
          </mesh>
        </group>
      </group>
      <pointLight position={[0, 1.4, 0.9]} color={accent} intensity={7} distance={6} />
    </>
  );
}

/** Vesper: a pale, shifting mass with mismatched eyes; its lobes never hold a shape. */
function Vesper({ accent, pose }: { accent: string; pose: RefObject<Pose> }) {
  const lobes = useRef<Group>(null);
  const reach = useRef<Mesh>(null);
  const eyes = useRef<Group>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const swing = pose.current.swing;
    lobes.current?.children.forEach((lobe, i) => {
      lobe.scale.setScalar(1 + Math.sin(t * (1.1 + i * 0.37) + i) * 0.09);
    });
    // One lobe stretches into a grasping limb when it attacks.
    if (reach.current) {
      reach.current.position.set(-0.55, 1.1 + swing * 0.3, 0.1 + swing * 1.5);
      reach.current.scale.set(1 - swing * 0.3, 1 - swing * 0.3, 1 + swing * 2.2);
    }
    eyes.current?.children.forEach((eye, i) => {
      eye.rotation.set(Math.sin(t * 0.9 + i * 2) * 0.25, Math.cos(t * 0.7 + i) * 0.3, 0);
    });
  });

  const flesh = <meshStandardMaterial color="#d9d2e6" roughness={0.3} metalness={0.05} />;
  const eye = (x: number, y: number, z: number, r: number) => (
    <group key={`${x}-${y}`} position={[x, y, z]}>
      <mesh>
        <sphereGeometry args={[r, 14, 14]} />
        <meshStandardMaterial color="#0b0d18" roughness={0.2} />
      </mesh>
      <mesh position={[0, 0, r * 0.7]}>
        <sphereGeometry args={[r * 0.5, 10, 10]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={2.4} toneMapped={false} />
      </mesh>
    </group>
  );

  return (
    <>
      <group ref={lobes}>
        <mesh position={[0, 0.75, 0]} scale={[1, 1.25, 0.9]} castShadow>
          <sphereGeometry args={[0.6, 24, 24]} />
          {flesh}
        </mesh>
        <mesh position={[0.1, 1.65, 0.05]} castShadow>
          <sphereGeometry args={[0.45, 24, 24]} />
          {flesh}
        </mesh>
        <mesh position={[0.6, 0.95, -0.05]} castShadow>
          <sphereGeometry args={[0.34, 18, 18]} />
          {flesh}
        </mesh>
        <mesh position={[0.45, 2.05, -0.1]} castShadow>
          <sphereGeometry args={[0.2, 14, 14]} />
          {flesh}
        </mesh>
        <mesh position={[-0.3, 0.3, 0.25]} castShadow>
          <sphereGeometry args={[0.28, 16, 16]} />
          {flesh}
        </mesh>
      </group>
      <mesh ref={reach} position={[-0.55, 1.1, 0.1]} castShadow>
        <sphereGeometry args={[0.3, 18, 18]} />
        {flesh}
      </mesh>
      <group ref={eyes}>
        {eye(-0.08, 1.72, 0.4, 0.12)}
        {eye(0.3, 1.58, 0.36, 0.07)}
        {eye(0.02, 1.98, 0.3, 0.05)}
        {eye(0.2, 0.9, 0.52, 0.06)}
      </group>
      <pointLight position={[0, 1.5, 0.9]} color={accent} intensity={5} distance={6} />
    </>
  );
}

function Model({ defId, accent, pose }: { defId: UnitDefId; accent: string; pose: RefObject<Pose> }): ReactNode {
  if (defId === 'pyre') return <Pyre accent={accent} pose={pose} />;
  if (defId === 'vesper') return <Vesper accent={accent} pose={pose} />;
  return <Human look={humans[defId] ?? humans.ren!} pose={pose} />;
}

/** A number and burst shown when the unit is hit or healed. */
export interface FigureHit {
  seq: number;
  amount: number;
  crit: boolean;
  kind: 'damage' | 'heal';
}

export interface FigureProps {
  defId: UnitDefId;
  accent: string;
  position: [number, number, number];
  /** Radians around y; 0 faces +z. */
  facing?: number;
  scale?: number;
  active?: boolean;
  targetable?: boolean;
  defeated?: boolean;
  /** Latest hit taken; a new seq restarts the hit reaction. */
  hit?: FigureHit;
  /** Changes whenever the unit attacks; restarts the attack animation. */
  attackSeq?: number;
  onSelect?: () => void;
}

const ATTACK_TIME = 0.5;
const HIT_TIME = 0.45;
const LUNGE = 1.6;

const burstColor = (hit: FigureHit | undefined) => (hit?.kind === 'heal' ? '#4ade80' : hit?.crit ? '#fcd34d' : '#ffffff');

export function Figure({
  defId,
  accent,
  position,
  facing = 0,
  scale = 1,
  active = false,
  targetable = false,
  defeated = false,
  hit,
  attackSeq = 0,
  onSelect,
}: FigureProps) {
  const body = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const burst = useRef<Mesh>(null);
  const pose = useRef<Pose>({ swing: 0, phase: position[0] * 1.7 });
  const attack = useRef(0);
  const reaction = useRef(0);
  const fall = useRef(0);
  const mounted = useRef(false);

  useEffect(() => {
    if (mounted.current && attackSeq) attack.current = ATTACK_TIME;
  }, [attackSeq]);
  useEffect(() => {
    if (mounted.current && hit) reaction.current = HIT_TIME;
    mounted.current = true;
  }, [hit?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const hurt = hit?.kind === 'damage';

  useFrame(({ clock }, dt) => {
    const g = body.current;
    if (!g) return;
    attack.current = Math.max(0, attack.current - dt);
    reaction.current = Math.max(0, reaction.current - dt);
    fall.current += ((defeated ? 1 : 0) - fall.current) * Math.min(1, dt * 4);

    const attackT = attack.current > 0 ? 1 - attack.current / ATTACK_TIME : 0;
    const swing = attack.current > 0 ? Math.sin(attackT * Math.PI) : 0;
    pose.current.swing = swing;

    const hitT = reaction.current / HIT_TIME;
    const shake = hurt && reaction.current > 0 ? Math.sin(reaction.current * 70) * 0.14 * hitT : 0;
    const recoil = hurt ? -hitT * 0.35 : 0;
    const bob = defeated ? 0 : Math.sin(clock.elapsedTime * 2 + pose.current.phase) * 0.03;

    g.position.set(shake, bob - fall.current * 0.3, swing * LUNGE + recoil);
    g.rotation.x = -fall.current * 1.45 - (hurt ? hitT * 0.18 : 0);

    if (ring.current) {
      ring.current.visible = !defeated && (active || targetable);
      ring.current.rotation.z = clock.elapsedTime * (targetable ? 1.6 : 0.5);
      ring.current.scale.setScalar(targetable ? 1 + Math.sin(clock.elapsedTime * 6) * 0.08 : 1);
    }
    if (burst.current) {
      burst.current.visible = reaction.current > 0;
      burst.current.scale.setScalar(0.4 + (1 - hitT) * (hit?.crit ? 2.6 : 1.7));
      (burst.current.material as MeshBasicMaterial).opacity = hitT * 0.75;
    }
  });

  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!targetable) return;
    e.stopPropagation();
    onSelect?.();
  };

  return (
    <group position={position} rotation={[0, facing, 0]} scale={scale}>
      <group
        ref={body}
        onClick={click}
        onPointerOver={() => targetable && (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <Model defId={defId} accent={accent} pose={pose} />
      </group>

      {/* turn / target ring: a hexagonal seal on the floor */}
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} visible={false}>
        <ringGeometry args={[0.78, 0.94, 6]} />
        <meshBasicMaterial color={targetable ? '#ffffff' : accent} transparent opacity={0.9} toneMapped={false} />
      </mesh>

      {/* impact burst */}
      <mesh ref={burst} position={[0, 1.2, 0.3]} visible={false}>
        <icosahedronGeometry args={[0.5, 1]} />
        <meshBasicMaterial color={burstColor(hit)} transparent opacity={0} depthWrite={false} toneMapped={false} wireframe />
      </mesh>

      {hit && hit.amount > 0 && (
        <Html key={hit.seq} position={[0, 2.5, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <span
            className={`fx-number ${hit.kind === 'heal' ? 'fx-number-heal' : hit.crit ? 'fx-number-crit' : ''}`}
            data-testid="fx-number"
          >
            {hit.kind === 'heal' ? '+' : ''}
            {hit.amount}
            {hit.crit ? '!' : ''}
          </span>
        </Html>
      )}
    </group>
  );
}
