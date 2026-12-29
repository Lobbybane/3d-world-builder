/** Settings, taxes and loans. These take effect at once and are not part of undo. */
import { BUDGET } from '../../config/balance.ts';
import { refuse, type Plan } from '../plan.ts';
import type { Settings } from '../settings.ts';
import type { World } from '../world.ts';

export interface ChangeSettings {
  type: 'settings';
  change: Partial<Settings>;
}
export interface SetTax {
  type: 'tax';
  zone: 1 | 2 | 3;
  percent: number;
}
export interface TakeLoan {
  type: 'loan';
  /** Which of the offers in BUDGET.loans. */
  offer: number;
}
export interface RepayLoan {
  type: 'repay';
  loan: number;
}

const now = (apply: () => void): Plan => ({ ok: true, cost: 0, tiles: [], bad: [], apply });

export function planSettings(world: World, command: ChangeSettings): Plan {
  return now(() => {
    if (command.change.money === 'budget' && world.settings.money !== 'budget' && world.money < BUDGET.start) world.money = BUDGET.start;
    world.settings = { ...world.settings, ...command.change };
  });
}

export function planTax(world: World, command: SetTax): Plan {
  return now(() => {
    world.taxes[command.zone] = Math.max(BUDGET.lowestTax, Math.min(BUDGET.highestTax, Math.round(command.percent)));
  });
}

export function planLoan(world: World, command: TakeLoan): Plan {
  const offer = BUDGET.loans[command.offer];
  if (!offer) return refuse('No such loan', []);
  if (world.loans.length >= BUDGET.mostLoans) return refuse(`The bank lends at most ${BUDGET.mostLoans} loans at a time`, []);
  return now(() => {
    const left = Math.round(offer.amount * (1 + offer.interest));
    world.loans.push({ left, monthly: Math.ceil(left / offer.months) });
    world.money += offer.amount;
    world.ledger.loans += offer.amount;
  });
}

export function planRepay(world: World, command: RepayLoan): Plan {
  const loan = world.loans[command.loan];
  if (!loan) return refuse('That loan is paid off', []);
  if (world.money < loan.left) return refuse('Not enough money to pay it off', []);
  return now(() => {
    world.loans.splice(command.loan, 1);
    world.money -= loan.left;
    world.ledger.loans -= loan.left;
  });
}
