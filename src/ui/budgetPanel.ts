/** Taxes, last month's money and loans. Only opened in budget mode. */
import { BUDGET } from '../config/balance.ts';
import type { Command } from '../sim/commands/index.ts';
import type { Plan } from '../sim/plan.ts';
import { forecast } from '../sim/systems/budget.ts';
import type { Ledger, World } from '../sim/world.ts';
import { button, el } from './dom.ts';
import type { PanelContent } from './sidePanel.ts';
import { money, signed } from './words.ts';

const LINES: [keyof Ledger, string][] = [
  ['grant', 'Town grant'], ['homes', 'Tax from homes'], ['shops', 'Tax from shops'], ['industry', 'Tax from industry'],
  ['services', 'Power, water and services'], ['roads', 'Roads'], ['parks', 'Parks and attractions'], ['transport', 'Transport'], ['loans', 'Loan repayments'],
];

export function budgetPanel(world: () => World, run: (command: Command) => Plan): PanelContent {
  const lines = LINES.map(([key, name]) => ({ key, row: el('tr', {}, el('th', { text: name, attr: { scope: 'row' } }), el('td')) }));
  const total = el('td');
  const funding = el('p', { class: 'note' });
  const loans = el('div', { class: 'loans' });
  const taxes = ([[1, 'Homes'], [2, 'Shops'], [3, 'Industry']] as const).map(([zone, name]) => {
    const out = el('output', { attr: { for: `tax-${zone}` } });
    const input = el('input', { attr: { type: 'range', id: `tax-${zone}`, min: String(BUDGET.lowestTax), max: String(BUDGET.highestTax), step: '1' }, data: { testid: `tax-${zone}` }, on: { input: () => { run({ type: 'tax', zone, percent: Number(input.value) }); update(); } } });
    return { zone, input, out, row: el('div', { class: 'tax' }, el('label', { text: name, attr: { for: `tax-${zone}` } }), input, out) };
  });
  const offers = BUDGET.loans.map((o, offer) =>
    button({ class: 'wide', data: { testid: `loan-${offer}` }, on: { click: () => { run({ type: 'loan', offer }); drawn = ''; update(); } } }, `Borrow ${money(o.amount)}`, el('small', { text: `${money(Math.ceil((o.amount * (1 + o.interest)) / o.months))} a month for ${o.months / 12} years` })),
  );
  let drawn = '';
  const update = (): void => {
    const w = world();
    const month = forecast(w);
    let sum = 0;
    for (const { key, row } of lines) {
      sum += month[key];
      row.hidden = month[key] === 0;
      row.lastElementChild!.textContent = signed(month[key]);
    }
    total.textContent = signed(sum);
    total.classList.toggle('bad-text', sum < 0);
    for (const t of taxes) {
      if (document.activeElement !== t.input) t.input.value = String(w.taxes[t.zone]);
      t.out.textContent = `${w.taxes[t.zone]}%`;
    }
    funding.hidden = w.funding >= 100;
    funding.textContent = `The city is in debt, so services run at ${w.funding}%. Loan repayments are on hold until it recovers.`;
    const key = w.loans.map((l) => l.left).join();
    if (key === drawn) return;
    drawn = key;
    loans.replaceChildren(
      ...w.loans.map((l, k) =>
        el('div', { class: 'loan' }, el('span', { text: `${money(l.left)} left, ${money(l.monthly)} a month` }), button({ class: 'outlined', on: { click: () => { run({ type: 'repay', loan: k }); drawn = ''; update(); } } }, 'Pay off')),
      ),
    );
  };
  const body = el(
    'div',
    { class: 'budget' },
    funding,
    el('h3', { text: 'Taxes' }),
    ...taxes.map((t) => t.row),
    el('h3', { text: 'Each month' }),
    el('table', {}, el('tbody', {}, ...lines.map((l) => l.row)), el('tfoot', {}, el('tr', {}, el('th', { text: 'Total', attr: { scope: 'row' } }), total))),
    el('h3', { text: 'Loans' }),
    loans,
    ...offers,
  );
  return { id: 'budget', title: 'Budget', body, update };
}
