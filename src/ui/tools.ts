/** What each tool does with the pointer: turns drags and clicks into commands. */
import { Color } from 'three';
import { PALETTE } from '../config/palette.ts';
import type { CityView } from '../render/cityView.ts';
import type { ToolPointer } from '../render/input.ts';
import type { GhostBuilding } from '../render/preview.ts';
import type { Command } from '../sim/commands/index.ts';
import type { Game } from '../sim/game.ts';
import type { Plan } from '../sim/plan.ts';
import { el } from './dom.ts';

export interface Tile {
  x: number;
  y: number;
}

export interface Drag {
  from: Tile;
  to: Tile;
  /** Whether the drag first set off north-south. */
  tall: boolean;
  /** Fraction across the tile under the pointer, for tools that care about edges. */
  dragging: boolean;
}

export interface Tool {
  id: string;
  name: string;
  icon: string;
  /** One line under the toolbar saying how to use it. */
  hint: string;
  /** The command for what the pointer has covered so far. */
  command(drag: Drag, game: Game): Command | null;
  /** Called when the button goes down, before the first command of a stroke. */
  begin?(tile: Tile, game: Game): void;
  /** Repeats while the button is held, like a brush. */
  brush?: boolean;
  /** Preview colour instead of green. */
  color?: string;
  /** Extra settings shown beside the tool. */
  options?: ToolOption[];
  /** Buttons with keys that work while this tool is active. */
  actions?: { name: string; key: string; code: string; run(): void }[];
  /** Heading it is listed under. */
  section?: string;
  /** Facts shown beside the tool. */
  about?: string;
  price?: number;
  ghost?(drag: Drag): GhostBuilding;
}

export interface ToolOption {
  label: string;
  choices: { id: string; name: string; icon?: string; swatch?: string }[];
  get(): string;
  set(id: string): void;
}

/** Tiles from one to another along two straight legs. */
export function elbow(width: number, drag: Drag): number[] {
  const { from, to, tall } = drag;
  const path: number[] = [];
  let { x, y } = from;
  const go = (vertical: boolean): void => {
    while (vertical ? y !== to.y : x !== to.x) {
      if (vertical) y += Math.sign(to.y - y);
      else x += Math.sign(to.x - x);
      path.push(y * width + x);
    }
  };
  path.push(y * width + x);
  go(tall);
  go(!tall);
  return path;
}

export class ToolController implements ToolPointer {
  private readonly game: () => Game;
  private readonly view: CityView;
  private readonly label = el('div', { class: 'cursor-note', attr: { role: 'status' } });
  private drag: Drag | null = null;
  private last = '';
  private stroke = 1;
  private at = { x: 0, y: 0 };
  tool: Tool | null = null;
  /** Tells the rest of the interface about changes. */
  onChange: () => void = () => {};
  onPick: (tool: Tool | null) => void = () => {};
  onDone: (command: Command, plan: Plan) => void = () => {};
  onRefused: () => void = () => {};
  onInspect: (tile: Tile | null) => void = () => {};
  /** Whether prices matter. */
  showCost: () => boolean = () => false;

  constructor(parent: HTMLElement, view: CityView, game: () => Game) {
    this.view = view;
    this.game = game;
    this.label.hidden = true;
    parent.append(this.label);
  }

  active(): boolean {
    return this.tool !== null;
  }

  pick(tool: Tool | null): void {
    this.tool = tool;
    this.drag = null;
    this.reset();
    this.view.setHover(null);
    this.onChange();
    this.onPick(tool);
  }

  /** Forgets the preview so that it is worked out again. */
  refresh(): void {
    this.last = '';
    if (this.tool) this.hover(this.at.x, this.at.y);
  }

  /** Stops a drag. Returns whether there was one. */
  cancel(): boolean {
    const had = this.drag !== null;
    this.drag = null;
    this.reset();
    return had;
  }

  private reset(): void {
    this.last = '';
    this.view.preview.clear();
    this.label.hidden = true;
  }

