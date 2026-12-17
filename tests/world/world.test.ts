import { describe, expect, it } from 'vitest';
import { actionFor, DEFAULT_BINDINGS, keyLabel, rebind } from '../../src/world/bindings';
import { quests } from '../../src/data/quests';
import { bosses } from '../../src/data/bosses';
import { traps } from '../../src/data/traps';
import { book } from '../../src/data/book';
import { jobs, npcSpots, TEACHER } from '../../src/data/npcs';
import { FOES } from '../../src/world/combat';
import {
  blockedBySurface,
  chestInReach,
  chests,
  colliderBoxes,
  colliderCircles,
  distance,
  FLOOR_HEIGHT,
  floorHeight,
  PLAYER_RADIUS,
  ICE_PEAK,
  onPeak,
  ruins,
  SCHOOL_PEAK,
  START,
  towers,
  trees,
  WORLD_HALF,
  type Box,
} from '../../src/world/layout';
import { bearingTo, collides, forwardOf, stepPlayer, WALK_SPEED } from '../../src/world/movement';
import { canEnterBattle, currentWaypoint, itemInReach, objectiveComplete, objectiveText } from '../../src/world/quest';

const idle = { forward: 0, strafe: 0, sprint: false };
const step = (pos: { x: number; z: number }, yaw: number, input: Partial<typeof idle>, dt = 0.1, boxes: Box[] = []) =>
  stepPlayer(pos, yaw, { ...idle, ...input }, dt, PLAYER_RADIUS, boxes, WORLD_HALF);

describe('movement', () => {
  it('walks forward along the facing direction', () => {
    const moved = step({ x: 0, z: 0 }, 0, { forward: 1 });
    expect(moved.x).toBeCloseTo(0);
    expect(moved.z).toBeCloseTo(-WALK_SPEED * 0.1);
  });

  it('turns left with positive yaw and strafes to the right of the facing', () => {
    expect(forwardOf(Math.PI / 2).x).toBeCloseTo(-1);
    const strafed = step({ x: 0, z: 0 }, 0, { strafe: 1 });
    expect(strafed.x).toBeGreaterThan(0);
    expect(strafed.z).toBeCloseTo(0);
  });

  it('does not move faster diagonally, and sprints faster', () => {
    const straight = distance({ x: 0, z: 0 }, step({ x: 0, z: 0 }, 0, { forward: 1 }));
    const diagonal = distance({ x: 0, z: 0 }, step({ x: 0, z: 0 }, 0, { forward: 1, strafe: 1 }));
    const sprint = distance({ x: 0, z: 0 }, step({ x: 0, z: 0 }, 0, { forward: 1, sprint: true }));
    expect(diagonal).toBeCloseTo(straight);
    expect(sprint).toBeGreaterThan(straight);
  });

  it('is stopped by buildings but slides along them', () => {
    const wall: Box = { x: 0, z: -3, w: 60, d: 2, h: 4 };
    let pos = { x: 0, z: 0 };
    for (let i = 0; i < 50; i++) pos = step(pos, 0, { forward: 1, strafe: 1 }, 0.05, [wall]);
    expect(pos.z).toBeGreaterThan(-2 + PLAYER_RADIUS - 0.4);
    expect(collides(pos, PLAYER_RADIUS, [wall], WORLD_HALF)).toBe(false);
    expect(pos.x).toBeGreaterThan(3);
  });

  it('cannot leave the world', () => {
    let pos = { x: 0, z: 0 };
    for (let i = 0; i < 400; i++) pos = step(pos, 0, { forward: 1, sprint: true });
    expect(pos.z).toBeGreaterThanOrEqual(-WORLD_HALF);
    expect(pos.z).toBeLessThan(-WORLD_HALF + 2);
  });

  it('reports the bearing to a target: 0 ahead, positive to the right', () => {
    expect(bearingTo({ x: 0, z: 0 }, 0, { x: 0, z: -10 })).toBeCloseTo(0);
    expect(bearingTo({ x: 0, z: 0 }, 0, { x: 10, z: 0 })).toBeCloseTo(Math.PI / 2);
    expect(bearingTo({ x: 0, z: 0 }, 0, { x: -10, z: 0 })).toBeCloseTo(-Math.PI / 2);
  });
});

