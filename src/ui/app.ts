/** Puts the interface together and keeps it up to date. */
import type { CityView } from '../render/cityView.ts';
import { CameraInput, isTyping } from '../render/input.ts';
import type { Command } from '../sim/commands/index.ts';
import { Game } from '../sim/game.ts';
import type { Plan } from '../sim/plan.ts';
import { budgetPanel } from './budgetPanel.ts';
import { Cities } from './cities.ts';
import { Clock } from './clock.ts';
import { el } from './dom.ts';
import { DebugPanel } from './debugPanel.ts';
import { buildingPanel, landPanel } from './infoPanel.ts';
import { Menu } from './menu.ts';
import { overlayPanel } from './overlayPanel.ts';
import { PhotoMode } from './photo.ts';
import { settingsPanel } from './settingsPanel.ts';
import { SidePanel } from './sidePanel.ts';
import { TopBar } from './topBar.ts';
import { Soundscape } from './soundscape.ts';
import { Toolbar } from './toolbar.ts';
import { ToolController, type Tile } from './tools.ts';
import { toolSets } from './toolSets.ts';

const REFRESH = 0.2;

const GRAPHICS = 'city-graphics';
export function savedGraphics(): string | null {
  try {
    return localStorage.getItem(GRAPHICS);
  } catch {
    return null;
  }
}
function rememberGraphics(value: string): void {
  try {
    localStorage.setItem(GRAPHICS, value);
  } catch {
    // Storage is off: the choice lasts until the page closes.
  }
}

/** Lighter drawing for slow computers. Remembered in the browser, as it belongs to the computer and not to the city. */
function graphicsRow(view: CityView): HTMLElement {
  const choice = (value: 'high' | 'low', name: string): HTMLElement => {
    const input = el('input', { attr: { type: 'radio', name: 'graphics', value }, data: { testid: `graphics-${value}` }, on: { change: () => { view.setQuality(value); rememberGraphics(value); } } });
    input.checked = view.quality === value;
    return el('label', {}, input, el('span', { text: name }));
  };
  const row = el('fieldset', { class: 'setting' }, el('legend', { text: 'Graphics' }), el('div', { class: 'segments' }, choice('high', 'Full'), choice('low', 'Light, for slow computers')));
  if (!view.drawsInBulk) {
    row.append(el('p', { class: 'note', attr: { id: 'graphics-note' }, data: { testid: 'graphics-note' }, text: 'This browser draws big cities slowly, so Light is the default.' }));
    row.setAttribute('aria-describedby', 'graphics-note');
  }
  return row;
}

export class App {
  game: Game;
  readonly view: CityView;
  readonly clock = new Clock();
  readonly tools: ToolController;
  readonly side: SidePanel;
  readonly toolbar: Toolbar;
  readonly input: CameraInput;
  readonly sounds: Soundscape;
  readonly cities: Cities;
  readonly menu: Menu;
  readonly photo: PhotoMode;
  private readonly topBar: TopBar;
  private readonly debug: DebugPanel;
  private since = 0;
  selected: Tile | null = null;

  constructor(ui: HTMLElement, canvas: HTMLCanvasElement, view: CityView, game: Game, name: string) {
    this.view = view;
    this.game = game;
    this.sounds = new Soundscape(view);
    this.tools = new ToolController(ui, view, () => this.game);
    this.topBar = new TopBar(ui, this.clock, {
      budget: () => this.side.toggle(() => budgetPanel(() => this.game.world, this.run), 'budget'),
      overlays: () => this.toggleOverlays(),
      settings: () => this.side.toggle(() => settingsPanel(() => this.game.world.settings, this.run, [graphicsRow(view), ...this.sounds.controls()]), 'settings'),
      photo: () => this.enterPhoto(),
      menu: () => this.menu.show(),
    });
    this.side = new SidePanel(ui);
    this.side.onChange = (id) => {
      this.topBar.buttons.overlays.ariaPressed = String(id === 'overlays');
      this.topBar.buttons.settings.ariaPressed = String(id === 'settings');
    };
    this.toolbar = new Toolbar(ui, canvas, this.tools, toolSets(), () => this.undo());
    const budget = (): boolean => this.game.world.settings.money === 'budget';
    this.toolbar.showCost = this.tools.showCost = budget;
    this.tools.onDone = (command) => this.sounds.done(command);
    this.tools.onRefused = () => this.sounds.sound.play('error');
    this.tools.onInspect = (tile) => this.inspect(tile);
    this.tools.onPick = (tool) => {
      view.setPlanning(tool?.id.startsWith('zone') ?? false);
      if (tool && this.side.open === 'info') this.side.close();
    };
    this.input = new CameraInput(canvas, view, this.tools);
    this.debug = new DebugPanel(ui);
    this.photo = new PhotoMode(ui, view, {
      name: () => this.cities.name,
      settings: () => this.game.world.settings,
      change: (change) => void this.run({ type: 'settings', change }),
      onShutter: () => this.sounds.sound.play('shutter'),
      onLeave: () => canvas.focus(),
    });
    this.cities = new Cities({ game: () => this.game, picture: () => view.thumbnail(), open: (world) => this.setCity(new Game(world, true)) }, name);
    const toast = el('p', { class: 'toast', attr: { role: 'status' } });
    ui.append(toast);
    this.cities.onProblem = (text) => {
      toast.textContent = text;
      setTimeout(() => (toast.textContent = ''), 12_000);
    };
    this.menu = new Menu(ui, this.cities, {
      found: (world, called) => {
        this.setCity(new Game(world));
        this.cities.found(called);
      },
      onToggle: (open) => {
        this.clock.held = open;
        if (!open) canvas.focus();
      },
    });
    this.topBar.update(game.world);
    window.addEventListener('keydown', (e) => this.key(e));
    ui.addEventListener('click', (e) => e.target instanceof Element && e.target.closest('button') && this.sounds.sound.play('click'));
    // After the mouse the keyboard goes back to the city, so Space pauses and does not press a button again.
    let mouse = false;
    ui.addEventListener('pointerdown', () => (mouse = true));
    ui.addEventListener('keydown', () => (mouse = false));
    ui.addEventListener('click', (e) => e.detail > 0 && e.target instanceof Element && e.target.closest('button') && canvas.focus());
    ui.addEventListener('change', (e) => mouse && e.target instanceof HTMLInputElement && (e.target.type === 'radio' || e.target.type === 'range') && canvas.focus());
    window.addEventListener('resize', () => view.resize());
  }

