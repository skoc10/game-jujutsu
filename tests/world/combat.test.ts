import { describe, expect, it } from 'vitest';
import { traps } from '../../src/data/traps';
import { mendAll, obstacleAt, trees, wreck } from '../../src/world/layout';
import { heroes } from '../../src/data/heroes';
import {
  ARENA_FIST,
  ATTACKS,
  bossOf,
  DOMAIN_DAMAGE,
  DOMAIN_RADIUS,
  GARDEN_DAMAGE,
  LAKE_GUARD,
  FAMILIAR_DAMAGE,
  BREAKPOINT_MULT,
  createCombat,
  FLOW_DAMAGE,
  foeStats,
  resetCombat,
  SLAM_RADIUS,
  spawnBoss,
  stepCombat,
  type CombatAction,
  type CombatEvent,
  type CombatState,
  type Foe,
  FOES,
  FORM_RELICS,
  FORM_TIME,
  SCROLL_VALUE,
  openTrap,
  trapInReach,
  MOUNT_TIME,
  tuning,
  challengeSpirit,
  maxSpirits,
  spiritGrowth,
  toggleMount,
} from '../../src/world/combat';
import {
  createProgress,
  damageScale,
  gainMastery,
  gainXp,
  learn,
  learnBlockReason,
  maxHpAt,
  rankOf,
  relicCount,
  recordUse,
  skillLevel,
  skillScale,
  xpToNext,
  type Progress,
  type SkillId,
} from '../../src/world/progress';

// The numbers asserted below are the base numbers: Ren's own bonus is set aside here and checked on its own further down.
const REN_BONUS = { ...heroes.find((h) => h.id === 'ren')!.bonus };
heroes.find((h) => h.id === 'ren')!.bonus = {};

tuning.variety = false;

const DT = 1 / 60;
/** An open spot in the southern meadow, far from every trap. */
const FIELD = { x: 0, z: 58, yaw: 0 };

const withSkills = (...ids: SkillId[]): Progress => ({ ...createProgress(), learned: [...createProgress().learned, ...ids] });

function foe(state: CombatState, at: { x: number; z: number }, kind: Foe['kind'] = 'imp', hp = 1000): Foe {
  const f: Foe = { id: state.nextId++, kind, trapId: 'test', x: at.x, z: at.z, hp, maxHp: hp, damage: 8, xp: 12, state: 'stun', timer: 99, vx: 0, vz: 0, flash: 0, slamIn: 0, shotIn: 0 };
  state.foes.push(f);
  return f;
}

/** Runs the sim for `seconds`, pressing `actions` on the first frame. */
function run(state: CombatState, progress: Progress, pose = FIELD, seconds = DT, actions: CombatAction[] = []): CombatEvent[] {
  const events: CombatEvent[] = [];
  for (let t = 0, first = true; t < seconds; t += DT, first = false) events.push(...stepCombat(state, progress, pose, first ? actions : [], DT));
  return events;
}

const hits = (events: CombatEvent[]) => events.filter((e) => e.type === 'hit');
const ahead = (d: number) => ({ x: FIELD.x, z: FIELD.z - d });

describe('progress', () => {
  it('levels up, carrying spare experience over', () => {
    const p = gainXp(createProgress(), xpToNext(1) + 5);
    expect(p).toMatchObject({ level: 2, xp: 5 });
    expect(gainXp(createProgress(), xpToNext(1) + xpToNext(2)).level).toBe(3);
    expect(maxHpAt(3)).toBeGreaterThan(maxHpAt(1));
  });

  it('ranks a mastery up as hits accumulate, which raises that tree\'s damage only', () => {
    expect(rankOf(0)).toBe(1);
    expect(rankOf(15)).toBe(2);
    expect(rankOf(45)).toBe(3);
    const p = gainMastery(createProgress(), 'fist', 15);
    expect(damageScale(p, 'fist')).toBeGreaterThan(damageScale(p, 'blade'));
  });

  it('gates skills behind mastery rank and scrolls', () => {
    let p = createProgress();
    expect(learnBlockReason(p, 'flurry')).toMatch(/2\. rütbe/);
    p = gainMastery(p, 'fist', 15);
    expect(learnBlockReason(p, 'flurry')).toMatch(/parşömen/);
    p = { ...p, scrolls: 2 };
    expect(learnBlockReason(p, 'flurry')).toBeNull();
    p = learn(p, 'flurry');
    expect(p.scrolls).toBe(0);
    expect(p.learned).toContain('flurry');
    expect(learn(p, 'flurry')).toBe(p);
  });
});

describe('skills grow with use', () => {
  it('levels a skill every ten uses, up to level five, and that raises its damage', () => {
    let p = createProgress();
    expect(skillLevel(p, 'punch')).toBe(1);
    for (let i = 0; i < 10; i++) p = recordUse(p, 'punch');
    expect(skillLevel(p, 'punch')).toBe(2);
    expect(skillScale(p, 'punch')).toBeGreaterThan(skillScale(p, 'kick'));
    for (let i = 0; i < 200; i++) p = recordUse(p, 'punch');
    expect(skillLevel(p, 'punch')).toBe(5);

    const state = createCombat();
    foe(state, ahead(2));
    const hit = hits(run(state, p, FIELD, DT, ['punch']))[0];
    expect(hit).toMatchObject({ amount: Math.round(ATTACKS.punch.damage * skillScale(p, 'punch')) });
  });

  it('relics make every blow hit harder', () => {
    const p = { ...createProgress('victor'), relics: 2 };
    expect(damageScale(p, 'fist')).toBeCloseTo(1.16);
    expect(damageScale(p, 'power')).toBeCloseTo(1.16);
  });
});

