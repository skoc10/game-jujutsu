import type { QuestItem, QuestStage } from '../data/quests';
import { distance, type Point } from './layout';

export const ITEM_REACH = 2.2;

/** Ids of the objective items already collected/activated in the current stage. */
export type Done = readonly string[];

export function remainingItems(stage: QuestStage, done: Done): QuestItem[] {
  return stage.objective.items.filter((item) => !done.includes(item.id));
}

export function objectiveComplete(stage: QuestStage, done: Done): boolean {
  return remainingItems(stage, done).length === 0;
}

/** The closest unfinished objective item within reach of the player, if any. */
export function itemInReach(stage: QuestStage, done: Done, pos: Point, reach = ITEM_REACH): QuestItem | undefined {
  return remainingItems(stage, done)
    .filter((item) => distance(item, pos) <= reach)
    .sort((a, b) => distance(a, pos) - distance(b, pos))[0];
}

/** The great blight only rises once the objective is complete and the player stands on the site. */
export function canEnterBattle(stage: QuestStage, done: Done, pos: Point): boolean {
  return objectiveComplete(stage, done) && distance(stage.site, pos) <= stage.site.radius;
}

export interface Waypoint extends Point {
  label: string;
}

/** Where the compass points: the nearest unfinished item, then the battle site. */
export function currentWaypoint(stage: QuestStage, done: Done, pos: Point): Waypoint {
  const nearest = remainingItems(stage, done).sort((a, b) => distance(a, pos) - distance(b, pos))[0];
  if (nearest) return { x: nearest.x, z: nearest.z, label: stage.objective.noun };
  return { x: stage.site.x, z: stage.site.z, label: stage.site.name };
}

export function objectiveText(stage: QuestStage, done: Done): string {
  const { verb, plural, items } = stage.objective;
  const count = items.length - remainingItems(stage, done).length;
  if (count < items.length) return `${plural} ${verb === 'collect' ? 'topla' : 'etkinleştir'} (${count}/${items.length})`;
  return `${stage.site.name} bölgesine git ve laneti yen`;
}