  readonly run = (command: Command): Plan => {
    const plan = this.game.run(command);
    this.topBar.update(this.game.world);
    return plan;
  };

  /** Puts another city on the table. */
  setCity(game: Game): void {
    this.toolbar.close();
    this.side.close();
    this.selected = null;
    this.game = game;
    this.view.overlay.show(game.world, null);
    this.view.select(null);
    this.view.setWorld(game.world);
    this.clock.set(1);
    this.topBar.update(game.world);
  }

  private enterPhoto(): void {
    this.toolbar.close();
    this.side.close();
    this.photo.enter();
  }

  private undo(): void {
    if (!this.game.undo()) return;
    this.tools.refresh();
    this.sounds.sound.play('click');
  }

  private toggleOverlays(): void {
    this.side.toggle(() => overlayPanel(() => this.game.world, this.view.overlay), 'overlays');
  }

  inspect(tile: Tile | null): void {
    this.selected = tile;
    if (!tile) return this.side.close();
    const { world } = this.game;
    const done = (): void => {
      this.selected = null;
      this.view.select(null);
    };
    const id = world.buildingAt[world.index(tile.x, tile.y)];
    // Looking at a map of the city and clicking about should not close the map.
    if (this.side.open === 'overlays') return;
    if (id) {
      this.view.select(world.buildings.get(id)!);
      const again = (): void => {
        // Rebuilt or gone: look again at the same spot.
        const now = this.game.world.buildingAt[world.index(tile.x, tile.y)];
        if (now && this.selected) this.inspect(tile);
        else this.side.close();
      };
      this.side.show(buildingPanel(() => this.game.world, id, this.run, again, done));
    } else {
      this.view.select({ ...tile, w: 1, h: 1 });
      this.side.show(landPanel(() => this.game.world, tile.x, tile.y, done));
    }
    this.selected = tile;
  }

  private key(e: KeyboardEvent): void {
    if (isTyping(e.target) || this.menu.open) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      return this.undo();
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.photo.on) {
      if (this.photo.key(e)) return e.preventDefault();
      if (e.code !== 'Space') return;
    } else if (this.toolbar.key(e)) return e.preventDefault();
    const onButton = e.target instanceof HTMLButtonElement;
    if (e.code === 'Escape') this.side.close();
    else if (e.code === 'Space' && !onButton) this.clock.toggle();
    else if (e.code === 'KeyP') this.enterPhoto();
    else if (e.code === 'KeyO') this.toggleOverlays();
    else return;
    e.preventDefault();
  }

  frame(dt: number): void {
    const { world } = this.game;
    this.clock.advance(this.game, dt);
    this.input.update(dt);
    this.toolbar.setUndo(this.game.canUndo);
    this.view.pace = this.clock.speed === 0 || this.clock.held ? 0 : 0.7 + 0.3 * this.clock.speed;
    this.view.sync();
    this.view.render(dt);
    this.sounds.update(dt);
    this.cities.frame(dt);
    this.debug.frame(dt, { ...this.view.stats, tickMs: this.clock.tickMs });
    this.since += dt;
    if (this.since < REFRESH) return;
    this.since = 0;
    this.topBar.update(world);
    this.side.update();
  }
}
