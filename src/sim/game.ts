/** A running city: carries out commands, remembers them for undo, and moves time on. */
import { plan, type Command } from './commands/index.ts';
import { Edit } from './edit.ts';
import type { Plan } from './plan.ts';
import { settle, refresh, tick } from './simulate.ts';
import type { World } from './world.ts';

const UNDO_STEPS = 200;

interface Step {
  edit: Edit;
  /** Commands of one brush stroke are undone together. */
  stroke: number;
}

export class Game {
  readonly world: World;
  private readonly undoSteps: Step[] = [];
  /** Counts what the player has done, so that a save knows when it is out of date. */
  edits = 0;

  /** `asSaved` keeps everything exactly as it is in a loaded city. */
  constructor(world: World, asSaved = false) {
    this.world = world;
    if (!asSaved) settle(world);
  }

  /** What a command would do, for previews. */
  preview(command: Command): Plan {
    return plan(this.world, command);
  }

  /** Carries out a command if it is allowed. Pass the same stroke number to undo several as one. */
  run(command: Command, stroke = 0): Plan {
    const planned = plan(this.world, command);
    if (!planned.ok) return planned;
    const last = this.undoSteps.at(-1);
    const joined = stroke !== 0 && last?.stroke === stroke;
    const edit = joined ? last.edit : new Edit(this.world);
    planned.apply(edit);
    this.edits++;
    if (this.world.settings.money === 'budget' && planned.cost > 0) edit.pay(planned.cost);
    refresh(this.world);
    if (!joined && !edit.empty) {
      this.undoSteps.push({ edit, stroke });
      if (this.undoSteps.length > UNDO_STEPS) this.undoSteps.shift();
    }
    return planned;
  }

  /** Moves time on by one day. */
  tick(): void {
    tick(this.world);
  }

  get canUndo(): boolean {
    return this.undoSteps.length > 0;
  }

  undo(): boolean {
    const step = this.undoSteps.pop();
    step?.edit.revert();
    if (step) this.edits++;
    if (step) refresh(this.world);
    return step !== undefined;
  }
}
