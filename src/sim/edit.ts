/** Records what a player's action changes, so it can be undone without rewinding time. */
import { buildingType } from '../config/buildings.ts';
import { zoneKind, type Building, type EditLayer, type World } from './world.ts';

interface Cell {
  before: number;
  after: number;
}

export class Edit {
  readonly world: World;
  private readonly cells = new Map<EditLayer, Map<number, Cell>>();
  private readonly added = new Map<number, Building>();
  private readonly removed = new Map<number, Building>();
  private readonly altered = new Map<number, { before: Partial<Building>; after: Partial<Building> }>();
  cost = 0;

  constructor(world: World) {
    this.world = world;
  }

  get empty(): boolean {
    return this.cells.size + this.added.size + this.removed.size + this.altered.size === 0;
  }

  set(layer: EditLayer, index: number, value: number): void {
    const before = this.world[layer][index];
    if (before === value) return;
    let cells = this.cells.get(layer);
    if (!cells) this.cells.set(layer, (cells = new Map()));
    const cell = cells.get(index);
    if (cell) cell.after = value;
    else cells.set(index, { before, after: value });
    write(this.world, layer, index, value);
  }

  pay(cost: number): void {
    this.cost += cost;
    this.world.money -= cost;
    this.world.ledger.building -= cost;
  }

  addBuilding(b: Building): void {
    this.world.addBuilding(b);
    this.added.set(b.id, b);
  }

  removeBuilding(id: number): void {
    const b = this.world.buildings.get(id);
    if (!b) return;
    this.world.removeBuilding(id);
    if (!this.added.delete(id)) this.removed.set(id, b);
  }

  alter(id: number, after: Partial<Building>): void {
    const b = this.world.buildings.get(id);
    if (!b) return;
    const before = Object.fromEntries(Object.keys(after).map((k) => [k, b[k as keyof Building]])) as Partial<Building>;
    const known = this.altered.get(id);
    if (known) {
      known.before = { ...before, ...known.before };
      Object.assign(known.after, after);
    } else this.altered.set(id, { before, after: { ...after } });
    Object.assign(b, after);
    this.world.changes.buildings.add(id);
  }

  /** Puts back what this edit changed, leaving alone anything that has changed again since. */
  revert(): void {
    const { world } = this;
    for (const [id] of this.added) world.removeBuilding(id);
    for (const [id, { before }] of this.altered) {
      const b = world.buildings.get(id);
      if (b) Object.assign(b, before);
      world.changes.buildings.add(id);
    }
    const grown = new Set<number>();
    for (const [layer, cells] of this.cells)
      for (const [i, cell] of cells) {
        if (world[layer][i] !== cell.after) continue;
        write(world, layer, i, cell.before);
        // Something may have been built on ground that is now a road, a wood or no longer zoned.
        const there = world.buildings.get(world.buildingAt[i]);
        const suits = layer === 'zone' && there && buildingType(there.type).zone === zoneKind(cell.before);
        if (layer !== 'corners' && there && !suits) grown.add(there.id);
      }
    // Ground put back to a slope no longer holds a building that has grown there since.
    for (const c of this.cells.get('corners')?.keys() ?? []) {
      const cx = c % (world.width + 1);
      const cy = Math.floor(c / (world.width + 1));
      for (let y = cy - 1; y <= cy; y++)
        for (let x = cx - 1; x <= cx; x++)
          if (world.inside(x, y) && world.buildingAt[world.index(x, y)] && !world.isFlat(x, y)) grown.add(world.buildingAt[world.index(x, y)]);
    }
    for (const id of grown) if (!world.buildings.get(id)?.placed) world.removeBuilding(id);
    for (const [, b] of this.removed) {
      const free = [...world.tilesOf(b)].every((i) => !world.buildingAt[i] && !world.road[i] && !world.rail[i]);
      if (free) world.addBuilding(b);
    }
    world.money += this.cost;
    world.ledger.building += this.cost;
  }
}

function write(world: World, layer: EditLayer, index: number, value: number): void {
  world[layer][index] = value;
  if (layer === 'corners') world.touchCorner(index % (world.width + 1), Math.floor(index / (world.width + 1)));
  else world.changes.tiles.add(index);
  if (layer === 'road' || layer === 'bridge' || layer === 'junction' || layer === 'rail') world.roadVersion++;
}
