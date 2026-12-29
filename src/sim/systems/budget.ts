/** Money at the end of each month, in budget mode. */
import { BUDGET } from '../../config/balance.ts';
import { buildingType } from '../../config/buildings.ts';
import { emptyLedger, Road, type Ledger, type World } from '../world.ts';

/** What a month brings in and costs at today's size. */
export function forecast(world: World): Ledger {
  const l = emptyLedger();
  l.grant = BUDGET.grant;
  const keys = [null, 'homes', 'shops', 'industry'] as const;
  const funding = world.funding / 100;
  for (const b of world.buildings.values()) {
    const t = buildingType(b.type);
    if (t.zone) l[keys[t.zone]!] += b.people * BUDGET.tax[t.zone] * world.taxes[t.zone];
    if (t.upkeep) l[t.group === 'transport' ? 'transport' : t.group === 'parks' || t.group === 'landmarks' || t.group === 'leisure' ? 'parks' : 'services'] -= t.upkeep * funding;
  }
  for (let i = 0; i < world.size; i++) {
    if (world.road[i]) l.roads -= world.bridge[i] ? BUDGET.bridge : world.road[i] === Road.Motorway ? BUDGET.motorway : BUDGET.street;
    if (world.rail[i]) l.transport -= BUDGET.rail;
  }
  // Repayments wait while the city is in debt.
  if (world.money >= 0) for (const loan of world.loans) l.loans -= Math.min(loan.left, loan.monthly);
  for (const k of Object.keys(l) as (keyof Ledger)[]) l[k] = Math.round(l[k]);
  return l;
}

const total = (l: Ledger, sign: 1 | -1): number => Object.values(l).reduce((sum: number, v: number) => (v * sign > 0 ? sum + v * sign : sum), 0);

export function endMonth(world: World): void {
  let income = 0;
  let spending = 0;
  if (world.settings.money === 'budget') {
    const month = forecast(world);
    const change = Object.values(month).reduce((a: number, b: number) => a + b, 0);
    if (world.money >= 0) for (const loan of world.loans) loan.left -= Math.min(loan.left, loan.monthly);
    world.loans = world.loans.filter((loan) => loan.left > 0);
    // Loans and building work were already paid when they happened.
    month.building = world.ledger.building;
    month.loans += world.ledger.loans;
    world.money = Math.round(world.money + change);
    world.lastLedger = month;
    income = total(month, 1);
    spending = total(month, -1);
    const cut = world.money < 0 ? Math.max(BUDGET.fundingFloor, 100 - Math.ceil(-world.money / BUDGET.cutEvery)) : 100;
    world.funding += Math.max(-5, Math.min(10, cut - world.funding));
  } else world.funding = 100;
  world.ledger = emptyLedger();
  const { population, jobs } = world.stats;
  world.history.push({ population, jobs, money: world.money, income, spending });
  if (world.history.length > BUDGET.history) world.history.shift();
}
