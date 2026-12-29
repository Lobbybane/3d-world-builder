import { takeSnapshot } from '../src/save/snapshot.ts';
import { play } from '../scripts/simulate-20-years.ts';
import { expect, test, type Page } from '@playwright/test';
import { hideBulkDrawing, look, onScreen, open, pose, watch, type GameWindow } from './helpers.ts';

test.describe('camera', () => {
  // A small window keeps the software renderer quick; the camera does not care.
  test.use({ viewport: { width: 640, height: 400 } });

test('drags the ground and zooms to the cursor', async ({ page }) => {
  const clean = await open(page, 'terrain=flat');
  await look(page, 32, 32, 700);
  const start = await pose(page);

  await page.mouse.move(320, 200);
  await page.mouse.down();
  await page.mouse.move(240, 160, { steps: 3 });
  await page.mouse.up();
  await expect.poll(async () => Math.hypot((await pose(page)).x - start.x, (await pose(page)).z - start.z)).toBeGreaterThan(20);

  await look(page, 32, 32, 700);
  const tile = await onScreen(page, 38, 28);
  await page.mouse.move(tile.x, tile.y);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -200);
  await expect.poll(async () => (await pose(page)).distance).toBeLessThan(320);
  await page.waitForTimeout(900);
  const after = await onScreen(page, 38, 28);
  expect(Math.hypot(after.x - tile.x, after.y - tile.y)).toBeLessThan(45);
  clean();
});

test('turns with the right button and moves with the keyboard', async ({ page }) => {
  const clean = await open(page, 'terrain=flat');
  const turned = await pose(page);
  await page.mouse.move(320, 200);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(440, 200, { steps: 3 });
  await page.mouse.up({ button: 'right' });
  await expect.poll(async () => Math.abs((await pose(page)).turn - turned.turn)).toBeGreaterThan(0.3);

  const keys = await pose(page);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyE');
  await expect.poll(async () => Math.hypot((await pose(page)).x - keys.x, (await pose(page)).z - keys.z)).toBeGreaterThan(10);
  expect((await pose(page)).turn).not.toBeCloseTo(keys.turn, 1);

  clean();
});

test('cannot get lost', async ({ page }) => {
  const clean = await open(page, 'terrain=flat');
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 240);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2500);
  await page.keyboard.up('KeyW');
  const lost = await pose(page);
  const edge = 64 * 13 + 30;
  expect(lost.x).toBeGreaterThan(-30);
  expect(lost.x).toBeLessThan(edge);
  expect(lost.z).toBeGreaterThan(-30);
  expect(lost.z).toBeLessThan(edge);
  expect(lost.distance).toBeLessThan(2500);
  clean();
});
});

test('F3 shows and hides the debug panel', async ({ page }) => {
  const clean = await open(page);
  await expect(page.locator('.debug-panel')).toBeHidden();
  await page.keyboard.press('F3');
  await expect(page.locator('.debug-panel')).toContainText(/draw calls\s+\d+/i);
  await expect(page.locator('.debug-panel')).toContainText(/triangles/i);
  await page.keyboard.press('F3');
  await expect(page.locator('.debug-panel')).toBeHidden();
  clean();
});

test('800 buildings stay under 300 draw calls and 1.5 million triangles', async ({ page }) => {
  const clean = await open(page, 'scene=stress');
  for (const distance of [250, 600, 1500]) {
    await look(page, 32, 32, distance, 0.6);
    await page.waitForTimeout(2500);
    const stats = await page.evaluate(() => (window as unknown as { game: { view: { stats: { drawCalls: number; triangles: number } } } }).game.view.stats);
    expect(stats.drawCalls).toBeLessThan(300);
    expect(stats.triangles).toBeLessThan(1_500_000);
  }
  clean();
});

test('a grown city stays under the same limits, shadows included', async ({ page }) => {
  test.setTimeout(180_000);
  const { world } = play('unlimited', 8, 7);
  const city = Buffer.from(JSON.stringify(takeSnapshot(world, 'Grown')));
  await page.setViewportSize({ width: 1280, height: 800 });
  const clean = watch(page);
  await page.goto('/');
  await page.waitForFunction(() => 'game' in window && (document.querySelector('dialog')?.open ?? false));
  // Frames are drawn by hand and small: the size of the picture changes neither detail nor counts.
  await page.evaluate(() => (window as unknown as GameWindow).game.view.renderer.setAnimationLoop(null));
  await page.getByTestId('city-file').setInputFiles({ name: 'grown.city.json', mimeType: 'application/json', buffer: city });
  await expect(page.getByTestId('menu')).toBeHidden();
  for (const distance of [110, 380, 520, 900]) {
    const { calls, triangles } = await page.evaluate(async (d) => {
      const { view } = (window as unknown as GameWindow).game;
      view.sync();
      view.rig.lookAt(32 * 13, 34 * 13, d, 0.6);
      view.rig.settle();
      view.renderer.setPixelRatio(0.2);
      const last = { calls: 0, triangles: 0 };
      for (let i = 0; i < 25 || (view.library.pending && i < 200); i++) {
        view.render(0.21);
        if (i >= 24) Object.assign(last, { calls: view.stats.drawCalls, triangles: view.stats.triangles });
        await new Promise((r) => setTimeout(r, view.library.pending ? 50 : 0));
      }
      return last;
    }, distance);
    expect(calls, `${distance} m`).toBeLessThan(300);
    expect(triangles, `${distance} m`).toBeLessThan(1_500_000);
    expect(triangles, `${distance} m`).toBeGreaterThan(300_000);
  }
  clean();
});

test.describe('graphics', () => {
  test.use({ viewport: { width: 900, height: 560 } });
  const visit = async (page: Page): Promise<void> => {
    await page.goto('/?terrain=flat');
    await page.waitForFunction(() => 'game' in window);
    await expect(page.locator('.loading')).toHaveCount(0);
    await page.getByTestId('open-settings').click();
  };
  const quality = (page: Page): Promise<string> => page.evaluate(() => (window as unknown as GameWindow).game.view.quality);

  test('start in Full where the browser draws in bulk', async ({ page }) => {
    const clean = watch(page);
    await visit(page);
    expect(await quality(page)).toBe('high');
    await expect(page.getByTestId('graphics-high')).toBeChecked();
    await expect(page.getByTestId('graphics-note')).toHaveCount(0);
    clean();
  });

  test('start in Light where it cannot, until the player chooses', async ({ page }) => {
    const clean = watch(page);
    await hideBulkDrawing(page);
    await visit(page);
    expect(await quality(page)).toBe('low');
    await expect(page.getByTestId('graphics-low')).toBeChecked();
    await expect(page.getByTestId('graphics-note')).toBeVisible();
    // The game's own pick is not remembered as the player's.
    expect(await page.evaluate(() => localStorage.getItem('city-graphics'))).toBeNull();

    await page.getByTestId('graphics-high').check();
    await visit(page);
    expect(await quality(page)).toBe('high');
    await expect(page.getByTestId('graphics-high')).toBeChecked();
    clean();
  });
});
