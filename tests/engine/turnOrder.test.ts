import { describe, expect, it } from 'vitest';
import { actionInterval, pickNextActor, previewOrder, type TurnEntry } from '../../src/engine/turnOrder';

const entry = (uid: string, spd: number, alive = true): TurnEntry => ({ uid, spd, alive, av: actionInterval(spd) });

describe('turn order', () => {
  it('gives faster units a shorter interval', () => {
    expect(actionInterval(125)).toBeLessThan(actionInterval(100));
  });

  it('picks the unit with the lowest action value', () => {
    expect(pickNextActor([entry('slow', 100), entry('fast', 125)])?.uid).toBe('fast');
  });

  it('breaks ties in favour of the faster unit', () => {
    const a = { ...entry('a', 100), av: 50 };
    const b = { ...entry('b', 140), av: 50 };
    expect(pickNextActor([a, b])?.uid).toBe('b');
  });

  it('skips defeated units', () => {
    expect(pickNextActor([entry('dead', 200, false), entry('alive', 80)])?.uid).toBe('alive');
    expect(pickNextActor([entry('dead', 200, false)])).toBeUndefined();
  });

  it('lets a 125-speed unit act 5 times for every 4 of a 100-speed unit', () => {
    const order = previewOrder([entry('fast', 125), entry('slow', 100)], 9);
    expect(order.filter((u) => u === 'fast')).toHaveLength(5);
    expect(order.filter((u) => u === 'slow')).toHaveLength(4);
    expect(order[0]).toBe('fast');
  });

  it('does not mutate its input when previewing', () => {
    const entries = [entry('fast', 125), entry('slow', 100)];
    const before = structuredClone(entries);
    previewOrder(entries, 6);
    expect(entries).toEqual(before);
  });
});