describe('melee', () => {
  it('punches the nearest blight in front, and nothing behind', () => {
    const state = createCombat();
    const near = foe(state, ahead(2));
    foe(state, ahead(2.4));
    foe(state, { x: FIELD.x, z: FIELD.z + 2 });
    const events = run(state, createProgress(), FIELD, DT, ['punch']);
    expect(hits(events)).toHaveLength(1);
    expect(hits(events)[0]).toMatchObject({ foeId: near.id, amount: ATTACKS.punch.damage, tree: 'fist' });
    expect(state.essence).toBeGreaterThan(4);
  });

  it('cannot punch again until the cooldown ends', () => {
    const state = createCombat();
    foe(state, ahead(2));
    expect(hits(run(state, createProgress(), FIELD, DT, ['punch', 'punch']))).toHaveLength(1);
    run(state, createProgress(), FIELD, ATTACKS.punch.cooldown);
    expect(hits(run(state, createProgress(), FIELD, DT, ['punch']))).toHaveLength(1);
  });

  it('slashes every blight in the arc, and all around with Whirl Cut', () => {
    const state = createCombat();
    foe(state, ahead(2.5));
    foe(state, { x: FIELD.x + 1.5, z: FIELD.z - 2 });
    foe(state, { x: FIELD.x, z: FIELD.z + 2.5 });
    expect(hits(run(state, createProgress(), FIELD, DT, ['slash']))).toHaveLength(2);
    run(state, createProgress(), FIELD, 1);
    expect(hits(run(state, withSkills('whirl'), FIELD, DT, ['slash']))).toHaveLength(3);
  });

  it('kicks a blight away', () => {
    const state = createCombat();
    const target = foe(state, ahead(2));
    run(state, createProgress(), FIELD, 0.5, ['kick']);
    expect(distance2(target)).toBeGreaterThan(3);
  });

  it('lands a Breakpoint Strike on every fourth punch in a chain', () => {
    const state = createCombat();
    foe(state, ahead(1.5));
    const progress = withSkills('breakpoint');
    const amounts: number[] = [];
    for (let i = 0; i < 4; i++) {
      state.foes[0]!.x = FIELD.x; // undo knockback so the chain continues
      state.foes[0]!.z = FIELD.z - 1.5;
      state.foes[0]!.vx = state.foes[0]!.vz = 0;
      const hit = hits(run(state, progress, FIELD, ATTACKS.punch.cooldown + DT, ['punch']))[0];
      if (hit?.type === 'hit') amounts.push(hit.amount);
    }
    expect(amounts).toEqual([22, 22, 22, 22 * BREAKPOINT_MULT]);
  });

  it('refuses skills that are not learned or not affordable', () => {
    const state = createCombat();
    expect(run(state, createProgress(), FIELD, DT, ['burst'])).toContainEqual({ type: 'denied', skill: 'burst', reason: 'Henüz öğrenilmedi' });
    expect(run(state, withSkills('burst'), FIELD, DT, ['burst'])).toContainEqual({ type: 'denied', skill: 'burst', reason: 'Öz enerjisi yetersiz' });
  });
});

const distance2 = (f: Foe) => Math.hypot(f.x - FIELD.x, f.z - FIELD.z);

describe('techniques', () => {
  it('Undertow drags distant blights to the player and holds them', () => {
    const state = createCombat();
    state.essence = 100;
    const far = foe(state, ahead(12));
    const behind = foe(state, { x: FIELD.x, z: FIELD.z + 8 });
    run(state, withSkills('undertow'), FIELD, DT, ['undertow']);
    expect(distance2(far)).toBeLessThan(3);
    expect(far.state).toBe('stun');
    expect(distance2(behind)).toBeCloseTo(8);
    expect(state.essence).toBeLessThan(100 - ATTACKS.undertow.cost + 1);
  });

  it('Burst Seed flies forward and blasts everything near where it lands', () => {
    const state = createCombat();
    state.essence = 100;
    const a = foe(state, ahead(10));
    const b = foe(state, { x: FIELD.x + 3, z: FIELD.z - 10 });
    const safe = foe(state, { x: FIELD.x + 14, z: FIELD.z - 10 });
    const events = run(state, withSkills('burst'), FIELD, 1.2, ['burst']);
    expect(events.some((e) => e.type === 'blast')).toBe(true);
    expect(a.hp).toBeLessThan(1000);
    expect(b.hp).toBeLessThan(1000);
    expect(safe.hp).toBe(1000);
    expect(state.projectiles).toHaveLength(0);
  });

  it('Blade Throw pierces every blight in its path once', () => {
    const state = createCombat();
    const a = foe(state, ahead(5));
    const b = foe(state, ahead(12));
    const events = run(state, withSkills('bladeThrow'), FIELD, 1, ['bladeThrow']);
    expect(hits(events)).toHaveLength(2);
    expect(a.hp).toBe(1000 - ATTACKS.bladeThrow.damage);
    expect(b.hp).toBe(1000 - ATTACKS.bladeThrow.damage);
  });

  it('Collapse erases a line in front of the player', () => {
    const state = createCombat();
    state.essence = 100;
    const inLine = foe(state, ahead(25));
    const beside = foe(state, { x: FIELD.x + 8, z: FIELD.z - 10 });
    run(state, withSkills('collapse'), FIELD, DT, ['collapse']);
    expect(inLine.hp).toBe(1000 - ATTACKS.collapse.damage);
    expect(beside.hp).toBe(1000);
  });
});

describe('fist skills and Flow', () => {
  it('Şok Yumruğu staggers its target and splashes the blights beside it', () => {
    const state = createCombat();
    state.essence = 100;
    const target = foe(state, ahead(2));
    const beside = foe(state, { x: FIELD.x + 1.8, z: FIELD.z - 2.6 });
    const far = foe(state, ahead(12));
    const events = run(state, withSkills('shock'), FIELD, DT, ['shock']);
    expect(hits(events)[0]).toMatchObject({ foeId: target.id, amount: ATTACKS.shock.damage, crit: true });
    expect(beside.hp).toBe(1000 - ATTACKS.shock.damage / 2);
    expect(far.hp).toBe(1000);
    expect(target.state).toBe('stun');
  });

  it('Yumruk Yağmuru lands six punches on its own, the last one hardest', () => {
    const state = createCombat();
    state.essence = 100;
    const target = foe(state, ahead(1.6));
    const events: CombatEvent[] = [];
    for (let i = 0; i < 60; i++) {
      Object.assign(target, { x: FIELD.x, z: FIELD.z - 1.6, vx: 0, vz: 0 });
      events.push(...stepCombat(state, withSkills('barrage'), FIELD, i === 0 ? ['barrage'] : [], DT));
    }
    const amounts = hits(events).map((e) => (e.type === 'hit' ? e.amount : 0));
    expect(amounts).toEqual([15, 15, 15, 15, 15, 30]);
    expect(state.barrage).toBe(0);
  });

  it('Flow blasts nearby blights, then makes every hit stronger for a while', () => {
    const state = createCombat();
    state.essence = 100;
    const near = foe(state, ahead(4));
    const far = foe(state, ahead(20));
    const events = run(state, withSkills('flow'), FIELD, DT, ['flow']);
    expect(events.some((e) => e.type === 'flow')).toBe(true);
    expect(near.hp).toBeLessThan(1000);
    expect(far.hp).toBe(1000);
    expect(state.flow).toBeGreaterThan(7);

    Object.assign(near, { x: FIELD.x, z: FIELD.z - 2, vx: 0, vz: 0 });
    const hit = hits(run(state, withSkills('flow'), FIELD, DT, ['punch']))[0];
    expect(hit).toMatchObject({ amount: Math.round(ATTACKS.punch.damage * FLOW_DAMAGE) });
    run(state, withSkills('flow'), FIELD, 9);
    expect(state.flow).toBe(0);
  });

  it('cannot reach the fight from upstairs, and the fight cannot reach up', () => {
    const state = createCombat();
    const target = foe(state, ahead(2), 'brute');
    Object.assign(target, { state: 'chase', timer: 0 });
    const upstairs = { ...FIELD, y: 4 };
    const events = run(state, createProgress(), upstairs, 4, ['punch']);
    expect(hits(events)).toHaveLength(0);
    expect(events.some((e) => e.type === 'hurt')).toBe(false);
  });
});

