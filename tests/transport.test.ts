import { describe, expect, it } from 'vitest';
import { controlAt, motorwayMask, railMask, roadMask } from '../src/sim/network.ts';
import { network, shortestWay } from '../src/sim/roads.ts';
import { Game } from '../src/sim/game.ts';
import type { Command } from '../src/sim/commands/index.ts';
import { World } from '../src/sim/world.ts';

const SIZE = 30;
const make = (): Game => new Game(new World({ width: SIZE, height: SIZE, seed: 1, terrain: 'flat' }));
const at = (x: number, y: number): number => y * SIZE + x;
const line = (x0: number, y0: number, x1: number, y1: number): number[] => {
  const path = [at(x0, y0)];
  while (x0 !== x1 || y0 !== y1) {
    x0 += Math.sign(x1 - x0);
    y0 += Math.sign(y1 - y0);
    path.push(at(x0, y0));
  }
  return path;
};
const road = (...p: Parameters<typeof line>): Command => ({ type: 'placeRoad', path: line(...p), kind: 1, bridge: 0 });
const ok = (g: Game, c: Command): void => {
  const plan = g.run(c);
  expect(plan.ok, plan.reason).toBe(true);
};
const no = (g: Game, c: Command, reason: RegExp): void => expect(g.preview(c).reason).toMatch(reason);

describe('motorways', () => {
  it('are two tiles wide and joined only by roads that run into them', () => {
    const g = make();
    ok(g, { type: 'motorway', path: line(2, 10, 20, 10) });
    expect(g.world.road[at(5, 11)]).toBe(2);
    expect(motorwayMask(g.world, at(5, 10))).toBe(14);
    ok(g, road(8, 4, 8, 9));
    expect(roadMask(g.world, at(8, 9))).toBe(5);
    // A road alongside stays apart.
    ok(g, road(12, 9, 18, 9));
    expect(roadMask(g.world, at(15, 9))).toBe(10);
    expect(shortestWay(g.world, at(8, 4), at(3, 10))).not.toBeNull();
    expect(shortestWay(g.world, at(8, 4), at(15, 9))).toBeNull();
  });
  it('carry far more than a street, turn corners, and undo cleanly', () => {
    const g = make();
    const before = g.world.fingerprint();
    ok(g, { type: 'motorway', path: [...line(2, 10, 10, 10), ...line(10, 11, 10, 18)] });
    const { capacity } = network(g.world);
    expect(capacity[at(4, 10)]).toBeGreaterThan(3000);
    expect(motorwayMask(g.world, at(10, 11))).toBe(15);
    expect(g.undo()).toBe(true);
    expect(g.world.fingerprint()).toBe(before);
  });
  it('stay on the map and off the water', () => {
    const g = make();
    no(g, { type: 'motorway', path: line(2, SIZE - 1, 9, SIZE - 1) }, /two tiles wide/);
    for (const c of [0, 1]) for (let x = 5; x < 9; x++) g.world.corners[(11 + c) * (SIZE + 1) + x] = -1;
    no(g, { type: 'motorway', path: line(2, 10, 14, 10) }, /need land/);
  });
});

describe('rail', () => {
  it('crosses a straight road squarely and nothing else', () => {
    const g = make();
    ok(g, road(10, 2, 10, 20));
    ok(g, { type: 'rail', path: line(4, 8, 16, 8) });
    expect(railMask(g.world, at(10, 8))).toBe(10);
    expect(roadMask(g.world, at(10, 8))).toBe(5);
    no(g, { type: 'rail', path: line(10, 10, 10, 15) }, /right angle/);
    no(g, road(11, 8, 11, 14), /right angle/);
    // No second road tight against the crossing.
    no(g, road(11, 4, 11, 12), /right angle/);
    ok(g, road(14, 4, 14, 12));
  });
  it('has stations that stand along the track and link up', () => {
    const g = make();
    ok(g, { type: 'rail', path: line(8, 2, 8, 24) });
    ok(g, { type: 'placeBuilding', id: 'station', x: 8, y: 5, turn: 0, seed: 1 });
    ok(g, { type: 'placeBuilding', id: 'station', x: 8, y: 20, turn: 2, seed: 1 });
    expect([...g.world.buildings.values()].map((b) => b.turn % 2)).toEqual([1, 1]);
    expect(railMask(g.world, at(8, 5))).toBe(5);
    // Track cannot leave a station sideways.
    no(g, { type: 'rail', path: line(8, 5, 12, 5) }, /building/);
    ok(g, { type: 'rail', path: line(8, 10, 12, 10) });
    no(g, { type: 'placeBuilding', id: 'station', x: 8, y: 10, turn: 0, seed: 1 }, /straight track/);
  });
});

describe('traffic control', () => {
  it('goes where it fits and stops working when the roads change', () => {
    const g = make();
    ok(g, road(4, 10, 20, 10));
    no(g, { type: 'junction', tile: at(10, 10), style: 1 }, /three or four/);
    ok(g, { type: 'junction', tile: at(10, 10), style: 3 });
    ok(g, road(10, 4, 10, 16));
    expect(controlAt(g.world, at(10, 10))).toBe(0);
    const plain = network(g.world).capacity[at(10, 10)];
    ok(g, { type: 'junction', tile: at(10, 10), style: 2 });
    expect(network(g.world).capacity[at(10, 10)]).toBeGreaterThan(plain * 1.5);
    no(g, { type: 'junction', tile: at(12, 10), style: 2 }, /three or four/);
    ok(g, { type: 'junction', tile: at(10, 10), style: 0 });
  });
});
