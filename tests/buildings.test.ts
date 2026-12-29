import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILDINGS, buildingType, grownTypes } from '../src/config/buildings.ts';
import type { Command } from '../src/sim/commands/index.ts';
import { Game } from '../src/sim/game.ts';
import { createWorld } from '../src/sim/terrain.ts';
import { World } from '../src/sim/world.ts';

const manifest = JSON.parse(readFileSync('public/models/manifest.json', 'utf8')) as { models: Record<string, { footprint: [number, number]; file: string }> };

function plain(size = 24): World {
  const w = new World({ width: size, height: size, seed: 1, terrain: 'flat' });
  w.corners.fill(1);
  return w;
}
const place = (id: string, x: number, y: number, turn = 0): Command => ({ type: 'placeBuilding', id, x, y, turn, seed: 3 });

describe('catalogue', () => {
  it.each([...BUILDINGS.values()])('$id has its model, icon and size right', (t) => {
    const entry = manifest.models[t.model];
    expect(entry, t.model).toBeDefined();
    expect(entry.footprint).toEqual([t.w, t.h]);
    expect(existsSync(`public/models/${entry.file}`)).toBe(true);
    expect(existsSync(`public/icons/${t.zone ? `buildings/${t.id}` : t.id}.webp`)).toBe(true);
    expect(t.cost).toBeGreaterThan(0);
  });

  it('covers every building model except rubble and the turned station', () => {
    const used = new Set([...BUILDINGS.values()].map((t) => t.model));
    const missing = Object.keys(manifest.models).filter((m) => m.startsWith('buildings/') && !used.has(m));
    expect(missing.sort()).toEqual(['buildings/rubble_l1_1x1_a', 'buildings/station_l1_1x1_y']);
  });

  it('has at least four looks for each zone and size', () => {
    for (const zone of [1, 2, 3]) for (const size of [1, 2, 3]) expect(grownTypes(zone, size).length).toBeGreaterThanOrEqual(4);
  });
});

describe('placing by hand', () => {
  it('turns the footprint, blocks overlaps and undoes', () => {
    const w = plain();
    const game = new Game(w);
    const before = w.fingerprint();
    expect(game.run(place('courthouse', 2, 2, 1)).ok).toBe(true);
    const b = [...w.buildings.values()][0];
    expect([b.w, b.h]).toEqual([2, 3]);
    expect(w.buildingAt[w.index(3, 4)]).toBe(b.id);
    expect(game.preview(place('clinic', 3, 4))).toMatchObject({ ok: false, reason: 'Another building is in the way' });
    expect(game.preview(place('footballStadium', 20, 2))).toMatchObject({ ok: false, reason: 'It does not fit on the map' });
    expect(game.preview(place('tidalPowerStation', 10, 10))).toMatchObject({ ok: false, reason: 'It must stand beside water' });
    game.run({ type: 'changeBuilding', building: b.id, turn: 3, locked: true });
    expect(b).toMatchObject({ turn: 3, locked: true });
    expect(game.run({ type: 'bulldoze', x0: 2, y0: 2, x1: 2, y1: 2 }).ok).toBe(false);
    game.undo();
    expect(b.locked).toBe(false);
    game.run({ type: 'bulldoze', x0: 2, y0: 2, x1: 2, y1: 2 });
    expect(w.buildings.size).toBe(0);
    game.undo();
    expect(w.buildingAt[w.index(3, 4)]).toBe(b.id);
    game.undo();
    expect(w.fingerprint()).toBe(before);
  });

  it('levels the plot on hills and keeps the land gentle', () => {
    const w = createWorld({ width: 48, height: 48, seed: 1, terrain: 'hills' });
    const game = new Game(w);
    let placed = 0;
    for (let y = 1; y < 44; y += 5) for (let x = 1; x < 44; x += 5) if (game.run(place('school', x, y)).ok) placed++;
    expect(placed).toBeGreaterThan(45);
    for (const b of w.buildings.values()) for (const i of w.tilesOf(b)) expect(w.isFlat(i % 48, Math.floor(i / 48))).toBe(true);
    for (let y = 0; y <= 48; y++) for (let x = 0; x < 48; x++) expect(Math.abs(w.cornerLevel(x, y) - w.cornerLevel(x + 1, y))).toBeLessThanOrEqual(1);
  });

  it('only swaps a building for one of the same size', () => {
    const w = plain();
    const game = new Game(w);
    game.run(place('house11a', 2, 2));
    const [b] = w.buildings.values();
    expect(game.run({ type: 'changeBuilding', building: b.id, id: 'tower31a' }).ok).toBe(true);
    expect(buildingType(b.type).name).toBe('Skyscraper');
    expect(game.run({ type: 'changeBuilding', building: b.id, id: 'mall13a' }).ok).toBe(false);
  });
});