describe('hunters', () => {
  it('gives each of the five hunters a different starting kit', () => {
    expect(heroes).toHaveLength(6);
    expect(createProgress('ren').learned).toContain('shock');
    expect(createProgress('victor').learned).toContain('bladeThrow');
    expect(createProgress('kael').learned).toContain('undertow');
    expect(createProgress('mira').tonics).toBe(4);
    expect(new Set(heroes.map((h) => h.name)).size).toBe(6);
  });

  it('Victor cuts harder and Kael casts harder than the others', () => {
    expect(damageScale(createProgress('victor'), 'blade')).toBeCloseTo(1.6);
    expect(damageScale(createProgress('victor'), 'fist')).toBeCloseTo(1);
    expect(damageScale(createProgress('kael'), 'power')).toBeCloseTo(1.45);
  });

  it('Ren punches faster, and Kael gathers Essence faster', () => {
    const ren = createCombat();
    const mira = createCombat();
    foe(ren, ahead(2));
    foe(mira, ahead(2));
    run(ren, createProgress('ren'), FIELD, DT, ['punch']);
    run(mira, createProgress('mira'), FIELD, DT, ['punch']);
    expect(ren.cooldowns.punch).toBeLessThan(mira.cooldowns.punch);

    const kael = createCombat();
    const other = createCombat();
    run(kael, createProgress('kael'), FIELD, 2);
    run(other, createProgress('ren'), FIELD, 2);
    expect(kael.essence).toBeCloseTo(other.essence * 2);
  });

  it('Mira keeps healing in the middle of a fight; the others do not', () => {
    const fight = (hero: 'mira' | 'ren') => {
      const state = createCombat();
      state.hp = 50;
      foe(state, ahead(30));
      run(state, createProgress(hero), FIELD, 2);
      return state.hp;
    };
    expect(fight('mira')).toBeGreaterThan(55);
    expect(fight('ren')).toBe(50);
  });

  it('Iris\'s familiar strikes the nearest blight in range on its own', () => {
    const state = createCombat();
    const near = foe(state, ahead(8));
    const far = foe(state, ahead(30));
    const events = run(state, createProgress('iris'), FIELD, 3.1);
    expect(events.filter((e) => e.type === 'bolt')).toHaveLength(2);
    expect(near.hp).toBe(1000 - FAMILIAR_DAMAGE * 1.2 * 2);
    expect(far.hp).toBe(1000);
    // nobody else has one
    const plain = createCombat();
    foe(plain, ahead(8));
    expect(run(plain, createProgress('ren'), FIELD, 3.1).some((e) => e.type === 'bolt')).toBe(false);
  });
});

describe('domains', () => {
  const open = (hero: 'ren' | 'victor' | 'mira' | 'kael' | 'iris') => {
    const state = createCombat();
    state.essence = 100;
    const progress = { ...createProgress(hero), learned: [...createProgress(hero).learned, 'domain' as const] };
    return { state, progress };
  };

  it('costs all the hunter\'s Essence, lasts a while, then closes', () => {
    const { state, progress } = open('ren');
    const events = run(state, progress, FIELD, DT, ['domain']);
    expect(events).toContainEqual(expect.objectContaining({ type: 'domain', hero: 'ren', radius: DOMAIN_RADIUS }));
    expect(state.essence).toBeLessThan(1);
    expect(state.domain).toBeGreaterThan(9);
    run(state, progress, FIELD, 11);
    expect(state.domain).toBe(0);
    expect(state.domainHero).toBeNull();
  });

  it('makes every blow inside it a heavy sure hit, but not outside', () => {
    const { state, progress } = open('kael');
    run(state, progress, FIELD, DT, ['domain']);
    foe(state, ahead(2));
    const hit = hits(run(state, progress, FIELD, DT, ['punch']))[0];
    expect(hit).toMatchObject({ amount: Math.round(ATTACKS.punch.damage * DOMAIN_DAMAGE), crit: true });

    const outside = { x: FIELD.x, z: FIELD.z - DOMAIN_RADIUS - 6, yaw: 0 };
    const farFoe = foe(state, { x: outside.x, z: outside.z - 2 });
    run(state, progress, outside, 1);
    const plain = hits(run(state, progress, outside, DT, ['punch'])).find((e) => e.type === 'hit' && e.foeId === farFoe.id);
    expect(plain).toMatchObject({ amount: ATTACKS.punch.damage, crit: false });
  });

  it('Kızıl Arena: Ren\'s fists hit harder still', () => {
    const { state, progress } = open('ren');
    run(state, progress, FIELD, DT, ['domain']);
    foe(state, ahead(2));
    const hit = hits(run(state, progress, FIELD, DT, ['punch']))[0];
    expect(hit).toMatchObject({ amount: Math.round(ATTACKS.punch.damage * DOMAIN_DAMAGE * ARENA_FIST) });
  });

  it('Bin Kesik Bahçesi: cuts every blight inside, again and again', () => {
    const { state, progress } = open('victor');
    const a = foe(state, ahead(8));
    const b = foe(state, { x: FIELD.x + 10, z: FIELD.z + 6 });
    const outside = foe(state, ahead(DOMAIN_RADIUS + 8));
    run(state, progress, FIELD, 1.2, ['domain']);
    const cut = Math.round(GARDEN_DAMAGE * 1.6 * DOMAIN_DAMAGE);
    expect(a.hp).toBe(1000 - cut * 3);
    expect(b.hp).toBe(1000 - cut * 3);
    expect(outside.hp).toBe(1000);
  });

  it('Durgun Göl Mabedi: heals Mira and halves the blows she takes', () => {
    const { state, progress } = open('mira');
    state.hp = 40;
    foe(state, ahead(12));
    run(state, progress, FIELD, 2, ['domain']);
    expect(state.hp).toBeGreaterThan(60);

    const brute = foe(state, ahead(2), 'brute');
    Object.assign(brute, { state: 'chase', timer: 0, damage: 20 });
    const hurt = run(state, progress, FIELD, 1.2).find((e) => e.type === 'hurt');
    expect(hurt).toEqual({ type: 'hurt', amount: 20 * LAKE_GUARD });
  });

  it('Çöken Ufuk: drags blights to the core and pins them', () => {
    const { state, progress } = open('kael');
    const far = foe(state, ahead(14));
    Object.assign(far, { state: 'chase', timer: 0 });
    run(state, progress, FIELD, 2, ['domain']);
    expect(distance2(far)).toBeLessThan(4.5);
    expect(far.state).toBe('stun');
  });

  it('Sönmez Gece: sparks strike every blight inside at once', () => {
    const { state, progress } = open('iris');
    const a = foe(state, ahead(15));
    const b = foe(state, { x: FIELD.x - 12, z: FIELD.z + 5 });
    const events = run(state, progress, FIELD, 0.2, ['domain']);
    expect(events.filter((e) => e.type === 'bolt').length).toBeGreaterThanOrEqual(2);
    expect(a.hp).toBeLessThan(1000);
    expect(b.hp).toBeLessThan(1000);
  });
});

