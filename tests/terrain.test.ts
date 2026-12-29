import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/sim/terrain.ts';
import { TERRAIN_TYPES } from '../src/sim/world.ts';

const make = (terrain: (typeof TERRAIN_TYPES)[number], seed = 7, width = 64, height = 64) => createWorld({ width, height, seed, terrain });

describe.each(TERRAIN_TYPES)('%s map', (terrain) => {
  it('is the same every time for one seed, and different for another', () => {
    expect(make(terrain).fingerprint()).toBe(make(terrain).fingerprint());
    expect(make(terrain).fingerprint()).not.toBe(make(terrain, 8).fingerprint());
  });

  it.each([1, 7, 42, 99, 1234])('is gentle, dry-footed and buildable with seed %i', (seed) => {
    const w = make(terrain, seed);
    let flat = 0;
    for (let y = 0; y < w.height; y++)
      for (let x = 0; x < w.width; x++) {
        const [a, b, c, d] = w.tileCorners(x, y);
        expect(Math.max(Math.abs(a - b), Math.abs(b - c), Math.abs(c - d), Math.abs(d - a))).toBeLessThanOrEqual(1);
        if (w.isWater(x, y)) expect(w.trees[w.index(x, y)]).toBe(0);
        else if (w.isFlat(x, y)) flat++;
      }
    expect(flat).toBeGreaterThan(w.size * 0.25);
  });

  it('works at any size, square or not', () => {
    const w = make(terrain, 3, 96, 48);
    expect(w.corners.length).toBe(97 * 49);
    expect(new Set(w.corners).size).toBeGreaterThan(1);
  });
});
