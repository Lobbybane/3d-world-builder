/** Paint and weariness for a building, as an instance colour. */
import { Color, Vector4 } from 'three';
import { WALL_PAINTS } from '../config/palette.ts';
import { hash } from '../sim/rng.ts';

const colors = WALL_PAINTS.map((p) => new Color(p));

/** `worn` runs from 0 (lived in) to 1 (empty and dark). */
export function paintFor(seed: number, worn = 0): Vector4 {
  const c = colors[hash(seed, 77) % colors.length];
  return new Vector4(c.r, c.g, c.b, 1 - worn);
}
