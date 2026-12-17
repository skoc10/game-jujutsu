export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Current internal state, to be stored back on the battle state. */
  state(): number;
}

/** mulberry32: small, fast, seedable PRNG. Same seed, same sequence. */
export function createRng(seed: number): Rng {
  let a = seed | 0;
  return {
    next() {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    state() {
      return a;
    },
  };
}
