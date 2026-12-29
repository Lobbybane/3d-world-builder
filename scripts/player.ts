/** A simple automatic mayor. It builds a city the way a player would, using only commands. */
import { buildingType } from '../src/config/buildings.ts';
import { turnedSize } from '../src/sim/commands/building.ts';
import type { Command } from '../src/sim/commands/index.ts';
import { streetOnSide } from '../src/sim/roads.ts';
import type { Game } from '../src/sim/game.ts';

const WIDE = 7;
const DEEP = 5;

interface Cell {
  x: number;
  y: number;
  use: 0 | 1 | 2 | 3 | 4;
}

export class Mayor {
  private readonly game: Game;
  private readonly cells: Cell[] = [];
  /** Cells kept for services, and what is still to be placed in reach of each. */
  private readonly civic: { x: number; y: number; todo: string[] }[] = [];

  constructor(game: Game) {
    this.game = game;
    const { width, height } = game.world;
    for (let y = 2; y + DEEP < height - 1; y += DEEP) for (let x = 2; x + WIDE < width - 1; x += WIDE) if (this.dry(x, y)) this.cells.push({ x, y, use: 0 });
    const far = (c: Cell): number => Math.hypot(c.x + WIDE / 2 - width / 2, (c.y + DEEP / 2 - height / 2) * 1.1);
    this.cells.sort((a, b) => far(a) - far(b) || a.x - b.x || a.y - b.y);
  }

  private dry(x0: number, y0: number): boolean {
    const { world } = this.game;
    for (let y = y0; y <= y0 + DEEP; y++) for (let x = x0; x <= x0 + WIDE; x++) if (world.isWater(x, y)) return false;
    return true;
  }

  private run(command: Command): boolean {
    return this.game.run(command).ok;
  }

  private streets(c: Cell): boolean {
    const { world } = this.game;
    const ring: number[] = [];
    for (let x = c.x; x <= c.x + WIDE; x++) ring.push(world.index(x, c.y));
    for (let y = c.y + 1; y <= c.y + DEEP; y++) ring.push(world.index(c.x + WIDE, y));
    for (let x = c.x + WIDE - 1; x >= c.x; x--) ring.push(world.index(x, c.y + DEEP));
    for (let y = c.y + DEEP - 1; y > c.y; y--) ring.push(world.index(c.x, y));
    let ok = false;
    const legs = [ring.slice(0, WIDE + 1), ring.slice(WIDE, WIDE + DEEP + 1), ring.slice(WIDE + DEEP, WIDE * 2 + DEEP + 1), [...ring.slice(WIDE * 2 + DEEP), ring[0]]];
    for (const path of legs) ok = this.run({ type: 'placeRoad', path, kind: 1, bridge: 0 }) || ok;
    return ok || ring.some((i) => world.road[i] > 0);
  }

  /** Places a building wherever it first fits in the inside of a cell. */
  private place(id: string, c: { x: number; y: number }): boolean {
    for (let turn = 0; turn < 2; turn++) {
      const { w, h } = turnedSize(id, turn);
      for (const y of [c.y + 1, c.y + DEEP - h])
        for (let x = c.x + 1; x + w <= c.x + WIDE; x++) {
          const facing = turn === 1 ? 1 : y === c.y + 1 ? 2 : 0;
          if (y >= c.y + 1 && this.run({ type: 'placeBuilding', id, x, y, turn: facing, seed: 1 })) return true;
        }
    }
    return false;
  }

  private nextCell(use: Cell['use']): Cell | undefined {
    const used = this.cells.filter((c) => c.use !== 0);
    // Only next to what is already built, so that everything stays joined up.
    const beside = (c: Cell): boolean => used.some((u) => (u.y === c.y && Math.abs(u.x - c.x) === WIDE) || (u.x === c.x && Math.abs(u.y - c.y) === DEEP));
    const free = this.cells.filter((c) => c.use === 0 && (used.length === 0 || beside(c)));
    // Industry goes to the east edge of what is built, everything else as near the middle as it can.
    if (use === 3) {
      const near = free.slice(0, 14);
      return near.sort((a, b) => b.x - a.x)[0];
    }
    return free[0];
  }

  private open(use: 1 | 2 | 3): boolean {
    const c = this.nextCell(use);
    if (!c) return false;
    c.use = use;
    if (!this.streets(c)) return false;
    return this.run({ type: 'zone', x0: c.x + 1, y0: c.y + 1, x1: c.x + WIDE - 1, y1: c.y + DEEP - 1, zone: use });
  }

  private openCivic(): void {
    const c = this.nextCell(1);
    if (!c) return;
    c.use = 4;
    if (this.streets(c)) this.civic.push({ x: c.x, y: c.y, todo: ['fireStation', 'school', 'policeStation', 'clinic', 'smallPark', 'fountain', 'playground', 'smallPark'] });
  }

  /** Called once a month. */
  think(): void {
    const { world } = this.game;
    const budget = world.settings.money === 'budget';
    const spare = budget ? world.money : Infinity;
    if (world.tick === 0) {
      this.openCivic();
      this.place('windTurbine', this.civic[0]);
      for (const zone of [1, 1, 3, 2] as const) this.open(zone);
    }
    if (budget && world.money < 4000 && world.loans.length < 2) this.run({ type: 'loan', offer: 1 });
    const { stats, settings } = world;
    if (settings.utilities) {
      const late = world.tick > 0 ? 0.8 : 2;
      if (stats.powerUsed > stats.powerMade * late || stats.powerMade === 0) this.utility(spare > 12000 ? 'gasPowerStation' : 'powerPlant');
      if (stats.waterUsed > stats.waterMade * late || stats.waterMade === 0) this.utility('waterTower');
    }
    const people = stats.population;
    if (this.civic.length < 1 + Math.floor(people / 900)) this.openCivic();
    for (const site of this.civic) {
      const id = site.todo[0];
      if (!id || people < 100 * (9 - site.todo.length)) continue;
      if (budget && spare < buildingType(id).cost * 1.5 + 1500) continue;
      this.place(id, site);
      site.todo.shift();
      break;
    }
    const empty = [0, 0, 0, 0];
    for (let i = 0; i < world.size; i++) if (world.zone[i] && !world.buildingAt[i] && streetOnSide(world, i % world.width, Math.floor(i / world.width), 1, 1, 0) + streetOnSide(world, i % world.width, Math.floor(i / world.width), 1, 1, 2) > -2) empty[world.zone[i]]++;
    for (const zone of [1, 2, 3] as const) if (world.demand[zone] > 15 && empty[zone] < 12 && spare > 2500) this.open(zone);
  }

  private utility(id: string): void {
    // On the industrial side, away from homes.
    const sites = this.cells.filter((c) => c.use === 3 || c.use === 4);
    for (const c of sites.sort((a, b) => b.x - a.x)) if (this.place(id, c)) return;
    for (let k = 0; k < 8; k++) {
      const c = this.nextCell(3);
      if (!c) return;
      c.use = 4;
      if (this.streets(c) && this.place(id, c)) return;
    }
  }
}
