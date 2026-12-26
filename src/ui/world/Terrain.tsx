import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import { CanvasTexture, Color, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LinearFilter, MeshStandardMaterial, Object3D, Group, type BufferGeometry } from 'three';
import { quests } from '../../data/quests';
import { traps } from '../../data/traps';
import { player } from '../../store/gameStore';
import { buildings, chests, graves, graveyard, hash, ICE_PEAK, PATH_HALF_WIDTH, paths, SCHOOL_PEAK, towers, trees, wreck, WORLD_HALF, type Peak } from '../../world/layout';
import { noise3 } from '../three/model/build';
import { gate } from '../three/scenery/buildings';
import { once } from '../three/scenery/kit';
import { blades, built, ground, LAWN, lawn, leaves, MAP_SPAN, readyLeaves } from '../three/scenery/material';
import { land } from '../three/scenery/mood';
import { cliff, crags, flora, flower, ICE, ROCK, stair, terrain, tuft, type TreeKind } from '../three/scenery/nature';
import { Glow } from './lights';
import { useRealm, useWreck } from './useLand';

/**
 * The land seen from above, as three pictures in one: red is trodden earth, green is gravel, blue is shade.
 * The ground and the grass both read it, so no grass ever grows through a road or a floor.
 */
function paintMap(): CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000000';
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  const k = size / MAP_SPAN;
  const at = (v: number) => (v / MAP_SPAN + 0.5) * size;
  const patch = (x: number, z: number, r: number, color: [number, number, number], core = 0.55) => {
    const f = g.createRadialGradient(at(x), at(z), 0, at(x), at(z), r * k);
    f.addColorStop(0, `rgb(${color.join(',')})`);
    f.addColorStop(core, `rgb(${color.join(',')})`);
    f.addColorStop(1, '#000000');
    g.fillStyle = f;
    g.fillRect(at(x - r), at(z - r), r * 2 * k, r * 2 * k);
  };
  // roads: strong in the middle, thinning out at the sides
  for (const [a, b] of paths) {
    for (const [w, v] of [[2.1, 60], [1.6, 70], [1.1, 70], [0.6, 40]] as const) {
      g.strokeStyle = `rgb(${v},0,0)`;
      g.lineWidth = PATH_HALF_WIDTH * w * k;
      g.beginPath();
      g.moveTo(at(a.x), at(a.z));
      // tracks wander a little on their way
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 7);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const off = i < steps ? (hash(i, a.x + b.z) - 0.5) * 1.8 : 0;
        g.lineTo(at(a.x + (b.x - a.x) * t + off), at(a.z + (b.z - a.z) * t - off));
      }
      g.stroke();
    }
  }
  patch(2, 18, 30, [225, 0, 0], 0.62);
  patch(100, 82, 21, [200, 0, 0]);
  patch(-100, -92, 22, [170, 60, 0]);
  for (const t of towers) patch(t.x, t.z + 2, 12, [190, 0, 0]);
  for (const q of quests) patch(q.site.x, q.site.z, q.site.radius + 4, [200, 20, 0], 0.6);
  for (const t of traps) patch(t.x, t.z, t.radius + 1.6, [170, 0, 0], 0.4);
  patch(-44, 48, 11, [90, 160, 0]);
  patch(110, 19, 9, [140, 60, 0]);
  g.fillStyle = 'rgb(0,235,0)';
  g.fillRect(at(graveyard.x - graveyard.w / 2), at(graveyard.z - graveyard.d / 2), graveyard.w * k, graveyard.d * k);

  // shade gathers at the foot of whatever stands
  const foot = (x: number, z: number, w: number, d: number, v: number) => {
    for (const e of [2.2, 1.5, 0.9, 0.45, 0]) {
      g.fillStyle = `rgb(0,0,${v})`;
      g.fillRect(at(x - w / 2 - e), at(z - d / 2 - e), (w + e * 2) * k, (d + e * 2) * k);
    }
  };
  for (const b of buildings) if (!(b.x < -10 && b.x > -78 && b.z > 92)) foot(b.x, b.z, b.w, b.d, 46);
  for (const c of graves) foot(c.x, c.z, 0.9, 0.35, 18);
  for (const c of chests) if (c.y === 0) foot(c.x, c.z, 1, 0.7, 24);
  for (const p of [SCHOOL_PEAK, ICE_PEAK]) {
    for (const w of [5, 3.4, 2, 1]) {
      g.strokeStyle = 'rgb(0,0,40)';
      g.lineWidth = w * k;
      g.strokeRect(at(p.x0), at(p.z0), (p.x1 - p.x0) * k, (p.z1 - p.z0) * k);
    }
  }
  for (const t of trees) {
    patch(t.x, t.z, 2.6 * t.s, [46, 0, 40], 0.1);
    patch(t.x, t.z, 1 * t.s, [30, 0, 130], 0.3);
  }
  const map = new CanvasTexture(canvas);
  map.flipY = false;
  map.minFilter = map.magFilter = LinearFilter;
  map.generateMipmaps = false;
  return map;
}

