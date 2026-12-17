import type { Uid } from './types';

export const AV_BASE = 10000;

/** Time between two actions of a unit with the given speed. */
export function actionInterval(spd: number): number {
  return AV_BASE / Math.max(1, spd);
}

export interface TurnEntry {
  uid: Uid;
  av: number;
  spd: number;
  alive: boolean;
}

/** The living unit with the lowest action value; ties go to the faster unit, then list order. */
export function pickNextActor<T extends TurnEntry>(entries: T[]): T | undefined {
  let best: T | undefined;
  for (const e of entries) {
    if (!e.alive) continue;
    if (!best || e.av < best.av || (e.av === best.av && e.spd > best.spd)) best = e;
  }
  return best;
}

/** Simulates the next `count` actions without mutating the input. */
export function previewOrder(entries: TurnEntry[], count: number): Uid[] {
  const sim = entries.filter((e) => e.alive).map((e) => ({ ...e }));
  const order: Uid[] = [];
  while (order.length < count && sim.length > 0) {
    const next = pickNextActor(sim)!;
    order.push(next.uid);
    const elapsed = next.av;
    for (const e of sim) e.av -= elapsed;
    next.av = actionInterval(next.spd);
  }
  return order;
}
