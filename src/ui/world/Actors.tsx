import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, ShaderMaterial, type Group, type Mesh } from 'three';
import { bosses, type BossKind } from '../../data/bosses';
import { getHero, type HeroId } from '../../data/heroes';
import { TEACHER } from '../../data/npcs';
import { getSpirit, type SpiritKind } from '../../data/spirits';
import { combat, player, useGameStore } from '../../store/gameStore';
import { FOES, isBoss, SLAM_RADIUS, spiritGrowth, type Ally, type Foe, type FoeKind } from '../../world/combat';
import { floorHeight, SCHOOL_PEAK } from '../../world/layout';
import { smooth } from '../three/model/build';
import { ARMS_FOLDED, CLIPS, HANDS_BEHIND, SWORD_READY, type ClipId } from '../three/model/clips';
import type { SurfaceStyle } from '../three/model/material';
import type { BodyIn } from '../three/model/motion';
import type { Pose } from '../three/model/rig';
import { createActor, type Actor } from '../three/models';
import { feel } from './feel';
import { shine } from './lights';
import { ash } from './particles';
import { villageHunters } from './PlayerController';

/** Everyone in the valley: foes, spirits, companions and the people of the school, each living on its own skeleton. */

function useActor(key: string, style?: SurfaceStyle): Actor {
  const { spectral, tint, rim } = style ?? {};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const actor = useMemo(() => createActor(key, style), [key, spectral, tint, rim]);
  useEffect(() => () => actor.rig.dispose(), [actor]);
  return actor;
}