let landMesh: BufferGeometry | null = null;

/** Standing water: ripples cross it, and it shows the colour of the sky at a low angle. */
const water = new MeshStandardMaterial({ color: '#1d4a44', roughness: 0.12, metalness: 0, transparent: true, opacity: 0.86 });
water.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, land);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vPlace; uniform sampler2DArray uColorMap; uniform float uTime;
      float swell(vec2 p){ return texture(uColorMap, vec3(p * .11 + uTime * vec2(.006, .004), 15.)).y + texture(uColorMap, vec3(p * .24 - uTime * vec2(.007, -.009), 15.)).x * .6; }`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      { float h = swell(vPlace.xz); vec2 s = vec2(swell(vPlace.xz + vec2(.12, 0.)) - h, swell(vPlace.xz + vec2(0., .12)) - h);
        normal = normalize((viewMatrix * vec4(normalize(vec3(-s.x * 1.8, 1., -s.y * 1.8)), 0.)).xyz); }`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      { float glance = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 4.);
        #ifdef USE_FOG
          totalEmissiveRadiance += fogColor * glance * .9; diffuseColor.a = mix(diffuseColor.a, 1., glance);
        #endif
      }`,
    );
};

export function Ground() {
  const realm = useRealm();
  land.uMask.value ??= paintMap();
  landMesh ??= terrain();
  return (
    <>
      <mesh geometry={landMesh} material={ground} receiveShadow />
      {/* the Batık Sazlık: standing water over everything */}
      {realm.id === 'marsh' && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]} material={water} receiveShadow>
          <planeGeometry args={[WORLD_HALF * 2 + 6, WORLD_HALF * 2 + 6]} />
        </mesh>
      )}
    </>
  );
}

const TUFTS = [9500, 5500, 2500] as const;
const BLOOMS = [1000, 600, 300] as const;

/** The same small shape at many fixed spots of one square of meadow. */
function sow(one: BufferGeometry, count: number, salt: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', one.getAttribute('position'));
  g.setAttribute('normal', one.getAttribute('normal'));
  g.setIndex(one.index);
  const spots = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) spots.set([hash(i, salt) * LAWN, hash(i, salt + 1) * LAWN, hash(i, salt + 2), hash(i, salt + 3)], i * 4);
  g.setAttribute('spot', new InstancedBufferAttribute(spots, 4));
  return g;
}
let meadow: { turf: InstancedBufferGeometry; blooms: InstancedBufferGeometry } | null = null;

/** Grass and wild flowers round the hunter's feet. The same tufts always stand in the same places. */
export function Grass({ quality }: { quality: number }) {
  meadow ??= { turf: sow(tuft(), TUFTS[0], 81), blooms: sow(flower(), BLOOMS[0], 91) };
  meadow.turf.instanceCount = TUFTS[quality] ?? TUFTS[2];
  meadow.blooms.instanceCount = BLOOMS[quality] ?? BLOOMS[2];
  useFrame(() => {
    lawn.uFoot.value = [player.x, player.z];
    // most of it lies where the hunter is looking
    lawn.uEye.value = [player.x - Math.sin(player.yaw) * LAWN * 0.32, player.z - Math.cos(player.yaw) * LAWN * 0.32];
  });
  return (
    <>
      <mesh geometry={meadow.turf} material={blades} frustumCulled={false} receiveShadow />
      <mesh geometry={meadow.blooms} material={blades} frustumCulled={false} receiveShadow />
    </>
  );
}

// ---------- The forest ----------

const CELLS = 7;
const CELL = (WORLD_HALF * 2) / CELLS;

function kindOf(i: number): TreeKind {
  const t = trees[i]!;
  const r = hash(i, 50);
  // nothing green is left round the burnt village
  const ash = Math.hypot(t.x + 100, t.z + 92);
  if (ash < 34 + r * 22) return r < 0.75 ? 'burnt' : 'dead';
  if (r > 0.965) return 'dead';
  // broad leaves keep to their own groves
  const grove = noise3(t.x * 0.028 + 3, 5, t.z * 0.028 + 8);
  if (grove + (r - 0.5) * 0.3 > 0.56) return r < 0.5 ? 'oakA' : 'oakB';
  return r < 0.4 ? 'firA' : r < 0.7 ? 'firB' : 'firC';
}

interface Patch {
  x: number;
  z: number;
  group: Group;
}

/** Plants the forest in squares, so that only what can be seen is drawn. */
function plant(): { root: Group; patches: Patch[]; fell: () => void } {
  readyLeaves();
  const f = flora();
  const root = new Group();
  const patches: Patch[] = [];
  const dummy = new Object3D();
  const tint = new Color();
  const standing: { index: number; meshes: InstancedMesh[]; slot: number }[] = [];
  const pose = (i: number) => {
    const t = trees[i]!;
    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set((hash(i, 60) - 0.5) * 0.07, hash(i, 9) * 6.28, (hash(i, 61) - 0.5) * 0.07);
    dummy.scale.set(t.s * (0.9 + hash(i, 62) * 0.2), t.s, t.s * (0.9 + hash(i, 63) * 0.2));
    dummy.updateMatrix();
    return dummy.matrix;
  };
  for (let c = 0; c < CELLS * CELLS; c++) {
    const [cx, cz] = [-WORLD_HALF + (c % CELLS) * CELL, -WORLD_HALF + Math.floor(c / CELLS) * CELL];
    const here = trees.map((_, i) => i).filter((i) => trees[i]!.x >= cx && trees[i]!.x < cx + CELL && trees[i]!.z >= cz && trees[i]!.z < cz + CELL);
    if (here.length === 0) continue;
    const group = new Group();
    const kinds = new Map<TreeKind, number[]>();
    for (const i of here) kinds.set(kindOf(i), [...(kinds.get(kindOf(i)) ?? []), i]);
    for (const [kind, list] of kinds) {
      const shape = f.trees[kind];
      const meshes = [new InstancedMesh(shape.wood, built, list.length)];
      if (shape.leaves) meshes.push(new InstancedMesh(shape.leaves, leaves, list.length));
      list.forEach((i, slot) => {
        const m = pose(i);
        for (const mesh of meshes) mesh.setMatrixAt(slot, m);
        if (meshes[1]) {
          const warm = kind.startsWith('oak') ? hash(i, 5) : hash(i, 5) * 0.35;
          meshes[1].setColorAt(slot, tint.setRGB(0.82 + warm * 0.75 + hash(i, 4) * 0.2, 0.86 + hash(i, 4) * 0.3, 0.8 + hash(i, 6) * 0.3 - warm * 0.3));
        }
        standing.push({ index: i, meshes, slot });
      });
      for (const mesh of meshes) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
    }
    // low growth and stones between the trunks
    const scatter = (geometry: BufferGeometry, leafy: boolean, salt: number, share: number, size: [number, number]) => {
      const list = here.filter((i) => hash(i, salt) < share);
      if (list.length === 0) return;
      const mesh = new InstancedMesh(geometry, leafy ? leaves : built, list.length);
      list.forEach((i, slot) => {
        const t = trees[i]!;
        const a = hash(i, salt + 1) * 6.28;
        const r = 0.8 + hash(i, salt + 2) * 1.6;
        const s = size[0] + hash(i, salt + 3) * (size[1] - size[0]);
        dummy.position.set(t.x + Math.cos(a) * r, leafy ? 0 : s * 0.18, t.z + Math.sin(a) * r);
        dummy.rotation.set(0, a * 3, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        mesh.setMatrixAt(slot, dummy.matrix);
        if (leafy) mesh.setColorAt(slot, tint.setRGB(0.8 + hash(i, salt + 4) * 0.4, 0.9 + hash(i, salt + 5) * 0.3, 0.8));
      });
      mesh.castShadow = !leafy;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    };
    scatter(f.shrub, true, 110, 0.62, [0.55, 1.15]);
    scatter(f.stones[c % 3]!, false, 120, 0.4, [0.14, 0.42]);
    root.add(group);
    patches.push({ x: cx + CELL / 2, z: cz + CELL / 2, group });
  }
  const stumps = new InstancedMesh(f.stump, built, trees.length);
  stumps.count = 0;
  stumps.castShadow = stumps.receiveShadow = true;
  stumps.frustumCulled = false;
  root.add(stumps);
  const down = new Set<number>();
  const fell = () => {
    for (const s of standing) {
      const gone = wreck.trees.has(s.index);
      if (gone === down.has(s.index)) continue;
      const m = pose(s.index).clone();
      if (gone) m.makeScale(0, 0, 0);
      for (const mesh of s.meshes) {
        mesh.setMatrixAt(s.slot, m);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    down.clear();
    let k = 0;
    for (const i of wreck.trees) {
      down.add(i);
      stumps.setMatrixAt(k++, pose(i));
    }
    stumps.count = k;
    stumps.instanceMatrix.needsUpdate = true;
  };
  return { root, patches, fell };
}

export function Forest() {
  const wood = useMemo(plant, []);
  const broken = useWreck();
  useLayoutEffect(() => wood.fell(), [wood, broken]);
  useFrame(({ scene }) => {
    const far = scene.fog && 'far' in scene.fog ? scene.fog.far : 200;
    for (const p of wood.patches) p.group.visible = Math.hypot(p.x - player.x, p.z - player.z) - CELL * 0.75 < far;
  });
  return <primitive object={wood.root} />;
}

// ---------- The two peaks ----------

/** A table of rock (or, in the Buz Diyarı, of ice) with its stair. Everything on top stands at `peak.h`. */
function PeakMesh({ peak, icy, school }: { peak: Peak; icy: boolean; school: boolean }) {
  const [w, d] = [peak.x1 - peak.x0, peak.z1 - peak.z0];
  const [cx, cz] = [(peak.x0 + peak.x1) / 2, (peak.z0 + peak.z1) / 2];
  const body = once(`peak-${school}-${icy}`, school ? 3 : 8, (b) => {
    cliff(b, peak, icy ? ICE : ROCK, school ? 2 : 7);
    stair(b, peak, icy ? { layer: 'hewn', tint: '#cfe9f8' } : { layer: 'hewn', tint: school ? '#8b857a' : '#7b766c', moss: 0.5 });
    if (school) {
      b.within([cx, peak.h + 0.02, cz], 0, () => b.sheet(24, 18, (u, t) => [(u - 0.5) * w, 0, (0.5 - t) * d], { layer: 'flag', tint: '#7f786c', moss: 0.75 }, { uv: (u, t) => [u * w, t * d], toward: [0, 1, 0], even: true }));
      crags(b, ROCK);
      // gates climb with the stair
      const st = peak.stairs;
      for (const f of [0.12, 0.38, 0.64, 0.9]) b.within([(st.x0 + st.x1) / 2, peak.h * f, st.foot + (st.top - st.foot) * f], 0, () => gate(b, 5.55, 6, peak.h * f * 0.98));
    }
    // spires of ice on the frozen hill
    if (icy) {
      [0.12, 0.3, 0.46, 0.7, 0.9].forEach((f, i) => {
        const at: [number, number, number] = [peak.x0 + w * f, peak.h - 0.2, peak.z0 + d * (i % 2 ? 0.86 : 0.14)];
        for (let k = 0; k < 4; k++) {
          const tall = (6 + i) * (k === 0 ? 1 : 0.35 + b.rnd() * 0.35);
          const [ox, oz] = k === 0 ? [0, 0] : [b.between(-1.3, 1.3), b.between(-0.9, 0.9)];
          b.tube([[at[0] + ox, at[1], at[2] + oz], [at[0] + ox * 1.3, at[1] + tall * 0.6, at[2] + oz * 1.3], [at[0] + ox * 1.6, at[1] + tall, at[2] + oz * 1.6]], [tall * 0.16, tall * 0.1, 0.02], { ...ICE, glow: 0.22 }, { seg: 6, bump: [0.12, 0.8] });
        }
      });
    }
  });
  return (
    <>
      <mesh geometry={body} material={built} castShadow receiveShadow />
      {!school && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, peak.h + 0.02, cz]} material={ground} receiveShadow>
          <planeGeometry args={[w, d]} />
        </mesh>
      )}
    </>
  );
}

/** The two peaks one can climb: the school's mountain with its gated stair, and the eastern hill that freezes over. */
export function Peaks() {
  const realm = useRealm();
  const st = SCHOOL_PEAK.stairs;
  return (
    <>
      <PeakMesh peak={SCHOOL_PEAK} icy={false} school />
      <PeakMesh peak={ICE_PEAK} icy={realm.id === 'ice'} school={false} />
      {[0.12, 0.38, 0.64, 0.9].map((f) => (
        <Glow key={f} position={[(st.x0 + st.x1) / 2, SCHOOL_PEAK.h * f + 3.6, st.foot + (st.top - st.foot) * f]} color="#ffcf8a" intensity={26} distance={20} lamp />
      ))}
    </>
  );
}
