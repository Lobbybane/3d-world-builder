import { describe, expect, it } from 'vitest';
import { SAVE_VERSION, SaveError, openSnapshot, takeSnapshot, upgrade, type Snapshot } from '../src/save/snapshot.ts';
import { MONTH } from '../src/config/balance.ts';
import { DEFAULT_SETTINGS } from '../src/sim/settings.ts';
import { Game } from '../src/sim/game.ts';
import { createWorld } from '../src/sim/terrain.ts';
import { Mayor } from '../scripts/player.ts';

function town(days = 400): Game {
  const game = new Game(createWorld({ width: 48, height: 48, seed: 3, terrain: 'flat' }));
  const mayor = new Mayor(game);
  for (let d = 0; d < days; d++) {
    if (d % MONTH === 0) mayor.think();
    game.tick();
  }
  return game;
}
const through = (s: Snapshot): Snapshot => JSON.parse(JSON.stringify(s)) as Snapshot;

describe('saved cities', () => {
  const game = town();
  const saved = through(takeSnapshot(game.world, 'Rosewick'));

  it('come back exactly as they were', () => {
    expect(game.world.stats.population).toBeGreaterThan(50);
    const { world, name } = openSnapshot(through(saved));
    expect(name).toBe('Rosewick');
    expect(world.fingerprint()).toBe(game.world.fingerprint());
    for (const key of ['settings', 'taxes', 'loans', 'ledger', 'lastLedger', 'history', 'funding', 'demand', 'stats', 'tripCursor', 'nextBuilding'] as const) expect(world[key], key).toEqual(game.world[key]);
    expect([...world.buildings.values()]).toEqual([...game.world.buildings.values()]);
    expect(new Game(world, true).world.fingerprint()).toBe(game.world.fingerprint());
  });

  it('carry on growing after loading', () => {
    const a = new Game(openSnapshot(through(saved)).world, true);
    const b = new Game(openSnapshot(through(saved)).world, true);
    for (let d = 0; d < 200; d++) {
      a.tick();
      b.tick();
    }
    expect(a.world.fingerprint()).toBe(b.world.fingerprint());
    expect(a.world.stats.population).toBeGreaterThan(game.world.stats.population * 0.8);
  });

  it('do not change when the city goes on', () => {
    const g = town(5);
    const shot = takeSnapshot(g.world, 'A');
    const copy = JSON.stringify(shot);
    for (let d = 0; d < 60; d++) g.tick();
    expect(JSON.stringify(shot)).toBe(copy);
  });

  it('get today\'s defaults for settings they do not know', () => {
    const old = through(saved) as unknown as { settings: Record<string, unknown> };
    old.settings = { money: 'budget', weather: 'hail' };
    expect(openSnapshot(old).world.settings).toEqual({ ...DEFAULT_SETTINGS, money: 'budget' });
  });

  it('are brought up to date one version at a time', () => {
    const steps = { 1: (d: Record<string, unknown>) => ({ ...d, a: 1 }), 2: (d: Record<string, unknown>) => ({ ...d, b: Number(d['a']) + 1 }) };
    expect(upgrade({ version: 1 }, steps, 3)).toEqual({ version: 3, a: 1, b: 2 });
    expect(() => upgrade({ version: 1 }, {}, 3)).toThrow(SaveError);
  });

  const broken: [string, (s: Snapshot) => unknown][] = [
    ['This is not a city file', () => 'hello'],
    ['This is not a city file', () => ({ format: 'other' })],
    ['newer version', (s) => ({ ...s, version: SAVE_VERSION + 1 })],
    ['damaged', (s) => ({ ...s, version: 'x' })],
    ['damaged', (s) => ({ ...s, width: 1e6 })],
    ['damaged', (s) => ({ ...s, layers: { ...s.layers, road: 'AAAA' } })],
    ['damaged', (s) => ({ ...s, layers: null })],
    ['damaged', (s) => ({ ...s, buildings: 3 })],
  ];
  it.each(broken)('are refused with a clear reason: %s', (reason, damage) => {
    expect(() => openSnapshot(damage(through(saved)))).toThrow(SaveError);
    expect(() => openSnapshot(damage(through(saved)))).toThrow(reason);
  });

  it('leave out buildings that cannot be there', () => {
    const s = through(saved);
    const n = s.buildings.length;
    s.buildings.push({ ...s.buildings[0], id: 90001 }, { ...s.buildings[0], id: 90002, type: 'castleOfDoom' }, { ...s.buildings[0], id: 90003, x: 500 });
    expect(openSnapshot(s).world.buildings.size).toBe(n);
  });

  it('keep strange tile values from breaking the picture', () => {
    const s = through(saved);
    s.layers['trees'] = Buffer.alloc(48 * 48, 200).toString('base64');
    expect(Math.max(...openSnapshot(s).world.trees)).toBeLessThanOrEqual(8);
  });
});
