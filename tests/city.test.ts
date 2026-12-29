import { describe, expect, it } from 'vitest';
import { Mayor } from '../scripts/player.ts';
import { MONTH, YEAR } from '../src/config/balance.ts';
import { buildingType } from '../src/config/buildings.ts';
import { Game } from '../src/sim/game.ts';
import { factors } from '../src/sim/systems/wellbeing.ts';
import { ignite } from '../src/sim/systems/fires.ts';
import { createWorld } from '../src/sim/terrain.ts';
import { World, type Building } from '../src/sim/world.ts';

function plain(size = 32): Game {
  const w = new World({ width: size, height: size, seed: 1, terrain: 'flat' });
  w.corners.fill(1);
  return new Game(w);
}
const row = (g: Game, y: number, x0: number, x1: number): number[] => Array.from({ length: x1 - x0 + 1 }, (_, k) => g.world.index(x0 + k, y));
const street = (g: Game, y: number, x0: number, x1: number): boolean => g.run({ type: 'placeRoad', path: row(g, y, x0, x1), kind: 1, bridge: 0 }).ok;
const zone = (g: Game, z: number, x0: number, y0: number, x1: number, y1: number): boolean => g.run({ type: 'zone', zone: z, x0, y0, x1, y1 }).ok;
const put = (g: Game, id: string, x: number, y: number): boolean => g.run({ type: 'placeBuilding', id, x, y, turn: 0, seed: 1 }).ok;
const days = (g: Game, n: number): void => {
  for (let k = 0; k < n; k++) g.tick();
};
const grown = (g: Game): Building[] => [...g.world.buildings.values()].filter((b) => !b.placed);

/** A small town with everything it needs. */
function town(): Game {
  const g = plain();
  street(g, 10, 2, 28);
  zone(g, 1, 2, 11, 12, 12);
  zone(g, 2, 14, 11, 18, 12);
  zone(g, 3, 20, 11, 28, 12);
  put(g, 'powerPlant', 26, 8);
  put(g, 'waterTower', 24, 9);
  return g;
}

describe('growth', () => {
  it('waits for a road, power and water', () => {
    const g = plain();
    zone(g, 1, 2, 11, 12, 12);
    days(g, 60);
    expect(grown(g)).toHaveLength(0);
    street(g, 10, 2, 28);
    days(g, 60);
    expect(grown(g)).toHaveLength(0);
    put(g, 'powerPlant', 26, 8);
    days(g, 60);
    expect(grown(g)).toHaveLength(0);
    put(g, 'waterTower', 24, 9);
    days(g, 60);
    expect(grown(g).length).toBeGreaterThan(3);
  });

  it('needs no power or water once those are switched off', () => {
    const g = plain();
    g.run({ type: 'settings', change: { utilities: false } });
    street(g, 10, 2, 28);
    zone(g, 1, 2, 11, 12, 12);
    days(g, 60);
    expect(grown(g).length).toBeGreaterThan(3);
  });

  it('makes every zone grow, with residents and jobs, and faces buildings to the street', () => {
    const g = town();
    days(g, YEAR);
    expect(new Set(grown(g).map((b) => buildingType(b.type).zone))).toEqual(new Set([1, 2, 3]));
    expect(g.world.stats.population).toBeGreaterThan(60);
    expect(g.world.stats.jobs).toBeGreaterThan(30);
    for (const b of grown(g)) expect(b.turn).toBe(2);
  });

  it('stops homes when there are no jobs, unless demand is set to always high', () => {
    const run = (demand: 'real' | 'high'): number => {
      const g = plain();
      g.run({ type: 'settings', change: { utilities: false, demand } });
      street(g, 10, 1, 30);
      zone(g, 1, 1, 11, 30, 13);
      zone(g, 1, 1, 7, 30, 9);
      days(g, YEAR);
      return g.world.stats.population;
    };
    expect(run('high')).toBeGreaterThan(run('real') * 2);
  });

  it('builds grander where land is worth more', () => {
    const tierWith = (nice: boolean): number => {
      const g = plain(40);
      g.run({ type: 'settings', change: { demand: 'high', utilities: false, crime: false } });
      street(g, 20, 1, 38);
      zone(g, 1, 6, 21, 16, 22);
      if (nice) for (const [id, x, y] of [['cathedral', 17, 21], ['largePark', 3, 21], ['fireStation', 8, 18], ['policeStation', 11, 18], ['hospital', 16, 16], ['school', 13, 17]] as const) put(g, id, x, y);
      days(g, YEAR * 2);
      const list = grown(g);
      return list.reduce((n, b) => n + buildingType(b.type).tier!, 0) / list.length;
    };
    expect(tierWith(true)).toBeGreaterThan(tierWith(false) + 1.5);
  });

  it('keeps low-rise zones low', () => {
    const g = plain(40);
    g.run({ type: 'settings', change: { demand: 'high', utilities: false, crime: false } });
    street(g, 20, 1, 38);
    zone(g, 4, 6, 21, 16, 22);
    put(g, 'cathedral', 17, 21);
    put(g, 'townHall', 3, 21);
    days(g, YEAR * 2);
    expect(Math.max(...grown(g).map((b) => buildingType(b.type).tier!))).toBeLessThanOrEqual(3);
  });
});