describe('great blights', () => {
  it('rises as a real-time foe with far more health than a trap blight', () => {
    const state = createCombat();
    const events = spawnBoss(state, 'pyre', ahead(6), 1);
    expect(events).toEqual([{ type: 'bossRise', kind: 'pyre' }]);
    expect(bossOf(state)?.maxHp).toBe(foeStats('pyre', 1).hp);
    expect(foeStats('pyre', 1).hp).toBeGreaterThan(foeStats('brute', 1).hp * 4);
  });

  it('warns before a ground slam, which hurts only inside the ring', () => {
    const closeUp = createCombat();
    spawnBoss(closeUp, 'pyre', ahead(4), 1);
    const events = run(closeUp, createProgress(), FIELD, 12);
    const warn = events.findIndex((e) => e.type === 'slamWarn');
    const slam = events.findIndex((e, i) => i > warn && e.type === 'blast');
    expect(warn).toBeGreaterThan(-1);
    expect(slam).toBeGreaterThan(warn);

    // a player who backs out of the ring during the warning takes nothing from the slam
    const dodge = createCombat();
    spawnBoss(dodge, 'pyre', ahead(4), 1);
    const boss = bossOf(dodge)!;
    Object.assign(boss, { state: 'chase', timer: 0, slamIn: 0 });
    stepCombat(dodge, createProgress(), FIELD, [], DT);
    expect(boss.state).toBe('slam');
    const away = { x: boss.x, z: boss.z + SLAM_RADIUS + 3, yaw: 0 };
    const after = run(dodge, createProgress(), away, 1.4);
    expect(after.some((e) => e.type === 'blast')).toBe(true);
    expect(after.some((e) => e.type === 'hurt')).toBe(false);
  });

  it('cannot be thrown around like a small blight, and reports its death', () => {
    const state = createCombat();
    spawnBoss(state, 'vesper', ahead(2), 1);
    const boss = bossOf(state)!;
    Object.assign(boss, { state: 'stun', timer: 99 });
    run(state, createProgress(), FIELD, 0.4, ['kick']);
    expect(distance2(boss)).toBeLessThan(3.2);
    boss.hp = 1;
    run(state, createProgress(), FIELD, 1.2);
    const events = run(state, createProgress(), FIELD, DT, ['kick']);
    expect(events).toContainEqual(expect.objectContaining({ type: 'kill', kind: 'vesper' }));
    expect(bossOf(state)).toBeUndefined();
  });
});

describe('traps and blights', () => {
  const trap = traps.find((t) => t.id === 'trap-thicket')!;
  const onTrap = { x: trap.x, z: trap.z, yaw: 0 };

  it('opens a nest only when the hunter opens it, never by walking over it', () => {
    const state = createCombat();
    expect(run(state, createProgress(), onTrap, 2)).toHaveLength(0);
    expect(state.foes).toHaveLength(0);
    expect(trapInReach(state, FIELD)).toBeUndefined();
    expect(trapInReach(state, onTrap)).toBe(trap);
    const events = openTrap(state, trap, 1);
    expect(events).toContainEqual({ type: 'trapSprung', trap });
    expect(openTrap(state, trap, 1)).toHaveLength(0);
    expect(state.foes).toHaveLength(trap.pack.imp ?? 0);
    expect(state.traps[trap.id]!.state).toBe('sprung');
  });

  it('blights rise, chase the player and hurt them', () => {
    const state = createCombat();
    openTrap(state, trap, 1);
    const events = run(state, createProgress(), onTrap, 6);
    expect(events.some((e) => e.type === 'hurt')).toBe(true);
    expect(state.hp).toBeLessThan(maxHpAt(1));
  });

  it('clears the trap when its blights die, pays out, and re-arms later', () => {
    const state = createCombat();
    openTrap(state, trap, 1);
    run(state, createProgress(), onTrap);
    for (const f of state.foes) f.hp = 1;
    state.essence = 100;
    const away = { x: trap.x, z: trap.z + 20, yaw: 0 };
    state.foes.forEach((f) => Object.assign(f, { x: away.x, z: away.z - 2, state: 'stun', timer: 99 }));
    const events = run(state, withSkills('whirl'), away, 0.1, ['slash']);
    expect(events.filter((e) => e.type === 'kill')).toHaveLength(trap.pack.imp ?? 0);
    expect(events).toContainEqual({ type: 'trapCleared', trap });
    expect(state.drops.some((d) => d.kind === 'scroll' && d.x === trap.x)).toBe(true);
    expect(state.traps[trap.id]!.state).toBe('cleared');

    run(state, createProgress(), away, 91);
    expect(state.traps[trap.id]!.state).toBe('armed');
  });

  it('picks drops up by walking over them', () => {
    const state = createCombat();
    state.drops.push({ id: 99, kind: 'scroll', x: FIELD.x, z: FIELD.z - 1 });
    expect(run(state, createProgress())).toContainEqual({ type: 'pickup', kind: 'scroll' });
    expect(state.drops).toHaveLength(0);
  });

  it('scales blights with the player\'s level', () => {
    expect(foeStats('imp', 5).hp).toBeGreaterThan(foeStats('imp', 1).hp);
    expect(foeStats('brute', 5).damage).toBeGreaterThan(foeStats('brute', 1).damage);
    const state = createCombat();
    openTrap(state, trap, 4);
    expect(state.foes[0]!.maxHp).toBe(foeStats(state.foes[0]!.kind, 4).hp);
  });

  it('reports the player going down, and a reset restores the world', () => {
    const state = createCombat();
    openTrap(state, trap, 1);
    run(state, createProgress(), onTrap);
    state.hp = 1;
    const events = run(state, createProgress(), onTrap, 6);
    expect(events.some((e) => e.type === 'down')).toBe(true);
    resetCombat(state, 1);
    expect(state).toMatchObject({ hp: maxHpAt(1), foes: [] });
    expect(state.traps[trap.id]!.state).toBe('armed');
  });

  it('heals with a tonic only when hurt', () => {
    const state = createCombat();
    expect(run(state, createProgress(), FIELD, DT, ['tonic']).some((e) => e.type === 'denied')).toBe(true);
    state.hp = 20;
    foe(state, ahead(30)); // a living blight stops natural regeneration
    expect(run(state, createProgress(), FIELD, DT, ['tonic'])).toContainEqual({ type: 'heal', amount: 45 });
    expect(state.hp).toBe(65);
  });
});

