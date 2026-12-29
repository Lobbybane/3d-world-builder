/** Reshapes land while keeping it gentle: neighbouring corners never differ by more than one level. */
import { MAX_LEVEL, MIN_LEVEL } from '../config/scale.ts';
import type { World } from './world.ts';

/** Whether something stands on any tile round a corner, so the ground there must stay put. */
export function cornerHeld(world: World, corner: number): boolean {
  const cx = corner % (world.width + 1);
  const cy = Math.floor(corner / (world.width + 1));
  for (let y = cy - 1; y <= cy; y++)
    for (let x = cx - 1; x <= cx; x++) {
      if (!world.inside(x, y)) continue;
      const i = world.index(x, y);
      if (world.road[i] || world.rail[i] || world.buildingAt[i] || world.wall[i] || world.wire[i]) return true;
    }
  return false;
}

/**
 * The corner levels needed to bring `targets` to their levels, moving the land round them as
 * little as possible. Null when that would disturb a held corner.
 */
export function reshape(
  world: World,
  targets: ReadonlyMap<number, number>,
  held: (corner: number) => boolean = (c) => cornerHeld(world, c),
): Map<number, number> | null {
  const row = world.width + 1;
  const rows = world.height + 1;
  const result = new Map<number, number>();
  const queue: number[] = [];
  for (const [c, level] of targets) {
    if (level < MIN_LEVEL || level > MAX_LEVEL) return null;
    if (world.corners[c] !== level && held(c)) return null;
    result.set(c, level);
    queue.push(c);
  }
  const levelOf = (c: number): number => result.get(c) ?? world.corners[c];
  for (let k = 0; k < queue.length; k++) {
    const c = queue[k];
    const x = c % row;
    const y = Math.floor(c / row);
    const level = levelOf(c);
    for (const n of [x > 0 ? c - 1 : -1, x < row - 1 ? c + 1 : -1, y > 0 ? c - row : -1, y < rows - 1 ? c + row : -1]) {
      if (n < 0) continue;
      const now = levelOf(n);
      const want = now > level + 1 ? level + 1 : now < level - 1 ? level - 1 : now;
      if (want === now) continue;
      if (targets.has(n) || held(n)) return null;
      result.set(n, want);
      queue.push(n);
      if (queue.length > 20000) return null;
    }
  }
  for (const [c, level] of result) if (world.corners[c] === level) result.delete(c);
  return result;
}
