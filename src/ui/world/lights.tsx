import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { ShaderChunk, Vector3, type Group, type PointLight } from 'three';
import { land } from '../three/scenery/mood';

/**
 * A fixed handful of lights, lent each frame to whatever is brightest and nearest.
 * Adding or removing a real light makes every material in the scene recompile, which shows as a stutter
 * in the middle of a fight; this way the number of lights never changes.
 */
const POOL = 8;

// A lamp costs nothing where its light does not reach: skip the shading for it instead of adding zero.
// This runs before the first material is compiled and serves every material in the game.
{
  const at = ShaderChunk.lights_fragment_begin.indexOf('getPointLightInfo( pointLight');
  const from = ShaderChunk.lights_fragment_begin.indexOf('RE_Direct( directLight', at);
  if (at > 0 && from > at && !ShaderChunk.lights_fragment_begin.includes('if ( directLight.visible ) RE_Direct')) {
    ShaderChunk.lights_fragment_begin = `${ShaderChunk.lights_fragment_begin.slice(0, from)}if ( directLight.visible ) ${ShaderChunk.lights_fragment_begin.slice(from)}`;
  }
}

interface Wanted {
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
  distance: number;
  score: number;
}
let wanted: Wanted[] = [];

/** Asks for light at a point, for this frame only. */
export function shine(x: number, y: number, z: number, color: string, intensity: number, distance: number): void {
  if (intensity > 0.05) wanted.push({ x, y, z, color, intensity, distance, score: 0 });
}

export function LightPool() {
  const lights = useRef<(PointLight | null)[]>([]);
  useFrame(({ camera }) => {
    const list = wanted;
    wanted = [];
    for (const w of list) {
      const gap = Math.hypot(w.x - camera.position.x, w.y - camera.position.y, w.z - camera.position.z);
      w.score = gap > w.distance + 60 ? 0 : (w.intensity * w.distance) / (4 + Math.max(0, gap - w.distance * 0.5) ** 1.5);
    }
    list.sort((a, b) => b.score - a.score);
    lights.current.forEach((l, i) => {
      if (!l) return;
      const w = list[i];
      if (!w || w.score <= 0) return void (l.intensity = 0);
      l.position.set(w.x, w.y, w.z);
      l.color.set(w.color);
      l.intensity = w.intensity;
      l.distance = w.distance;
    });
  });
  return (
    <>
      {Array.from({ length: POOL }, (_, i) => (
        <pointLight key={i} ref={(l) => void (lights.current[i] = l)} intensity={0} distance={10} />
      ))}
    </>
  );
}

const at = new Vector3();

/** Stands in for a `pointLight` on anything that comes and goes. A `lamp` pales in daylight. */
export function Glow({ position, color, intensity, distance, lamp = false }: { position?: [number, number, number]; color: string; intensity: number; distance: number; lamp?: boolean }) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    if (!ref.current) return;
    ref.current.getWorldPosition(at);
    shine(at.x, at.y, at.z, color, lamp ? intensity * (0.2 + 0.8 * land.uNight.value) : intensity, distance);
  });
  return <group ref={ref} position={position} />;
}
