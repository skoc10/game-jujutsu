/**
 * All sound is synthesised with the Web Audio API: no audio files.
 * The context is created on the first user gesture, as browsers require.
 */

export type Sfx =
  | 'swing'
  | 'slash'
  | 'hit'
  | 'crit'
  | 'kill'
  | 'blast'
  | 'beam'
  | 'pull'
  | 'flow'
  | 'domain'
  | 'hurt'
  | 'pickup'
  | 'chest'
  | 'levelUp'
  | 'trap'
  | 'boss'
  | 'warn'
  | 'step'
  | 'denied'
  | 'learn';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;
let ambience: { stop: () => void } | null = null;

function context(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = typeof window === 'undefined' ? undefined : window.AudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.6;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

/** Call from a click or key press so the browser lets sound start. */
export function unlockAudio(): void {
  const c = context();
  if (c && c.state === 'suspended') void c.resume();
}

export function setMuted(value: boolean): void {
  muted = value;
  if (master && ctx) master.gain.setTargetAtTime(value ? 0 : 0.6, ctx.currentTime, 0.05);
}

export const isMuted = () => muted;

interface Tone {
  type: OscillatorType;
  from: number;
  to: number;
  time: number;
  gain: number;
  delay?: number;
}

function tone(c: AudioContext, t: Tone): void {
  const start = c.currentTime + (t.delay ?? 0);
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = t.type;
  osc.frequency.setValueAtTime(t.from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, t.to), start + t.time);
  gain.gain.setValueAtTime(t.gain, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + t.time);
  osc.connect(gain).connect(master!);
  osc.start(start);
  osc.stop(start + t.time + 0.02);
}

function burst(c: AudioContext, filter: BiquadFilterType, from: number, to: number, time: number, gainValue: number): void {
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const biquad = c.createBiquadFilter();
  biquad.type = filter;
  biquad.frequency.setValueAtTime(from, c.currentTime);
  biquad.frequency.exponentialRampToValueAtTime(Math.max(20, to), c.currentTime + time);
  const gain = c.createGain();
  gain.gain.setValueAtTime(gainValue, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + time);
  src.connect(biquad).connect(gain).connect(master!);
  src.start();
  src.stop(c.currentTime + time + 0.02);
}