const turn = (from: number, to: number, k: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

/** Measures how something moves from where it was, and turns it into its own left and front. */
class Tracker {
  private x = NaN;
  private z = 0;
  vx = 0;
  vz = 0;
  speed = 0;
  step(x: number, z: number, dt: number): void {
    if (Number.isNaN(this.x) || Math.hypot(x - this.x, z - this.z) > 5) {
      this.x = x;
      this.z = z;
    }
    const k = 1 - Math.exp(-14 * dt);
    if (dt > 0) {
      this.vx += ((x - this.x) / dt - this.vx) * k;
      this.vz += ((z - this.z) / dt - this.vz) * k;
    }
    this.speed = Math.hypot(this.vx, this.vz);
    this.x = x;
    this.z = z;
  }
  /** Sideways (toward the body's left) and forward speed for a body facing `yaw`. */
  local(yaw: number): [number, number] {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    return [this.vx * c - this.vz * s, this.vx * s + this.vz * c];
  }
}

// ---------- Foes ----------

const SIZE: Partial<Record<FoeKind, number>> = { imp: 1.2, stalker: 1.12, spitter: 1.1, brute: 1.2, bulwark: 1.3, ember: 1.08, frost: 1.12, maw: 1.05, golem: 1.18, shade: 1.25, malgrim: 2.15, eidolon: 2.05 };
const SPIRIT_SIZE: Record<SpiritKind, number> = { stag: 1.05, wolf: 1.1, bear: 1.05, elephant: 1, hawk: 1.35, roc: 2.3, frog: 1.2, koi: 1.25, serpent: 1.1 };
/** Which blows each kind throws, in turn. */
const BLOWS: Partial<Record<FoeKind, ClipId[]>> = {
  imp: ['rake', 'rakeL'],
  stalker: ['rake', 'rakeL'],
  spitter: ['rakeL'],
  brute: ['hook', 'slam', 'hookL'],
  bulwark: ['hook', 'hookL'],
  ember: ['rake', 'rakeL'],
  frost: ['rakeL', 'rake'],
  maw: ['chomp'],
  lank: ['rake', 'rakeL'],
  golem: ['cross', 'hookL', 'jab'],
  shade: ['cross', 'hookL', 'kick'],
  pyre: ['hook', 'slam', 'hookL'],
  vesper: ['rakeL', 'rake'],
  hrimm: ['cut', 'rakeL'],
  morrow: ['hookL', 'rake', 'slam'],
  aurel: ['rake', 'cast', 'rakeL'],
  malgrim: ['cross', 'rakeL', 'kick'],
  eidolon: ['kick', 'cross', 'hookL', 'rake'],
};
/** How each one goes down: how far it topples (radians), and how long the end takes. */
const FALL: Partial<Record<FoeKind, [number, number]>> = { maw: [0.55, 1.7], vesper: [0.15, 3.2], aurel: [-0.1, 3.4], ember: [0.5, 1.4], pyre: [1.2, 3.4], hrimm: [1.4, 3.4], morrow: [0.8, 3.4], malgrim: [1.35, 3.8], eidolon: [1.35, 3.8], shade: [1.45, 2.4], bulwark: [1.3, 2], golem: [1.35, 2] };
export const deathTime = (foe: Foe): number => (FALL[foe.kind] ?? [1.45, 1.6])[1];

const LUNGES = new Set(['windup', 'cast', 'slam', 'leap']);

export function FoeActor({ foe }: { foe: Foe }) {
  const wild = foe.kind === 'wild';
  const key = wild ? (foe.spirit ?? 'wolf') : foe.kind;
  const accent = wild ? '#ff4a5a' : foe.spectral ? '#c46bff' : isBoss(foe.kind) ? bosses[foe.kind as BossKind].accent : undefined;
  const actor = useActor(key, foe.spectral ? { spectral: true, ember: '#c46bff' } : wild ? { rim: '#ff3048', rimPower: 1.3, ember: '#ff4a5a', tint: '#ff9a92' } : undefined);
  const { rig } = actor;
  const root = useRef<Group>(null);
  const size = (wild ? SPIRIT_SIZE[foe.spirit ?? 'wolf'] * 1.15 : (SIZE[foe.kind] ?? 1) * (isBoss(foe.kind) ? 1 : 0.94 + ((foe.id * 7) % 10) * 0.013));
  const height = rig.model.height * size;
  const s = useRef({ track: new Tracker(), yaw: NaN, landed: 0, doom: 0, blow: 0, was: foe.state, clip: undefined as ClipId | undefined, u: 2, dazed: 0, thrown: 0, spin: 0, dead: 0, dirX: 0, dirZ: 0, y: 0, ash: 0, rise: Math.max(0.1, foe.timer), flare: 0 });
  useEffect(() => () => void feel.landed.delete(foe.id), [foe.id]);

  useFrame(({ clock, camera }, rawDt) => {
    const g = root.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    const m = s.current;
    const t = clock.elapsedTime + foe.id * 1.7;
    const spec = FOES[foe.kind];
    // a blow counts when it is seen to land, a moment after the simulation decided it would
    const landed = feel.landed.get(foe.id) ?? 0;
    const struck = landed > m.landed;
    m.landed = landed;
    if (foe.hp <= 0) m.doom += dt;
    const dying = foe.hp <= 0 && (m.dead > 0 || struck || m.doom > 0.25);
    const want = Math.atan2(player.x - foe.x, player.z - foe.z);
    if (Number.isNaN(m.yaw)) m.yaw = want;
    const helpless = dying || foe.state === 'stun' || (foe.flung ?? 0) > 0;
    if (!helpless) m.yaw = turn(m.yaw, want, 1 - Math.exp(-9 * dt));

    // struck: the body snaps away from the blow, harder when it is really thrown
    if (struck) {
      m.flare = 1;
      const d = Math.hypot(foe.x - player.x, foe.z - player.z) || 1;
      const [px, pz] = [(foe.x - player.x) / d, (foe.z - player.z) / d];
      const force = (5 + Math.min(6, Math.hypot(foe.vx, foe.vz) * 0.5)) / Math.max(1, Math.sqrt(size * rig.model.height * 0.4));
      const [sn, cs] = [Math.sin(m.yaw), Math.cos(m.yaw)];
      rig.hit((px * sn + pz * cs) * force, -(px * cs - pz * sn) * force + (Math.random() - 0.5) * force * 0.7);
      m.dirX = px;
      m.dirZ = pz;
    }
    m.flare = Math.max(0, m.flare - dt / 0.17);
    rig.dials.flash.value = m.flare ** 1.5;
    rig.dials.time.value = t;

    // which blow is on its way, and how far along it is
    if (foe.state !== m.was) {
      if (foe.state === 'windup') {
        const list = BLOWS[foe.kind] ?? ['rake'];
        m.clip = list[m.blow++ % list.length];
        m.u = 0;
      } else if (foe.state === 'cast') [m.clip, m.u] = ['cast', 0];
      else if (foe.state === 'slam') [m.clip, m.u] = ['slam', 0];
      else if (foe.state === 'leap') [m.clip, m.u] = ['leap', 0];
      else if (LUNGES.has(m.was)) m.u = foe.state === 'recover' ? Math.max(m.u, 1) : 2;
      m.was = foe.state;
    }
    if (foe.state === 'windup') m.u = Math.max(m.u, 1 - foe.timer / spec.windup);
    else if (foe.state === 'cast') m.u = Math.max(m.u, 1 - foe.timer / 0.6);
    else if (foe.state === 'slam') m.u = Math.max(m.u, 1 - foe.timer / 1.3);
    else if (foe.state === 'leap') m.u = Math.max(m.u, 1 - foe.timer / 0.8);
    else m.u = Math.min(2, m.u + dt / Math.min(0.6, spec.recover * 0.75));

    const flung = (foe.flung ?? 0) > 0;
    m.dazed += ((foe.state === 'stun' && !flung ? 1 : 0) - m.dazed) * (1 - Math.exp(-10 * dt));
    m.thrown += ((flung || Math.hypot(foe.vx, foe.vz) > 7 ? 1 : 0) - m.thrown) * (1 - Math.exp(-14 * dt));
    m.spin = flung ? m.spin - dt * 9 : m.spin * Math.exp(-9 * dt);

    m.track.step(foe.x, foe.z, dt);
    const [vx, vz] = m.track.local(m.yaw);
    const own = 1 - m.thrown;
    const d = Math.hypot(player.x - foe.x, player.z - foe.z);
    const input: BodyIn = {
      dt,
      t,
      vx: vx * own,
      vz: vz * own,
      yaw: Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)),
      pitch: -Math.atan2(player.y + 1.5 - height * 0.85, Math.max(1.5, d)) * 0.8,
      dazed: m.dazed,
      thrown: m.thrown,
      scale: size,
      x: foe.x,
      z: foe.z,
      facing: m.yaw,
      aloft: 1,
    };
    if (m.u < 2 && m.clip) {
      input.clip = CLIPS[m.clip];
      input.u = m.u;
      input.bite = m.u / 2;
    }

    let y = 0;
    if (foe.state === 'rise' && !dying) {
      // it claws its way out of the ground, still knitting itself together
      const p = Math.min(1, Math.max(0, foe.timer) / m.rise);
      y = -p * p * height * 0.85;
      rig.dials.dissolve.value = p * 0.75;
    } else if (!dying) rig.dials.dissolve.value = 0;
    if (foe.state === 'leap') y += Math.sin(Math.PI * Math.min(1, Math.max(0, 1 - foe.timer / 0.8))) * 4.5;
    if (m.thrown > 0.02) y += Math.min(1, m.thrown) * (flung ? 0.9 : 0.12);
    if (wild && actor.shape.kind === 'bird') y += 1.5 + Math.sin(t * 1.7) * 0.25 - (input.bite ? Math.sin(input.bite * Math.PI) * 0.9 : 0);
    if (wild && actor.shape.kind === 'fish') y += 0.7;

    // the end: knocked off its feet, limp, then burnt away to ash
    const [angle, span] = FALL[foe.kind] ?? [1.45, 1.6];
    let tip = 0;
    if (dying) {
      if (m.dead === 0) {
        const l = Math.hypot(foe.x - player.x, foe.z - player.z) || 1;
        [m.dirX, m.dirZ] = [(foe.x - player.x) / l, (foe.z - player.z) / l];
        m.flare = 1;
      }
      m.dead += dt;
      const p = m.dead / span;
      const slide = Math.max(0, 1 - m.dead * 2.2) * (isBoss(foe.kind) ? 1.2 : 5);
      foe.x += (m.dirX * slide + foe.vx * 0.3 * Math.exp(-m.dead * 5)) * dt;
      foe.z += (m.dirZ * slide + foe.vz * 0.3 * Math.exp(-m.dead * 5)) * dt;
      input.limp = smooth(0, 0.22, p);
      input.clip = undefined;
      const f = Math.min(1, m.dead / Math.max(0.42, span * 0.26));
      // falls faster and faster, then rocks once as it lands
      tip = angle * (f < 1 ? f * f : 1 - Math.max(0, Math.sin((m.dead - Math.max(0.42, span * 0.26)) * 14)) * 0.05 * Math.exp(-(m.dead - 0.42) * 6));
      y += f < 1 ? Math.sin(f * Math.PI) * (isBoss(foe.kind) ? 0 : 0.35) : 0;
      if (foe.kind === 'aurel') y += p * 2;
      y += Math.sin(Math.abs(tip)) * 0.14 * size;
      const burn = smooth(0.34, 0.97, p);
      rig.dials.dissolve.value = burn;
      m.ash += dt * (burn > 0.02 && burn < 0.95 ? 46 + height * 14 : 0);
      while (m.ash > 1) {
        m.ash -= 1;
        // sparks rise from wherever the body now lies
        const along = Math.random() * height * 0.9;
        const back = Math.sin(tip) * along;
        ash(foe.x + m.dirX * back + (Math.random() - 0.5) * size * 0.8, Math.max(0.1, Math.cos(tip) * along + 0.15), foe.z + m.dirZ * back + (Math.random() - 0.5) * size * 0.8, rig.dials.ember.value);
      }
    }

    // far from the eyes, the small bones can rest
    const far = Math.hypot(camera.position.x - foe.x, camera.position.z - foe.z);
    g.visible = far < 130 && rig.dials.dissolve.value < 0.999;
    if (far < 90) actor.step(input);
    m.y += (y - m.y) * (foe.state === 'rise' || dying ? 1 : 1 - Math.exp(-18 * dt));
    g.position.set(foe.x, m.y, foe.z);
    rig.root.scale.setScalar(size);
    if (dying) {
      // topple in the direction of the last blow, whatever way it was facing
      g.rotation.set(0, Math.atan2(m.dirX, m.dirZ), 0, 'YXZ');
      rig.root.rotation.set(0, m.yaw - g.rotation.y, 0);
      g.rotation.x = tip;
    } else {
      g.rotation.set(0, m.yaw, 0, 'YXZ');
      rig.root.rotation.set(m.spin, 0, 0);
      rig.root.position.set(0, 0, 0);
      // spin about the middle, not the feet
      if (Math.abs(m.spin) > 0.01) rig.root.position.set(0, height * 0.5 * (1 - Math.cos(m.spin)), -Math.sin(m.spin) * height * 0.5);
    }
    if (accent && !dying) shine(foe.x, m.y + height * 0.75, foe.z, accent, isBoss(foe.kind) ? 17 : 5, isBoss(foe.kind) ? 20 : 8);
    else if (dying && rig.dials.dissolve.value > 0.02) shine(foe.x, 0.8, foe.z, `#${rig.dials.ember.value.getHexString()}`, 12 * (1 - rig.dials.dissolve.value), 9);
    else if (foe.kind === 'ember') shine(foe.x, 1.4, foe.z, '#ff8a2a', 9 + Math.sin(t * 11) * 2, 9);
  });

  return (
    <>
      <group ref={root}>
        <primitive object={rig.root} />
      </group>
      <Telegraph foe={foe} />
      {!isBoss(foe.kind) && <HealthBar foe={foe} y={height + 0.35} color={accent ?? `#${rig.dials.ember.value.getHexString()}`} lift={() => s.current.y} />}
    </>
  );
}

