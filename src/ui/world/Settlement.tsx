import { Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CanvasTexture, InstancedMesh, Object3D, SRGBColorSpace, type Group } from 'three';
import { useGameStore } from '../../store/gameStore';
import { buildings, chests, graves, graveyard, hash, lived, LOG_HEIGHT, logs, ruins, school, SCHOOL_GATE, SCHOOL_PEAK, solids, surfaces, towers, wreck, type Chest } from '../../world/layout';
import type { V3 } from '../three/model/build';
import { barrel, bellTower, chapel, chestBody, chestLid, crate, debris, gate, graveGate, hall, headstone, house, HOUSES, lamp, lantern, OAK, PLANK, rubble, ruinWall, tower } from '../three/scenery/buildings';
import { once, type Look } from '../three/scenery/kit';
import { built } from '../three/scenery/material';
import { fallenLog } from '../three/scenery/nature';
import { Glow } from './lights';
import { useWreck } from './useLand';

const CHAPEL = 2;
const schoolFrom = solids.length - school.length;

/** One building that can be knocked down, or the heap it leaves. */
function Structure({ index }: { index: number }) {
  const b = buildings[index]!;
  const down = wreck.boxes.has(index);
  const home = b.kind !== 'wall';
  const geometry = down
    ? once(`heap-${index}`, index + 3, (k) => rubble(k, b.w, b.d, home))
    : once(`house-${index}`, index + 11, (k) => {
        if (!home) ruinWall(k, b, index);
        else if (index === CHAPEL) chapel(k, b.w, b.h, b.d);
        else house(k, b.w, b.h, b.d, lived.includes(b) ? (index % 2 ? HOUSES.lived : HOUSES.lived2) : HOUSES.left);
      });
  return <mesh geometry={geometry} material={built} position={[b.x, 0, b.z]} castShadow receiveShadow />;
}

/** The villages: ruins you can enter, boarded-up houses you cannot, and homes with the lamps still lit. */
export function Village() {
  useWreck();
  const last = buildings.length - towers.length * 5;
  return (
    <>
      {buildings.map((_, i) => (i >= last || (i >= schoolFrom && i < solids.length) ? null : <Structure key={i} index={i} />))}
      {ruins.map((r, i) => (
        <mesh key={i} geometry={once(`debris-${i}`, i + 60, (b) => debris(b, r))} material={built} position={[r.x, 0, r.z]} castShadow receiveShadow />
      ))}
      {lived.map((b, i) => (wreck.boxes.has(solids.indexOf(b)) ? null : <Glow key={i} position={[b.x + 0.6, 2.2, b.z + b.d / 2 + 1]} color="#ffb765" intensity={14} distance={11} lamp />))}
    </>
  );
}

/** The two watchtowers, with every floor and ramp the hunter can stand on. */
export function Towers() {
  return (
    <>
      {towers.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]}>
          <mesh geometry={once(`tower-${i}`, i + 31, (b) => tower(b, t, surfaces.slice(i * 6, i * 6 + 6)))} material={built} castShadow receiveShadow />
          <Glow position={[0, 5.5, 0]} color="#ffb070" intensity={18} distance={14} />
          <Glow position={[0, 9.5, 0]} color="#8fb7ff" intensity={18} distance={14} />
        </group>
      ))}
    </>
  );
}

/** A chest: closed and glowing until opened, then left with its lid thrown back. */
function ChestMesh({ chest, open }: { chest: Chest; open: boolean }) {
  const lid = useRef<Group>(null);
  useFrame((_, dt) => {
    if (!lid.current) return;
    const to = open ? -1.95 : 0;
    lid.current.rotation.x += (to - lid.current.rotation.x) * Math.min(1, dt * 7);
  });
  return (
    <group position={[chest.x, chest.y, chest.z]}>
      <mesh geometry={once('chest', 5, chestBody)} material={built} castShadow receiveShadow />
      <group ref={lid} position={[0, 0.58, -0.325]}>
        <mesh geometry={once('chest-lid', 6, chestLid)} material={built} castShadow />
      </group>
      {!open && (
        <>
          <Sparkles count={14} scale={[1.6, 1.6, 1.6]} position={[0, 1, 0]} size={3} speed={0.5} color="#ffd76a" />
          <Glow position={[0, 1, 0.6]} color="#ffd76a" intensity={7} distance={7} />
        </>
      )}
    </group>
  );
}

export function Chests() {
  const opened = useGameStore((s) => s.opened);
  return (
    <>
      {chests.map((chest) => (
        <ChestMesh key={chest.id} chest={chest} open={opened.includes(chest.id)} />
      ))}
    </>
  );
}

const KERB: Look = { layer: 'hewn', tint: '#83868f', moss: 1 };

