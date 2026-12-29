/** Puts the interface together and keeps it up to date. */
import type { CityView } from '../render/cityView.ts';
import { CameraInput, isTyping } from '../render/input.ts';
import type { Command } from '../sim/commands/index.ts';
import type { Game } from '../sim/game.ts';
import type { Plan } from '../sim/plan.ts';
import { budgetPanel } from './budgetPanel.ts';
import { Clock } from './clock.ts';
import { DebugPanel } from './debugPanel.ts';
import { buildingPanel, landPanel } from './infoPanel.ts';
import { overlayPanel } from './overlayPanel.ts';
import { settingsPanel } from './settingsPanel.ts';
import { SidePanel } from './sidePanel.ts';
import { TopBar } from './topBar.ts';
import { Soundscape } from './soundscape.ts';
import { Toolbar } from './toolbar.ts';
import { ToolController, type Tile } from './tools.ts';
import { toolSets } from './toolSets.ts';

const REFRESH = 0.2;

export class App {
  game: Game;
  readonly view: CityView;
  readonly clock = new Clock();
  readonly tools: ToolController;
  readonly side: SidePanel;
  readonly toolbar: Toolbar;
  readonly input: CameraInput;
  readonly sounds: Soundscape;
  private readonly topBar: TopBar;
  private readonly debug: DebugPanel;
  private since = 0;
  selected: Tile | null = null;

  constructor(ui: HTMLElement, canvas: HTMLCanvasElement, view: CityView, game: Game) {
    this.view = view;
    this.game = game;
    this.sounds = new Soundscape(view);
    this.tools = new ToolController(ui, view, () => this.game);
    this.topBar = new TopBar(ui, this.clock, {
      budget: () => this.side.toggle(() => budgetPanel(() => this.game.world, this.run), 'budget'),
      overlays: () => this.toggleOverlays(),
      settings: () => this.side.toggle(() => settingsPanel(() => this.game.world.settings, this.run, this.sounds.controls()), 'settings'),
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
    if (isTyping(e.target)) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      return this.undo();
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.toolbar.key(e)) return e.preventDefault();
    const onButton = e.target instanceof HTMLButtonElement;
    if (e.code === 'Escape') this.side.close();
    else if (e.code === 'Space' && !onButton) this.clock.toggle();
    else if (e.code === 'KeyO') this.toggleOverlays();
    else return;
    e.preventDefault();
  }

  frame(dt: number): void {
    const { world } = this.game;
    this.clock.advance(this.game, dt);
    this.input.update(dt);
    this.toolbar.setUndo(this.game.canUndo);
    this.view.pace = this.clock.speed === 0 ? 0 : 0.7 + 0.3 * this.clock.speed;
    this.view.sync();
    this.view.render(dt);
    this.sounds.update(dt);
    this.debug.frame(dt, { ...this.view.stats, tickMs: this.clock.tickMs });
    this.since += dt;
    if (this.since < REFRESH) return;
    this.since = 0;
    this.topBar.update(world);
    this.side.update();
  }
}
