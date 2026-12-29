/** The line a vehicle takes across one tile, from the side it comes in by to the side it leaves by. */
import { TILE } from '../config/scale.ts';
import { DIRECTIONS } from '../sim/world.ts';

export interface Lane {
  /** Points as x, z pairs in metres from the tile's corner. */
  points: Float32Array;
  /** Distance along the line at each point. */
  at: Float32Array;
  length: number;
  bend: boolean;
}

const HALF = TILE / 2;
const ISLAND_LANE = 4;
const known = new Map<string, Lane>();

function finish(list: [number, number][], bend: boolean): Lane {
  const points = new Float32Array(list.flat());
  const at = new Float32Array(list.length);
  for (let i = 1; i < list.length; i++) at[i] = at[i - 1] + Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1]);
  return { points, at, length: at[list.length - 1], bend };
}

/**
 * `from` and `to` are sides (0 north, 1 east, 2 south, 3 west); equal sides turn round. The line runs
 * `left` metres to the left of the middle. `island` goes clockwise round a roundabout.
 */
export function lane(from: number, to: number, left: number, island = false): Lane {
  const key = `${from},${to},${left},${island}`;
  let made = known.get(key);
  if (!made) known.set(key, (made = build(from, to, left, island)));
  return made;
}

function build(from: number, to: number, left: number, island: boolean): Lane {
  const a = DIRECTIONS[from];
  const b = DIRECTIONS[to];
  // Heading in is away from the side it came by. Left of a heading (x, z) is (z, -x).
  const start: [number, number] = [HALF + a.x * HALF - a.y * left, HALF + a.y * HALF + a.x * left];
  const end: [number, number] = [HALF + b.x * HALF + b.y * left, HALF + b.y * HALF - b.x * left];
  if (island) {
    const angle = (side: number): number => Math.atan2(DIRECTIONS[side].y, DIRECTIONS[side].x);
    const first = angle(from) + 0.62;
    let last = angle(to) - 0.62;
    while (last <= first) last += Math.PI * 2;
    const steps = Math.max(4, Math.ceil((last - first) / 0.3));
    const round: [number, number][] = [start];
    for (let i = 0; i <= steps; i++) {
      const t = first + ((last - first) * i) / steps;
      round.push([HALF + Math.cos(t) * ISLAND_LANE, HALF + Math.sin(t) * ISLAND_LANE]);
    }
    return finish([...round, end], true);
  }
  if ((from + 2) % 4 === to) return finish([start, end], false);
  const list: [number, number][] = [];
  if (from === to) {
    // Turn round in the middle of the tile.
    list.push(start);
    for (let i = 0; i <= 8; i++) {
      const t = (i / 8) * Math.PI;
      const across = Math.cos(t) * left;
      const on = Math.sin(t) * Math.abs(left) * 1.3;
      list.push([HALF - a.y * across - a.x * on, HALF + a.x * across - a.y * on]);
    }
    list.push(end);
    return finish(list, true);
  }
  // A corner: a curve towards where the two straight lines would meet.
  const reach = (end[0] - start[0]) * -a.x + (end[1] - start[1]) * -a.y;
  const meet: [number, number] = [start[0] - a.x * reach, start[1] - a.y * reach];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const s = 1 - t;
    list.push([s * s * start[0] + 2 * s * t * meet[0] + t * t * end[0], s * s * start[1] + 2 * s * t * meet[1] + t * t * end[1]]);
  }
  return finish(list, true);
}

export interface LanePoint {
  x: number;
  z: number;
  /** Heading as a unit vector. */
  dx: number;
  dz: number;
}

/** Where a distance along a lane is. Reuses `out`. */
export function along(l: Lane, distance: number, out: LanePoint): LanePoint {
  const { points, at } = l;
  const s = Math.min(l.length, Math.max(0, distance));
  let i = 0;
  while (i < at.length - 2 && at[i + 1] < s) i++;
  const span = at[i + 1] - at[i] || 1;
  const t = (s - at[i]) / span;
  const x0 = points[i * 2];
  const z0 = points[i * 2 + 1];
  const dx = points[i * 2 + 2] - x0;
  const dz = points[i * 2 + 3] - z0;
  out.x = x0 + dx * t;
  out.z = z0 + dz * t;
  // Blend headings between pieces, so nothing snaps round.
  const j = t < 0.5 ? Math.max(0, i - 1) : Math.min(at.length - 2, i + 1);
  const near = Math.abs(t - 0.5);
  const jx = points[j * 2 + 2] - points[j * 2];
  const jz = points[j * 2 + 3] - points[j * 2 + 1];
  const own = 1 / span;
  const other = near / (Math.hypot(jx, jz) || 1);
  const hx = dx * own * (1 - near) + jx * other;
  const hz = dz * own * (1 - near) + jz * other;
  const size = Math.hypot(hx, hz) || 1;
  out.dx = hx / size;
  out.dz = hz / size;
  return out;
}

/** The side of tile `a` that faces its neighbour `b`. */
export function sideTowards(width: number, a: number, b: number): number {
  const d = b - a;
  return d === -width ? 0 : d === 1 ? 1 : d === width ? 2 : 3;
}
