/** Plays 20 in-game years without a screen, in both money modes, and reports how the city did. */
import { MONTH, YEAR } from '../src/config/balance.ts';
import { Game } from '../src/sim/game.ts';
import { createWorld } from '../src/sim/terrain.ts';
import type { World } from '../src/sim/world.ts';
import { Mayor } from './player.ts';

export interface Result {
  world: World;
  slowest: number;
  average: number;
  lowestMoney: number;
}

export function play(money: 'unlimited' | 'budget', years: number, seed = 7, report = false, size = 64): Result {
  const world = createWorld({ width: size, height: size, seed, terrain: 'flat' });
  world.settings = { ...world.settings, money };
  const game = new Game(world);
  const mayor = new Mayor(game);
  const times: number[] = [];
  let lowestMoney = world.money;
  for (let t = 0; t < years * YEAR; t++) {
    if (t % MONTH === 0) mayor.think();
    const start = performance.now();
    game.tick();
    times.push(performance.now() - start);
    lowestMoney = Math.min(lowestMoney, world.money);
    if (report && (t + 1) % YEAR === 0 && ((t + 1) / YEAR <= 3 || ((t + 1) / YEAR) % 2 === 0)) {
      const s = world.stats;
      const month = world.history.at(-1)!;
      const cells = [(t + 1) / YEAR, s.population, s.jobs, s.abandoned, world.buildings.size, s.happiness, s.congestion, world.demand.slice(1).join('/'), ...(money === 'budget' ? [world.money, month.income - month.spending] : [])];
      console.log(cells.map((c) => String(c).padStart(9)).join(' '));
    }
  }
  times.sort((a, b) => a - b);
  return { world, slowest: times[Math.floor(times.length * 0.99)], average: times.reduce((a, b) => a + b, 0) / times.length, lowestMoney };
}

if (process.argv[1]?.endsWith('simulate-20-years.ts')) {
  let bad = false;
  for (const money of ['unlimited', 'budget'] as const) {
    console.log(`\n${money === 'budget' ? 'Budget' : 'Unlimited money'}`);
    console.log(['year', 'people', 'jobs', 'empty', 'buildings', 'happy', 'traffic', 'R/C/I', ...(money === 'budget' ? ['money', 'monthly'] : [])].map((c) => c.padStart(9)).join(' '));
    const r = play(money, 20, Number(process.argv[2] ?? 7), true);
    console.log(`tick ${r.average.toFixed(2)} ms on average, ${r.slowest.toFixed(2)} ms at the 99th percentile${money === 'budget' ? `, lowest money ${r.lowestMoney}` : ''}`);
    const { stats, buildings } = r.world;
    if (stats.population < 3000 || stats.abandoned > buildings.size * 0.08 || r.slowest > 5 || (money === 'budget' && r.world.money < 0)) bad = true;
  }
  if (bad) {
    console.error('\nOutside the agreed limits');
    process.exitCode = 1;
  }
}
