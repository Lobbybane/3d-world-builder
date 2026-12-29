/** Lets the automatic mayor play for a while in the open page, for screenshots of a lived-in city. */
import type { Game } from '../src/sim/game.ts';
import { MONTH } from '../src/config/balance.ts';
import { Mayor } from './player.ts';

export function grow(game: Game, days: number): void {
  const mayor = new Mayor(game);
  for (let t = 0; t < days; t++) {
    if (t % MONTH === 0) mayor.think();
    game.tick();
  }
}

/** A small layout with every kind of road and rail in it, for screenshots and tests. */
export function crossroads(game: Game, x: number, y: number): string[] {
  const { width } = game.world;
  const line = (x0: number, y0: number, x1: number, y1: number): number[] => {
    const path: number[] = [];
    for (let k = 0; k <= Math.abs(x1 - x0) + Math.abs(y1 - y0); k++) path.push((y + y0 + Math.sign(y1 - y0) * k) * width + x + x0 + Math.sign(x1 - x0) * k);
    return path;
  };
  const wrong: string[] = [];
  const run = (command: Parameters<Game['run']>[0]): void => {
    const plan = game.run(command);
    if (!plan.ok) wrong.push(`${command.type}: ${plan.reason}`);
  };
  const road = (...at: [number, number, number, number]): void => run({ type: 'placeRoad', path: line(...at), kind: 1, bridge: 1 });
  run({ type: 'motorway', path: line(0, 12, 22, 12) });
  for (const cx of [2, 9, 16]) road(cx, 0, cx, 11);
  road(9, 14, 9, 18);
  road(2, 2, 16, 2);
  road(2, 8, 16, 8);
  run({ type: 'rail', path: [...line(0, 5, 20, 5), ...line(20, 6, 20, 10)] });
  run({ type: 'placeBuilding', id: 'station', x: x + 5, y: y + 5, turn: 0, seed: 1 });
  run({ type: 'placeBuilding', id: 'station', x: x + 13, y: y + 5, turn: 1, seed: 1 });
  const at = (cx: number, cy: number): number => (y + cy) * width + x + cx;
  const styles: [number, number, number][] = [[9, 2, 1], [9, 8, 2], [4, 2, 3], [6, 2, 4], [11, 2, 5], [13, 2, 6], [15, 2, 7], [4, 8, 8], [6, 8, 9], [12, 8, 10], [16, 8, 1], [2, 8, 2]];
  for (const [cx, cy, style] of styles) run({ type: 'junction', tile: at(cx, cy), style });
  run({ type: 'wire', path: line(18, 0, 18, 4) });
  run({ type: 'wall', path: line(12, 15, 18, 15) });
  return wrong;
}
