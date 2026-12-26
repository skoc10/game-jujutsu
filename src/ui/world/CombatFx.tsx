import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Vector3, type Group, type PerspectiveCamera } from 'three';
import { getSpirit } from '../../data/spirits';
import { getSword } from '../../data/swords';
import { playSfx, type Sfx } from '../../audio/sfx';
import { bosses } from '../../data/bosses';
import { getHero, type HeroId } from '../../data/heroes';
import { getOrb } from '../../data/orbs';
import { combat, fxQueue, player, useGameStore } from '../../store/gameStore';
import type { ActiveSkill, CombatEvent } from '../../world/combat';
import { Hands, type HandMove } from '../three/hands';
import { OrbBall } from './Blights';
import { burst } from './bursts';
import { feel, jolt, rush } from './feel';
import { shine } from './lights';
import { chips, smoke, sparks } from './particles';
import { tally } from './tallies';

const TREE: Record<string, { hot: string; cool: string }> = { fist: { hot: '#fff3c4', cool: '#ff9a3c' }, blade: { hot: '#ffffff', cool: '#9fc0ff' }, power: { hot: '#f0dcff', cool: '#9a5cff' } };

const SWING_SOUND: Partial<Record<ActiveSkill, Sfx>> = {
  punch: 'swing',
  kick: 'swing',
  shock: 'swing',
  slash: 'slash',
  lunge: 'slash',
  storm: 'slash',
  bladeThrow: 'slash',
};

const OWN = new Set<CombatEvent['type']>(['blast', 'beam', 'pull', 'flow', 'bolt']);

const HANDS_FOR = (skill: ActiveSkill, hero: HeroId): HandMove => (skill === 'signature' ? (hero === 'ren' ? 'quake' : hero === 'victor' ? 'slash' : hero === 'iris' ? 'sign' : 'signature') : skill === 'veil' ? 'sign' : skill);

/** Light that gathers in the hand before a technique leaves it. */
const CHARGE: Partial<Record<ActiveSkill, string>> = { undertow: '#49e0ff', burst: '#ff9a3c', shock: '#ffe08a', flow: '#b48cff', collapse: '#d9ccff', domain: '#ffffff', signature: '#ffffff' };

const dust = (x: number, z: number, r: number, n: number, color = '#7d766a') => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random();
    smoke(x + Math.cos(a) * r * 0.35, 0.3, z + Math.sin(a) * r * 0.35, { count: 1, colors: [color], speed: r * 1.5, dir: [Math.cos(a), 0.22, Math.sin(a)], cone: 0.15, size: 0.7 + r * 0.16, span: 1.1, alpha: 0.42 });
  }
};

/** The ground struck hard enough to break. */
function crater(x: number, z: number, r: number): void {
  burst('ring', { x, z, y: 0.12, size: r * 1.25, life: 0.55, color: '#c9794a', core: '#ffe0bc' });
  burst('scorch', { x, z, y: 0.06, size: r * 0.95, life: 7, color: '#ff6a2a' });
  dust(x, z, r, 14);
  chips(x, 0.3, z, ['#5b574f', '#403c38', '#7a7468'], Math.round(10 + r * 2), 4 + r, 0.24);
  sparks(x, 0.4, z, { count: 16, colors: ['#ffb060', '#ffe0a8'], speed: r * 2.4, up: 3, size: 0.06, stretch: 0.03, span: 0.6 });
}

function explode(x: number, z: number, r: number): void {
  burst('fire', { x, y: 1.05, z, size: r * 0.62, life: 0.75, color: '#ff6a1a', core: '#ffe2a0' });
  burst('flash', { x, y: 1.1, z, size: r * 0.85, life: 0.2, color: '#ffb050' });
  burst('ring', { x, z, y: 0.12, size: r * 1.2, life: 0.5, color: '#ff8a3c', core: '#ffe9c0' });
  burst('scorch', { x, z, y: 0.06, size: r * 0.8, life: 8, color: '#ff5a1a' });
  sparks(x, 1, z, { count: 46, colors: ['#ff8a2a', '#ffd070', '#fff0c8'], speed: r * 3.4, up: 3, size: 0.07, stretch: 0.028, span: 0.85, drag: 1.4 });
  sparks(x, 1, z, { count: 22, colors: ['#ff9a3c'], speed: 2, up: 2.4, size: 0.05, span: 1.9, weight: -0.06, scatter: r * 0.3 });
  smoke(x, 1.3, z, { count: 12, colors: ['#1c1816', '#2c2622', '#3a322c'], speed: r * 0.7, up: 1.6, size: r * 0.42, span: 1.8, alpha: 0.5, scatter: r * 0.25 });
  dust(x, z, r, 8);
  chips(x, 0.3, z, ['#5b574f', '#403c38'], 10, 5, 0.18);
}