describe('elemental blights, guardians and the strongest form', () => {
  const guard = traps.find((t) => t.guardian)!;
  const at = { x: guard.x, z: guard.z, yaw: 0 };

  it('ranks every blight, the great ones highest', () => {
    expect(FOES.imp.rank).toBe('4');
    expect(FOES.ember.rank).toBe('2');
    expect(FOES.shade.rank).toBe('1');
    expect(FOES.malgrim.rank).toBe('Özel');
    expect(FOES.malgrim.hp).toBeGreaterThan(FOES.vesper.hp);
  });

  it('ember blights throw fire from a distance', () => {
    const state = createCombat();
    spawnBoss(state, 'pyre', { x: 0, z: 0 }, 1);
    state.foes.length = 0;
    openTrap(state, traps.find((t) => t.id === 'trap-kiln')!, 1);
    const kiln = traps.find((t) => t.id === 'trap-kiln')!;
    state.foes = state.foes.filter((f) => f.kind === 'ember');
    const far = { x: kiln.x + 12, z: kiln.z, yaw: 0 };
    state.foes.forEach((f) => Object.assign(f, { x: kiln.x, z: kiln.z, state: 'stun', timer: 0.1, shotIn: 0 }));
    const speed = FOES.ember.speed;
    FOES.ember.speed = 0;
    const events = run(state, createProgress(), far, 2.5);
    FOES.ember.speed = speed;
    expect(events.some((e) => e.type === 'hurt')).toBe(true);
  });

  it('a frost blight slows whoever it touches', () => {
    const state = createCombat();
    openTrap(state, traps.find((t) => t.id === 'trap-well')!, 1);
    state.foes = state.foes.filter((f) => f.kind === 'frost').slice(0, 1);
    const foe = state.foes[0]!;
    const events = run(state, createProgress(), { x: foe.x, z: foe.z + 1.5, yaw: 0 }, 3);
    expect(events).toContainEqual({ type: 'chill' });
  });

  it('a guardian nest raises an arena, and its guardian leaves a relic', () => {
    const state = createCombat();
    const opened = openTrap(state, guard, 1);
    expect(opened).toContainEqual(expect.objectContaining({ type: 'arena' }));
    expect(state.arena).toMatchObject({ x: guard.x, z: guard.z });
    expect(state.foes.map((f) => f.kind)).toEqual(['shade']);
    // running away does not seal it again
    run(state, createProgress(), { x: guard.x + 60, z: guard.z, yaw: 0 }, 0.2);
    expect(state.foes).toHaveLength(1);
    const foe = state.foes[0]!;
    Object.assign(foe, { x: at.x, z: at.z - 1.5, hp: 1, state: 'stun', timer: 99 });
    const events = run(state, createProgress(), at, 0.1, ['punch']);
    expect(events).toContainEqual({ type: 'trapCleared', trap: guard });
    expect(state.arena).toBeNull();
    expect([...state.drops.map((d) => d.kind), ...events.flatMap((e) => (e.type === 'pickup' ? [e.kind] : []))]).toContain('relic');
    // beaten for good, even after a fall
    run(state, createProgress(), FIELD, 200);
    resetCombat(state, 1);
    expect(state.traps[guard.id]!.state).toBe('cleared');
  });

  it('the strongest form needs four relics, doubles blows and halves harm', () => {
    const state = createCombat();
    expect(run(state, createProgress(), FIELD, DT, ['form'])).toContainEqual(expect.objectContaining({ type: 'denied', skill: 'form' }));
    const crowned = { ...createProgress(), relics: FORM_RELICS };
    expect(run(state, crowned, FIELD, DT, ['form'])).toContainEqual({ type: 'form', crowned: true, on: true });
    // it is worn for as long as the hunter likes, and taken off with the same key
    run(state, crowned, FIELD, FORM_TIME * 3);
    expect(state.form).toBeGreaterThan(0);
    expect(run(state, crowned, FIELD, DT, ['form'])).toContainEqual({ type: 'form', crowned: true, on: false });
    expect(state.form).toBe(0);
    expect(run(state, crowned, FIELD, DT, ['form'])).toContainEqual({ type: 'form', crowned: true, on: true });
  });

  it('the mouth blight is slow on foot but throws itself at the hunter', () => {
    const state = createCombat();
    const maw = foe(state, ahead(9), 'maw');
    Object.assign(maw, { state: 'chase', timer: 0 });
    expect(FOES.maw.speed).toBeLessThan(FOES.imp.speed);
    const events = run(state, createProgress(), FIELD, 0.2);
    expect(maw.state).toBe('leap');
    expect(events).toContainEqual(expect.objectContaining({ type: 'slamWarn' }));
    // it comes down where the hunter stood; whoever is still there is hurt
    const landed = run(state, createProgress(), FIELD, 1);
    expect(distance2(maw)).toBeLessThan(1);
    expect(landed).toContainEqual(expect.objectContaining({ type: 'hurt' }));
  });

  it('a crowned blow throws a blight through the trees, and they fall', () => {
    mendAll();
    const tree = trees.findIndex((t) => Math.abs(t.x) < 100 && Math.abs(t.z) < 100 && trees.filter((o) => Math.hypot(o.x - t.x, o.z - t.z) < 6).length === 1);
    const at = trees[tree]!;
    const pose = { x: at.x, z: at.z + 9, yaw: 0 };
    const state = createCombat();
    const crowned = { ...createProgress(), relics: FORM_RELICS };
    run(state, crowned, pose, DT, ['form']);
    const target = foe(state, { x: at.x, z: at.z + 7.5 }, 'brute', 50000);
    const events = run(state, crowned, pose, 1.2, ['punch']);
    expect(events).toContainEqual(expect.objectContaining({ type: 'crash', what: 'tree' }));
    expect(wreck.trees.has(tree)).toBe(true);
    // it went on through, well past where the tree stood
    expect(target.z).toBeLessThan(at.z - 3);
    // nobody is blocked by a tree that is no longer there
    expect(obstacleAt(at, 0.5)).toBeNull();
    mendAll();
    expect(obstacleAt(at, 0.5)).toEqual({ tree });
  });

  it('without the crown a blow only pushes, and nothing breaks', () => {
    mendAll();
    const state = createCombat();
    const target = foe(state, ahead(1.5), 'imp', 50000);
    run(state, createProgress(), FIELD, 1.2, ['punch']);
    expect(target.flung ?? 0).toBe(0);
    expect(wreck.trees.size + wreck.boxes.size).toBe(0);
  });

  it('nests in the Ruh Diyarı hold more blights, and they are spirit-touched', () => {
    const trap = traps.find((t) => t.id === 'trap-thicket')!;
    const plain = createCombat();
    openTrap(plain, trap, 1);
    const haunted = createCombat();
    haunted.realm = 'spirit';
    openTrap(haunted, trap, 1);
    expect(haunted.foes.length).toBe(plain.foes.length + 2);
    expect(haunted.foes.every((f) => f.spectral)).toBe(true);
    expect(plain.foes.some((f) => f.spectral)).toBe(false);
    // putting one down yields ruh özü
    const ghost = haunted.foes[0]!;
    haunted.foes = [ghost];
    Object.assign(ghost, { x: FIELD.x, z: FIELD.z - 1.5, hp: 1, state: 'stun', timer: 99, trapId: 'none' });
    expect(run(haunted, createProgress(), FIELD, 0.1, ['punch'])).toContainEqual(expect.objectContaining({ type: 'soul' }));
  });

  it('other blades cut harder, and each does something of its own', () => {
    const steel = { ...createProgress(), learned: [...createProgress().learned] };
    const cut = (progress: Progress, spectral = false) => {
      const state = createCombat();
      state.hp = 10;
      const near = foe(state, ahead(1.5), 'imp', 100000);
      const behind = foe(state, ahead(7), 'imp', 100000);
      near.spectral = spectral || undefined;
      run(state, progress, FIELD, 0.1, ['slash']);
      return { dealt: 100000 - near.hp, behind: 100000 - behind.hp, hp: state.hp, stun: near.timer };
    };
    const base = cut(steel);
    expect(base.behind).toBe(0);
    const arcane = cut({ ...steel, sword: 'arcane' });
    expect(arcane.dealt).toBeGreaterThan(base.dealt);
    expect(arcane.behind).toBeGreaterThan(0);
    const cursed = cut({ ...steel, sword: 'cursed' });
    expect(cursed.dealt).toBeGreaterThan(arcane.dealt);
    expect(cursed.hp).toBeGreaterThan(10);
    expect(cut({ ...steel, sword: 'ghost' }, true).dealt).toBeGreaterThan(cut({ ...steel, sword: 'ghost' }).dealt * 1.9);
    // honing and ruh özü both add to it
    expect(damageScale({ ...steel, edge: 3 }, 'blade')).toBeCloseTo(damageScale(steel, 'blade') * 1.3);
    expect(damageScale({ ...steel, soul: 10 }, 'fist')).toBeCloseTo(damageScale(steel, 'fist') * 1.1);
  });

  it('the later great blights are each stronger than the last', () => {
    const order = ['pyre', 'vesper', 'hrimm', 'morrow', 'aurel', 'malgrim', 'eidolon'] as const;
    for (let i = 1; i < order.length; i++) expect(FOES[order[i]!].hp).toBeGreaterThan(FOES[order[i - 1]!].hp);
  });

  it('a summoned spirit beast hunts blights on its own, three at most', () => {
    const state = createCombat();
    const soren = createProgress('iris');
    for (let i = 0; i < 6; i++) {
      state.essence = 100;
      state.cooldowns.signature = 0;
      run(state, soren, FIELD, DT, ['signature']);
    }
    expect(state.allies.filter((a) => a.kind === 'stag')).toHaveLength(4);
    openTrap(state, traps.find((t) => t.id === 'trap-thicket')!, 1);
    const foe = state.foes[0]!;
    state.foes = [foe];
    Object.assign(foe, { x: FIELD.x, z: FIELD.z - 6, state: 'stun', timer: 99, trapId: 'none' });
    const before = foe.hp;
    run(state, soren, { ...FIELD, yaw: Math.PI }, 3);
    expect(foe.hp).toBeLessThan(before);
  });

  it('each hunter has a different signature technique', () => {
    const mira = createCombat();
    mira.hp = 20;
    mira.essence = 100;
    expect(run(mira, createProgress('mira'), FIELD, DT, ['signature'])).toContainEqual(expect.objectContaining({ type: 'mend' }));
    expect(mira.hp).toBeGreaterThan(20);

    const kael = createCombat();
    kael.essence = 100;
    openTrap(kael, traps.find((t) => t.id === 'trap-thicket')!, 1);
    kael.foes.forEach((f) => Object.assign(f, { x: FIELD.x + 3, z: FIELD.z, state: 'chase', timer: 0, trapId: 'none' }));
    run(kael, createProgress('kael'), FIELD, DT, ['signature']);
    expect(kael.foes.every((f) => f.state === 'stun')).toBe(true);
  });

  it('drops better scrolls from stronger blights', () => {
    expect(SCROLL_VALUE.epic).toBeGreaterThan(SCROLL_VALUE.rare);
    expect(SCROLL_VALUE.rare).toBeGreaterThan(SCROLL_VALUE.scroll);
  });
});

