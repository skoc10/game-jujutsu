import type { Box, Circle, Point } from './layout';

export interface MoveInput {
  /** -1 (back) .. 1 (forward) */
  forward: number;
  /** -1 (left) .. 1 (right) */
  strafe: number;
  sprint: boolean;
}

export const WALK_SPEED = 6;
export const SPRINT_FACTOR = 1.7;

/** Unit vector the player faces. Yaw 0 looks down -z; positive yaw turns left. */
export function forwardOf(yaw: number): Point {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

export function rightOf(yaw: number): Point {
  return { x: Math.cos(yaw), z: -Math.sin(yaw) };
}

export function collides(p: Point, radius: number, boxes: Box[], half: number, circles: Circle[] = []): boolean {
  if (Math.abs(p.x) > half - radius || Math.abs(p.z) > half - radius) return true;
  if (boxes.some((b) => Math.abs(p.x - b.x) < b.w / 2 + radius && Math.abs(p.z - b.z) < b.d / 2 + radius)) return true;
  return circles.some((c) => Math.hypot(p.x - c.x, p.z - c.z) < c.r + radius);
}

/**
 * Moves the player for one frame. Axes are resolved separately so the player slides
 * along walls instead of sticking to them.
 */
export function stepPlayer(
  pos: Point,
  yaw: number,
  input: MoveInput,
  dt: number,
  radius: number,
  boxes: Box[],
  half: number,
  circles: Circle[] = [],
): Point {
  const length = Math.hypot(input.forward, input.strafe);
  if (length === 0 || dt <= 0) return pos;

  const f = forwardOf(yaw);
  const r = rightOf(yaw);
  const speed = WALK_SPEED * (input.sprint ? SPRINT_FACTOR : 1) * dt;
  const scale = speed / Math.max(1, length);
  const dx = (f.x * input.forward + r.x * input.strafe) * scale;
  const dz = (f.z * input.forward + r.z * input.strafe) * scale;

  let next = { ...pos };
  if (!collides({ x: next.x + dx, z: next.z }, radius, boxes, half, circles)) next = { x: next.x + dx, z: next.z };
  if (!collides({ x: next.x, z: next.z + dz }, radius, boxes, half, circles)) next = { x: next.x, z: next.z + dz };
  return next;
}

/** Signed angle (radians) from where the player faces to `target`; positive is to the right. */
export function bearingTo(pos: Point, yaw: number, target: Point): number {
  const dx = target.x - pos.x;
  const dz = target.z - pos.z;
  const f = forwardOf(yaw);
  const r = rightOf(yaw);
  return Math.atan2(dx * r.x + dz * r.z, dx * f.x + dz * f.z);
}
