/** Draws toolbar icons for the zoned buildings, which the source art has none for. Needs the dev server. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { BUILDINGS } from '../src/config/buildings.ts';

const out = new URL('../public/icons/buildings/', import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
await page.goto('http://localhost:5173/gallery/?icons&still&bare');
await page.waitForFunction(() => 'game' in window);
for (const t of BUILDINGS.values()) {
  if (!t.zone) continue;
  const webp = await page.evaluate(async (model) => {
    const { drawIcon } = (window as unknown as { game: { drawIcon(id: string, size: number): Promise<string> } }).game;
    const image = new Image();
    image.src = await drawIcon(model, 512);
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const c = canvas.getContext('2d')!;
    c.imageSmoothingQuality = 'high';
    c.drawImage(image, 0, 0, 128, 128);
    return canvas.toDataURL('image/webp', 0.9).split(',')[1];
  }, t.model);
  writeFileSync(new URL(`${t.id}.webp`, out), Buffer.from(webp, 'base64'));
}
await browser.close();
