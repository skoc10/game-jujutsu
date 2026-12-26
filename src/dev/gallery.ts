import { ACESFilmicToneMapping, AmbientLight, Color, DirectionalLight, GridHelper, HemisphereLight, Mesh, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CLIPS, GUARD, SWORD_READY, ARMS_FOLDED, HANDS_BEHIND, type ClipId } from '../ui/three/model/clips';
import { createActor, type Actor } from '../ui/three/models';
import { setReflections } from '../ui/three/model/material';
import { Hands, type HandMove, type HandsIn } from '../ui/three/hands';
import type { SwordId } from '../data/swords';

/**
 * Development only, and never part of the build: a contact sheet of the characters.
 * `__gallery([{ m: 'ren', a: 30, pose: 'walk' }, ...])` steps each one deterministically and draws them side by side.
 */
interface Shot {
  m: string;
  /** Camera angle round the model in degrees, 0 is its face. */
  a?: number;
  /** Camera height and distance as multiples of the model's height, and what it looks at. */
  h?: number;
  d?: number;
  at?: number;
  pose?: string;
  u?: number;
  t?: number;
  speed?: number;
  dissolve?: number;
  spectral?: boolean;
  extra?: Record<string, unknown>;
}

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFSoftShadowMap;
renderer.toneMapping = ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new Scene();
scene.background = new Color('#2a3140');
scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
scene.add(new AmbientLight('#aab6e8', 0.6), new HemisphereLight('#93a8ff', '#1b2420', 0.8));
const sun = new DirectionalLight('#fff1d6', 3);
sun.position.set(4, 8, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun);
const floor = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#3a4252', roughness: 1 }));
floor.receiveShadow = true;
scene.add(floor, new GridHelper(20, 40, '#59627a', '#454d60'));
const camera = new PerspectiveCamera(30, 1, 0.05, 100);
const STANCES = { guard: GUARD, sword: SWORD_READY, folded: ARMS_FOLDED, behind: HANDS_BEHIND };

function draw(shots: Shot[], cols = Math.ceil(Math.sqrt(shots.length * 1.6))): string {
  const rows = Math.ceil(shots.length / cols);
  const w = innerWidth / cols;
  const h = innerHeight / rows;
  renderer.setScissorTest(true);
  const notes: string[] = [];
  shots.forEach((s, i) => {
    const t0 = performance.now();
    const actor: Actor = createActor(s.m, s.spectral ? { spectral: true } : undefined);
    const took = performance.now() - t0;
    const { rig } = actor;
    const speed = s.speed ?? (s.pose === 'walk' ? 1.5 : s.pose === 'run' ? 5.5 : 0);
    const span = s.t ?? 1.4;
    const dt = 1 / 60;
    const clip = s.pose && s.pose in CLIPS ? CLIPS[s.pose as ClipId] : undefined;
    for (let k = 0; k <= span / dt; k++) {
      actor.step({ dt, t: k * dt, vx: 0, vz: speed, clip, u: s.u ?? 1, stance: STANCES[s.pose as keyof typeof STANCES], dazed: s.pose === 'dazed' ? 1 : 0, thrown: s.pose === 'thrown' ? 1 : 0, limp: s.pose === 'limp' ? 1 : 0, ...s.extra });
    }
    rig.dials.dissolve.value = s.dissolve ?? 0;
    rig.dials.time.value = span;
    scene.add(rig.root);
    const H = rig.model.height;
    const a = ((s.a ?? 25) * Math.PI) / 180;
    const look = new Vector3(0, H * (s.at ?? 0.5), 0);
    const d = H * (s.d ?? 2.3);
    camera.position.set(Math.sin(a) * d, H * (s.h ?? 0.62), Math.cos(a) * d);
    camera.lookAt(look);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const x = (i % cols) * w;
    const y = innerHeight - (Math.floor(i / cols) + 1) * h;
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.render(scene, camera);
    notes.push(`${s.m}: ${rig.model.geometry.getAttribute('position').count}v ${took.toFixed(0)}ms`);
    scene.remove(rig.root);
    rig.dispose();
  });
  return notes.join(' | ');
}

/** First-person hands: `__hands([{ hero: 'ren', act: 'punch', t: 0.1 }])` shows the view `t` seconds into a blow. */
interface HandShot extends Partial<HandsIn> {
  hero: string;
  act?: HandMove;
  /** How many times the blow is thrown first, to reach a later one in its chain. */
  n?: number;
  at?: number;
  sword?: SwordId;
}
function hands(shots: HandShot[], cols = Math.ceil(Math.sqrt(shots.length))): string {
  const rows = Math.ceil(shots.length / cols);
  const w = innerWidth / cols;
  const h = innerHeight / rows;
  renderer.setScissorTest(true);
  floor.visible = false;
  const notes: string[] = [];
  shots.forEach((s, i) => {
    const t0 = performance.now();
    const it = new Hands(s.hero);
    it.carry(s.sword ?? 'steel');
    const took = performance.now() - t0;
    const input: HandsIn = { dt: 1 / 120, t: 0, speed: 0, turnX: 0, turnY: 0, rise: 0, armed: false, guarding: false, riding: false, orb: false, crowned: 0, flow: 0, away: false, ...s };
    const run = (sec: number) => {
      for (let k = 0; k < sec * 120; k++) it.step({ ...input, dt: 1 / 120 });
    };
    run(1);
    for (let k = 1; k < (s.n ?? 1); k++) {
      it.play(s.act!);
      run(0.3);
    }
    if (s.act) it.play(s.act);
    run(s.at ?? 0);
    scene.add(it.root);
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    camera.fov = 72;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const x = (i % cols) * w;
    const y = innerHeight - (Math.floor(i / cols) + 1) * h;
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.render(scene, camera);
    notes.push(`${s.hero}: ${it.rig.model.geometry.getAttribute('position').count}v ${took.toFixed(0)}ms`);
    scene.remove(it.root);
    it.dispose();
  });
  camera.fov = 30;
  floor.visible = true;
  return notes.join(' | ');
}

setReflections(scene.environment);
Object.assign(window, { __gallery: draw, __hands: hands });
draw([{ m: 'ren' }]);