/** A health bar that faces the eyes, hidden while the blight is unhurt. What was just lost drains away in white. */
function HealthBar({ foe, y, color, lift }: { foe: Foe; y: number; color: string; lift: () => number }) {
  const holder = useRef<Group>(null);
  const bar = useRef<Mesh>(null);
  const lost = useRef<Mesh>(null);
  const shown = useRef(1);
  useFrame(({ camera }, dt) => {
    const h = holder.current;
    if (!h || !bar.current || !lost.current) return;
    const ratio = Math.max(0, foe.hp / foe.maxHp);
    h.visible = ratio < 1 && ratio > 0;
    if (!h.visible) return;
    shown.current += (ratio - shown.current) * (1 - Math.exp(-4 * dt));
    bar.current.scale.x = ratio;
    bar.current.position.x = -(1 - ratio) * 0.5;
    lost.current.scale.x = shown.current;
    lost.current.position.x = -(1 - shown.current) * 0.5;
    h.position.set(foe.x, y + lift(), foe.z);
    h.quaternion.copy(camera.quaternion);
  });
  return (
    <group ref={holder} visible={false} scale={[1.15, 1, 1]}>
      <mesh renderOrder={5}>
        <planeGeometry args={[1.05, 0.11]} />
        <meshBasicMaterial color="#05060a" transparent opacity={0.72} depthWrite={false} />
      </mesh>
      <mesh ref={lost} position={[0, 0, 0.004]} renderOrder={6}>
        <planeGeometry args={[1, 0.06]} />
        <meshBasicMaterial color="#fff4e0" transparent depthWrite={false} />
      </mesh>
      <mesh ref={bar} position={[0, 0, 0.008]} renderOrder={7}>
        <planeGeometry args={[1, 0.06]} />
        <meshBasicMaterial color={color} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

const WARN = {
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */ `
    varying vec2 vP; uniform float uFill; uniform float uTime;
    void main(){
      float r = length(vP); float a = atan(vP.y, vP.x);
      float edge = smoothstep(.93,.965,r) * smoothstep(1.,.985,r);
      float front = smoothstep(uFill - .1, uFill, r) * step(r, uFill);
      float cracks = smoothstep(.86, 1., abs(sin(a * 7. + sin(r * 11.) * .8))) * step(r, uFill);
      float body = step(r, uFill) * .17;
      float glow = edge * (.8 + .2 * sin(uTime * 22.)) + front * .75 + cracks * .3 + body;
      gl_FragColor = vec4(mix(vec3(1., .1, .16), vec3(1., .55, .3), front + edge * .3) * 1.6, glow);
    }`,
};

/** The ground a slam will hit, filling up until the moment it lands. */
function Telegraph({ foe }: { foe: Foe }) {
  const ref = useRef<Mesh>(null);
  const material = useMemo(() => new ShaderMaterial({ ...WARN, uniforms: { uFill: { value: 0 }, uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: AdditiveBlending }), []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    m.visible = foe.state === 'slam' && foe.hp > 0;
    if (!m.visible) return;
    m.position.set(foe.x, 0.09, foe.z);
    material.uniforms.uFill!.value = 1 - Math.max(0, foe.timer) / 1.3;
    material.uniforms.uTime!.value = clock.elapsedTime;
  });
  if (!FOES[foe.kind].slam) return null;
  return (
    <mesh ref={ref} visible={false} rotation={[-Math.PI / 2, 0, 0]} scale={SLAM_RADIUS} material={material}>
      <circleGeometry args={[1, 48]} />
    </mesh>
  );
}

// ---------- Spirits that fight for the hunter ----------

const ACT = 0.55;

export function SpiritActor({ ally }: { ally: Ally }) {
  const kind = ally.kind as SpiritKind;
  const { rig, step, shape } = useActor(kind);
  const root = useRef<Group>(null);
  const grow = useGameStore((st) => spiritGrowth(st.progress.level)) ** 0.6;
  const color = getSpirit(kind).color;
  const s = useRef({ track: new Tracker(), yaw: NaN, strikes: ally.strikes, act: 1, y: 0, born: 0, aloft: 1 });
  useFrame(({ clock }, rawDt) => {
    const g = root.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    const m = s.current;
    const t = clock.elapsedTime + ally.id;
    m.born += dt;
    if (ally.strikes !== m.strikes) {
      m.strikes = ally.strikes;
      m.act = 0;
    }
    m.act = Math.min(1, m.act + dt / ACT);
    m.track.step(ally.x, ally.z, dt);
    const carried = kind === 'roc' && combat.riding;
    // with no blight about the mount comes down and stands on its own feet
    const perched = kind === 'roc' && !combat.riding && combat.foes.length === 0;
    if (Number.isNaN(m.yaw)) m.yaw = player.yaw + Math.PI;
    if (carried) m.yaw = turn(m.yaw, player.yaw + Math.PI, 1 - Math.exp(-12 * dt));
    else if (m.track.speed > 0.35) m.yaw = turn(m.yaw, Math.atan2(m.track.vx, m.track.vz), 1 - Math.exp(-9 * dt));
    else if (m.act < 1 && combat.foes.length > 0) {
      // squares up to whatever it is biting
      const foe = combat.foes.reduce((a, b) => (Math.hypot(a.x - ally.x, a.z - ally.z) < Math.hypot(b.x - ally.x, b.z - ally.z) ? a : b));
      m.yaw = turn(m.yaw, Math.atan2(foe.x - ally.x, foe.z - ally.z), 1 - Math.exp(-14 * dt));
    }
    const size = SPIRIT_SIZE[kind] * grow;
    let want = 0;
    if (shape.kind === 'bird') {
      const back = (shape.stand + 0.17) * size;
      const swoop = kind === 'hawk' ? Math.sin(m.act * Math.PI) * 1.3 : 0;
      want = carried ? player.y - back + 0.5 : perched ? 0 : (kind === 'roc' ? 1.7 : 2) + Math.sin(t * 1.6) * 0.3 - swoop;
      m.y += (want - m.y) * (carried ? 1 : 1 - Math.exp(-3.5 * dt));
    } else if (shape.kind === 'fish') m.y = 0.75 + Math.sin(t * 1.1) * 0.15;
    const [vx, vz] = m.track.local(m.yaw);
    step({ dt, t, vx, vz, bite: m.act < 1 ? m.act : 0, aloft: perched ? 0 : 1, scale: size, x: ally.x, z: ally.z, facing: m.yaw });
    g.position.set(ally.x, m.y, ally.z);
    g.rotation.y = m.yaw;
    g.scale.setScalar(size);
    // called out of light, and gone back into it
    rig.dials.dissolve.value = Math.max(1 - m.born / 0.7, 1 - ally.life / 0.8, 0);
    rig.dials.time.value = t;
    if (!carried) shine(ally.x, m.y + rig.model.height * size + 0.5, ally.z, color, 4, 7);
  });
  return (
    <group ref={root}>
      <primitive object={rig.root} />
    </group>
  );
}

// ---------- People ----------

const BODIED = ['ren', 'victor', 'mira', 'kael', 'iris', 'ashe'];
const STYLE_OF: Record<string, ClipId[]> = { ren: ['jab', 'cross', 'hookL', 'kick'], victor: ['cut'], mira: ['cast'], kael: ['cast', 'cross'], iris: ['cast'], ashe: ['cross', 'kick', 'cast'], pyre: ['hook', 'hookL'], vesper: ['rake', 'rakeL'], hrimm: ['cut'], morrow: ['hookL', 'rake'], aurel: ['cast', 'rake'], malgrim: ['cross', 'rakeL'] };

function Marker({ y, color, size = 0.14 }: { y: number; color: string; size?: number }) {
  const ref = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.position.y = y + Math.sin(clock.elapsedTime * 2.4) * 0.05;
    ref.current.rotation.y = clock.elapsedTime * 1.4;
  });
  return (
    <mesh ref={ref} position={[0, y, 0]} scale={[1, 1.5, 1]}>
      <octahedronGeometry args={[size, 0]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}

/** A member of the team: a fellow hunter, or a great blight talked round, walking beside the player. */
export function CompanionActor({ ally }: { ally: Ally }) {
  const id = ally.who ?? '';
  const boss = id in bosses ? (id as BossKind) : null;
  if (!boss && !BODIED.includes(id)) return null;
  return <Companion ally={ally} id={id} boss={boss} />;
}

function Companion({ ally, id, boss }: { ally: Ally; id: string; boss: BossKind | null }) {
  const { rig, step } = useActor(id);
  const root = useRef<Group>(null);
  const s = useRef({ track: new Tracker(), yaw: 0, strikes: ally.strikes, n: 0, u: 2, clip: 'cross' as ClipId });
  // a great blight walks with the team at a size that does not fill the road
  const size = boss ? 2.5 / rig.model.height : 1.02;
  useFrame(({ clock }, rawDt) => {
    const g = root.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    const m = s.current;
    const t = clock.elapsedTime + ally.id * 2.1;
    if (ally.strikes !== m.strikes) {
      m.strikes = ally.strikes;
      const list = STYLE_OF[id] ?? ['cross'];
      m.clip = list[m.n++ % list.length]!;
      m.u = 0.5;
    }
    m.u = Math.min(2, m.u + dt * (m.u < 1 ? 4.2 : 1.9));
    m.track.step(ally.x, ally.z, dt);
    const near = combat.foes.filter((f) => f.hp > 0).sort((a, b) => Math.hypot(a.x - ally.x, a.z - ally.z) - Math.hypot(b.x - ally.x, b.z - ally.z))[0];
    const threat = near && Math.hypot(near.x - ally.x, near.z - ally.z) < 9 ? near : null;
    const gaze = threat ?? player;
    const face = Math.atan2(gaze.x - ally.x, gaze.z - ally.z);
    if (m.track.speed > 0.4 && m.u >= 2) m.yaw = turn(m.yaw, Math.atan2(m.track.vx, m.track.vz), 1 - Math.exp(-9 * dt));
    else if (threat) m.yaw = turn(m.yaw, face, 1 - Math.exp(-11 * dt));
    const [vx, vz] = m.track.local(m.yaw);
    const stance: Pose | undefined = threat ? (id === 'victor' ? SWORD_READY : boss ? undefined : GUARDING) : undefined;
    step({ dt, t, vx, vz, yaw: Math.atan2(Math.sin(face - m.yaw), Math.cos(face - m.yaw)), clip: m.u < 2 ? CLIPS[m.clip] : undefined, u: m.u, stance, scale: size });
    rig.dials.time.value = t;
    // up on a peak they stand on the rock with the hunter
    g.position.set(ally.x, player.y > 2 ? floorHeight(ally, player.y) : 0, ally.z);
    g.rotation.y = m.yaw;
  });
  return (
    <group ref={root}>
      <group scale={size}>
        <primitive object={rig.root} />
      </group>
      <Marker y={boss ? 3 : 2.3} color="#5dffa0" size={0.09} />
    </group>
  );
}

const GUARDING: Pose = { hips: [0, -0.25, 0], chest: [0.08, -0.1, 0], head: [0, 0.3, 0], upperArmR: [-0.5, 0, -0.2], foreArmR: [-1.6, 0, 0], upperArmL: [-0.75, 0, 0.2], foreArmL: [-1.3, 0, 0], off: [0, -0.05, 0], stepL: [0.02, 0, 0.13], stepR: [-0.03, 0, -0.13] };
const STANDING: Record<string, Pose | undefined> = { teacher: ARMS_FOLDED, victor: HANDS_BEHIND, ashe: HANDS_BEHIND, kael: ARMS_FOLDED };

/** Someone who stays in one place, and turns their head to whoever comes near. */
function Resident({ id, x, z, facing, scale = 1 }: { id: string; x: number; z: number; facing: number; scale?: number }) {
  const { rig, step } = useActor(id);
  const phase = useMemo(() => Math.random() * 20, []);
  useFrame(({ clock }, rawDt) => {
    const d = Math.hypot(player.x - x, player.z - z);
    // nobody watches the yard from across the valley
    rig.root.visible = d < 120;
    if (d > 60) return;
    const t = clock.elapsedTime + phase;
    const to = Math.atan2(player.x - x, player.z - z) - facing;
    const yaw = Math.atan2(Math.sin(to), Math.cos(to));
    rig.dials.time.value = t;
    step({ dt: Math.min(rawDt, 0.05), t, vx: 0, vz: 0, yaw: d < 9 && Math.abs(yaw) < 1.9 ? yaw : 0, stance: STANDING[id], scale });
  });
  return (
    <group position={[x, 0, z]} rotation={[0, facing, 0]} scale={scale}>
      <primitive object={rig.root} />
    </group>
  );
}

/** The people of the school, up on the mountain: the teacher, and the hunters who are not in the team. */
export function VillageHunters() {
  const hero = useGameStore((s) => s.progress.hero);
  const team = useGameStore((s) => s.team);
  const waiting = useGameStore((s) => s.jobs);
  return (
    <group position={[0, SCHOOL_PEAK.h, 0]}>
      <Resident id="teacher" x={TEACHER.x} z={TEACHER.z} facing={TEACHER.facing} scale={1.1} />
      <group position={[TEACHER.x, 0, TEACHER.z]}>
        <Marker y={2.55} color="#ffd76a" size={0.13} />
      </group>
      {villageHunters(hero)
        .filter((n) => !team.includes(n.id))
        .map((n) => (
          <group key={n.id}>
            <Resident id={n.id} x={n.x} z={n.z} facing={n.facing} />
            {/* a marker so they can be found from across the yard; gold while they still have a task */}
            <group position={[n.x, 0, n.z]}>
              <Marker y={2.35} size={0.1} color={Object.keys(waiting).some((j) => j.startsWith(n.id) && waiting[j]!.claimed) ? getHero(n.id as HeroId).accent : '#ffd76a'} />
            </group>
          </group>
        ))}
    </group>
  );
}
