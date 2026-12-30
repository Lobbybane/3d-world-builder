import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { look, onScreen, open, watch, type GameWindow } from './helpers.ts';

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
const fingerprint = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as GameWindow).game.world.fingerprint());
const ready = (page: Page): Promise<unknown> => page.waitForFunction(() => 'game' in window && (document.querySelector('dialog')?.open ?? false));

test('the player shapes hills, digs a lake and plants a wood', async ({ page }) => {
  const clean = await open(page, 'terrain=flat&seed=42');
  await look(page, 30, 30, 330, 0);
  await page.getByTestId('speed-0').click();
  const before = await fingerprint(page);
  const corners = (x: number, y: number): Promise<number[]> => page.evaluate(([a, b]) => [...(window as unknown as GameWindow).game.world.tileCorners(a, b)], [x, y] as const);
  const [start] = await corners(30, 27);
  await page.keyboard.press('0');
  const at = await onScreen(page, 30, 27);
  await page.mouse.click(at.x, at.y);
  expect(Math.min(...(await corners(30, 27)))).toBeGreaterThan(start);
  await page.keyboard.press('Control+KeyZ');
  expect(await fingerprint(page)).toBe(before);

  await page.getByTestId('tool-lake').click();
  await drag(page, [26, 30], [32, 30]);
  expect(await page.evaluate(() => [26, 29, 32].map((x) => (window as unknown as GameWindow).game.world.isWater(x, 30)))).toEqual([true, true, true]);
  await page.getByTestId('tool-plant').click();
  await page.getByTestId('choice-tree-2').click();
  await page.getByTestId('choice-brush-5').click();
  await drag(page, [26, 25], [33, 25]);
  const pines = await page.evaluate(() => {
    const { world } = (window as unknown as GameWindow).game;
    let n = 0;
    for (let x = 25; x <= 34; x++) for (let y = 24; y <= 26; y++) if (world.trees[world.index(x, y)] === 2) n++;
    return n;
  });
  expect(pines).toBeGreaterThan(12);
  // Two strokes, two undos.
  await page.keyboard.press('Control+KeyZ');
  await page.keyboard.press('Control+KeyZ');
  expect(await fingerprint(page)).toBe(before);
  clean();
});

test('photo mode hides everything but the city and saves a sharp picture', async ({ page }) => {
  const clean = await open(page, 'terrain=river&seed=7');
  await page.keyboard.press('p');
  await expect(page.locator('.toolbar')).toBeHidden();
  await expect(page.locator('.top-bar')).toBeHidden();
  await page.getByTestId('photo-time').selectOption('dusk');
  expect(await page.evaluate(() => (window as unknown as GameWindow).game.world.settings.time)).toBe('dusk');
  const [picture] = await Promise.all([page.waitForEvent('download'), page.getByTestId('take-photo').click()]);
  expect(picture.suggestedFilename()).toMatch(/\.png$/);
  const bytes = readFileSync(await picture.path());
  expect(bytes.readUInt32BE(16)).toBe(2000);
  expect(bytes.length).toBeGreaterThan(300_000);
  await page.getByTestId('hide-bar').click();
  await expect(page.locator('.photo-bar')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('.toolbar')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as GameWindow).game.world.settings.time)).toBe('auto');
  clean();
});

