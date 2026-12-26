import { Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { BackSide, type Group, type Mesh } from 'three';
import { getHero, type HeroId } from '../../data/heroes';
import { combat } from '../../store/gameStore';
import { DOMAIN_RADIUS, DOMAIN_TIME } from '../../world/combat';
import { Glow } from './lights';

const R = DOMAIN_RADIUS;
const ring = (count: number) => Array.from({ length: count }, (_, i) => (i / count) * Math.PI * 2);

/** Kızıl Arena: a pit ringed by tall posts and hanging chains under a red sky. */
function Arena({ glow }: { glow: string }) {
  return (
    <>
      {ring(12).map((a, i) => (
        <group key={i} position={[Math.cos(a) * (R - 2), 0, Math.sin(a) * (R - 2)]} rotation={[0, -a, 0]}>
          <mesh position={[0, 5, 0]}>
            <boxGeometry args={[0.7, 10, 0.7]} />
            <meshStandardMaterial color="#1a0508" roughness={1} />
          </mesh>
          <mesh position={[0, 10.3, 0]}>
            <octahedronGeometry args={[0.6, 0]} />
            <meshBasicMaterial color={glow} toneMapped={false} />
          </mesh>
          {/* a chain sagging toward the next post */}
          <mesh position={[0, 7.2, 4.4]} rotation={[0.25, 0, 0]}>
            <boxGeometry args={[0.1, 0.1, 8.6]} />
            <meshStandardMaterial color="#5a2028" metalness={0.8} roughness={0.4} />
          </mesh>
        </group>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
        <ringGeometry args={[R - 6, R - 5.6, 48]} />
        <meshBasicMaterial color={glow} toneMapped={false} />
      </mesh>
    </>
  );
}

/** Bin Kesik Bahçesi: blades hanging point-down at every height, slowly turning. */
function Garden({ glow }: { glow: string }) {
  const blades = useRef<Group>(null);
  useFrame(({ clock }) => {
    blades.current?.children.forEach((blade, i) => {
      blade.rotation.y = clock.elapsedTime * (0.6 + (i % 5) * 0.2);
      blade.position.y = 3 + ((i * 1.7) % 6) + Math.sin(clock.elapsedTime * 1.5 + i) * 0.4;
    });
  });
  return (
    <group ref={blades}>
      {Array.from({ length: 40 }, (_, i) => {
        const a = i * 2.4;
        const d = 3 + ((i * 3.1) % (R - 5));
        return (
          <group key={i} position={[Math.cos(a) * d, 4, Math.sin(a) * d]}>
            <mesh>
              <boxGeometry args={[0.12, 2.2, 0.02]} />
              <meshStandardMaterial color="#f4ecd0" emissive={glow} emissiveIntensity={0.9} metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[0, 1.2, 0]}>
              <boxGeometry args={[0.4, 0.06, 0.08]} />
              <meshStandardMaterial color="#8a6a20" metalness={0.7} roughness={0.4} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Durgun Göl Mabedi: a still, glowing lake with drifting lanterns and a low moon. */
function Lake({ glow }: { glow: string }) {
  const lanterns = useRef<Group>(null);
  useFrame(({ clock }) => {
    lanterns.current?.children.forEach((lantern, i) => {
      lantern.position.y = 0.5 + Math.sin(clock.elapsedTime * 0.8 + i * 1.3) * 0.25;
    });
  });
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <circleGeometry args={[R - 0.5, 56]} />
        <meshStandardMaterial color="#0a3a3c" emissive={glow} emissiveIntensity={0.25} metalness={0.9} roughness={0.15} transparent opacity={0.85} />
      </mesh>
      {[5, 9, 13].map((r) => (
        <mesh key={r} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.09, 0]}>
          <ringGeometry args={[r, r + 0.08, 56]} />
          <meshBasicMaterial color={glow} transparent opacity={0.5} toneMapped={false} />
        </mesh>
      ))}
      <group ref={lanterns}>
        {ring(16).map((a, i) => (
          <mesh key={i} position={[Math.cos(a * 1.3) * (4 + (i % 4) * 3.2), 0.5, Math.sin(a * 1.3) * (4 + (i % 4) * 3.2)]}>
            <boxGeometry args={[0.35, 0.45, 0.35]} />
            <meshBasicMaterial color="#d8fff6" toneMapped={false} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 11, -R + 3]}>
        <sphereGeometry args={[2.6, 24, 24]} />
        <meshBasicMaterial color="#eafffb" toneMapped={false} />
      </mesh>
    </>
  );
}

/** Çöken Ufuk: a lightless core wrapped in a bright disc, with broken moons in slow orbit. */
function Horizon({ glow }: { glow: string }) {
  const orbit = useRef<Group>(null);
  const disc = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (orbit.current) orbit.current.rotation.y = clock.elapsedTime * 0.25;
    if (disc.current) disc.current.rotation.z = clock.elapsedTime * 1.2;
  });
  const moons = ['#c9b79a', '#7f9fc9', '#c97f6a', '#9ac9a8', '#b49ad9', '#d9d2c0'];
  return (
    <>
      <group position={[0, 9, 0]}>
        <mesh>
          <sphereGeometry args={[2.2, 28, 28]} />
          <meshBasicMaterial color="#000000" />
        </mesh>
        <mesh ref={disc} rotation={[Math.PI / 2.4, 0, 0]}>
          <ringGeometry args={[2.6, 5.2, 56]} />
          <meshBasicMaterial color={glow} transparent opacity={0.8} side={2} toneMapped={false} />
        </mesh>
        <mesh rotation={[Math.PI / 2.4, 0, 0]}>
          <ringGeometry args={[2.3, 2.55, 56]} />
          <meshBasicMaterial color="#ffffff" side={2} toneMapped={false} />
        </mesh>
      </group>
      <group ref={orbit}>
        {moons.map((color, i) => {
          const a = (i / moons.length) * Math.PI * 2;
          const d = 8 + (i % 3) * 3;
          return (
            <group key={i} position={[Math.cos(a) * d, 4 + (i % 4) * 2.4, Math.sin(a) * d]}>
              <mesh>
                <icosahedronGeometry args={[0.9 + (i % 3) * 0.45, 1]} />
                <meshStandardMaterial color={color} roughness={0.9} flatShading />
              </mesh>
              {/* a shard broken off and trailing behind */}
              <mesh position={[1.4, 0.3, 0.4]} rotation={[i, i * 2, 0]}>
                <tetrahedronGeometry args={[0.35, 0]} />
                <meshStandardMaterial color={color} roughness={0.9} flatShading />
              </mesh>
            </group>
          );
        })}
      </group>
    </>
  );
}

/** Sönmez Gece: a night packed with sparks, and a few great ones hanging like low stars. */
function Night({ glow }: { glow: string }) {
  return (
    <>
      <Sparkles count={500} scale={[R * 1.8, 14, R * 1.8]} position={[0, 7, 0]} size={7} speed={0.9} color={glow} />
      <Sparkles count={160} scale={[R * 1.6, 12, R * 1.6]} position={[0, 6, 0]} size={14} speed={0.4} color="#ffffff" />
      {ring(9).map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * (6 + (i % 3) * 4), 5 + (i % 4) * 2, Math.sin(a) * (6 + (i % 3) * 4)]} rotation={[a, a * 2, 0]}>
          <octahedronGeometry args={[0.45, 0]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

/** Sessiz Boşluk: nothing but slow rings of pale light closing in. */
function Void({ glow }: { glow: string }) {
  return (
    <>
      {[4, 8, 12, 16].map((r, i) => (
        <mesh key={r} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06 + i * 0.01, 0]}>
          <ringGeometry args={[r - 0.08, r, 64]} />
          <meshBasicMaterial color={glow} transparent opacity={0.6 - i * 0.1} toneMapped={false} />
        </mesh>
      ))}
      <Sparkles count={120} scale={[R * 1.6, 10, R * 1.6]} position={[0, 5, 0]} size={5} speed={0.15} color={glow} />
    </>
  );
}

const SCENES: Record<HeroId, (props: { glow: string }) => React.ReactNode> = {
  ren: Arena,
  victor: Garden,
  mira: Lake,
  kael: Horizon,
  iris: Night,
  ashe: Void,
};

/** The open domain: a sealed dome over where it was cast, dressed in its owner's own scenery. */
export function DomainDome() {
  const [owner, setOwner] = useState<HeroId | null>(null);
  const root = useRef<Group>(null);
  useFrame(() => {
    if (combat.domainHero !== owner) setOwner(combat.domainHero);
    const g = root.current;
    if (!g) return;
    g.position.set(combat.domainAt.x, 0, combat.domainAt.z);
    // sweeps shut in the first moments, and thins out as it ends
    const age = DOMAIN_TIME - combat.domain;
    g.scale.setScalar(Math.min(1, 0.05 + age * 2.5) * Math.min(1, 0.3 + combat.domain));
  });
  if (!owner) return null;
  const { color, glow } = getHero(owner).domain;
  const Scene = SCENES[owner];
  return (
    <group ref={root}>
      <mesh>
        <sphereGeometry args={[R, 40, 24]} />
        <meshBasicMaterial color={color} side={BackSide} fog={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
        <ringGeometry args={[R - 0.5, R, 64]} />
        <meshBasicMaterial color={glow} toneMapped={false} />
      </mesh>
      <Glow position={[0, 8, 0]} color={glow} intensity={320} distance={R * 2.2} />
      <Scene glow={glow} />
    </group>
  );
}
