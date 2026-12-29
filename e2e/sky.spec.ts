import { expect, test, type Page } from '@playwright/test';
import { open, type GameWindow } from './helpers.ts';

test.use({ viewport: { width: 1000, height: 700 } });

const sky = (page: Page): Promise<{ hour: number; weather: string; season: string; snow: number; night: number; rain: number }> =>
  page.evaluate(() => {
    const { atmosphere: a } = (window as unknown as GameWindow).game.view;
    return { hour: a.hour, weather: a.weather, season: a.season, snow: a.snow, night: a.night, rain: a.look.rain };
  });
/** Lets the sky run on without waiting for the slow test browser. */
const pass = (page: Page, seconds: number): Promise<void> =>
  page.evaluate((n) => {
    const { view } = (window as unknown as GameWindow).game;
    for (let t = 0; t < n; t += 0.1) view.atmosphere.update(view.world, 0.1, 0.1);
  }, seconds);

test('the player sets the hour, the weather, the season and the volume', async ({ page }) => {
  const clean = await open(page, 'terrain=flat');
  await page.getByTestId('open-settings').click();
  // The radio buttons sit under their labels, so press the words as a player would.
  const choose = (id: string): Promise<void> => page.locator(`label:has([data-testid="${id}"])`).click();
  await choose('set-time-night');
  await choose('set-weather-rain');
  await choose('set-season-autumn');
  await pass(page, 20);
  expect(await sky(page)).toMatchObject({ hour: 23, weather: 'rain', season: 'autumn', night: 1 });
  expect((await sky(page)).rain).toBeGreaterThan(0.95);
  await choose('set-weather-snow');
  await choose('set-season-winter');
  await choose('set-time-day');
  await pass(page, 25);
  expect(await sky(page)).toMatchObject({ weather: 'snow', season: 'winter', snow: 1, night: 0 });
  const volume = page.getByTestId('sound-effects');
  await volume.focus();
  await volume.press('Home');
  await expect(page.locator('.slider output').first()).toHaveText('0%');
  await clean();
});

test('left alone, the day goes round, and the seasons pass in order', async ({ page }) => {
  const clean = await open(page, 'terrain=flat');
  const seen = await page.evaluate(() => {
    const { view, game } = (window as unknown as GameWindow).game;
    view.renderer.setAnimationLoop(null);
    // Drawing reflections is slow without a graphics card, and nobody is looking.
    view.backdrop.refreshReflections = () => {};
    view.atmosphere.reset();
    const seasons: string[] = [];
    const weathers = new Set<string>();
    let dark = 0;
    // Twenty-four minutes at four times speed.
    for (let t = 0; t < 2_880; t++) {
      game.world.tick += 5;
      view.atmosphere.update(view.world, 0.5, 0.5);
      const { season, weather, night } = view.atmosphere;
      if (seasons.at(-1) !== season) seasons.push(season);
      weathers.add(weather);
      if (night === 1) dark++;
    }
    return { seasons, weathers: [...weathers], dark: dark / 2_880 };
  });
  const order = ['spring', 'summer', 'autumn', 'winter'];
  seen.seasons.forEach((s, k) => k && expect(order.indexOf(s)).toBe((order.indexOf(seen.seasons[k - 1]) + 1) % 4));
  expect(seen.seasons.length).toBeGreaterThan(8);
  expect(seen.weathers.length).toBeGreaterThan(2);
  expect(seen.dark).toBeGreaterThan(0.25);
  expect(seen.dark).toBeLessThan(0.5);
  await clean();
});