describe('neglect and recovery', () => {
  it('empties buildings that lose their power, and fills them again', () => {
    const g = town();
    days(g, 200);
    expect(g.world.stats.population).toBeGreaterThan(20);
    g.run({ type: 'bulldoze', x0: 26, y0: 8, x1: 26, y1: 8 });
    const b = grown(g)[0];
    expect(factors(g.world, b).map((f) => f.need)).toContain('power');
    days(g, YEAR);
    expect(g.world.stats.population).toBe(0);
    expect(g.world.stats.abandoned).toBe(grown(g).length);
    put(g, 'powerPlant', 26, 8);
    days(g, YEAR);
    expect(g.world.stats.population).toBeGreaterThan(20);
    expect(g.world.stats.abandoned).toBe(0);
  });

  it('never changes a locked building or one placed by hand', () => {
    const g = plain();
    street(g, 10, 2, 28);
    put(g, 'house11a', 4, 11);
    zone(g, 1, 6, 11, 6, 11);
    const [b] = g.world.buildings.values();
    g.run({ type: 'changeBuilding', building: b.id, locked: true });
    days(g, YEAR);
    expect(b).toMatchObject({ type: 'house11a', abandoned: false });
    expect(g.world.buildings.get(b.id)).toBe(b);
  });

  it('puts fires out sooner near a fire station, and never starts them when switched off', () => {
    const length = (covered: boolean): number => {
      const g = town();
      if (covered) put(g, 'fireStation', 8, 8);
      days(g, 100);
      let total = 0;
      for (let k = 0; k < 12; k++) {
        const b = grown(g).find((c) => !c.burning && !c.abandoned)!;
        ignite(g.world, b);
        while (b.burning) {
          g.tick();
          total++;
        }
      }
      return total;
    };
    expect(length(true)).toBeLessThan(length(false) * 0.6);
    const g = town();
    g.run({ type: 'settings', change: { fire: false } });
    days(g, 100);
    ignite(g.world, grown(g)[0]);
    days(g, 2);
    expect(g.world.stats.burning).toBe(0);
  });

  it('changes a zone by clearing what no longer belongs', () => {
    const g = town();
    days(g, 200);
    zone(g, 3, 2, 11, 12, 12);
    days(g, 200);
    for (const b of grown(g)) if (b.x <= 12) expect(buildingType(b.type).zone).toBe(3);
  });
});

describe('services and surroundings', () => {
  it('covers along roads, not across country', () => {
    const g = plain(40);
    g.run({ type: 'settings', change: { utilities: false } });
    street(g, 10, 2, 30);
    street(g, 16, 2, 30);
    put(g, 'fireStation', 4, 11);
    const { world: w } = g;
    expect(w.fire[w.index(4, 10)]).toBeGreaterThan(80);
    expect(w.fire[w.index(4, 10)]).toBeGreaterThan(w.fire[w.index(14, 10)]);
    expect(w.fire[w.index(4, 16)]).toBe(0);
    expect(w.fire[w.index(29, 10)]).toBe(0);
  });

  it('hands power to the nearest first when there is not enough, and carries it along power lines', () => {
    const g = plain(40);
    street(g, 10, 2, 8);
    street(g, 10, 20, 28);
    put(g, 'dieselGenerator', 2, 11);
    const { world: w } = g;
    expect(w.power[w.index(8, 10)]).toBe(2);
    expect(w.power[w.index(20, 10)]).toBe(0);
    expect(g.run({ type: 'wire', path: row(g, 10, 9, 19) }).ok).toBe(true);
    expect(w.power[w.index(28, 10)]).toBe(2);
  });

  it('makes parks lift land value and industry lower it', () => {
    const value = (id: string | null): number => {
      const g = plain();
      if (id) put(g, id, 12, 12);
      days(g, 200);
      return g.world.landValue[g.world.index(11, 11)];
    };
    expect(value('largePark')).toBeGreaterThan(value(null) + 8);
    expect(value('powerPlant')).toBeLessThan(value(null) - 8);
  });

  it('switches pollution and crime off', () => {
    const g = town();
    days(g, 300);
    expect(Math.max(...g.world.pollution)).toBeGreaterThan(20);
    g.run({ type: 'settings', change: { pollution: false, crime: false } });
    expect(Math.max(...g.world.pollution, ...g.world.crime)).toBe(0);
  });
});