describe('world layout', () => {
  const blocked = (p: { x: number; z: number }, margin: number) => collides(p, PLAYER_RADIUS + margin, colliderBoxes, WORLD_HALF, colliderCircles);

  it('starts the player in the open', () => {
    expect(blocked(START, 1)).toBe(false);
  });

  it('keeps every objective and battle site reachable, outside buildings', () => {
    for (const stage of quests) {
      for (const item of stage.objective.items) expect(blocked(item, 0.5), item.id).toBe(false);
      expect(blocked(stage.site, stage.site.radius - PLAYER_RADIUS), stage.site.name).toBe(false);
    }
  });

  it('keeps every trap in the open, and hides one inside each ruin', () => {
    // a nest's own post is solid; the ground beside it must be open
    for (const trap of traps) expect(blocked({ x: trap.x, z: trap.z + 2 }, 0.3), trap.id).toBe(false);
    // the first nine ruins hide a nest; the lone ruins hold a chest and have a guardian's nest outside
    for (const ruin of ruins.slice(0, 9)) {
      const inside = traps.some((t) => Math.abs(t.x - ruin.x) < ruin.w / 2 && Math.abs(t.z - ruin.z) < ruin.d / 2);
      expect(inside, `ruin at ${ruin.x},${ruin.z}`).toBe(true);
    }
  });

  it('lets the player walk into a ruin through its doorway', () => {
    const ruin = ruins[0]!; // opens to the south (+z)
    let pos = { x: ruin.x, z: ruin.z + ruin.d / 2 + 3 };
    for (let i = 0; i < 40; i++) pos = stepPlayer(pos, 0, { forward: 1, strafe: 0, sprint: false }, 0.05, PLAYER_RADIUS, colliderBoxes, WORLD_HALF, colliderCircles);
    expect(pos.z).toBeLessThan(ruin.z + ruin.d / 2 - 1);
  });

  it('grows a forest, and trees block the way', () => {
    expect(trees.length).toBeGreaterThan(150);
    const tree = trees[0]!;
    expect(collides(tree, PLAYER_RADIUS, [], WORLD_HALF, colliderCircles)).toBe(true);
  });

  it('points every stage at a real enemy', () => {
    for (const stage of quests) expect(bosses[stage.enemy].name.length).toBeGreaterThan(0);
  });
});

describe('quest progress', () => {
  const stage = quests[0]!;
  const [a, b, c] = stage.objective.items as [(typeof stage.objective.items)[0], (typeof stage.objective.items)[0], (typeof stage.objective.items)[0]];
  const all = [a.id, b.id, c.id];

  it('finds an item only when the player is within reach', () => {
    expect(itemInReach(stage, [], { x: a.x + 1, z: a.z })?.id).toBe(a.id);
    expect(itemInReach(stage, [], { x: a.x + 5, z: a.z })).toBeUndefined();
    expect(itemInReach(stage, [a.id], { x: a.x, z: a.z })).toBeUndefined();
  });

  it('completes the objective once every item is done', () => {
    expect(objectiveComplete(stage, [a.id, b.id])).toBe(false);
    expect(objectiveComplete(stage, all)).toBe(true);
  });

  it('keeps the battle site closed until the objective is done', () => {
    expect(canEnterBattle(stage, [a.id], stage.site)).toBe(false);
    expect(canEnterBattle(stage, all, stage.site)).toBe(true);
    expect(canEnterBattle(stage, all, { x: stage.site.x + stage.site.radius + 1, z: stage.site.z })).toBe(false);
  });

  it('guides the player to the nearest item, then to the battle site', () => {
    expect(currentWaypoint(stage, [], { x: c.x, z: c.z + 1 }).label).toBe('Mühür Parçası');
    expect(currentWaypoint(stage, [], { x: c.x, z: c.z + 1 })).toMatchObject({ x: c.x, z: c.z });
    expect(currentWaypoint(stage, all, START)).toMatchObject({ x: stage.site.x, z: stage.site.z, label: stage.site.name });
  });

  it('describes the current objective', () => {
    expect(objectiveText(stage, [a.id])).toBe('Mühür Parçalarını topla (1/3)');
    expect(objectiveText(stage, all)).toBe('Kavruk Açıklık bölgesine git ve laneti yen');
    expect(objectiveText(quests[1]!, [])).toBe('Muhafız Taşlarını etkinleştir (0/2)');
  });
});