const at = new Vector3();
const palm = new Vector3();

/** The hunter's own hands, seen in first person, plus every transient combat effect and its sound. */
export function CombatFx() {
  const { camera, clock } = useThree();
  const stance = useGameStore((s) => s.stance);
  const heroId = useGameStore((s) => s.progress.hero);
  const swordId = useGameStore((s) => s.progress.sword);
  const hero = getHero(heroId);
  const hands = useMemo(() => new Hands(heroId), [heroId]);
  useEffect(() => () => hands.dispose(), [hands]);
  useMemo(() => hands.carry(swordId), [hands, swordId]);
  const familiar = useRef<Group>(null);
  const eye = useRef<Group>(null);
  const charge = useRef<Group>(null);
  const zap = useRef(0);
  /** Sights that wait for the fist to arrive. */
  const later = useRef<{ in: number; run: () => void }[]>([]);
  const cast = useRef({ color: '', left: 0, span: 1, both: false });
  const [chargeColor, setChargeColor] = useState('#ffffff');
  const last = useRef({ x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch, speed: 0, rise: 0, aura: 0 });

  /** Turns one thing the simulation reported into light, dust, sound and shaking. */
  const show = (e: CombatEvent, all: CombatEvent[], sounds: Set<Sfx>) => {
    const swung = all.find((o) => o.type === 'swing')?.skill;
    switch (e.type) {
      case 'swing': {
        feel.contact = hands.play(HANDS_FOR(e.skill, heroId));
        const sound = SWING_SOUND[e.skill];
        if (sound) sounds.add(sound);
        const light = e.skill === 'signature' ? hero.accent : e.skill === 'domain' ? hero.domain.glow : CHARGE[e.skill];
        if (light) {
          const span = e.skill === 'collapse' ? 1 : e.skill === 'domain' ? 0.6 : 0.36;
          cast.current = { color: light, left: span, span, both: e.skill === 'collapse' || e.skill === 'domain' || e.skill === 'flow' };
          setChargeColor(light);
        }
        break;
      }
      case 'hit': {
        const gap = Math.hypot(e.x - player.x, e.z - player.z) || 1;
        const mine = gap < 5 && (swung !== undefined || combat.barrage > 0);
        const crit = e.crit;
        later.current.push({
          in: feel.contact,
          run: () => {
            feel.landed.set(e.foeId, (feel.landed.get(e.foeId) ?? 0) + 1);
            // the point of contact is on the near side of the body
            const near = Math.min(0.75, gap * 0.4);
            const x = e.x - ((e.x - player.x) / gap) * near;
            const z = e.z - ((e.z - player.z) / gap) * near;
            const y = Math.min(1.45, player.y + 1.35) + (Math.random() - 0.5) * 0.35;
            const { hot, cool } = e.tree === 'blade' ? { hot: '#ffffff', cool: getSword(swordId).color } : TREE[e.tree]!;
            tally(e.x + (Math.random() - 0.5) * 0.5, 1.9 + Math.random() * 0.3, e.z, `${e.amount}${crit ? '!' : ''}`, crit);
            burst('flash', { x, y, z, size: crit ? 1.3 : 0.75, life: crit ? 0.24 : 0.17, color: cool, core: hot });
            if (e.tree === 'blade') burst('slash', { x, y, z, size: crit ? 2 : 1.35, life: 0.3, color: cool, core: '#ffffff', roll: Math.random() * 2.2 - 1.1 });
            else if (crit && mine) burst('dome', { x, y, z, size: 1.7, life: 0.3, color: cool, core: hot });
            const away: [number, number, number] = [(e.x - player.x) / gap, 0.35, (e.z - player.z) / gap];
            sparks(x, y, z, { count: crit ? 30 : 14, colors: [cool, hot], speed: crit ? 9 : 6, dir: away, cone: 1.15, up: 1, size: 0.05, stretch: 0.034, span: 0.5, drag: 2 });
            // something darker than blood
            smoke(x, y, z, { count: crit ? 5 : 2, colors: ['#1d1026', '#2a1638'], speed: 2.4, dir: away, cone: 0.6, size: 0.3, span: 0.6, alpha: 0.55 });
            if (mine) {
              hands.stick(crit ? 0.085 : 0.045);
              jolt(crit ? 0.42 : 0.2);
              if (crit) rush(0.5);
            }
            playSfx(crit ? 'crit' : 'hit');
          },
        });
        break;
      }
      case 'kill':
        burst('ring', { x: e.x, z: e.z, y: 0.12, size: 2.2, life: 0.5, color: '#8a4bff', core: '#ffd6ff' });
        smoke(e.x, 1, e.z, { count: 9, colors: ['#1a0f24', '#2a1638', '#120a1a'], speed: 2.2, up: 0.8, size: 0.7, span: 1.2, alpha: 0.6, scatter: 0.4 });
        sparks(e.x, 1.1, e.z, { count: 26, colors: ['#ff6ad8', '#b06cff', '#ffffff'], speed: 5, up: 2, size: 0.06, stretch: 0.03, span: 0.8 });
        sounds.add('kill');
        break;
      case 'blast': {
        sounds.add('blast');
        const same = (o: { x: number; z: number }) => Math.hypot(o.x - e.x, o.z - e.z) < 0.4;
        const home = Math.hypot(e.x - player.x, e.z - player.z) < 0.6;
        const gap = Math.hypot(e.x - player.x, e.z - player.z);
        jolt(Math.min(0.75, (0.2 + e.radius * 0.1) / (1 + Math.max(0, gap - 4) * 0.16)));
        rush(Math.min(1, e.radius / 7) / (1 + gap * 0.05));
        shine(e.x, 2, e.z, '#ffb060', 60, e.radius * 4);
        if (all.some((o) => (o.type === 'spin' && same(o)) || o.type === 'form')) break;
        if (home && swung === 'storm') {
          const color = getSword(swordId).color;
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            burst('slash', { x: e.x + Math.cos(a) * 4.2, y: player.y + 0.9 + (i % 3) * 0.4, z: e.z + Math.sin(a) * 4.2, size: 2, life: 0.35 + i * 0.05, color, roll: Math.random() * 3 - 1.5 });
          }
          burst('ring', { x: e.x, z: e.z, size: e.radius * 1.15, life: 0.5, color, core: '#ffffff' });
          dust(e.x, e.z, e.radius * 0.8, 10);
        } else if (all.some((o) => o.type === 'crash')) dust(e.x, e.z, e.radius, 10);
        else if (swung === 'shock') {
          burst('dome', { x: e.x, y: 1.1, z: e.z, size: e.radius, life: 0.35, color: '#ffc860', core: '#ffffff' });
          burst('ring', { x: e.x, z: e.z, size: e.radius * 1.3, life: 0.45, color: '#ffc860', core: '#fff6dc' });
          dust(e.x, e.z, e.radius, 8);
        } else if (home || combat.foes.some((f) => same(f) && f.state === 'recover')) crater(e.x, e.z, e.radius);
        else explode(e.x, e.z, e.radius);
        break;
      }
      case 'pull':
        burst('swirl', { x: e.x, z: e.z, y: 0.12, size: 5, life: 0.65, color: '#2a9fe0', core: '#d8f8ff' });
        burst('dome', { x: e.x, z: e.z, y: 1, size: 1.6, life: 0.4, color: '#49e0ff', core: '#ffffff' });
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * 6.28;
          const r = 2.5 + Math.random() * 3;
          sparks(e.x + Math.cos(a) * r, 0.3 + Math.random() * 2, e.z + Math.sin(a) * r, { count: 1, colors: ['#49e0ff', '#c8f6ff'], speed: 9, dir: [-Math.cos(a) - Math.sin(a) * 0.5, 0, -Math.sin(a) + Math.cos(a) * 0.5], cone: 0.05, weight: 0, size: 0.05, stretch: 0.05, span: 0.4 });
        }
        sounds.add('pull');
        break;
      case 'flow':
        burst('ring', { x: e.x, z: e.z, size: e.radius * 1.1, life: 0.6, color: '#9a6cff', core: '#efe0ff' });
        burst('dome', { x: e.x, z: e.z, y: 0.6, size: e.radius, life: 0.5, color: '#8a5cff', core: '#efe0ff' });
        dust(e.x, e.z, e.radius * 0.7, 10, '#6a6280');
        jolt(0.35);
        sounds.add('flow');
        break;
      case 'beam': {
        const yaw = Math.atan2(-e.dx, -e.dz);
        const thin = swung === 'slash' || swung === 'lunge';
        const mid = e.length / 2 + (thin ? 0 : 1.6);
        const [x, z] = [e.x + e.dx * mid, e.z + e.dz * mid];
        const color = thin ? getSword(swordId).color : '#8f7bff';
        burst('beam', { x, y: player.y + (thin ? 1.2 : 1.15), z, yaw, size: thin ? 0.2 : 0.95, length: e.length, life: thin ? 0.28 : 0.85, color, core: '#ffffff' });
        if (!thin) {
          burst('beam', { x, y: player.y + 1.15, z, yaw, size: 0.4, length: e.length, life: 0.75, color: '#b9a8ff', core: '#ffffff' });
          jolt(0.85);
          rush(1);
          for (let d = 2; d < e.length; d += 3) {
            const [bx, bz] = [e.x + e.dx * d, e.z + e.dz * d];
            burst('scorch', { x: bx, z: bz, y: 0.05, size: 1.7, life: 5 + Math.random(), color: '#8f7bff' });
            sparks(bx, 1.2, bz, { count: 9, colors: ['#b8a8ff', '#ffffff'], speed: 5, up: 1.5, size: 0.06, stretch: 0.03, span: 0.8 });
            smoke(bx, 0.6, bz, { count: 1, colors: ['#4a4460'], speed: 1.5, up: 0.8, size: 1.1, span: 1.4, alpha: 0.35 });
          }
        } else sparks(x, player.y + 1.2, z, { count: 14, colors: [color, '#ffffff'], speed: 3, size: 0.05, span: 0.4, scatter: e.length * 0.3, weight: 0 });
        if (swung !== 'slash') sounds.add('beam');
        break;
      }
      case 'bolt':
        burst('flash', { x: e.x, y: 1.3, z: e.z, size: 1, life: 0.2, color: '#6ec0ff', core: '#ffffff' });
        burst('claw', { x: e.x, y: 1.3, z: e.z, size: 0.9, life: 0.28, color: '#7fc8ff', core: '#ffffff', roll: Math.random() * 1.4 - 0.7 });
        sparks(e.x, 1.2, e.z, { count: 12, colors: ['#bfe9ff', '#ffffff', '#6ec0ff'], speed: 5, size: 0.05, stretch: 0.03, span: 0.4 });
        zap.current = 0.25;
        sounds.add('pull');
        break;
      case 'domain':
        burst('dome', { x: e.x, z: e.z, y: 1, size: e.radius, life: 0.9, color: hero.domain.glow, core: '#ffffff' });
        burst('ring', { x: e.x, z: e.z, size: e.radius, life: 0.9, color: hero.domain.glow, core: '#ffffff' });
        jolt(0.7);
        rush(1);
        sounds.add('domain');
        break;
      case 'arena':
        burst('ring', { x: e.x, z: e.z, size: e.radius * 1.1, life: 0.9, color: '#ff2d55', core: '#ffd0d8' });
        dust(e.x, e.z, e.radius * 0.6, 18);
        chips(e.x, 0.4, e.z, ['#4a3a2a', '#3d3024'], 30, 9, 0.35);
        jolt(0.8);
        sounds.add('boss');
        break;
      case 'freeze':
        burst('ring', { x: e.x, z: e.z, size: e.radius, life: 0.7, color: '#8fd8ff', core: '#ffffff' });
        burst('dome', { x: e.x, z: e.z, y: 0.6, size: e.radius, life: 0.6, color: '#7fc8ff', core: '#ffffff' });
        sparks(e.x, 0.8, e.z, { count: 60, colors: ['#d8f4ff', '#9fe0ff', '#ffffff'], speed: e.radius * 1.4, up: 1.5, size: 0.06, span: 1.6, weight: 0.12, drag: 1.8 });
        smoke(e.x, 0.5, e.z, { count: 12, colors: ['#b8d4e8'], speed: e.radius * 0.8, up: 0.2, size: 1.2, span: 1.5, alpha: 0.25, ring: true });
        sounds.add('pull');
        break;
      case 'summon': {
        const { color } = getSpirit(combat.spirit);
        burst('pillar', { x: e.x, y: 2, z: e.z, size: 1.5, length: 4.5, life: 1.1, color, core: '#ffffff' });
        burst('swirl', { x: e.x, z: e.z, y: 0.1, size: 2.8, life: 1, color, core: '#ffffff' });
        sparks(e.x, 0.3, e.z, { count: 40, colors: [color, '#ffffff'], speed: 1.8, up: 3, weight: -0.12, size: 0.07, span: 1.4, scatter: 1 });
        sounds.add('flow');
        break;
      }
      case 'crash':
        if (e.what === 'tree') chips(e.x, 1.5, e.z, ['#6a4a2c', '#3a2a1a', '#8a6a44'], 34, 7, 0.16, 3.2);
        else chips(e.x, 1.4, e.z, ['#6a6f80', '#4f5360', '#9a9eb0'], 38, 7, 0.36);
        smoke(e.x, 1.2, e.z, { count: 10, colors: e.what === 'tree' ? ['#4a3e30', '#5a4c3a'] : ['#6d6f78', '#585b66'], speed: 3, up: 0.8, size: 1.2, span: 1.6, alpha: 0.5, scatter: 0.8 });
        jolt(0.7);
        rush(0.8);
        break;
      case 'soul':
        sparks(e.x, 1, e.z, { count: 26, colors: ['#c46bff', '#ffffff', '#7fe8ff'], speed: 1.3, up: 1.8, weight: -0.14, size: 0.08, span: 1.8, scatter: 0.4 });
        burst('pillar', { x: e.x, y: 1.6, z: e.z, size: 0.5, length: 3.4, life: 0.9, color: '#c46bff', core: '#ffffff' });
        sounds.add('pickup');
        break;
      case 'spin': {
        const { color } = getSpirit(combat.spirit);
        burst('ring', { x: e.x, z: e.z, y: 0.7, size: e.radius, life: 0.4, color, core: '#ffffff' });
        for (let i = 0; i < 3; i++) burst('claw', { x: e.x + Math.cos(i * 2.1) * 1.6, y: 1.1, z: e.z + Math.sin(i * 2.1) * 1.6, size: 1.5, life: 0.35, color, roll: i });
        sparks(e.x, 1, e.z, { count: 30, colors: ['#ffffff', color], speed: 9, ring: true, size: 0.06, stretch: 0.04, span: 0.5, drag: 2 });
        dust(e.x, e.z, e.radius * 0.8, 8);
        break;
      }
      case 'vortex':
        burst('swirl', { x: e.x, z: e.z, y: 0.12, size: 7, life: 0.9, color: '#5a9fe0', core: '#ffffff' });
        sparks(e.x, 0.5, e.z, { count: 30, colors: ['#cfe8ff', '#7fc4ff'], speed: 3, up: 2, weight: -0.2, span: 1.4, scatter: 2 });
        break;
      case 'form':
        sounds.add('domain');
        if (e.on) {
          const [color, dark] = e.crowned ? ['#ff2d55', '#12060a'] : ['#b45cff', '#160a24'];
          burst('dome', { x: player.x, y: player.y + 1, z: player.z, size: 6, life: 0.7, color, core: '#ffffff' });
          burst('ring', { x: player.x, y: player.y + 0.12, z: player.z, size: 7, life: 0.8, color, core: '#ffffff' });
          smoke(player.x, player.y + 0.6, player.z, { count: 26, colors: [dark], speed: 6, up: 1, size: 1.1, span: 1.6, alpha: 0.75, ring: true });
          sparks(player.x, player.y + 1, player.z, { count: 60, colors: [color, '#ffffff'], speed: 8, up: 3, size: 0.07, stretch: 0.03, span: 1.1, drag: 1.4 });
          jolt(0.9);
          rush(1);
        }
        break;
      case 'mount':
        sounds.add('domain');
        smoke(player.x, player.y + 0.3, player.z, { count: 14, colors: ['#8a8a94'], speed: 5, size: 1, span: 1.1, alpha: 0.3, ring: true });
        break;
      case 'orb':
        sounds.add('flow');
        hands.palm(palm);
        eye.current?.localToWorld(palm);
        sparks(palm.x, palm.y, palm.z, { count: 14, colors: [getOrb(e.orb).color, '#ffffff'], speed: 0.5, size: 0.02, span: 0.6, weight: -0.05, scatter: 0.05 });
        break;
      case 'veil':
        sounds.add('flow');
        hands.play('sign');
        if (e.on) burst('dome', { x: player.x, y: player.y + 1, z: player.z, size: 2.6, life: 0.6, color: '#9fdcff', core: '#ffffff' });
        break;
      case 'tamed':
        sounds.add('flow');
        burst('pillar', { x: player.x, y: player.y + 2, z: player.z - 0.01, size: 1.8, length: 5, life: 1.3, color: getSpirit(e.spirit).color, core: '#ffffff' });
        break;
      case 'thrown':
        sounds.add('blast');
        hands.play('toss');
        jolt(0.2);
        break;
      case 'guarded': {
        sounds.add('hit');
        // sparks jump off the crossed arms, or the flat of the blade
        const [fx, fz] = [-Math.sin(player.yaw), -Math.cos(player.yaw)];
        const [x, y, z] = [player.x + fx * 0.7, player.y + 1.45, player.z + fz * 0.7];
        sparks(x, y, z, { count: 18, colors: ['#ffffff', '#ffd9a0'], speed: 4, size: 0.02, stretch: 0.03, span: 0.35 });
        burst('dome', { x, y, z, size: 0.9, life: 0.22, color: '#9fc0ff', core: '#ffffff' });
        jolt(0.25);
        break;
      }
      case 'mend':
      case 'heal':
        sounds.add(e.type === 'mend' ? 'levelUp' : 'pickup');
        burst('pillar', { x: player.x, y: player.y + 1.2, z: player.z, size: 1.1, length: 3, life: 1, color: '#3bdc8a', core: '#e8fff2' });
        sparks(player.x, player.y + 0.6, player.z, { count: 34, colors: ['#5dffa0', '#d8ffe8'], speed: 0.7, up: 1.5, weight: -0.08, size: 0.035, span: 1.4, scatter: 1 });
        break;
      case 'chill':
        sounds.add('warn');
        sparks(player.x, player.y + 1.2, player.z, { count: 24, colors: ['#d8f4ff', '#9fe0ff'], speed: 1.4, size: 0.03, span: 1.1, weight: 0.08, scatter: 0.9 });
        break;
      case 'hurt':
        sounds.add('hurt');
        jolt(0.55);
        rush(0.4);
        break;
      case 'pickup':
        sounds.add('pickup');
        sparks(player.x, player.y + 0.7, player.z, { count: 16, colors: ['#ffe9a8', '#ffffff'], speed: 1, up: 1.6, weight: -0.06, size: 0.03, span: 0.9, scatter: 0.6 });
        break;
      case 'trapSprung':
        sounds.add('trap');
        break;
      case 'bossRise': {
        sounds.add('boss');
        const foe = combat.foes.find((f) => f.kind === e.kind);
        if (foe) {
          const color = bosses[e.kind].accent;
          burst('pillar', { x: foe.x, y: 6, z: foe.z, size: 2.6, length: 14, life: 2, color, core: '#ffffff' });
          crater(foe.x, foe.z, 6);
        }
        jolt(1);
        break;
      }
      case 'slamWarn':
        sounds.add('warn');
        break;
      case 'denied':
        sounds.add('denied');
        break;
    }
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const now = clock.elapsedTime;
    feel.rush = Math.max(0, feel.rush - dt * 3.5);
    const cam = camera as PerspectiveCamera;
    const m = last.current;
    const moved = Math.hypot(player.x - m.x, player.z - m.z) / Math.max(dt, 0.001);
    m.speed += (Math.min(14, moved) - m.speed) * (1 - Math.exp(-9 * dt));
    // running opens the view a little, a heavy blow much more
    const fov = 72 + feel.rush * 7 + Math.max(0, m.speed - 5) * 0.9;
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }

    // Drain what the simulation reported this frame.
    if (fxQueue.length > 0) {
      const sounds = new Set<Sfx>();
      const all = [...fxQueue];
      fxQueue.length = 0;
      const swung = all.some((e) => e.type === 'swing');
      for (const e of all) {
        // what leaves the hands leaves them when they get there, not when the button goes down
        if (swung && feel.contact > 0 && OWN.has(e.type)) {
          later.current.push({
            in: feel.contact,
            run: () => {
              const late = new Set<Sfx>();
              show(e, all, late);
              late.forEach(playSfx);
            },
          });
        } else show(e, all, sounds);
      }
      sounds.forEach(playSfx);
    }
    feel.contact = Math.max(0, feel.contact - dt);
    const due = later.current.filter((l) => (l.in -= dt) <= 0);
    if (due.length > 0) {
      later.current = later.current.filter((l) => l.in > 0);
      // a crowd struck at once sounds like one blow, not twenty
      due.slice(0, 8).forEach((l) => l.run());
    }

    // The spirit familiar circles at the hunter's shoulder and flares when it fires.
    if (familiar.current) {
      const f = familiar.current;
      zap.current = Math.max(0, zap.current - dt);
      f.position.set(
        player.x + Math.cos(player.yaw) * 0.9 - Math.sin(player.yaw) * 1.6 + Math.sin(now * 1.3) * 0.15,
        player.y + 1.75 + Math.sin(now * 2.2) * 0.12,
        player.z - Math.sin(player.yaw) * 0.9 - Math.cos(player.yaw) * 1.6 + Math.cos(now * 1.1) * 0.15,
      );
      f.scale.setScalar(1 + zap.current * 4);
      if (Math.random() < dt * 22) sparks(f.position.x, f.position.y, f.position.z, { count: 1, colors: [hero.accent], speed: 0.2, size: 0.05, span: 0.8, weight: 0.02, scatter: 0.05 });
      shine(f.position.x, f.position.y, f.position.z, hero.accent, 6, 8);
    }

    // ---------- First-person hands follow the eyes ----------
    const g = eye.current;
    if (!g) return;
    g.position.copy(camera.position);
    g.quaternion.copy(camera.quaternion);
    g.visible = combat.hp > 0;
    const away = combat.projectiles.some((shot) => shot.kind === 'blade');
    m.rise += ((player.y - m.y) / Math.max(dt, 0.001) - m.rise) * (1 - Math.exp(-12 * dt));
    hands.step({
      dt,
      t: now,
      speed: combat.riding ? 0 : m.speed,
      turnX: Math.atan2(Math.sin(player.yaw - m.yaw), Math.cos(player.yaw - m.yaw)) / Math.max(dt, 0.001),
      turnY: (player.pitch - m.pitch) / Math.max(dt, 0.001),
      rise: Math.max(-12, Math.min(12, m.rise)),
      armed: stance === 'blade',
      guarding: combat.guarding,
      riding: combat.riding,
      orb: combat.orb !== null,
      crowned: combat.form > 0 && combat.crowned ? 1 : 0,
      flow: combat.flow,
      away,
    });
    for (let i = 0; i < 3; i++) feel.view[i] = hands.view[i]!;
    Object.assign(m, { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch });

    // power gathering in the palm, or the orb that waits there
    const c = cast.current;
    if (charge.current) {
      c.left = Math.max(0, c.left - dt);
      const k = c.left > 0 ? Math.sin((1 - c.left / c.span) * Math.PI) : 0;
      charge.current.visible = k > 0.02;
      hands.palm(at, c.color === CHARGE.undertow);
      if (c.both) at.add(hands.palm(palm, true)).multiplyScalar(0.5);
      charge.current.position.copy(at);
      charge.current.scale.setScalar(0.25 + k * 0.6);
      if (k > 0.02) {
        g.localToWorld(palm.copy(at));
        shine(palm.x, palm.y + 0.25, palm.z, c.color, 2.2 * k, 9);
        for (let i = 0; i < 2; i++) sparks(palm.x, palm.y, palm.z, { count: 1, colors: [c.color, '#ffffff'], speed: 0.5, size: 0.018, span: 0.3, weight: 0, scatter: 0.12 });
      }
    }
    // Flow, and the strongest form, breathe light around the hunter.
    const aura = combat.flow > 0 ? '#b48cff' : combat.form > 0 ? (combat.crowned ? '#ff2d55' : '#b45cff') : null;
    if (aura) {
      shine(player.x - Math.sin(player.yaw) * 1.6, player.y + 1.9, player.z - Math.cos(player.yaw) * 1.6, aura, 5 + Math.sin(now * 12) * 1.6, 9);
      m.aura += dt * 26;
      while (m.aura > 1) {
        m.aura -= 1;
        const a = Math.random() * 6.28;
        sparks(player.x + Math.cos(a) * 0.9, player.y + 0.2, player.z + Math.sin(a) * 0.9, { count: 1, colors: [aura], speed: 0.2, up: 2, weight: -0.05, size: 0.04, stretch: 0.05, span: 0.9 });
      }
    }
  });

  return (
    <>
      <group ref={eye}>
        <primitive object={hands.root} />
        <group ref={charge} visible={false}>
          <OrbBall color={chargeColor} size={0.055} />
        </group>
        <HeldOrb hands={hands} />
        <Veil />
      </group>
      {hero.familiar && (
        <group ref={familiar}>
          <OrbBall color={hero.accent} size={0.07} />
        </group>
      )}
    </>
  );
}

