import { expect, test } from '@playwright/test';

test('the gallery shows any model, with paint, detail and night', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 900, height: 600 });
  await page.goto('/gallery');
  await page.getByLabel('Find a model').fill('cathedral');
  await page.getByRole('button', { name: 'cathedral_l1_3x4_a' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/cathedral/i);
  await page.getByTestId('seed').fill('9');
  await page.getByTestId('detail').selectOption('Far');
  await page.getByLabel('Night').check();
  await expect(page.locator('.facts')).toContainText('3 × 4 tiles');
  expect(errors).toEqual([]);
});