describe('towers', () => {
  const tower = towers[0]!;
  /** Walks like the controller does: 2D step, surface blocking, then settle onto the floor. */
  function walk(from: { x: number; z: number; y: number }, yaw: number, seconds: number) {
    const pos = { ...from };
    for (let t = 0; t < seconds; t += 0.02) {
      let next = stepPlayer(pos, yaw, { forward: 1, strafe: 0, sprint: false }, 0.02, PLAYER_RADIUS, colliderBoxes, WORLD_HALF, colliderCircles);
      if (blockedBySurface(next, pos.y)) next = { x: pos.x, z: pos.z };
      pos.x = next.x;
      pos.z = next.z;
      const floor = floorHeight(pos, pos.y);
      pos.y = floor > pos.y ? Math.min(floor, pos.y + 9 * 0.02) : Math.max(floor, pos.y - 14 * 0.02);
    }
    return pos;
  }

  it('can be entered through the door at ground level', () => {
    const inside = walk({ x: tower.x, z: tower.z + tower.d / 2 + 3, y: 0 }, 0, 1);
    expect(inside.z).toBeLessThan(tower.z + tower.d / 2 - 1);
    expect(inside.y).toBe(0);
  });

  it('climbs the west ramp to the first floor and the east ramp to the second', () => {
    const first = walk({ x: tower.x - 4.6, z: tower.z + 4.2, y: 0 }, 0, 2.5);
    expect(first.y).toBeCloseTo(FLOOR_HEIGHT);
    const second = walk({ x: tower.x + 4.6, z: tower.z - 3.5, y: FLOOR_HEIGHT }, Math.PI, 2.5);
    expect(second.y).toBeCloseTo(FLOOR_HEIGHT * 2);
  });

  it('blocks the side of a ramp but lets you walk under a floor', () => {
    const besideRamp = { x: tower.x - 4.6, z: tower.z + 1.5 };
    expect(blockedBySurface(besideRamp, 0)).toBe(true);
    const underFloor = { x: tower.x, z: tower.z };
    expect(blockedBySurface(underFloor, 0)).toBe(false);
    expect(floorHeight(underFloor, 0)).toBe(0);
    expect(floorHeight(underFloor, FLOOR_HEIGHT)).toBe(FLOOR_HEIGHT);
  });

  it('drops you to the floor below when you step off a ledge', () => {
    // the second floor has no slab over the top of the east ramp's shaft
    const off = { x: tower.x + 4.6, z: tower.z - 4 };
    expect(floorHeight(off, FLOOR_HEIGHT * 2)).toBe(FLOOR_HEIGHT);
  });

  it('keeps chests on real floors, reachable only from that floor', () => {
    expect(chests.length).toBeGreaterThanOrEqual(6);
    for (const chest of chests) {
      expect(floorHeight(chest, chest.y), chest.id).toBe(chest.y);
      expect(collides(chest, 0.4, colliderBoxes, WORLD_HALF, colliderCircles), chest.id).toBe(false);
    }
    const upper = chests.find((c) => c.y === FLOOR_HEIGHT)!;
    expect(chestInReach(upper, FLOOR_HEIGHT, [])?.id).toBe(upper.id);
    expect(chestInReach(upper, 0, [])).toBeUndefined();
    expect(chestInReach(upper, FLOOR_HEIGHT, [upper.id])).toBeUndefined();
  });
});

