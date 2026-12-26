import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group, Mesh, MeshBasicMaterial } from 'three';
import type { UnitDefId } from '../../engine/types';
import { CLIPS, GUARD, type ClipId } from './model/clips';
import { createActor } from './models';

/** A character on a turn-based stage: stands ready, steps in to strike, flinches when hit and falls when beaten. */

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

const HIT_TIME = 0.45;
const LUNGE = 1.6;
const BLOW: Partial<Record<string, ClipId>> = { victor: 'cut', mira: 'cast', iris: 'cast', kael: 'cast', pyre: 'hook', vesper: 'rake' };

const burstColor = (hit: FigureHit | undefined) => (hit?.kind === 'heal' ? '#4ade80' : hit?.crit ? '#fcd34d' : '#ffffff');

export function Figure({ defId, accent, position, facing = 0, scale = 1, active = false, targetable = false, defeated = false, hit, attackSeq = 0, onSelect }: FigureProps) {
  const actor = useMemo(() => createActor(defId), [defId]);
  useEffect(() => () => actor.rig.dispose(), [actor]);
  const body = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const burst = useRef<Mesh>(null);
  const m = useRef({ u: 2, reaction: 0, fall: 0, mounted: false });
  // sculpted at true size: great blights are brought down to share a stage with people
  const size = scale * Math.min(1, 2.9 / actor.rig.model.height);

  useEffect(() => {
    if (m.current.mounted && attackSeq) m.current.u = 0;
  }, [attackSeq]);
  useEffect(() => {
    if (m.current.mounted && hit) {
      m.current.reaction = HIT_TIME;
      if (hit.kind === 'damage') actor.rig.hit(-6, (Math.random() - 0.5) * 6);
    }
    m.current.mounted = true;
  }, [hit?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(({ clock }, rawDt) => {
    const g = body.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    const s = m.current;
    s.u = Math.min(2, s.u + dt / 0.28);
    s.reaction = Math.max(0, s.reaction - dt);
    s.fall += ((defeated ? 1 : 0) - s.fall) * Math.min(1, dt * 4);
    const t = clock.elapsedTime + position[0] * 1.7;
    actor.rig.dials.time.value = t;
    actor.rig.dials.flash.value = hit?.kind === 'damage' ? (s.reaction / HIT_TIME) ** 3 : 0;
    actor.step({ dt, t, vx: 0, vz: 0, clip: s.u < 2 ? CLIPS[BLOW[defId] ?? 'cross'] : undefined, u: s.u, stance: GUARD, limp: s.fall, scale: size });
    g.position.z = Math.sin((s.u / 2) * Math.PI) * LUNGE;
    g.rotation.x = -s.fall * 1.45;
    const hitT = s.reaction / HIT_TIME;
    if (ring.current) {
      ring.current.visible = !defeated && (active || targetable);
      ring.current.rotation.z = clock.elapsedTime * (targetable ? 1.6 : 0.5);
      ring.current.scale.setScalar(targetable ? 1 + Math.sin(clock.elapsedTime * 6) * 0.08 : 1);
    }
    if (burst.current) {
      burst.current.visible = s.reaction > 0;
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
    <group position={position} rotation={[0, facing, 0]}>
      <group ref={body} scale={size} onClick={click} onPointerOver={() => targetable && (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
        <primitive object={actor.rig.root} />
      </group>

      {/* turn / target ring: a hexagonal seal on the floor */}
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} visible={false}>
        <ringGeometry args={[0.78, 0.94, 6]} />
        <meshBasicMaterial color={targetable ? '#ffffff' : accent} transparent opacity={0.9} toneMapped={false} />
      </mesh>

      {/* impact burst */}
      <mesh ref={burst} position={[0, 1.2, 0.3]} visible={false}>
        <ringGeometry args={[0.4, 0.5, 40]} />
        <meshBasicMaterial color={burstColor(hit)} transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>

      {hit && hit.amount > 0 && (
        <Html key={hit.seq} position={[0, 2.5, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <span className={`fx-number ${hit.kind === 'heal' ? 'fx-number-heal' : hit.crit ? 'fx-number-crit' : ''}`} data-testid="fx-number">
            {hit.kind === 'heal' ? '+' : ''}
            {hit.amount}
            {hit.crit ? '!' : ''}
          </span>
        </Html>
      )}
    </group>
  );
}
