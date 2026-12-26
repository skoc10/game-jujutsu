/** What a blow does to the hunter's eyes. Written by the effects, read by whoever moves the camera. */

const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.2 : 1;

export const feel = {
  /** Pitch, yaw and roll given to the view by the hunter's own movement. */
  view: [0, 0, 0] as [number, number, number],
  /** 0..1, how shaken the view is. */
  trauma: 0,
  /** Widens the view for a moment. */
  rush: 0,
  /** Seconds until the hunter's present blow reaches what it was aimed at. */
  contact: 0,
  /** How many blows have visibly landed on each foe, by its id. */
  landed: new Map<number, number>(),
};

/** Shakes the view; small blows add up. */
export function jolt(amount: number): void {
  feel.trauma = Math.min(1, feel.trauma + amount * calm);
}

export function rush(amount: number): void {
  feel.rush = Math.max(feel.rush, amount * calm);
}

/** The shake right now, as pitch, yaw and roll, settling as time passes. */
export function shaken(dt: number, t: number): [number, number, number] {
  feel.trauma = Math.max(0, feel.trauma - dt * 1.7);
  const k = feel.trauma ** 2;
  const wave = (a: number, b: number) => Math.sin(t * a) * 0.6 + Math.sin(t * b + 1.3) * 0.4;
  return [wave(61, 97) * k * 0.05, wave(53, 89) * k * 0.05, wave(47, 71) * k * 0.07];
}