/** A shaped orb waits above the right palm until it is thrown. */
function HeldOrb({ hands }: { hands: Hands }) {
  const ref = useRef<Group>(null);
  const [kind, setKind] = useState(combat.orb);
  useFrame(({ clock }) => {
    if (combat.orb !== kind) setKind(combat.orb);
    const g = ref.current;
    if (!g || !combat.orb) return;
    const t = clock.elapsedTime;
    hands.palm(g.position);
    g.position.y += 0.045 + Math.sin(t * 4) * 0.006;
    g.scale.setScalar(1 + Math.sin(t * 9) * 0.05);
    g.parent!.localToWorld(palm.copy(g.position));
    shine(palm.x, palm.y + 0.25, palm.z, getOrb(combat.orb).color, 1.4, 6);
    if (Math.random() < 0.4) sparks(palm.x, palm.y, palm.z, { count: 1, colors: [getOrb(combat.orb).color], speed: 0.25, size: 0.018, span: 0.5, weight: -0.04, scatter: 0.05 });
  });
  if (!kind) return null;
  return (
    <group ref={ref}>
      <OrbBall color={getOrb(kind).color} size={0.052} />
    </group>
  );
}

/** The veil: a thin turning ring of light just ahead of the eyes. */
function Veil() {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.visible = combat.veil;
    ref.current.children.forEach((c, i) => (c.rotation.z = clock.elapsedTime * (i ? -0.5 : 0.8)));
  });
  return (
    <group ref={ref} visible={false} position={[0, 0, -1.1]}>
      {[1, 0.93].map((r) => (
        <mesh key={r}>
          <ringGeometry args={[r - 0.012, r, 6]} />
          <meshBasicMaterial color="#bfefff" transparent opacity={0.3} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
