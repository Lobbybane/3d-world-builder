import { describe, expect, it } from 'vitest';
import { COSTS } from '../src/config/costs.ts';
import { MAX_LEVEL, MIN_LEVEL } from '../src/config/scale.ts';
import { brushTiles } from '../src/sim/commands/land.ts';
import { Game } from '../src/sim/game.ts';
import { Rng } from '../src/sim/rng.ts';
import { createWorld } from '../src/sim/terrain.ts';
import { TERRAIN_TYPES, World } from '../src/sim/world.ts';

function plain(size = 24): World {
  const w = new World({ width: size, height: size, seed: 1, terrain: 'flat' });
  w.corners.fill(1);
  return w;
}
function steepest(w: World): number {
  let most = 0;
  for (let y = 0; y <= w.height; y++)
    for (let x = 0; x <= w.width; x++) {
      if (x < w.width) most = Math.max(most, Math.abs(w.cornerLevel(x, y) - w.cornerLevel(x + 1, y)));
      if (y < w.height) most = Math.max(most, Math.abs(w.cornerLevel(x, y) - w.cornerLevel(x, y + 1)));
    }
  return most;
}

describe('shaping land', () => {
  it('has round brushes in every size, cut at the edge of the map', () => {
    const w = plain();
    expect([1, 3, 5, 9].map((size) => brushTiles(w, { x: 12, y: 12, size }).length)).toEqual([1, 9, 21, 69]);
    expect(brushTiles(w, { x: 0, y: 0, size: 3 })).toHaveLength(4);
  });

  it('raises a tile to a level, with the land round it following in single steps', () => {
    const g = new Game(plain());
    expect(g.run({ type: 'land', x: 10, y: 10, size: 1, way: 'raise', level: 4 }).ok).toBe(true);
    expect(g.world.tileCorners(10, 10)).toEqual([4, 4, 4, 4]);
    expect(g.world.cornerLevel(9, 10)).toBe(3);
    expect(g.world.cornerLevel(7, 10)).toBe(1);
    expect(steepest(g.world)).toBe(1);
  });

  it('digs water and fills it in again', () => {
    const g = new Game(plain());
    g.run({ type: 'land', x: 10, y: 10, size: 5, way: 'lower', level: -2 });
    expect(g.world.isWater(10, 10)).toBe(true);
    expect(steepest(g.world)).toBe(1);
    g.run({ type: 'land', x: 10, y: 10, size: 9, way: 'raise', level: 1 });
    expect([...g.world.corners].every((v) => v === 1)).toBe(true);
  });

  it('never moves the ground under roads and buildings', () => {
    const g = new Game(plain());
    g.run({ type: 'placeRoad', path: [5, 6, 7, 8, 9, 10].map((x) => g.world.index(x, 10)), kind: 1, bridge: 1 });
    g.run({ type: 'land', x: 7, y: 13, size: 5, way: 'raise', level: 9 });
    for (let x = 5; x <= 11; x++) expect([g.world.cornerLevel(x, 10), g.world.cornerLevel(x, 11)]).toEqual([1, 1]);
    expect(g.world.cornerLevel(8, 14)).toBe(4);
    expect(steepest(g.world)).toBe(1);
    const stuck = g.preview({ type: 'land', x: 7, y: 10, size: 1, way: 'lower', level: 0 });
    expect(stuck.ok ? '' : stuck.reason).toBe('Roads and buildings hold the ground here');
  });

  it('drowns trees and zones that end up under water, and undo brings everything back', () => {
    const g = new Game(plain());
    g.run({ type: 'trees', x: 10, y: 10, size: 5, species: 2 });
    const before = g.world.fingerprint();
    expect(g.world.trees[g.world.index(10, 10)] + g.world.trees[g.world.index(9, 10)] + g.world.trees[g.world.index(10, 9)]).toBeGreaterThan(0);
    g.run({ type: 'land', x: 10, y: 10, size: 3, way: 'lower', level: -2 });
    for (let i = 0; i < g.world.size; i++) if (g.world.isWater(i % 24, Math.floor(i / 24))) expect(g.world.trees[i]).toBe(0);
    g.undo();
    expect(g.world.fingerprint()).toBe(before);
  });

  it('stays gentle and within bounds whatever is painted', () => {
    for (const terrain of TERRAIN_TYPES) {
      const g = new Game(createWorld({ width: 48, height: 40, seed: 5, terrain }));
      const start = g.world.fingerprint();
      const rng = new Rng(9);
      const roll = (n: number): number => Math.floor(rng.float() * n);
      let done = 0;
      for (let k = 0; k < 120; k++) {
        const way = (['raise', 'lower', 'level'] as const)[roll(3)];
        if (g.run({ type: 'land', x: roll(48), y: roll(40), size: [1, 3, 5, 9][roll(4)], way, level: MIN_LEVEL + roll(MAX_LEVEL - MIN_LEVEL + 1) }).ok) done++;
      }
      expect(done).toBeGreaterThan(60);
      expect(steepest(g.world)).toBeLessThanOrEqual(1);
      expect(Math.min(...g.world.corners)).toBeGreaterThanOrEqual(MIN_LEVEL);
      expect(Math.max(...g.world.corners)).toBeLessThanOrEqual(MAX_LEVEL);
      while (g.undo());
      expect(g.world.fingerprint()).toBe(start);
    }
  });

  it('costs money only for what changes', () => {
    const g = new Game(plain());
    const up = g.preview({ type: 'land', x: 10, y: 10, size: 1, way: 'raise', level: 2 });
    expect(up.ok && up.cost).toBe(4 * COSTS.landPerCorner);
    expect(g.preview({ type: 'land', x: 10, y: 10, size: 1, way: 'raise', level: 1 }).ok).toBe(false);
  });
});

describe('planting trees', () => {
  it('fills a single tile, and leaves clearings under a wide brush', () => {
    const g = new Game(plain());
    g.run({ type: 'trees', x: 3, y: 3, size: 1, species: 4 });
    expect(g.world.trees[g.world.index(3, 3)]).toBe(4);
    g.run({ type: 'trees', x: 14, y: 14, size: 9, species: 0 });
    const planted = brushTiles(g.world, { x: 14, y: 14, size: 9 }).map((i) => g.world.trees[i]).filter(Boolean);
    expect(planted.length).toBeGreaterThan(35);
    expect(planted.length).toBeLessThan(66);
    expect(new Set(planted).size).toBeGreaterThan(4);
  });

  it('keeps off roads and water, and clears only trees', () => {
    const g = new Game(plain());
    const path = [8, 9, 10, 11].map((x) => g.world.index(x, 10));
    g.run({ type: 'placeRoad', path, kind: 1, bridge: 1 });
    g.run({ type: 'trees', x: 10, y: 10, size: 5, species: 1 });
    expect(path.every((i) => g.world.trees[i] === 0)).toBe(true);
    g.run({ type: 'trees', x: 10, y: 10, size: 9, species: -1 });
    expect(g.world.trees.every((t) => t === 0)).toBe(true);
    expect(path.every((i) => g.world.road[i] === 1)).toBe(true);
  });
});
