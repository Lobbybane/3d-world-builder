/**
 * Takes a screenshot of the running game for art checks.
 *   node scripts/shot.ts <out.png> "<query>" [x,y,distance,turnDegrees] [js to run first]
 */
import { chromium } from '@playwright/test';

const [out = 'shot.png', query = '', pose, script] = process.argv.slice(2);
const port = process.env['PORT'] ?? '5173';
const size = (process.env['SIZE'] ?? '1280x800').split('x').map(Number);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
const seen = new Set<string>();
page.on('console', (m) => !seen.has(m.text().slice(0, 60)) && seen.add(m.text().slice(0, 60)) && (m.type() === 'error' || m.type() === 'warning') && !/GPU stall|swiftshader/i.test(m.text()) && console.log('console:', m.text().slice(0, 900)));
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 900)));
const [path, search = ''] = query.includes('?') ? query.split('?') : ['', query];
await page.goto(`http://localhost:${port}/${path}?${search}`);
await page.waitForFunction(() => 'game' in window, null, { timeout: 30_000 });
if (script) await page.evaluate(script);
const result = await page.evaluate(async (at) => {
  const { view, library } = (window as unknown as { game: { view: import('../src/render/cityView.ts').CityView; library: import('../src/assets/library.ts').ModelLibrary } }).game;
  view.renderer.setAnimationLoop(null);
  if (at) {
    const [x, y, d, t] = at.split(',').map(Number);
    view.rig.lookAt(x * 13, y * 13, d, (t * Math.PI) / 180);
  }
  view.sync();
  view.buildings.settle();
  view.rig.settle();
  view.render(1);
  for (let i = 0; i < 60; i++) {
    view.updateDetail();
    if (library.pending === 0 && i > 14) break;
    await new Promise((r) => setTimeout(r, library.pending ? 120 : 5));
  }
  view.render(0.016);
  const start = performance.now();
  view.render(0.016);
  return { ...view.stats, ms: Math.round(performance.now() - start) };
}, pose ?? null);
await page.screenshot({ path: out });
console.log(out, JSON.stringify(result));
await browser.close();
