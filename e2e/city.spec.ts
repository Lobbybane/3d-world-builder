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
const days = (page: Page, n: number): Promise<void> =>
  page.evaluate((k) => {
    for (let i = 0; i < k; i++) (window as unknown as GameWindow).game.game.tick();
  }, n);

/** Builds a small town the way a player does: roads, zones, power and water. */
async function town(page: Page): Promise<void> {
  await look(page, 30, 31, 330, 0);
  await page.getByTestId('speed-0').click();
  await page.keyboard.press('1');
  await drag(page, [22, 30], [38, 30]);
  await page.keyboard.press('2');
  await page.getByTestId('tool-zone-homes').click();
  await drag(page, [22, 31], [28, 32]);
  await page.getByTestId('tool-zone-shops').click();
  await drag(page, [30, 31], [32, 32]);
  await page.getByTestId('tool-zone-industry').click();
  await drag(page, [34, 31], [38, 32]);
  await page.keyboard.press('4');
  await page.getByTestId('tool-powerPlant').click();
  await click(page, 36, 28);
  await page.keyboard.press('4');
  await page.getByTestId('tool-waterTower').click();
  await click(page, 33, 29);
  await page.keyboard.press('Escape');
}

test('a player lays a road, zones land, and a town grows', async ({ page }) => {
  const clean = await open(page, 'terrain=flat&seed=42');
  await town(page);
  await days(page, 200);
  await expect(page.getByTestId('population')).not.toHaveText('0');
  await expect(page.getByTestId('date')).toHaveText(/September, year 1/);
  // Click a house: the panel says how it is doing. Lock it.
  const home = await page.evaluate(() => [...(window as unknown as GameWindow).game.world.buildings.values()].find((b) => b.type.startsWith('house'))!);
  await click(page, home.x, home.y);
  await expect(page.getByTestId('side-panel')).toBeVisible();
  await expect(page.getByTestId('info')).toContainText('residents');
  await page.getByTestId('lock').click();
  await expect(page.getByTestId('lock')).toHaveText('Locked');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('side-panel')).toBeHidden();
  // Take the power away: the same house complains.
  await page.keyboard.press('x');
  await click(page, 36, 28);
  await page.keyboard.press('Escape');
  await days(page, 40);
  await click(page, home.x, home.y);
  await expect(page.getByTestId('reasons')).toContainText('No power');
  clean();
});

test('speed, settings, budget and maps work from the top bar', async ({ page }) => {
  const clean = await open(page, 'terrain=flat&seed=42');
  const now = (): Promise<number> => page.evaluate(() => (window as unknown as GameWindow).game.world.tick);
  await page.getByTestId('speed-4').click();
  await expect.poll(now).toBeGreaterThan(3);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('speed-0')).toHaveAttribute('aria-pressed', 'true');
  const stopped = await now();
  await page.waitForTimeout(500);
  expect(await now()).toBe(stopped);

  await expect(page.getByTestId('open-budget')).toBeHidden();
  await page.getByTestId('open-settings').click();
  await page.getByTestId('set-money-budget').check();
  await expect(page.getByTestId('money')).toHaveText('$60,000');
  await page.getByTestId('open-budget').click();
  await page.getByTestId('tax-1').fill('12');
  await page.getByTestId('loan-0').click();
  await expect(page.getByTestId('money')).toHaveText('$70,000');
  await expect(page.getByTestId('side-panel')).toContainText('$10,600 left');
  expect(await page.evaluate(() => (window as unknown as GameWindow).game.world.taxes[1])).toBe(12);

  await page.keyboard.press('Escape');
  await page.keyboard.press('o');
  await page.getByTestId('overlay-landValue').click();
  await expect(page.getByTestId('overlay-landValue')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('side-panel')).toBeHidden();
  clean();
});
