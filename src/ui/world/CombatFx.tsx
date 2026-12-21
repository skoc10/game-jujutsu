import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useRef, useState, type RefObject } from 'react';
import type { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight } from 'three';
import { playSfx, type Sfx } from '../../audio/sfx';
import { getHero } from '../../data/heroes';
import { getOrb } from '../../data/orbs';
import { combat, fxQueue, player, useGameStore } from '../../store/gameStore';
import type { ActiveSkill } from '../../world/combat';

interface Fx {
  id: number;
  kind: 'number' | 'blast' | 'beam' | 'pull' | 'puff' | 'wave' | 'bolt';
  x: number;
  z: number;
  born: number;
  life: number;
  text?: string;
  crit?: boolean;
  radius?: number;
  yaw?: number;
  length?: number;
}

const MAX_FX = 24;
let fxId = 1;

const SWING_SOUND: Partial<Record<ActiveSkill, Sfx>> = {
  punch: 'swing',
  kick: 'swing',
  shock: 'swing',
  slash: 'slash',
  bladeThrow: 'slash',
};

function Blast({ fx }: { fx: Fx }) {
  const ref = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const p = Math.min(1, (clock.elapsedTime - fx.born) / fx.life);
    mesh.scale.setScalar(0.2 + p * (fx.radius ?? 3));
    (mesh.material as MeshBasicMaterial).opacity = 0.85 * (1 - p);
  });
  const color = fx.kind === 'puff' ? '#b06cff' : fx.kind === 'bolt' ? '#d9c2ff' : '#ffb347';
  return (
    <mesh ref={ref} position={[fx.x, 1.1, fx.z]}>
      <sphereGeometry args={[1, 20, 14]} />
      <meshBasicMaterial color={color} transparent opacity={0.85} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Beam({ fx }: { fx: Fx }) {
  const ref = useRef<Mesh>(null);
  const length = fx.length ?? 30;
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const p = Math.min(1, (clock.elapsedTime - fx.born) / fx.life);
    mesh.scale.x = mesh.scale.z = 1 + p * 0.6;
    (mesh.material as MeshBasicMaterial).opacity = 0.95 * (1 - p * p);
  });
  return (
    <group position={[fx.x, 1, fx.z]} rotation={[0, fx.yaw ?? 0, 0]}>
      {/* starts a little ahead of the player so the view is not inside it */}
      <mesh ref={ref} position={[0, 0, -length / 2 - 2.5]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.2, 1.2, length, 20, 1]} />
        <meshBasicMaterial color="#f4f0ff" transparent opacity={0.95} depthWrite={false} toneMapped={false} side={2} />
      </mesh>
      <pointLight color="#e9dcff" intensity={70} distance={40} position={[0, 1.5, -10]} />
    </group>
  );
}

/** A flat ring on the ground: closing in for a pull, racing outward for a shockwave. */
function Ring({ fx }: { fx: Fx }) {
  const ref = useRef<Mesh>(null);
  const outward = fx.kind === 'wave';
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const p = Math.min(1, (clock.elapsedTime - fx.born) / fx.life);
    mesh.scale.setScalar(outward ? 0.3 + p * (fx.radius ?? 6) : 6 * (1 - p) + 0.3);
    mesh.rotation.z = p * 6;
    (mesh.material as MeshBasicMaterial).opacity = outward ? 0.95 * (1 - p) : 0.9 * (1 - p * 0.5);
  });
  return (
    <mesh ref={ref} position={[fx.x, 0.12, fx.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.8, 1, outward ? 40 : 5]} />
      <meshBasicMaterial color={outward ? '#c9a8ff' : '#49e0ff'} transparent depthWrite={false} toneMapped={false} side={2} />
    </mesh>
  );
}

const SKIN = '#dcb594';
const WRAP = '#1c1f33';