test('a city is founded, saved, left, and found again', async ({ page }) => {
  test.setTimeout(180_000);
  const clean = watch(page);
  await page.addInitScript(() => localStorage.setItem('city-graphics', 'low'));
  await page.goto('/');
  await ready(page);
  await page.getByTestId('menu-new').click();
  await page.getByTestId('city-seed').fill('harbour');
  await page.getByTestId('city-name').fill('Port Amber');
  await page.getByTestId('terrain-flat').check({ force: true });
  await page.getByTestId('size-48').check({ force: true });
  await page.getByTestId('new-rules').click();
  await page.getByTestId('new-money-budget').check({ force: true });
  await page.getByTestId('start-city').click();
  await expect(page.getByTestId('menu')).toBeHidden();
  expect(await page.evaluate(() => { const { world } = (window as unknown as GameWindow).game; return [world.width, world.terrain, world.settings.money]; })).toEqual([48, 'flat', 'budget']);
  await expect(page.getByTestId('money')).toBeVisible();

  await page.getByTestId('speed-0').click();
  await look(page, 24, 24, 330, 0);
  await page.keyboard.press('1');
  await drag(page, [20, 24], [28, 24]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const built = await fingerprint(page);

  // Another city would replace this one, so the menu asks first.
  await page.getByTestId('open-menu').click();
  await page.getByTestId('menu-new').click();
  await page.getByTestId('start-city').click();
  await expect(page.getByRole('heading', { name: 'Keep Port Amber?' })).toBeVisible();
  await page.getByTestId('keep-first').click();
  await page.getByTestId('save-2').click();
  await expect(page.getByTestId('slot-2')).toContainText('Port Amber');
  await page.getByTestId('menu-back').click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('menu-export').click()]);
  expect(file.suggestedFilename()).toBe('Port Amber.city.json');
  await expect(page.getByText('Downloaded', { exact: true })).toBeVisible();
  const path = await file.path();
  await page.getByTestId('menu-new').click();
  await page.getByTestId('start-city').click();
  await expect(page.getByTestId('menu')).toBeHidden();
  expect(await fingerprint(page)).not.toBe(built);

  // From the slot, and then from the file.
  await page.getByTestId('open-menu').click();
  await page.getByTestId('menu-saves').click();
  await page.getByTestId('open-2').click();
  await expect(page.getByTestId('menu')).toBeHidden();
  await page.getByTestId('speed-0').click();
  expect(await page.evaluate(() => (window as unknown as GameWindow).game.world.road.filter(Boolean).length)).toBe(9);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('city-file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  if (await page.getByTestId('let-go').isVisible()) await page.getByTestId('let-go').click();
  await expect(page.getByText('This is not a city file')).toBeVisible();
  await page.getByTestId('city-file').setInputFiles(path);
  if (await page.getByTestId('let-go').isVisible()) await page.getByTestId('let-go').click();
  await expect(page.getByTestId('menu')).toBeHidden();

  // Coming back another day: the autosave is on the table.
  await page.getByTestId('speed-0').click();
  await page.evaluate(() => (window as unknown as GameWindow).game.app.cities.saveAuto());
  const last = await fingerprint(page);
  await page.reload();
  await ready(page);
  await expect(page.getByTestId('menu-continue')).toContainText('Port Amber');
  expect(await fingerprint(page)).toBe(last);
  await page.getByTestId('menu-saves').click();
  await page.getByTestId('delete-2').click();
  await page.getByTestId('sure-yes').click();
  await expect(page.getByTestId('slot-2')).toContainText('Empty');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('menu')).toBeHidden();
  clean();
});

test('on a page that carries the game, files are saved the way that page allows', async ({ page }) => {
  const clean = watch(page);
  await page.addInitScript(() => {
    localStorage.setItem('city-graphics', 'low');
    const answers = [false, true];
    const asked: string[] = [];
    Object.assign(window, { asked, cityHost: { give: async (file: Blob, name: string) => { asked.push(`${name} ${file.type}`); return answers.shift(); } } });
  });
  // Such a page may add options of its own to the address. The game still starts at its menu.
  await page.goto('/?terrain=flat&seed=7');
  await ready(page);
  await page.getByTestId('menu-new').click();
  await page.getByTestId('city-name').fill('Port Amber');
  await page.getByTestId('start-city').click();
  await expect(page.getByTestId('menu')).toBeHidden();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('menu-export').click();
  await expect(page.getByText('The file was not saved')).toBeVisible();
  await page.getByTestId('menu-export').click();
  await expect(page.getByText('Downloaded', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { asked: string[] }).asked)).toEqual(Array(2).fill('Port Amber.city.json application/json'));
  clean();
});
