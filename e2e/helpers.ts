import { expect, type Page } from '@playwright/test';
import type { CityView } from '../src/render/cityView.ts';
import type { Game } from '../src/sim/game.ts';
import type { App } from '../src/ui/app.ts';
import type { World } from '../src/sim/world.ts';

export interface GameHandle {
  view: CityView;
  world: World;
  game: Game;
  app: App;
  selected(): { x: number; y: number } | null;
}
export type GameWindow = Window & { game: GameHandle };

/** Collects console errors and requests to other sites. Returns a check to run at the end. */
export function watch(page: Page): () => void {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost|blob:|data:)/.test(r.url())) errors.push(`outside request: ${r.url()}`);
  });
  return () => expect(errors).toEqual([]);
}

/** Makes the browser look like one without bulk drawing, such as Firefox. Call it before opening the page. */
export async function hideBulkDrawing(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const context = WebGL2RenderingContext.prototype as unknown as { getExtension(name: string): unknown };
    const real = context.getExtension;
    context.getExtension = function (name) {
      return name === 'WEBGL_multi_draw' ? null : real.call(this, name);
    };
  });
}

/** Opens the game and fails the test on any console error. Returns a check to run at the end. */
export async function open(page: Page, query = ''): Promise<() => void> {
  const clean = watch(page);
  // Low graphics, because the test browser draws without a graphics card.
  await page.goto(`/?quality=low&${query}`);
  await page.waitForFunction(() => 'game' in window, null, { timeout: 60_000 });
  await expect(page.locator('.loading')).toHaveCount(0);
  return clean;
}

export interface Pose {
  x: number;
  z: number;
  distance: number;
  turn: number;
}

export function pose(page: Page): Promise<Pose> {
  return page.evaluate(() => {
    const { rig } = (window as unknown as GameWindow).game.view;
    return { x: rig.target.x, z: rig.target.z, distance: rig.distance, turn: rig.turn };
  });
}

/** Points the camera and waits for it to arrive. */
export async function look(page: Page, x: number, y: number, distance: number, turn = 0): Promise<void> {
  await page.evaluate(
    ([px, py, d, t]) => {
      const { rig } = (window as unknown as GameWindow).game.view;
      rig.lookAt(px * 13, py * 13, d, t);
      rig.settle();
    },
    [x, y, distance, turn],
  );
}

/** Where the middle of a tile is on screen. */
export function onScreen(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([tx, ty]) => (window as unknown as GameWindow).game.view.screenOf(tx, ty),
    [x, y],
  );
}
