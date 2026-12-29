import { describe, expect, it } from 'vitest';
import type { Command } from '../src/sim/commands/index.ts';
import { Game } from '../src/sim/game.ts';
import { roadMask } from '../src/sim/network.ts';
import { imagine } from '../src/sim/plan.ts';
import { Rng } from '../src/sim/rng.ts';
import { createWorld } from '../src/sim/terrain.ts';
import { TERRAIN_TYPES, World } from '../src/sim/world.ts';

/** Level land, with a river of the given columns if asked. */
export function plain(size = 16, river: number[] = []): World {
  const w = new World({ width: size, height: size, seed: 1, terrain: 'flat' });
  w.corners.fill(1);
  for (let y = 0; y <= size; y++)
    for (const x of river) {
      w.corners[w.cornerIndex(x, y)] = -1;
      for (const s of [x - 1, x + 1]) if (!river.includes(s)) w.corners[w.cornerIndex(s, y)] = 0;
    }
  return w;
}
const line = (w: World, x0: number, y: number, x1: number): number[] => Array.from({ length: x1 - x0 + 1 }, (_, k) => w.index(x0 + k, y));
const road = (path: number[], bridge = 1): Command => ({ type: 'placeRoad', path, kind: 1, bridge });

function gentle(w: World): boolean {
  for (let y = 0; y < w.height; y++)
    for (let x = 0; x < w.width; x++) {
      const [a, b, c, d] = w.tileCorners(x, y);
      if (Math.max(Math.abs(a - b), Math.abs(b - c), Math.abs(c - d), Math.abs(d - a)) > 1) return false;
    }
  return true;
}

describe('roads', () => {
  it.each(Array.from({ length: 16 }, (_, m) => m))('picks the right piece for neighbour pattern %i', (mask) => {
    const w = plain(5);
    w.road[w.index(2, 2)] = 1;
    if (mask & 1) w.road[w.index(2, 1)] = 1;
    if (mask & 2) w.road[w.index(3, 2)] = 1;
    if (mask & 4) w.road[w.index(2, 3)] = 1;
    if (mask & 8) w.road[w.index(1, 2)] = 1;
    expect(roadMask(w, w.index(2, 2))).toBe(mask);
  });

  it('clears trees and joins up', () => {
    const w = plain();
    w.trees[w.index(4, 4)] = 3;
    const game = new Game(w);
    expect(game.run(road(line(w, 2, 4, 8))).ok).toBe(true);
    expect(w.trees[w.index(4, 4)]).toBe(0);
    expect(roadMask(w, w.index(4, 4))).toBe(10);
  });

  it('bridges water from bank to bank, and only in a straight line', () => {
    const w = plain(16, [7, 8, 9]);
    const game = new Game(w);
    expect(game.preview(road(line(w, 3, 5, 8)))).toMatchObject({ ok: false, reason: 'A bridge must start and end on land' });
    const bent = [...line(w, 3, 5, 8), w.index(8, 6), w.index(8, 7)];
    expect(game.preview(road(bent)).ok).toBe(false);
    const plan = game.run(road(line(w, 3, 5, 12), 4));
    expect(plan.ok).toBe(true);
    const decks = line(w, 3, 5, 12).filter((i) => w.bridge[i]);
    expect(decks.length).toBeGreaterThanOrEqual(2);
    for (const i of decks) expect(w.bridge[i]).toBe(1 + 4 * 2);
    expect(line(w, 3, 5, 12).every((i) => w.road[i] === 1)).toBe(true);
    expect(gentle(w)).toBe(true);
    // Alongside a bridge nothing connects.
    expect(roadMask(w, decks[0])).toBe(10);
  });

  it('removes a whole bridge at once', () => {
    const w = plain(16, [7, 8, 9]);
    const game = new Game(w);
    game.run(road(line(w, 3, 5, 12)));
    const deck = line(w, 3, 5, 12).find((i) => w.bridge[i])!;
    game.run({ type: 'bulldoze', x0: deck % 16, y0: 5, x1: deck % 16, y1: 5 });
    expect(line(w, 3, 5, 12).some((i) => w.bridge[i])).toBe(false);
    expect(w.road[w.index(3, 5)]).toBe(1);
  });

  it('runs along a shore on filled ground instead of asking for a bridge', () => {
    const w = plain(16, [7, 8, 9]);
    const path = Array.from({ length: 8 }, (_, k) => w.index(6, 3 + k));
    expect(new Game(w).run(road(path)).ok).toBe(true);
    expect(path.some((i) => w.bridge[i])).toBe(false);
    expect(path.every((i) => !w.isWater(i % 16, Math.floor(i / 16)))).toBe(true);
  });
});

describe.each(TERRAIN_TYPES)('any drag on %s land', (terrain) => {
  it('keeps the land gentle, previews truthfully, and undoes exactly', () => {
    const world = createWorld({ width: 48, height: 48, seed: 11, terrain });
    const game = new Game(world);
    const rng = new Rng(5);
    const states: number[] = [];
    let built = 0;
    for (let n = 0; n < 60; n++) {
      const from = { x: rng.int(48), y: rng.int(48) };
      const to = { x: Math.max(0, Math.min(47, from.x + rng.int(25) - 12)), y: Math.max(0, Math.min(47, from.y + rng.int(25) - 12)) };
      const path = [world.index(from.x, from.y)];
      let { x, y } = from;
      while (x !== to.x) path.push(world.index((x += Math.sign(to.x - x)), y));
      while (y !== to.y) path.push(world.index(x, (y += Math.sign(to.y - y))));
      const command: Command = n % 7 === 6 ? { type: 'bulldoze', x0: from.x, y0: from.y, x1: from.x + 3, y1: from.y + 3 } : road(path, n % 10);
      const before = world.fingerprint();
      const plan = game.preview(command);
      expect(world.fingerprint()).toBe(before);
      const dream = imagine(world, plan);
      if (!game.run(command).ok) {
        expect(plan.reason).toBeTruthy();
        continue;
      }
      built++;
      expect([...dream.corners]).toEqual([...world.corners]);
      expect([...dream.road]).toEqual([...world.road]);
      expect(gentle(world)).toBe(true);
      if (world.fingerprint() !== before) states.push(before);
    }
    expect(built).toBeGreaterThan(terrain === 'islands' ? 8 : 25);
    while (states.length) {
      expect(game.undo()).toBe(true);
      expect(world.fingerprint()).toBe(states.pop());
    }
    expect(game.canUndo).toBe(false);
  });
});
