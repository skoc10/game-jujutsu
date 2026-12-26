import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { playSfx, unlockAudio } from '../../audio/sfx';
import { bosses } from '../../data/bosses';
import type { HeroId } from '../../data/heroes';
import { NPC_POOL, NPC_REACH, npcSpots, TEACHER } from '../../data/npcs';
import { quests } from '../../data/quests';
import { combat, fxQueue, memberName, pendingActions, player, useGameStore } from '../../store/gameStore';
import { actionFor, keyLabel, type BindAction } from '../../world/bindings';
import { MOVE_ORDER, MOVES, FOES, isBoss, isElite, mountInReach, openTrap, spawnBoss, stepCombat, toggleMount, trapInReach, type CombatAction } from '../../world/combat';
import {
  blockedBySurface,
  chestInReach,
  colliderBoxes,
  colliderCircles,
  distance,
  EYE_HEIGHT,
  floorHeight,
  PLAYER_RADIUS,
  villages,
  WORLD_HALF,
  SCHOOL_PEAK,
} from '../../world/layout';
import { bearingTo, stepPlayer } from '../../world/movement';
import { canEnterBattle, currentWaypoint, itemInReach } from '../../world/quest';

const MOUSE_SENSITIVITY = 0.0022;
const MAX_PITCH = 1.2;
const HUD_INTERVAL = 0.12;
const GRAVITY = 24;
const JUMP_SPEED = 7.2;
const MOUNT_HEIGHT = 7;
const CLIMB_SPEED = 9;
const STEP_LENGTH = 2.3;
const RANK_ORDER = ['4', '3', '2', '1', 'Özel'];

const SKILL_KEYS: Partial<Record<BindAction, CombatAction>> = {
  veil: 'veil',
  skill3: 'undertow',
  skill4: 'burst',
  skill5: 'collapse',
  flow: 'flow',
  domain: 'domain',
  signature: 'signature',
  command: 'command',
  nextMove: 'nextMove',
  form: 'form',
  tonic: 'tonic',
};

/** The hunters standing in the school yard: everyone with a body who is not the player. */
export function villageHunters(hero: HeroId): { id: HeroId; x: number; z: number; facing: number }[] {
  return NPC_POOL.filter((id) => id !== hero)
    .slice(0, npcSpots.length)
    .map((id, i) => ({ id, ...npcSpots[i]! }));
}

/**
 * First-person controller. The mouse looks and attacks (click once to capture it),
 * the keyboard moves and triggers skills, using the player's own key layout.
 * Also steps the open-world fight and checks quest triggers every frame.
 */