describe('key layout', () => {
  it('finds the action for a key, treating both Shift keys alike', () => {
    expect(actionFor(DEFAULT_BINDINGS, 'KeyW')).toBe('forward');
    expect(actionFor(DEFAULT_BINDINGS, 'ShiftRight')).toBe('sprint');
    expect(actionFor(DEFAULT_BINDINGS, 'KeyP')).toBeUndefined();
  });

  it('rebinds a key, swapping with whatever used it before', () => {
    const next = rebind(DEFAULT_BINDINGS, 'flow', 'KeyQ');
    expect(next.flow).toBe('KeyQ');
    expect(next.command).toBe('KeyV');
    expect(new Set(Object.values(next)).size).toBe(Object.keys(next).length);
    expect(rebind(DEFAULT_BINDINGS, 'flow', 'Escape')).toBe(DEFAULT_BINDINGS);
  });

  it('labels keys readably', () => {
    expect(keyLabel('KeyQ')).toBe('Q');
    expect(keyLabel('Digit3')).toBe('3');
    expect(keyLabel('ShiftLeft')).toBe('Shift');
  });
});

describe('the school on the mountain', () => {
  const st = SCHOOL_PEAK.stairs;
  const mid = (st.x0 + st.x1) / 2;

  it('cannot be walked into from the ground, only climbed by the stair', () => {
    expect(blockedBySurface({ x: SCHOOL_PEAK.x0 + 1, z: SCHOOL_PEAK.z0 + 10 }, 0)).toBe(true);
    // the side of the stair is a wall too
    expect(blockedBySurface({ x: st.x0 + 0.2, z: (st.foot + st.top) / 2 }, 0)).toBe(true);
    let y = 0;
    for (let z = st.foot - 1; z <= st.top + 2; z += 0.2) {
      expect(blockedBySurface({ x: mid, z }, y)).toBe(false);
      y = floorHeight({ x: mid, z }, y);
    }
    expect(y).toBe(SCHOOL_PEAK.h);
  });

  it('keeps its people in the yard, clear of walls and trees', () => {
    for (const who of [TEACHER, ...npcSpots]) {
      expect(floorHeight(who, SCHOOL_PEAK.h)).toBe(SCHOOL_PEAK.h);
      expect(collides(who, PLAYER_RADIUS, colliderBoxes, WORLD_HALF, colliderCircles)).toBe(false);
    }
    expect(trees.some((t) => onPeak(t))).toBe(false);
    expect(traps.some((t) => onPeak(t, 2))).toBe(false);
  });

  it('the glacier holds an ice seal that can only be reached from the top', () => {
    const seal = quests.find((q) => q.id === 'frozen')!.objective.items.find((i) => i.y)!;
    expect(seal.y).toBe(ICE_PEAK.h);
    expect(floorHeight(seal, ICE_PEAK.h)).toBe(ICE_PEAK.h);
    expect(blockedBySurface(seal, 0)).toBe(true);
  });
});

describe('the book and the school tasks', () => {
  it('has a page for every blight there is', () => {
    expect(book.map((b) => b.kind).sort()).toEqual(Object.keys(FOES).sort());
  });

  it('asks only for blights that exist, and always pays something', () => {
    for (const job of jobs) {
      for (const kind of job.kinds) expect(FOES[kind]).toBeDefined();
      expect(Object.values(job.reward).some((n) => n > 0)).toBe(true);
    }
  });

  it('runs six hunts through five realms, ending with the strongest blight', () => {
    expect(quests).toHaveLength(6);
    expect(new Set(quests.map((q) => q.realm)).size).toBe(5);
    expect(quests[quests.length - 1]!.enemy).toBe('malgrim');
    expect(new Set(quests.map((q) => q.enemy)).size).toBe(6);
  });
});