/** Headstones in rows behind an iron gate, candles on the few graves someone still visits. */
export function Graveyard() {
  const g = graveyard;
  const geometry = once('graves', 17, (b) => {
    graves.forEach((p, i) => {
      const h = 0.95 + hash(i, 3) * 0.55;
      b.within([p.x - g.x, 0, p.z - g.z], [(hash(i, 4) - 0.5) * 0.2, (hash(i, 6) - 0.5) * 0.24, (hash(i, 5) - 0.5) * 0.24], () => {
        headstone(b, Math.floor(hash(i, 8) * 3.99), h);
        // the grave itself: a low mound inside a kerb
        for (const s of [-1, 1]) b.box([s * 0.42, 0.03, 1.15], [0.12, 0.16, 1.9], KERB, { bevel: 0.03 });
        b.box([0, 0.03, 2.08], [0.94, 0.16, 0.12], KERB, { bevel: 0.03 });
        b.rock([0, -0.02, 1.15], [0.38, 0.13, 0.9], { layer: 'dirt', tint: '#5a4a38', moss: 1 }, { rough: 0.15, facet: 0 });
        if (i % 6 === 1) for (const [x, k] of [[-0.18, 0.16], [0.02, 0.24], [0.2, 0.11]] as const) {
          b.tube([[x, 0.1, 0.42], [x, 0.1 + k, 0.42]], [0.045, 0.04], { layer: 'plaster', tint: '#efe6d0' }, { seg: 7, caps: [null, { layer: 'plaster', tint: '#ffd9a0', glow: 1 }] });
          b.rock([x, 0.15 + k, 0.42], [0.022, 0.05, 0.022], { layer: 'plaster', tint: '#ffb14a', glow: 5 }, { rough: 0, facet: 0 });
        }
      });
    });
    // edging stones round the gravel
    for (let x = -g.w / 2; x < g.w / 2; x += 1.1) for (const z of [-g.d / 2, g.d / 2]) if (!(z > 0 && Math.abs(x + 8) < 2)) b.box([x + 0.5, 0.04, z], [1.02, 0.2, 0.26], KERB, { bevel: 0.05, rot: [0, b.between(-0.05, 0.05), b.between(-0.04, 0.04)] });
    for (let z = -g.d / 2; z < g.d / 2; z += 1.1) for (const x of [-g.w / 2, g.w / 2]) b.box([x, 0.04, z + 0.5], [0.26, 0.2, 1.02], KERB, { bevel: 0.05, rot: [b.between(-0.04, 0.04), b.between(-0.05, 0.05), 0] });
    b.within([-8, 0, g.d / 2], 0, () => graveGate(b));
  });
  return (
    <group position={[g.x, 0, g.z]}>
      <mesh geometry={geometry} material={built} castShadow receiveShadow />
      <Glow position={[0, 3, 0]} color="#7fa6ff" intensity={40} distance={26} lamp />
    </group>
  );
}

/** Where a lamp still burns: the old village, the other settlements, and beside the lone ruins. */
const LAMPS: [number, number][] = [[0, 48], [-4, 24], [6, 2], [24, 12], [-22, 12], [100, 80], [94, 74], [106, 88], [-100, -90], [60, 106], [110, -52], [-110, 58], [20, -102]];

export function Lamps() {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(once('lamp', 9, lamp), built, LAMPS.length);
    const dummy = new Object3D();
    LAMPS.forEach(([x, z], i) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set((hash(i, 2) - 0.5) * 0.08, hash(i, 1) * 6.28, (hash(i, 3) - 0.5) * 0.1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.castShadow = true;
    m.computeBoundingSphere();
    return m;
  }, []);
  return (
    <>
      <primitive object={mesh} />
      {LAMPS.map(([x, z], i) => {
        const a = hash(i, 1) * 6.28;
        return <Glow key={i} position={[x + Math.cos(a) * 0.55, 2.7, z - Math.sin(a) * 0.55]} color="#ffbd70" intensity={24} distance={17} lamp />;
      })}
    </>
  );
}

/** Fallen trunks to jump over or onto. */
export function Logs() {
  const geometry = once('logs', 21, (b) => {
    for (const l of logs) b.within([l.x, 0, l.z], l.alongX ? 0 : Math.PI / 2, () => fallenLog(b, l.length, LOG_HEIGHT));
  });
  return <mesh geometry={geometry} material={built} castShadow receiveShadow />;
}