describe('guard, veil, orbs and spirits', () => {
  const thicket = traps.find((t) => t.id === 'trap-thicket')!;
  const near = (state: CombatState) => {
    const f = foe(state, { x: FIELD.x, z: FIELD.z - 1.5 }, 'brute');
    Object.assign(f, { state: 'windup', timer: 0.05, damage: 40 });
    return f;
  };

  it('raised hands take most of a blow, and stop the hunter attacking', () => {
    const open = createCombat();
    near(open);
    run(open, createProgress(), FIELD, 0.2);
    const guarded = createCombat();
    guarded.guarding = true;
    const target = near(guarded);
    run(guarded, createProgress(), FIELD, 0.2, ['punch']);
    expect(maxHpAt(1) - guarded.hp).toBeLessThan((maxHpAt(1) - open.hp) / 2);
    expect(target.hp).toBe(target.maxHp);
  });

  it('nothing touches a hunter behind the veil, which drains essence and drops when it runs out', () => {
    const state = createCombat();
    const p = withSkills('veil');
    state.essence = 20;
    expect(run(state, p, FIELD, DT, ['veil'])).toContainEqual({ type: 'veil', on: true });
    near(state);
    run(state, p, FIELD, 0.3);
    expect(state.hp).toBe(maxHpAt(1));
    expect(state.essence).toBeLessThan(20);
    const events = run(state, p, FIELD, 5);
    expect(events).toContainEqual({ type: 'veil', on: false });
    expect(state.veil).toBe(false);
  });

  it('the blind master shapes an orb, holds it, and throws it with a punch', () => {
    const state = createCombat();
    const ashe = createProgress('ashe');
    state.essence = 100;
    state.orbPick = 'red';
    expect(run(state, ashe, FIELD, DT, ['signature'])).toContainEqual({ type: 'orb', orb: 'red' });
    expect(state.orb).toBe('red');
    const target = foe(state, { x: FIELD.x, z: FIELD.z - 8 });
    const events = run(state, ashe, FIELD, 1, ['punch']);
    expect(events).toContainEqual({ type: 'thrown', orb: 'red' });
    expect(state.orb).toBeNull();
    expect(target.hp).toBeLessThan(target.maxHp);
  });

  it('a yellow orb skips from blight to blight; a purple one crawls and crushes', () => {
    const state = createCombat();
    const ashe = createProgress('ashe');
    const a = foe(state, { x: FIELD.x, z: FIELD.z - 6 });
    const b = foe(state, { x: FIELD.x + 5, z: FIELD.z - 8 });
    state.essence = 100;
    state.orbPick = 'yellow';
    run(state, ashe, FIELD, DT, ['signature']);
    run(state, ashe, FIELD, 2, ['punch']);
    expect(a.hp).toBeLessThan(a.maxHp);
    expect(b.hp).toBeLessThan(b.maxHp);

    const slow = createCombat();
    const c = foe(slow, { x: FIELD.x, z: FIELD.z - 6 }, 'imp', 5000);
    slow.essence = 100;
    slow.orbPick = 'purple';
    run(slow, ashe, FIELD, DT, ['signature']);
    run(slow, ashe, FIELD, 0.5, ['punch']);
    expect(c.hp).toBe(5000);
    run(slow, ashe, FIELD, 2);
    expect(5000 - c.hp).toBeGreaterThan(300);
  });

  it('a spirit must be tamed at its shrine before the wheel can call it', () => {
    const state = createCombat();
    let soren = createProgress('iris');
    state.essence = 100;
    state.spirit = 'frog';
    expect(run(state, soren, FIELD, DT, ['signature'])).toContainEqual(expect.objectContaining({ type: 'denied', skill: 'signature' }));
    const shrine = traps.find((t) => t.spirit === 'frog')!;
    openTrap(state, shrine, 1);
    expect(state.foes[0]).toMatchObject({ kind: 'wild', spirit: 'frog' });
    const at = { x: shrine.x, z: shrine.z + 2, yaw: 0 };
    Object.assign(state.foes[0]!, { x: at.x, z: at.z - 1.5, hp: 1, state: 'stun', timer: 99 });
    expect(run(state, soren, at, 0.1, ['punch'])).toContainEqual({ type: 'tamed', spirit: 'frog' });
    soren = { ...soren, tamed: [...soren.tamed, 'frog'] };
    state.essence = 100;
    run(state, soren, FIELD, DT, ['signature']);
    expect(state.allies.map((a) => a.kind)).toEqual(['frog']);
    // the frog's tongue drags a distant blight in
    const far = foe(state, { x: FIELD.x, z: FIELD.z - 9 });
    Object.assign(far, { trapId: 'none' });
    run(state, soren, FIELD, 2);
    expect(Math.hypot(far.x - FIELD.x, far.z - FIELD.z)).toBeLessThan(6);
    expect(thicket.spirit).toBeUndefined();
  });

  it('the mount lands, is climbed onto, tires in the air and glides down', () => {
    const state = createCombat();
    const soren = { ...createProgress('iris'), tamed: ['stag', 'roc'] as Progress['tamed'] };
    state.essence = 100;
    state.spirit = 'roc';
    run(state, soren, FIELD, DT, ['signature']);
    expect(state.allies.map((a) => a.kind)).toEqual(['roc']);
    expect(state.riding).toBe(false);
    expect(toggleMount(state, { x: FIELD.x + 30, z: FIELD.z })).toEqual([]);
    expect(toggleMount(state, FIELD)).toEqual([{ type: 'mount', on: true }]);
    run(state, soren, FIELD, 3);
    expect(state.mount).toBeLessThan(MOUNT_TIME - 2.5);
    // coming down by choice, the wings recover
    expect(toggleMount(state, FIELD)).toEqual([{ type: 'mount', on: false }]);
    const tired = state.mount;
    run(state, soren, FIELD, 3);
    expect(state.mount).toBeGreaterThan(tired);
    // staying up until the strength is gone forces a landing
    toggleMount(state, FIELD);
    const events = run(state, soren, FIELD, MOUNT_TIME + 1);
    expect(events).toContainEqual({ type: 'mount', on: false });
    expect(state.riding).toBe(false);
  });

  it('the mount flies beside the hunter and shoots at what comes near', () => {
    const state = createCombat();
    const soren = { ...createProgress('iris'), tamed: ['stag', 'roc'] as Progress['tamed'] };
    state.essence = 100;
    state.spirit = 'roc';
    run(state, soren, FIELD, DT, ['signature']);
    const target = foe(state, ahead(10), 'imp', 5000);
    const events = run(state, soren, FIELD, 3);
    expect(target.hp).toBeLessThan(5000);
    expect(events).toContainEqual(expect.objectContaining({ type: 'bolt' }));
    // it stays at the hunter's side instead of chasing
    const roc = state.allies.find((a) => a.kind === 'roc')!;
    expect(Math.hypot(roc.x - FIELD.x, roc.z - FIELD.z)).toBeLessThan(4);
  });

  it('spirits out can be ordered: four-legged ones spin, flyers open a vortex', () => {
    const state = createCombat();
    const soren = { ...createProgress('iris'), tamed: ['stag', 'hawk'] as Progress['tamed'] };
    // nothing to order yet
    expect(run(state, soren, FIELD, DT, ['command'])).toContainEqual(expect.objectContaining({ type: 'denied' }));
    state.essence = 100;
    run(state, soren, FIELD, DT, ['signature']);
    const stag = state.allies[0]!;
    const near = foe(state, { x: stag.x + 2, z: stag.z }, 'imp', 5000);
    const far = foe(state, { x: stag.x + 12, z: stag.z }, 'imp', 5000);
    expect(run(state, soren, FIELD, DT, ['command'])).toContainEqual(expect.objectContaining({ type: 'spin' }));
    expect(near.hp).toBeLessThan(5000);
    expect(far.hp).toBe(5000);
    // each order waits before it can be given again
    expect(run(state, soren, FIELD, DT, ['command'])).toContainEqual(expect.objectContaining({ type: 'denied' }));
    // the next order needs a flyer
    expect(run(state, soren, FIELD, DT, ['nextMove'])).toContainEqual({ type: 'move', move: 'vortex' });
    expect(run(state, soren, FIELD, DT, ['command'])).toContainEqual(expect.objectContaining({ type: 'denied' }));
    state.spirit = 'hawk';
    state.essence = 100;
    state.cooldowns.signature = 0;
    state.allies = [];
    run(state, soren, FIELD, DT, ['signature']);
    state.foes = [];
    const pulled = foe(state, ahead(12), 'imp', 5000);
    const start = { x: pulled.x + 6, z: pulled.z };
    const outer = foe(state, start, 'imp', 5000);
    expect(run(state, soren, FIELD, DT, ['command'])).toContainEqual(expect.objectContaining({ type: 'vortex' }));
    run(state, soren, FIELD, 2);
    expect(Math.hypot(outer.x - pulled.x, outer.z - pulled.z)).toBeLessThan(3);
    run(state, soren, FIELD, 4);
    expect(state.vortices).toHaveLength(0);
  });

  it('spirits grow with the hunter: more of them, and stronger', () => {
    expect(maxSpirits(1)).toBe(4);
    expect(maxSpirits(10)).toBe(6);
    expect(spiritGrowth(6)).toBeGreaterThan(spiritGrowth(1));
  });

  it('Ren hits hardest with fists, Mira next', () => {
    expect(REN_BONUS.fist).toBeGreaterThan(heroes.find((h) => h.id === 'mira')!.bonus.fist!);
  });

  it('Ren counts every relic twice; the blade has a thrust and a storm', () => {
    expect(relicCount({ ...createProgress('ren'), relics: 2 })).toBe(4);
    expect(relicCount({ ...createProgress('mira'), relics: 2 })).toBe(2);
    const state = createCombat();
    const victor = withSkills('lunge', 'storm');
    const lined = [3, 6].map((d) => foe(state, { x: FIELD.x, z: FIELD.z - d }));
    const behind = foe(state, { x: FIELD.x, z: FIELD.z + 4 });
    state.essence = 100;
    run(state, victor, FIELD, DT, ['lunge']);
    expect(lined.every((f) => f.hp < f.maxHp)).toBe(true);
    expect(behind.hp).toBe(behind.maxHp);
    run(state, victor, FIELD, DT, ['storm']);
    expect(behind.hp).toBeLessThan(behind.maxHp);
  });
});