describe('money', () => {
  const rich = (): Game => {
    const g = plain();
    g.run({ type: 'settings', change: { money: 'budget' } });
    return g;
  };

  it('charges for building, refunds on undo, and says no when money runs out', () => {
    const g = rich();
    const before = g.world.money;
    put(g, 'fireStation', 4, 4);
    expect(g.world.money).toBe(before - 2500);
    g.undo();
    expect(g.world.money).toBe(before);
    expect(g.preview({ type: 'placeBuilding', id: 'fusionReactor', x: 4, y: 4, turn: 0, seed: 1 })).toMatchObject({ ok: false, reason: expect.stringContaining('Not enough money') });
  });

  it('costs nothing with unlimited money', () => {
    const g = plain();
    const before = g.world.money;
    put(g, 'fusionReactor', 4, 4);
    days(g, MONTH);
    expect(g.world.money).toBe(before);
  });

  it('lends money, takes it back monthly, and lets a city in debt recover', () => {
    const g = rich();
    street(g, 10, 2, 28);
    zone(g, 1, 2, 11, 12, 12);
    zone(g, 1, 2, 8, 12, 9);
    zone(g, 2, 14, 11, 18, 12);
    zone(g, 3, 20, 11, 28, 12);
    put(g, 'powerPlant', 26, 8);
    put(g, 'waterTower', 24, 9);
    const before = g.world.money;
    g.run({ type: 'loan', offer: 0 });
    expect(g.world.money).toBe(before + 10_000);
    days(g, YEAR);
    expect(g.world.loans[0].left).toBeLessThan(6000);
    g.world.money = -20_000;
    days(g, 90);
    expect(g.world.funding).toBeLessThan(100);
    expect(g.world.funding).toBeGreaterThanOrEqual(50);
    const low = g.world.money;
    days(g, YEAR);
    expect(g.world.money).toBeGreaterThan(low);
    g.run({ type: 'loan', offer: 1 });
    expect(g.world.money).toBeGreaterThan(0);
    days(g, 200);
    expect(g.world.funding).toBe(100);
  });
});

describe('time', () => {
  it('gives the same city for the same seed and commands', () => {
    const run = (): number => {
      const game = new Game(createWorld({ width: 48, height: 48, seed: 5, terrain: 'hills' }));
      const mayor = new Mayor(game);
      for (let t = 0; t < 400; t++) {
        if (t % MONTH === 0) mayor.think();
        game.tick();
      }
      expect(game.world.stats.population).toBeGreaterThan(300);
      return game.world.fingerprint();
    };
    expect(run()).toBe(run());
  });

  it('leaves neighbouring corners at most one level apart after a hilly city has grown', () => {
    const game = new Game(createWorld({ width: 48, height: 48, seed: 9, terrain: 'hills' }));
    const mayor = new Mayor(game);
    for (let t = 0; t < 700; t++) {
      if (t % MONTH === 0) mayor.think();
      game.tick();
    }
    const w = game.world;
    for (let y = 0; y <= 48; y++) for (let x = 0; x < 48; x++) expect(Math.abs(w.cornerLevel(x, y) - w.cornerLevel(x + 1, y))).toBeLessThanOrEqual(1);
  });

  it('undoes a zone together with what grew on it, but not what was there before', () => {
    const g = town();
    days(g, 100);
    const count = grown(g).filter((b) => b.x <= 12).length;
    zone(g, 1, 2, 8, 12, 9);
    days(g, 100);
    expect(grown(g).some((b) => b.y < 10)).toBe(true);
    g.undo();
    expect(grown(g).some((b) => b.y < 10)).toBe(false);
    expect(grown(g).filter((b) => b.x <= 12).length).toBeGreaterThanOrEqual(Math.min(3, count));
  });
});
