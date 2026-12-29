/** Runs the sim at the chosen speed, however fast the screen draws. */
import { TICKS_PER_SECOND } from '../config/balance.ts';
import type { Game } from '../sim/game.ts';

const MOST_PER_FRAME = 6;

export class Clock {
  /** 0 is paused. */
  speed = 1;
  /** Stands still without changing the chosen speed, while a menu is open. */
  held = false;
  private last = 1;
  private owed = 0;
  /** Smoothed time a tick takes, in milliseconds, for the F3 panel. */
  tickMs = 0;
  onChange: () => void = () => {};

  set(speed: number): void {
    if (speed > 0) this.last = speed;
    this.speed = speed;
    this.owed = 0;
    this.onChange();
  }

  toggle(): void {
    this.set(this.speed === 0 ? this.last : 0);
  }

  advance(game: Game, dt: number): void {
    if (this.held) return;
    this.owed += dt * this.speed * TICKS_PER_SECOND;
    for (let k = 0; this.owed >= 1 && k < MOST_PER_FRAME; k++) {
      this.owed--;
      const start = performance.now();
      game.tick();
      this.tickMs += (performance.now() - start - this.tickMs) * 0.05;
    }
    // After a hiccup, carry on from now and do not race to catch up.
    this.owed = Math.min(this.owed, 1);
  }
}