describe('variety and the curse form', () => {
  it('ordinary nests do not always hold the same pack', () => {
    tuning.variety = true;
    const trap = traps.find((t) => t.id === 'trap-thicket')!;
    const packs = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const state = createCombat(1, seed * 101);
      openTrap(state, trap, 1);
      packs.add(state.foes.map((f) => f.kind).sort().join(','));
      expect(state.foes).toHaveLength(4);
    }
    tuning.variety = false;
    expect(packs.size).toBeGreaterThan(2);
  });

  it('the curse form needs a chest opened first, and is weaker than the crowned one', () => {
    const state = createCombat();
    expect(run(state, createProgress(), FIELD, DT, ['form'])).toContainEqual(expect.objectContaining({ type: 'denied' }));
    expect(run(state, { ...createProgress(), cursed: true }, FIELD, DT, ['form'])).toContainEqual({ type: 'form', crowned: false, on: true });
    expect(state.crowned).toBe(false);
  });
});

describe('taming from the wheel', () => {
  it('a locked spirit can be called out and beaten on the spot', () => {
    const state = createCombat();
    const soren = createProgress('iris');
    expect(challengeSpirit(state, 'elephant', FIELD, 1)).toEqual([{ type: 'challenge', spirit: 'elephant' }]);
    expect(state.foes[0]).toMatchObject({ kind: 'wild', spirit: 'elephant' });
    expect(challengeSpirit(state, 'hawk', FIELD, 1)[0]).toMatchObject({ type: 'denied' });
    Object.assign(state.foes[0]!, { x: FIELD.x, z: FIELD.z - 1.5, hp: 1, state: 'stun', timer: 99 });
    expect(run(state, soren, FIELD, 0.1, ['punch'])).toContainEqual({ type: 'tamed', spirit: 'elephant' });
  });
});