/** The school's name, painted once. */
function paintSign(): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [768, 192];
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#1a0f12';
  g.fillRect(0, 0, 768, 192);
  // brushed boards under the paint
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${hash(i, 1) > 0.5 ? '90,48,36' : '0,0,0'},${hash(i, 2) * 0.22})`;
    g.fillRect(hash(i, 3) * 768, hash(i, 4) * 192, 60 + hash(i, 5) * 260, 1 + hash(i, 6) * 2);
  }
  g.strokeStyle = '#c99a3f';
  g.lineWidth = 6;
  g.strokeRect(12, 12, 744, 168);
  g.lineWidth = 2;
  g.strokeRect(22, 22, 724, 148);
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

const STRAW: Look = { layer: 'plaster', tint: '#c9a45e' };
/** Lanterns along the yard, each on its own stone. */
const YARD: [number, number][] = [[-52, 99], [-36, 99], [-58, 112], [-30, 112]];

/** Cücesi Okulu: the great hall, two wings, a dormitory and the bell tower round a paved yard. */
export function School() {
  const sign = useMemo(paintSign, []);
  const halls = school.map((s, i) => once(`school-${i}`, i + 41, (b) => (i === 3 ? bellTower(b, s) : hall(b, s, i === 0 || i === 4 ? -1 : 1, i === 0 ? 2 : 1))));
  const yard = once('school-yard', 47, (b) => {
    b.within([SCHOOL_GATE.x, 0, SCHOOL_GATE.z], 0, () => {
      gate(b, 3.5, 6.2);
      // the name board between the beams
      b.box([0, 7.9, 0], [4.9, 1.45, 0.16], { layer: 'timber', tint: '#5a2a1e', grain: 0 }, { bevel: 0.03 });
      for (const x of [-1.9, 1.9]) b.box([x, 7.1, 0], [0.16, 0.5, 0.14], OAK);
    });
    // straw men to strike, a rack of staves, water by the door
    for (const x of [-56, -50, -38, -32]) {
      b.within([x, 0, 116], (hash(x, 1) - 0.5) * 0.5, () => {
        b.tube([[0, 0, 0], [0, 1.1, 0], [0, 2.05, 0]], [0.12, 0.1, 0.09], OAK, { seg: 8 });
        b.tube([0.75, 0.95, 1.2, 1.45, 1.62].map((y): V3 => [0, y, 0]), [0.2, 0.28, 0.31, 0.27, 0.16], STRAW, { seg: 10, bump: [0.1, 4] });
        b.rock([0, 1.86, 0], [0.17, 0.2, 0.17], STRAW, { rough: 0.15, facet: 0.1 });
        b.tube([[-0.68, 1.42, 0], [0.68, 1.42, 0]], [0.06, 0.06], OAK, { seg: 7 });
        for (const s of [-1, 1]) b.tube([[s * 0.3, 1.42, 0], [s * 0.62, 1.42, 0]], [0.11, 0.09], STRAW, { seg: 8, bump: [0.12, 5] });
        for (const y of [0.82, 1.2, 1.56]) b.tube([[0, y - 0.03, 0], [0, y + 0.03, 0]], [0.31, 0.31], { layer: 'bark', tint: '#7a5a34' }, { seg: 10 });
        b.box([0, 0.04, 0], [0.7, 0.1, 0.7], OAK, { rot: [0, 0.4, 0] });
      });
    }
    b.within([-62.9, 0, 104], Math.PI / 2, () => {
      for (const x of [-1.1, 1.1]) b.box([x, 0.65, 0], [0.1, 1.3, 0.12], OAK);
      for (const y of [0.4, 1.1]) b.box([0, y, 0.02], [2.4, 0.09, 0.1], { ...OAK, grain: 0 });
      for (let i = 0; i < 7; i++) b.tube([[-0.9 + i * 0.3, 0.04, 0.24], [-0.88 + i * 0.3, 1.9 + (i % 3) * 0.14, -0.06]], [0.026, 0.024], { ...PLANK, layer: 'timber' }, { seg: 6 });
    });
    barrel(b, [-60.6, 0, 119.1], 0.34, 0.9);
    crate(b, [-26.9, 0, 119], 0.62, 0.2);
    crate(b, [-26.2, 0, 118.7], 0.46, 0.7);
    for (const [x, z] of YARD) {
      b.within([x, 0, z], 0, () => {
        b.box([0, 0.12, 0], [0.8, 0.24, 0.8], KERB, { bevel: 0.05 });
        b.box([0, 0.72, 0], [0.34, 1, 0.34], KERB, { bevel: 0.04, taper: 0.8 });
        b.box([0, 1.27, 0], [0.74, 0.14, 0.74], KERB, { bevel: 0.05 });
        lantern(b, [0, 1.58, 0], 1.5);
        b.box([0, 2.05, 0], [0.96, 0.24, 0.96], KERB, { bevel: 0.05, taper: 0.35 });
      });
    }
  });
  return (
    <group position={[0, SCHOOL_PEAK.h, 0]}>
      {school.map((s, i) => (
        <mesh key={i} geometry={halls[i]} material={built} position={[s.x, 0, s.z]} castShadow receiveShadow />
      ))}
      <mesh geometry={yard} material={built} castShadow receiveShadow />
      {/* its name on the gate, read from either side */}
      {[0, Math.PI].map((turn) => (
        <group key={turn} position={[SCHOOL_GATE.x, 7.9, SCHOOL_GATE.z]} rotation={[0, turn, 0]}>
          <mesh position={[0, 0, 0.09]}>
            <planeGeometry args={[4.7, 1.2]} />
            <meshStandardMaterial map={sign} emissiveMap={sign} emissive="#ffffff" emissiveIntensity={0.25} roughness={0.8} />
          </mesh>
        </group>
      ))}
      <Glow position={[SCHOOL_GATE.x, 4.5, SCHOOL_GATE.z + 1]} color="#ffcf8a" intensity={30} distance={20} lamp />
      {YARD.map(([x, z], i) => (
        <Glow key={i} position={[x, 1.8, z]} color="#ffbd70" intensity={16} distance={13} lamp />
      ))}
      <Glow position={[-44, 4, 117]} color="#ffcf8c" intensity={30} distance={22} lamp />
    </group>
  );
}
