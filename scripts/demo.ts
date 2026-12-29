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