const recipes: Record<Sfx, (c: AudioContext) => void> = {
  swing: (c) => burst(c, 'bandpass', 900, 300, 0.12, 0.25),
  slash: (c) => burst(c, 'highpass', 2500, 900, 0.18, 0.3),
  hit: (c) => {
    tone(c, { type: 'sine', from: 170, to: 55, time: 0.13, gain: 0.7 });
    burst(c, 'lowpass', 900, 200, 0.08, 0.35);
  },
  crit: (c) => {
    tone(c, { type: 'square', from: 320, to: 40, time: 0.22, gain: 0.5 });
    burst(c, 'highpass', 3000, 600, 0.2, 0.5);
    tone(c, { type: 'sine', from: 90, to: 30, time: 0.4, gain: 0.8 });
  },
  kill: (c) => {
    burst(c, 'bandpass', 500, 90, 0.4, 0.4);
    tone(c, { type: 'sawtooth', from: 220, to: 50, time: 0.35, gain: 0.2 });
  },
  blast: (c) => {
    burst(c, 'lowpass', 1400, 60, 0.7, 0.9);
    tone(c, { type: 'sine', from: 110, to: 28, time: 0.6, gain: 0.9 });
  },
  beam: (c) => {
    tone(c, { type: 'sawtooth', from: 90, to: 900, time: 0.25, gain: 0.3 });
    tone(c, { type: 'sine', from: 900, to: 40, time: 0.8, gain: 0.6, delay: 0.2 });
    burst(c, 'lowpass', 3000, 80, 0.9, 0.8);
  },
  pull: (c) => tone(c, { type: 'sine', from: 700, to: 90, time: 0.45, gain: 0.5 }),
  flow: (c) => {
    tone(c, { type: 'sawtooth', from: 80, to: 640, time: 0.5, gain: 0.3 });
    tone(c, { type: 'sine', from: 320, to: 1280, time: 0.6, gain: 0.3 });
    burst(c, 'lowpass', 500, 2500, 0.5, 0.4);
  },
  domain: (c) => {
    tone(c, { type: 'sine', from: 60, to: 30, time: 2.2, gain: 0.9 });
    tone(c, { type: 'sawtooth', from: 110, to: 440, time: 0.9, gain: 0.25 });
    tone(c, { type: 'sine', from: 880, to: 220, time: 1.6, gain: 0.25, delay: 0.5 });
    burst(c, 'lowpass', 200, 3000, 1, 0.5);
  },
  hurt: (c) => {
    tone(c, { type: 'triangle', from: 130, to: 45, time: 0.25, gain: 0.8 });
    burst(c, 'lowpass', 600, 120, 0.15, 0.4);
  },
  pickup: (c) => {
    tone(c, { type: 'sine', from: 880, to: 880, time: 0.09, gain: 0.3 });
    tone(c, { type: 'sine', from: 1320, to: 1320, time: 0.16, gain: 0.3, delay: 0.08 });
  },
  chest: (c) => {
    burst(c, 'bandpass', 300, 700, 0.25, 0.4);
    [523, 659, 784, 1047].forEach((f, i) => tone(c, { type: 'triangle', from: f, to: f, time: 0.3, gain: 0.25, delay: 0.15 + i * 0.09 }));
  },
  levelUp: (c) => [392, 523, 659, 784].forEach((f, i) => tone(c, { type: 'square', from: f, to: f, time: 0.22, gain: 0.18, delay: i * 0.11 })),
  learn: (c) => [659, 988].forEach((f, i) => tone(c, { type: 'triangle', from: f, to: f, time: 0.25, gain: 0.25, delay: i * 0.1 })),
  trap: (c) => {
    tone(c, { type: 'sawtooth', from: 70, to: 45, time: 0.9, gain: 0.5 });
    tone(c, { type: 'sawtooth', from: 74, to: 48, time: 0.9, gain: 0.5 });
  },
  boss: (c) => {
    tone(c, { type: 'sawtooth', from: 55, to: 30, time: 1.8, gain: 0.7 });
    tone(c, { type: 'sawtooth', from: 82, to: 41, time: 1.8, gain: 0.4 });
    burst(c, 'lowpass', 200, 60, 1.6, 0.6);
  },
  warn: (c) => tone(c, { type: 'square', from: 200, to: 420, time: 0.5, gain: 0.2 }),
  step: (c) => burst(c, 'lowpass', 380, 120, 0.07, 0.12),
  denied: (c) => tone(c, { type: 'square', from: 140, to: 110, time: 0.12, gain: 0.15 }),
};

export function playSfx(name: Sfx): void {
  const c = context();
  if (!c || c.state !== 'running' || muted) return;
  recipes[name](c);
}

/** Night wind and a low drone under the whole hunt. */
export function startAmbience(): void {
  const c = context();
  if (!c || ambience) return;
  const wind = c.createBufferSource();
  wind.buffer = noise;
  wind.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 320;
  filter.Q.value = 0.6;
  const windGain = c.createGain();
  windGain.gain.value = 0.09;
  // slow gusts
  const gust = c.createOscillator();
  gust.frequency.value = 0.09;
  const gustDepth = c.createGain();
  gustDepth.gain.value = 180;
  gust.connect(gustDepth).connect(filter.frequency);
  wind.connect(filter).connect(windGain).connect(master!);

  const drone = c.createOscillator();
  drone.type = 'sine';
  drone.frequency.value = 55;
  const droneGain = c.createGain();
  droneGain.gain.value = 0.06;
  drone.connect(droneGain).connect(master!);

  wind.start();
  gust.start();
  drone.start();
  ambience = {
    stop: () => {
      wind.stop();
      gust.stop();
      drone.stop();
    },
  };
}

export function stopAmbience(): void {
  ambience?.stop();
  ambience = null;
}
