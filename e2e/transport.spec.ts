import { expect, test, type Page } from '@playwright/test';
import { look, onScreen, open, type GameWindow } from './helpers.ts';

test.use({ viewport: { width: 1000, height: 700 } });

async function drag(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  const a = await onScreen(page, ...from);
  const b = await onScreen(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 2 });
  await page.mouse.move(b.x, b.y, { steps: 2 });
  await page.mouse.up();
}
async function click(page: Page, x: number, y: number): Promise<void> {
  const at = await onScreen(page, x, y);
  await page.mouse.click(at.x, at.y);
}
/** Picks a tool from one of the toolbar's groups. */
async function pick(page: Page, key: string, tool: string): Promise<void> {
  await page.keyboard.press('Escape');
  await page.keyboard.press(key);
  await page.getByTestId(`tool-${tool}`).click();
}
const tile = (page: Page, x: number, y: number): Promise<{ road: number; rail: number; style: number }> =>
  page.evaluate(([tx, ty]) => {
    const { world } = (window as unknown as GameWindow).game;
    const i = world.index(tx, ty);
    return { road: world.road[i], rail: world.rail[i], style: world.junction[i] };
  }, [x, y]);

test('a player builds a motorway, a roundabout and a railway with trains', async ({ page }) => {
  const clean = await open(page, 'terrain=flat&seed=42');
  await look(page, 30, 33, 400, 0);
  await page.getByTestId('speed-0').click();

  await pick(page, '1', 'motorway');
  await drag(page, [22, 34], [38, 34]);
  expect(await tile(page, 30, 34)).toMatchObject({ road: 2 });
  expect(await tile(page, 30, 35)).toMatchObject({ road: 2 });

  // The road tool is in hand as soon as its group opens.
  await page.keyboard.press('Escape');
  await page.keyboard.press('1');
  await expect(page.getByTestId('tool-street')).toHaveAttribute('aria-pressed', 'true');
  await drag(page, [30, 26], [30, 33]);
  await drag(page, [24, 31], [36, 31]);
  await pick(page, '1', 'roundabout');
  await click(page, 30, 31);
  expect((await tile(page, 30, 31)).style).toBe(2);

  await pick(page, '9', 'rail');
  await drag(page, [22, 28], [38, 28]);
  expect(await tile(page, 30, 28)).toMatchObject({ road: 1, rail: 1 });
  await pick(page, '9', 'station');
  await click(page, 25, 28);
  await click(page, 35, 28);
  await page.keyboard.press('Escape');
  const trains = (): Promise<number> => page.evaluate(() => (window as unknown as GameWindow).game.view.trains.count);
  await page.getByTestId('speed-1').click();
  await expect.poll(trains).toBeGreaterThan(0);

  // Undo takes back the last station and leaves its track.
  const stations = (): Promise<number> => page.evaluate(() => (window as unknown as GameWindow).game.world.buildings.size);
  expect(await stations()).toBe(2);
  await page.getByTestId('undo').click();
  await expect.poll(stations).toBe(1);
  expect((await tile(page, 35, 28)).rail).toBe(1);
  clean();
});
