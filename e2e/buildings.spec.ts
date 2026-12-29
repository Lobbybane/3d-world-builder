import { expect, test } from '@playwright/test';
import { look, onScreen, open, type GameWindow } from './helpers.ts';

test.use({ viewport: { width: 900, height: 640 } });

const standing = (page: import('@playwright/test').Page) =>
  page.evaluate(() => [...(window as unknown as GameWindow).game.world.buildings.values()].map((b) => ({ type: b.type, turn: b.turn, x: b.x, y: b.y })));

test('places, turns and removes a building through the toolbar', async ({ page }) => {
  const clean = await open(page, 'terrain=flat&seed=42');
  await look(page, 30, 30, 300, 0);
  await page.keyboard.press('5');
  await page.getByTestId('tool-courthouse').click();
  await page.keyboard.press('KeyR');
  const at = await onScreen(page, 30, 28);
  await page.mouse.click(at.x, at.y);
  expect(await standing(page)).toEqual([{ type: 'courthouse', turn: 1, x: 30, y: 27 }]);
  await page.mouse.click(at.x, at.y);
  expect(await standing(page)).toHaveLength(1);
  await expect(page.locator('.cursor-note')).toHaveText('Another building is in the way');
  await page.keyboard.press('KeyX');
  await page.mouse.click(at.x, at.y);
  expect(await standing(page)).toHaveLength(0);
  await page.keyboard.press('Control+KeyZ');
  expect(await standing(page)).toHaveLength(1);
  clean();
});