export function PlayerController() {
  const { camera, gl } = useThree();
  const held = useRef(new Set<BindAction>());
  const usePressed = useRef(false);
  const hudTimer = useRef(0);
  const walked = useRef(0);
  const stepped = useRef(0);
  const shake = useRef(0);
  const vy = useRef(0);
  const jumpPressed = useRef(false);
  const place = useRef<string | null>(null);

  useEffect(() => {
    const canvas = gl.domElement;
    const locked = () => document.pointerLockElement === canvas;
    const store = () => useGameStore.getState();

    const down = (e: KeyboardEvent) => {
      unlockAudio();
      const action = actionFor(store().bindings, e.code);
      if (!action) return;
      if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
      if (action === 'panel') {
        if (e.repeat) return;
        const open = !store().panelOpen;
        store().setPanel(open);
        if (open && locked()) document.exitPointerLock();
        return;
      }
      if (action === 'map') {
        if (e.repeat) return;
        const open = !store().mapOpen;
        store().setMap(open);
        if (open && locked()) document.exitPointerLock();
        return;
      }
      if (action === 'wheel') {
        if (e.repeat) return;
        const hero = store().progress.hero;
        if (hero !== 'iris' && hero !== 'ashe') return void store().announce('Çark yalnızca Çağırıcı ve Kör Usta içindir.');
        const open = !store().wheelOpen;
        store().setWheel(open);
        if (open && locked()) document.exitPointerLock();
        return;
      }
      if (store().panelOpen || store().wheelOpen || store().mapOpen || e.repeat) return;
      held.current.add(action);
      if (action === 'jump') jumpPressed.current = true;
      // the first two skill keys follow the weapon in hand
      const blade = store().stance === 'blade';
      if (action === 'skill1') pendingActions.push(blade ? 'lunge' : 'shock');
      if (action === 'skill2') pendingActions.push(blade ? 'storm' : 'barrage');
      if (action === 'interact') usePressed.current = true;
      else if (action === 'swap') store().swapStance();
      else if (action === 'mute') store().toggleMute();
      else if (action === 'pixel') store().togglePixel();
      const skill = SKILL_KEYS[action];
      if (skill) pendingActions.push(skill);
    };
    const up = (e: KeyboardEvent) => {
      const action = actionFor(store().bindings, e.code);
      if (action) held.current.delete(action);
    };
    const blur = () => held.current.clear();
    const mouseDown = (e: MouseEvent) => {
      unlockAudio();
      if (store().panelOpen || store().wheelOpen || store().mapOpen) return;
      // The first click captures the mouse; after that, clicks are attacks.
      if (!locked()) return void canvas.requestPointerLock?.();
      const blade = store().stance === 'blade';
      if (e.button === 0) pendingActions.push(blade ? 'slash' : 'punch');
      if (e.button === 2) pendingActions.push(blade ? 'bladeThrow' : 'kick');
    };
    const menu = (e: MouseEvent) => e.preventDefault();
    const look = (e: MouseEvent) => {
      if (!locked()) return;
      player.yaw -= e.movementX * MOUSE_SENSITIVITY;
      player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch - e.movementY * MOUSE_SENSITIVITY));
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    canvas.addEventListener('mousedown', mouseDown);
    canvas.addEventListener('contextmenu', menu);
    document.addEventListener('mousemove', look);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      canvas.removeEventListener('mousedown', mouseDown);
      canvas.removeEventListener('contextmenu', menu);
      document.removeEventListener('mousemove', look);
      if (locked()) document.exitPointerLock();
    };
  }, [gl]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const k = held.current;
    let game = useGameStore.getState();
    if (!quests[game.stage] || game.mode !== 'explore') return;
    if (game.panelOpen || game.wheelOpen || game.mapOpen) {
      k.clear();
      pendingActions.length = 0;
      return;
    }

    // Walk: walls and trees first, then anything too tall to step onto. Frost slows, the strongest form quickens.
    combat.guarding = k.has('guard');
    const pace = (combat.slow > 0 ? 0.5 : 1) * (combat.form > 0 ? 1.25 : 1) * (combat.guarding ? 0.45 : 1) * (combat.riding ? 2 : 1);
    const input = {
      forward: (k.has('forward') ? 1 : 0) - (k.has('back') ? 1 : 0),
      strafe: (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0),
      sprint: k.has('sprint'),
    };
    let next = stepPlayer(player, player.yaw, input, dt * pace, PLAYER_RADIUS, colliderBoxes, WORLD_HALF, colliderCircles);
    if (blockedBySurface(next, player.y)) {
      const alongX = { x: next.x, z: player.z };
      const alongZ = { x: player.x, z: next.z };
      next = !blockedBySurface(alongX, player.y) ? alongX : !blockedBySurface(alongZ, player.y) ? alongZ : { x: player.x, z: player.z };
    }
    // A guardian's arena holds the hunter in until the fight is over.
    if (combat.arena) {
      const gap = distance(next, combat.arena);
      const limit = combat.arena.r - PLAYER_RADIUS;
      if (gap > limit) next = { x: combat.arena.x + ((next.x - combat.arena.x) / gap) * limit, z: combat.arena.z + ((next.z - combat.arena.z) / gap) * limit };
    }
    const moved = distance(player, next);
    walked.current += moved;
    stepped.current += moved;
    if (stepped.current > STEP_LENGTH) {
      stepped.current = 0;
      playSfx('step');
    }
    player.x = next.x;
    player.z = next.z;

    // Climb ramps, fall off ledges.
    // Height: ride the mount, climb ramps, jump, fall.
    const floor = floorHeight(player, player.y);
    const grounded = player.y <= floor + 0.02 && vy.current <= 0;
    if (combat.riding) {
      vy.current = 0;
      const want = floor + MOUNT_HEIGHT;
      player.y += Math.max(-CLIMB_SPEED * dt, Math.min(CLIMB_SPEED * dt, want - player.y));
    } else if (grounded && jumpPressed.current) {
      // the İllüzyon Evreni is light underfoot
      vy.current = JUMP_SPEED * (quests[game.stage]?.realm === 'illusion' ? 1.7 : 1);
      player.y += vy.current * dt;
      playSfx('swing');
    } else if (floor > player.y) {
      vy.current = 0;
      player.y = Math.min(floor, player.y + CLIMB_SPEED * dt);
    } else if (player.y > floor || vy.current > 0) {
      vy.current -= GRAVITY * dt;
      player.y = Math.max(floor, player.y + vy.current * dt);
      if (player.y === floor) vy.current = 0;
    }
    jumpPressed.current = false;

    // Say where the hunter has just arrived.
    const here = villages.find((v) => distance(v, player) < v.r)?.name ?? null;
    if (here !== place.current) {
      place.current = here;
      if (here) game.announce(here);
    }

    // A companion who was asked along walks with the hunter, and returns after a fall.
    const walking = combat.allies.filter((a) => a.kind === 'hunter');
    if (walking.length !== game.team.length || walking.some((a) => !game.team.includes(a.who ?? ''))) {
      combat.allies = combat.allies.filter((a) => a.kind !== 'hunter');
      game.team.forEach((who, i) => combat.allies.push({ id: combat.nextId++, kind: 'hunter', who, x: player.x + 2 - i, z: player.z + 2, life: Infinity, cooldown: 1, strikes: 0 }));
      combat.rev += 1;
    }

    // The fight.
    const events = stepCombat(combat, game.progress, player, pendingActions, dt);
    pendingActions.length = 0;

    // What E would do here, in order: quest object, chest, a hunter to talk to, a sealed nest.
    const stage = quests[game.stage]!;
    const ground = player.y < 1;
    // an objective can stand on a peak: it is reached from its own height, not only from the ground
    const near = itemInReach(stage, game.done, player);
    const item = near && Math.abs(player.y - (near.y ?? 0)) < 1.5 ? near : undefined;
    combat.realm = stage.realm;
    const chest = chestInReach(player, player.y, game.opened);
    // the school's people stand up on the mountain; those already in the team are walking with you instead
    const atSchool = player.y > SCHOOL_PEAK.h - 1;
    const people = [TEACHER, ...villageHunters(game.progress.hero).filter((n) => !game.team.includes(n.id))];
    const hunter = atSchool ? people.find((n) => distance(n, player) <= NPC_REACH) : undefined;
    const trap = ground ? trapInReach(combat, player) : undefined;
    const key = keyLabel(game.bindings.interact);
    let prompt: string | null = null;
    const steed = !combat.riding && ground ? mountInReach(combat, player) : undefined;
    if (item && stage.objective.verb === 'collect') game.completeItem(item.id);
    if (combat.riding) {
      // in the air E only ever means: come down
      if (usePressed.current) events.push(...toggleMount(combat, player));
      else prompt = `${key}: Gök Kanadı'ndan in`;
    } else if (item && stage.objective.verb === 'collect') {
      // picked up above
    } else if (item) {
      if (usePressed.current) game.completeItem(item.id);
      else prompt = `${key}: ${stage.objective.noun} etkinleştir`;
    } else if (chest) {
      if (usePressed.current) game.openChest(chest.id);
      else prompt = `${key}: Sandığı aç`;
    } else if (hunter) {
      if (usePressed.current) game.talkTo(hunter.id);
      else prompt = `${key}: ${memberName(hunter.id)} ile konuş`;
    } else if (steed) {
      if (usePressed.current) events.push(...toggleMount(combat, player));
      else prompt = `${key}: Gök Kanadı'na bin`;
    } else if (trap) {
      if (usePressed.current) events.push(...openTrap(combat, trap, game.progress.level));
      else prompt = trap.guardian ? `${key}: Koruyucu yuvasını aç (zorlu dövüş, kaçış yok)` : trap.spirit ? `${key}: ${trap.name}: vahşi ruhu uyandır ve evcilleştir` : `${key}: Yuvanın kapaklarını aç`;
    }
    usePressed.current = false;

    // Standing on the revealed site calls the great blight up, right here in the open.
    // An open portal takes whoever walks into it to the next realm.
    if (game.portal && distance(game.portal, player) < 1.8 && player.y < 1) {
      game.enterPortal();
      game = useGameStore.getState();
    }
    // (not in the very frame it fell: the win is only recorded just below)
    const felled = events.some((e) => e.type === 'kill' && isBoss(e.kind));
    if (!felled && !game.portal && canEnterBattle(stage, game.done, player) && !combat.foes.some((f) => isBoss(f.kind))) {
      events.push(...spawnBoss(combat, stage.enemy, { x: stage.site.x, z: stage.site.z - 7 }, game.progress.level));
    }

    if (events.length > 0) {
      fxQueue.push(...events);
      if (events.some((e) => e.type === 'hurt')) shake.current = 0.25;
      if (events.some((e) => e.type === 'blast' || e.type === 'beam' || e.type === 'arena')) shake.current = Math.max(shake.current, 0.18);
      game.applyCombat(events);
      game = useGameStore.getState();
      if (game.mode !== 'explore') {
        if (document.pointerLockElement) document.exitPointerLock();
        held.current.clear();
        return;
      }
    }

    shake.current = Math.max(0, shake.current - dt);
    const jolt = shake.current * 0.5;
    camera.rotation.order = 'YXZ';
    camera.rotation.set(player.pitch + Math.sin(shake.current * 70) * jolt * 0.2, player.yaw, Math.sin(shake.current * 55) * jolt * 0.15);
    camera.position.set(player.x, player.y + EYE_HEIGHT + Math.sin(walked.current * 1.8) * 0.05, player.z);

    hudTimer.current -= dt;
    if (hudTimer.current <= 0) {
      hudTimer.current = HUD_INTERVAL;
      const now = quests[game.stage]!;
      const waypoint = game.portal ? { ...game.portal, label: 'Portal' } : currentWaypoint(now, game.done, player);
      const elite = combat.foes.find((f) => isBoss(f.kind)) ?? combat.foes.find((f) => isElite(f.kind));
      const ranks = combat.foes.map((f) => RANK_ORDER.indexOf(FOES[f.kind].rank));
      const cooldowns = Object.fromEntries(Object.entries(combat.cooldowns).filter(([, left]) => left > 0.4));
      game.setHud({
        distance: Math.round(distance(waypoint, player)),
        bearing: Math.round(bearingTo(player, player.yaw, waypoint) * 20) / 20,
        label: waypoint.label,
        prompt,
        hp: Math.ceil(combat.hp),
        essence: Math.floor(combat.essence),
        foes: combat.foes.length,
        combo: combat.combo,
        flow: Math.ceil(combat.flow),
        domain: Math.ceil(combat.domain),
        form: Math.ceil(combat.form),
        formIn: Math.ceil(combat.formIn),
        slowed: combat.slow > 0,
        veil: combat.veil,
        guarding: combat.guarding,
        orb: combat.orb,
        mount: Math.ceil(combat.mount),
        riding: combat.riding,
        move: combat.move,
        moves: MOVE_ORDER.map((id) => ({ id, wait: Math.ceil(combat.moveIn[id]), able: combat.allies.some((a) => a.kind !== 'hunter' && MOVES[id].who.includes(a.kind)) })),
        topRank: ranks.length > 0 ? RANK_ORDER[Math.max(...ranks)]! : null,
        boss: elite
          ? {
              name: isBoss(elite.kind) ? `${bosses[elite.kind].name} · ${bosses[elite.kind].title}` : 'Yadigâr Koruyucusu',
              rank: FOES[elite.kind].rank,
              hp: Math.max(0, Math.round(elite.hp)),
              maxHp: elite.maxHp,
            }
          : null,
        cooldowns,
      });
    }
  });

  return null;
}