/** One first-person hand: a clenched fist with knuckles, thumb, wrist wrap and forearm. */
function Hand({
  side,
  group,
  glow,
  sleeve,
}: {
  side: 1 | -1;
  group: RefObject<Group | null>;
  glow: RefObject<MeshStandardMaterial | null>;
  sleeve: string;
}) {
  const marks = useRef<Group>(null);
  useFrame(() => {
    // the Hükümdar's marks: black bands that only show while the crowned form is worn
    if (marks.current) marks.current.visible = combat.form > 0 && combat.crowned;
  });
  return (
    <group ref={group}>
      {/* palm */}
      <mesh>
        <boxGeometry args={[0.11, 0.1, 0.11]} />
        <meshStandardMaterial ref={glow} color={SKIN} roughness={0.65} emissive="#b48cff" emissiveIntensity={0} />
      </mesh>
      <group ref={marks} visible={false}>
        {/* two bands round the wrist and forearm */}
        {[0.045, 0.125, 0.15].map((z, i) => (
          <mesh key={z} position={[0, -0.004, z]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.054, 0.054, i === 0 ? 0.012 : 0.016, 12, 1, true]} />
            <meshBasicMaterial color="#050507" side={2} />
          </mesh>
        ))}
        {/* a line down the back of the hand, crossed twice, and a ring on every finger */}
        <mesh position={[0, 0.0515, 0]}>
          <boxGeometry args={[0.012, 0.002, 0.11]} />
          <meshBasicMaterial color="#050507" />
        </mesh>
        {[-0.025, 0.02].map((z) => (
          <mesh key={z} position={[0, 0.0515, z]}>
            <boxGeometry args={[0.07, 0.002, 0.01]} />
            <meshBasicMaterial color="#050507" />
          </mesh>
        ))}
        {[-0.039, -0.013, 0.013, 0.039].map((x) => (
          <mesh key={x} position={[x, 0.039, -0.068]}>
            <boxGeometry args={[0.024, 0.002, 0.012]} />
            <meshBasicMaterial color="#050507" />
          </mesh>
        ))}
      </group>
      {/* four curled fingers, each with a knuckle ridge */}
      {[-0.039, -0.013, 0.013, 0.039].map((x, i) => (
        <group key={i} position={[x, 0.012 - Math.abs(i - 1.5) * 0.004, -0.068]}>
          <mesh>
            <boxGeometry args={[0.023, 0.052, 0.05]} />
            <meshStandardMaterial color={SKIN} roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.03, 0.012]}>
            <sphereGeometry args={[0.014, 8, 6]} />
            <meshStandardMaterial color="#e9c7a6" roughness={0.6} />
          </mesh>
          <mesh position={[0, -0.032, 0.012]}>
            <boxGeometry args={[0.022, 0.02, 0.04]} />
            <meshStandardMaterial color="#cfa685" roughness={0.7} />
          </mesh>
        </group>
      ))}
      {/* thumb folded across the front */}
      <mesh position={[-side * 0.052, -0.012, -0.04]} rotation={[0, side * 0.5, side * 0.35]}>
        <boxGeometry args={[0.026, 0.03, 0.075]} />
        <meshStandardMaterial color={SKIN} roughness={0.65} />
      </mesh>
      {/* wrist wrap */}
      <mesh position={[0, -0.004, 0.085]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.046, 0.075, 10]} />
        <meshStandardMaterial color={WRAP} roughness={0.9} />
      </mesh>
      {[0.062, 0.1].map((z) => (
        <mesh key={z} position={[0, -0.004, z]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.05, 0.005, 5, 12]} />
          <meshStandardMaterial color="#c8ccdc" roughness={0.6} />
        </mesh>
      ))}
      {/* forearm, widening toward the elbow and angled back to the body */}
      <mesh position={[side * 0.035, -0.07, 0.31]} rotation={[Math.PI / 2 - 0.22, 0, -side * 0.1]}>
        <cylinderGeometry args={[0.047, 0.07, 0.42, 10]} />
        <meshStandardMaterial color={sleeve} roughness={0.85} />
      </mesh>
      <mesh position={[side * 0.02, -0.03, 0.13]} rotation={[Math.PI / 2 - 0.22, 0, 0]}>
        <torusGeometry args={[0.05, 0.012, 6, 12]} />
        <meshStandardMaterial color={WRAP} roughness={0.8} />
      </mesh>
    </group>
  );
}