  down(x: number, y: number): void {
    const tile = this.view.tileUnder(x, y);
    if (!tile || !this.tool) return;
    this.stroke++;
    this.drag = { from: tile, to: tile, tall: false, dragging: true };
    this.tool.begin?.(tile, this.game());
    if (this.tool.brush) this.apply();
    else this.show(x, y);
  }

  move(x: number, y: number, dragging: boolean): void {
    this.at = { x, y };
    if (!this.tool) {
      if (!dragging) this.view.setHover(this.view.tileUnder(x, y));
      return;
    }
    if (!this.drag) return this.hover(x, y);
    const tile = this.view.tileUnder(x, y);
    if (!tile) return;
    const { from, to } = this.drag;
    if (tile.x === to.x && tile.y === to.y) return this.place(x, y);
    if (to.x === from.x && to.y === from.y) this.drag.tall = Math.abs(tile.y - from.y) > Math.abs(tile.x - from.x);
    else if (tile.x === from.x) this.drag.tall = true;
    else if (tile.y === from.y) this.drag.tall = false;
    if (this.tool.brush) {
      // Fill the gaps when the pointer moves fast.
      const steps = Math.max(Math.abs(tile.x - to.x), Math.abs(tile.y - to.y));
      for (let k = 1; k <= steps; k++) {
        const step = { x: Math.round(to.x + ((tile.x - to.x) * k) / steps), y: Math.round(to.y + ((tile.y - to.y) * k) / steps) };
        this.drag = { ...this.drag, from: step, to: step };
        this.apply();
      }
      this.hoverTile(tile, x, y);
      return;
    }
    this.drag.to = tile;
    this.show(x, y);
  }

  up(): void {
    if (this.drag && this.tool && !this.tool.brush) this.apply();
    this.drag = null;
    this.reset();
  }

  click(x: number, y: number): void {
    this.onInspect(this.view.tileUnder(x, y));
  }

  leave(): void {
    if (this.drag) return;
    this.view.setHover(null);
    this.reset();
  }

  private apply(): void {
    const { tool, drag } = this;
    if (!tool || !drag) return;
    const command = tool.command(drag, this.game());
    if (!command) return;
    const plan = this.game().run(command, tool.brush ? this.stroke : 0);
    if (plan.ok) this.onDone(command, plan);
    else if (!tool.brush) this.onRefused();
  }

  private hover(x: number, y: number): void {
    const tile = this.view.tileUnder(x, y);
    if (tile) this.hoverTile(tile, x, y);
    else this.reset();
  }

  private hoverTile(tile: Tile, x: number, y: number): void {
    this.preview({ from: tile, to: tile, tall: false, dragging: false }, x, y);
  }

  private show(x: number, y: number): void {
    if (this.drag) this.preview(this.drag, x, y);
  }

  private preview(drag: Drag, x: number, y: number): void {
    const { tool } = this;
    const command = tool?.command(drag, this.game());
    if (!tool || !command) return this.reset();
    const { world } = this.game();
    const key = JSON.stringify(command);
    if (key !== this.last) {
      this.last = key;
      const plan = this.game().preview(command);
      this.view.preview.show(world, plan, tool.color ? new Color(tool.color) : undefined, tool.ghost?.(drag));
      const text = plan.ok ? (this.showCost() && plan.cost > 0 ? `$${plan.cost.toLocaleString('en')}` : '') : (plan.reason ?? '');
      this.label.textContent = text;
      this.label.hidden = text === '';
      this.label.classList.toggle('bad', !plan.ok);
    }
    this.place(x, y);
  }

  private place(x: number, y: number): void {
    this.label.style.translate = `${Math.min(x + 18, innerWidth - 260)}px ${y + 20}px`;
  }
}

export const BULLDOZE: Tool = {
  id: 'bulldoze',
  name: 'Bulldoze',
  icon: 'bulldoze',
  hint: 'Click or drag over anything to clear it',
  color: PALETTE.bad,
  command: ({ from, to }) => ({ type: 'bulldoze', x0: from.x, y0: from.y, x1: to.x, y1: to.y }),
};
