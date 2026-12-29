import { expect, test, type Page } from '@playwright/test';
import { look, onScreen, open, type GameWindow } from './helpers.ts';

test.use({ viewport: { width: 960, height: 600 } });

async function drag(page: Page, from: [number, number], to: [number, number], release = true): Promise<void> {
  const a = await onScreen(page, ...from);
  const b = await onScreen(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 3 });
  if (release) await page.mouse.up();
}
const roads = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as GameWindow).game.world.road.reduce((n, r) => n + Number(r > 0), 0));

test('draws, explains, undoes and clears roads with mouse and keyboard', async ({ page }) => {
  const clean = await open(page, 'terrain=flat&seed=42');
  await look(page, 30, 30, 420, 0);
  await page.getByTestId('set-roads').click();
  await expect(page.getByTestId('set-roads')).toHaveAttribute('aria-pressed', 'true');
  await drag(page, [26, 30], [34, 30]);
  expect(await roads(page)).toBe(9);
  await drag(page, [30, 27], [30, 32]);
  expect(await roads(page)).toBe(14);
  await page.keyboard.press('Control+KeyZ');
  expect(await roads(page)).toBe(9);
  await page.keyboard.press('KeyX');
  await expect(page.getByTestId('tool-bulldoze')).toHaveAttribute('aria-pressed', 'true');
  await drag(page, [26, 30], [28, 30]);
  expect(await roads(page)).toBe(6);
  await page.getByTestId('undo').click();
  expect(await roads(page)).toBe(9);
  // Escape stops a drag without building.
  await page.keyboard.press('Escape');
  await page.keyboard.press('1');
  await drag(page, [26, 33], [34, 33], false);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await roads(page)).toBe(9);
  clean();
});

test('says why a road cannot end in the water', async ({ page }) => {
  const clean = await open(page, 'terrain=islands&seed=42');
  const wet = await page.evaluate(() => {
    const { world } = (window as unknown as GameWindow).game;
    for (let y = 10; y < 54; y++)
      for (let x = 10; x < 54; x++) if ([0, 1, 2, 3].every((k) => world.tileCorners(x + k, y).every((l) => l < -1))) return [x, y] as const;
    throw new Error('no sea');
  });
  await look(page, wet[0], wet[1], 420, 0);
  await page.keyboard.press('1');
  await drag(page, [wet[0], wet[1]], [wet[0] + 3, wet[1]], false);
  await expect(page.locator('.cursor-note')).toHaveText('A bridge must start and end on land');
  await page.mouse.up();
  expect(await roads(page)).toBe(0);
  clean();
});