/** The player's own hands, seen in first person, plus every transient combat effect and its sound. */
export function CombatFx() {
  const { camera, clock } = useThree();
  const stance = useGameStore((s) => s.stance);
  const hero = getHero(useGameStore((s) => s.progress.hero));
  const familiar = useRef<Group>(null);
  const zap = useRef(0);
  const [effects, setEffects] = useState<Fx[]>([]);
  const arms = useRef<Group>(null);
  const handR = useRef<Group>(null);
  const handL = useRef<Group>(null);
  const glowR = useRef<MeshStandardMaterial>(null);
  const glowL = useRef<MeshStandardMaterial>(null);
  const leg = useRef<Mesh>(null);
  const blade = useRef<Group>(null);
  const cast = useRef<Mesh>(null);
  const orbRef = useRef<Mesh>(null);
  const veilRef = useRef<Mesh>(null);
  const aura = useRef<PointLight>(null);
  const swing = useRef<{ skill: ActiveSkill; t: number; hand: number }>({ skill: 'punch', t: 1, hand: 0 });
  const drawn = useRef(0);

  useFrame((_, dt) => {
    // Drain what the simulation reported this frame.
    if (fxQueue.length > 0) {
      const now = clock.elapsedTime;
      const added: Fx[] = [];
      const sounds = new Set<Sfx>();
      for (const e of fxQueue) {
        if (e.type === 'swing') {
          swing.current = { skill: e.skill, t: 0, hand: e.skill === 'punch' ? 1 - swing.current.hand : swing.current.hand };
          const sound = SWING_SOUND[e.skill];
          if (sound) sounds.add(sound);
        } else if (e.type === 'hit') {
          added.push({ id: fxId++, kind: 'number', x: e.x, z: e.z, born: now, life: 1, text: `${e.amount}${e.crit ? '!' : ''}`, crit: e.crit });
          sounds.add(e.crit ? 'crit' : 'hit');
        } else if (e.type === 'kill') {
          added.push({ id: fxId++, kind: 'puff', x: e.x, z: e.z, born: now, life: 0.5, radius: 1.8 });
          sounds.add('kill');
        } else if (e.type === 'blast') {
          added.push({ id: fxId++, kind: 'blast', x: e.x, z: e.z, born: now, life: 0.55, radius: e.radius });
          sounds.add('blast');
        } else if (e.type === 'pull') {
          added.push({ id: fxId++, kind: 'pull', x: e.x, z: e.z, born: now, life: 0.5 });
          sounds.add('pull');
        } else if (e.type === 'flow') {
          added.push({ id: fxId++, kind: 'wave', x: e.x, z: e.z, born: now, life: 0.6, radius: e.radius });
          sounds.add('flow');
        } else if (e.type === 'beam') {
          added.push({ id: fxId++, kind: 'beam', x: e.x, z: e.z, born: now, life: 0.7, yaw: Math.atan2(-e.dx, -e.dz), length: e.length });
          sounds.add('beam');
        } else if (e.type === 'bolt') {
          added.push({ id: fxId++, kind: 'bolt', x: e.x, z: e.z, born: now, life: 0.25, radius: 1.2 });
          zap.current = 0.25;
          sounds.add('pull');
        } else if (e.type === 'domain') {
          added.push({ id: fxId++, kind: 'wave', x: e.x, z: e.z, born: now, life: 0.8, radius: e.radius });
          sounds.add('domain');
        } else if (e.type === 'arena' || e.type === 'freeze') {
          added.push({ id: fxId++, kind: 'wave', x: e.x, z: e.z, born: now, life: 0.8, radius: e.radius });
          sounds.add(e.type === 'arena' ? 'boss' : 'pull');
        } else if (e.type === 'summon') {
          added.push({ id: fxId++, kind: 'wave', x: e.x, z: e.z, born: now, life: 0.5, radius: 2.5 });
          sounds.add('flow');
        } else if (e.type === 'form' || e.type === 'mount') sounds.add('domain');
        else if (e.type === 'orb' || e.type === 'veil' || e.type === 'tamed') sounds.add('flow');
        else if (e.type === 'thrown') sounds.add('blast');
        else if (e.type === 'guarded') sounds.add('hit');
        else if (e.type === 'mend') sounds.add('levelUp');
        else if (e.type === 'chill') sounds.add('warn');
        else if (e.type === 'hurt') sounds.add('hurt');
        else if (e.type === 'pickup' || e.type === 'heal') sounds.add('pickup');
        else if (e.type === 'trapSprung') sounds.add('trap');
        else if (e.type === 'bossRise') sounds.add('boss');
        else if (e.type === 'slamWarn') sounds.add('warn');
        else if (e.type === 'denied') sounds.add('denied');
      }
      fxQueue.length = 0;
      sounds.forEach(playSfx);
      if (added.length > 0) setEffects((list) => [...list, ...added].slice(-MAX_FX));
    }
    if (effects.some((fx) => clock.elapsedTime - fx.born > fx.life)) {
      setEffects((list) => list.filter((fx) => clock.elapsedTime - fx.born <= fx.life));
    }

    // The spirit familiar circles at the hunter's shoulder and flares when it fires.
    if (familiar.current) {
      const t = clock.elapsedTime;
      zap.current = Math.max(0, zap.current - dt);
      familiar.current.position.set(
        player.x + Math.cos(player.yaw) * 0.9 - Math.sin(player.yaw) * 1.6 + Math.sin(t * 1.3) * 0.15,
        player.y + 1.75 + Math.sin(t * 2.2) * 0.12,
        player.z - Math.sin(player.yaw) * 0.9 - Math.cos(player.yaw) * 1.6 + Math.cos(t * 1.1) * 0.15,
      );
      familiar.current.rotation.set(t * 1.7, t * 2.3, 0);
      familiar.current.scale.setScalar(1 + zap.current * 4);
    }

    // First-person arms follow the camera.
    const g = arms.current;
    const R = handR.current;
    const L = handL.current;
    if (!g || !R || !L) return;
    g.position.copy(camera.position);
    g.quaternion.copy(camera.quaternion);

    const armed = stance === 'blade';
    // 0 → 1 as the blade is drawn or put away
    drawn.current = Math.max(0, Math.min(1, drawn.current + (armed ? dt : -dt) * 5));
    const s = swing.current;
    const fast = s.skill === 'punch';
    s.t = Math.min(1, s.t + dt / (fast ? 0.2 : s.skill === 'shock' ? 0.5 : 0.38));
    const arc = Math.sin(s.t * Math.PI); // 0 → 1 → 0
    const bob = Math.sin(clock.elapsedTime * 2) * 0.01;
    const punching = s.skill === 'punch' ? arc : 0;
    // Şok Yumruğu: draw the fist back, then drive it through
    const shock = s.skill === 'shock' && s.t < 1 ? (s.t < 0.45 ? -s.t / 0.45 : Math.sin(((s.t - 0.45) / 0.55) * Math.PI) * 1.5) : 0;
    const casting = s.skill === 'undertow' || s.skill === 'burst' || s.skill === 'collapse' || s.skill === 'flow' || s.skill === 'domain' ? arc : 0;
    const slashing = s.skill === 'slash' && s.t < 1 ? s.t : -1;
    const throwing = s.skill === 'bladeThrow' ? arc : 0;

    // right hand
    const rPunch = (s.hand === 0 ? punching : 0) + Math.max(0, shock);
    const rBack = Math.max(0, -shock);
    if (slashing >= 0) {
      // sweeps from the right shoulder down across to the left hip
      R.position.set(0.5 - slashing * 0.85, -0.12 - slashing * 0.28, -0.72);
      R.rotation.set(-0.4 + slashing * 0.6, 0.3, -0.7 + slashing * 2.1);
    } else {
      R.position.set(0.3 - rPunch * 0.2 + rBack * 0.08, -0.3 + bob + casting * 0.2 + rPunch * 0.1 + drawn.current * 0.06, -0.66 - rPunch * 0.5 + rBack * 0.22 - casting * 0.22 - throwing * 0.35);
      R.rotation.set(rPunch * 0.25 - drawn.current * 0.15, 0.12 + rPunch * 0.25, -0.12 - drawn.current * 0.35);
    }
    // left hand: punches, guards, or steadies while the blade is out
    const lPunch = s.hand === 1 ? punching : 0;
    L.position.set(-0.3 + lPunch * 0.2 + drawn.current * 0.04, -0.3 - bob + casting * 0.2 + lPunch * 0.1 - drawn.current * 0.05, -0.66 - lPunch * 0.5 - casting * 0.22 + Math.max(0, shock) * 0.1);
    L.rotation.set(lPunch * 0.25, -0.12 - lPunch * 0.25, 0.12);

    // Guard: both forearms come up and cross in front of the face.
    if (combat.guarding) {
      R.position.set(0.13, -0.1 + bob, -0.5);
      R.rotation.set(0.9, 0.2, 0.75);
      L.position.set(-0.13, -0.14 - bob, -0.46);
      L.rotation.set(0.9, -0.2, -0.75);
    }
    // A shaped orb waits above the right palm until it is thrown.
    if (orbRef.current) {
      orbRef.current.visible = combat.orb !== null;
      if (combat.orb) {
        (orbRef.current.material as MeshBasicMaterial).color.set(getOrb(combat.orb).color);
        orbRef.current.position.set(0.3, -0.12 + Math.sin(clock.elapsedTime * 5) * 0.015, -0.72);
        orbRef.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 9) * 0.08);
      }
    }
    if (veilRef.current) {
      veilRef.current.visible = combat.veil;
      veilRef.current.rotation.z = clock.elapsedTime * 0.8;
    }

    if (blade.current) {
      const away = combat.projectiles.some((shot) => shot.kind === 'blade');
      blade.current.visible = drawn.current > 0.05 && !away;
      blade.current.scale.setScalar(drawn.current);
    }
    if (leg.current) {
      const kicking = s.skill === 'kick' ? arc : 0;
      leg.current.visible = kicking > 0.02;
      leg.current.position.set(0.12, -0.95 + kicking * 0.55, -0.5 - kicking * 0.75);
      leg.current.rotation.x = -kicking * 1.1;
    }
    if (cast.current) {
      const charge = Math.max(casting, Math.max(0, shock) * 0.6);
      cast.current.visible = charge > 0.02;
      cast.current.scale.setScalar(0.4 + charge * 1.2);
      cast.current.position.set(shock > 0 ? 0.2 : 0, shock > 0 ? -0.22 : -0.12, shock > 0 ? -1.2 : -0.9);
      (cast.current.material as MeshBasicMaterial).color.set(
        s.skill === 'undertow' ? '#49e0ff' : s.skill === 'burst' ? '#ffb347' : s.skill === 'shock' ? '#fff3b0' : s.skill === 'flow' ? '#c9a8ff' : '#f4f0ff',
      );
    }
    // Flow wraps the fists in light.
    const flowing = combat.flow > 0 ? 1.2 + Math.sin(clock.elapsedTime * 14) * 0.5 : 0;
    if (glowR.current) glowR.current.emissiveIntensity = flowing;
    if (glowL.current) glowL.current.emissiveIntensity = flowing;
    if (aura.current) aura.current.intensity = flowing * 5;
  });

  return (
    <>
      <group ref={arms}>
        <group>
          <Hand side={1} group={handR} glow={glowR} sleeve={hero.sleeve} />
        </group>
        <Hand side={-1} group={handL} glow={glowL} sleeve={hero.sleeve} />
        <pointLight ref={aura} color="#b48cff" intensity={0} distance={7} position={[0, -0.2, -0.8]} />
        <mesh ref={leg} visible={false}>
          <boxGeometry args={[0.18, 0.18, 0.75]} />
          <meshStandardMaterial color="#1f2547" roughness={0.9} />
        </mesh>
        <mesh ref={orbRef} visible={false}>
          <sphereGeometry args={[0.09, 16, 16]} />
          <meshBasicMaterial color="#ff3b3b" toneMapped={false} />
        </mesh>
        {/* the veil: a thin turning ring of light just ahead of the eyes */}
        <mesh ref={veilRef} visible={false} position={[0, 0, -1.1]}>
          <ringGeometry args={[0.95, 1, 6]} />
          <meshBasicMaterial color="#bfefff" transparent opacity={0.35} depthWrite={false} toneMapped={false} />
        </mesh>
        {/* gathered Essence between the hands while casting */}
        <mesh ref={cast} visible={false} position={[0, -0.12, -0.9]}>
          <sphereGeometry args={[0.1, 14, 14]} />
          <meshBasicMaterial color="#49e0ff" toneMapped={false} />
        </mesh>
      </group>
      <BladeInHand hand={handR} blade={blade} />
      {hero.familiar && (
        <group ref={familiar}>
          <mesh>
            <octahedronGeometry args={[0.13, 0]} />
            <meshBasicMaterial color={hero.accent} toneMapped={false} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.22, 0.012, 6, 24]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
          <pointLight color={hero.accent} intensity={6} distance={8} />
        </group>
      )}

      {effects.map((fx) =>
        fx.kind === 'number' ? (
          <Html key={fx.id} position={[fx.x, 2.1, fx.z]} center pointerEvents="none" zIndexRange={[5, 0]}>
            <span className={`fx-number ${fx.crit ? 'fx-number-crit' : ''}`} data-testid="world-number">
              {fx.text}
            </span>
          </Html>
        ) : fx.kind === 'beam' ? (
          <Beam key={fx.id} fx={fx} />
        ) : fx.kind === 'pull' || fx.kind === 'wave' ? (
          <Ring key={fx.id} fx={fx} />
        ) : (
          <Blast key={fx.id} fx={fx} />
        ),
      )}
    </>
  );
}

/** The blade, carried in the right hand: it copies that hand's pose every frame. */
function BladeInHand({ hand, blade }: { hand: RefObject<Group | null>; blade: RefObject<Group | null> }) {
  const holder = useRef<Group>(null);
  useFrame(() => {
    const h = hand.current;
    const g = holder.current;
    if (!h || !g) return;
    h.updateWorldMatrix(true, false);
    h.matrixWorld.decompose(g.position, g.quaternion, g.scale);
  });
  return (
    <group ref={holder}>
      <group ref={blade} visible={false} rotation={[-0.5, 0, 0]}>
        {/* grip, wrapped */}
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[0.018, 0.02, 0.2, 8]} />
          <meshStandardMaterial color="#2a1d2e" roughness={0.9} />
        </mesh>
        <mesh position={[0, -0.11, 0]}>
          <sphereGeometry args={[0.026, 8, 8]} />
          <meshStandardMaterial color="#c9a24a" metalness={0.7} roughness={0.4} />
        </mesh>
        {/* guard */}
        <mesh position={[0, 0.11, 0]}>
          <boxGeometry args={[0.15, 0.022, 0.045]} />
          <meshStandardMaterial color="#c9a24a" metalness={0.7} roughness={0.4} />
        </mesh>
        {/* blade with a brighter cutting edge and a tapered tip */}
        <mesh position={[0, 0.62, 0]}>
          <boxGeometry args={[0.05, 1, 0.012]} />
          <meshStandardMaterial color="#cfd8ee" emissive="#7f9fe0" emissiveIntensity={0.5} metalness={0.9} roughness={0.15} />
        </mesh>
        <mesh position={[0.022, 0.62, 0]}>
          <boxGeometry args={[0.008, 1, 0.014]} />
          <meshBasicMaterial color="#f2f6ff" toneMapped={false} />
        </mesh>
        <mesh position={[0, 1.17, 0]} rotation={[0, 0, 0]}>
          <coneGeometry args={[0.027, 0.1, 4]} />
          <meshStandardMaterial color="#cfd8ee" emissive="#7f9fe0" emissiveIntensity={0.5} metalness={0.9} roughness={0.15} />
        </mesh>
      </group>
    </group>
  );
}
