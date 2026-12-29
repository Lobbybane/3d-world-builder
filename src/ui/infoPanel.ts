/** Click a building to see how it is doing and why; click land to see what it is worth. */
import { buildingType, grownTypes } from '../config/buildings.ts';
import type { Command } from '../sim/commands/index.ts';
import type { Plan } from '../sim/plan.ts';
import { factors, outlook, type Need } from '../sim/systems/wellbeing.ts';
import { zoneKind, type Building, type World } from '../sim/world.ts';
import { button, el, icon } from './dom.ts';
import type { PanelContent } from './sidePanel.ts';
import { count } from './words.ts';

const GOOD: Partial<Record<Need, string>> = { services: 'Services close by', parks: 'Pleasant parks and sights nearby', taxes: 'Low taxes' };
const BAD: Record<Need, string> = {
  road: 'No street at its edge',
  power: 'No power. Join it by road to a plant with power to spare',
  water: 'No water. Join it by road to a pump or tower with water to spare',
  jobs: 'Not enough jobs within reach',
  workers: 'Not enough workers within reach',
  customers: 'Not enough customers within reach',
  goods: 'Short of goods: industry is far away or too small',
  services: 'Few services',
  parks: 'No parks',
  pollution: 'Pollution in the air',
  noise: 'Too noisy',
  crime: 'Crime nearby. Police would help',
  traffic: 'Jammed street outside',
  taxes: 'High taxes',
  fire: 'On fire! Fire stations close by put fires out sooner',
};
const KIND = ['', 'Homes', 'Shops and offices', 'Industry'];

const level = (v: number, words: readonly [string, string, string]): string => (v < 25 ? words[0] : v < 55 ? words[1] : words[2]);

export function buildingPanel(world: () => World, id: number, run: (command: Command) => Plan, onGone: () => void, onClose: () => void): PanelContent {
  const b = (): Building | undefined => world().buildings.get(id);
  const first = b()!;
  const type = buildingType(first.type);
  const summary = el('p', { class: 'facts' });
  const meter = el('i');
  const mood = el('div', { class: 'mood', attr: { role: 'meter', 'aria-label': 'Wellbeing', 'aria-valuemin': '0', 'aria-valuemax': '100' } }, meter);
  const reasons = el('ul', { class: 'reasons', data: { testid: 'reasons' } });
  const lock = button({ class: 'outlined', data: { testid: 'lock' }, attr: { 'aria-pressed': 'false' }, on: { click: () => { run({ type: 'changeBuilding', building: id, locked: !b()?.locked }); update(); } } }, 'Lock');
  const turn = button({ class: 'outlined', data: { testid: 'turn' }, on: { click: () => rotate() } }, 'Turn');
  const change = button({ class: 'outlined', data: { testid: 'variant' }, on: { click: () => variant() } }, 'Change look');
  const rotate = (): void => {
    const now = b();
    // Oblong buildings turn half way round, so that they stay on their plot.
    if (now) run({ type: 'changeBuilding', building: id, turn: (now.turn + (now.w === now.h ? 1 : 2)) % 4 });
  };
  const variant = (): void => {
    const now = b();
    if (!now) return;
    const list = grownTypes(type.zone ?? 0, now.w);
    const next = list[(list.findIndex((t) => t.id === now.type) + 1) % list.length];
    run({ type: 'changeBuilding', building: id, id: next.id, seed: now.seed + 1 });
    onGone();
  };
  let shown = '';
  const update = (): void => {
    const now = b();
    if (!now) return onGone();
    const w = world();
    const list = factors(w, now, type).sort((p, q) => p.effect - q.effect);
    const people = type.people ? `${count(now.people)} of ${count(type.people)} ${type.zone === 1 ? 'residents' : 'jobs filled'}` : '';
    const parts = [
      now.abandoned ? 'Empty' : people,
      type.power ? `Makes ${count((type.power * w.funding) / 100)} power` : '',
      type.water ? `Supplies ${count((type.water * w.funding) / 100)} water` : '',
      type.service ? `Reaches ${type.range} tiles by road, for up to ${count(type.capacity ?? 0)} people` : '',
      type.id === 'station' ? 'Trains run between stations joined by rail' : type.id === 'busStop' ? 'Buses run once there are two stops' : '',
      type.blurb ?? '',
    ].filter(Boolean);
    summary.textContent = parts.join('. ');
    mood.hidden = !type.zone;
    meter.style.width = `${now.health}%`;
    meter.className = now.health < 35 ? 'low' : now.health < 60 ? 'middle' : 'high';
    mood.setAttribute('aria-valuenow', String(now.health));
    lock.ariaPressed = String(now.locked);
    lock.textContent = now.locked ? 'Locked' : 'Lock';
    const key = JSON.stringify([list, now.abandoned]);
    if (key === shown) return;
    shown = key;
    const items = list.map((f) => el('li', { class: f.effect > 0 ? 'good' : 'bad' }, f.effect > 0 ? (GOOD[f.need] ?? BAD[f.need]) : BAD[f.need]));
    if (now.abandoned) items.unshift(el('li', { class: 'bad' }, outlook(list) >= 45 ? 'Empty, but people will soon be back' : 'Everyone has left'));
    if (items.length === 0) items.push(el('li', { class: 'good' }, type.zone ? 'Nothing to complain about' : 'Working well'));
    reasons.replaceChildren(...items);
  };
  return {
    id: 'info', title: type.name, update, onClose,
    body: el(
      'div',
      { class: 'info', data: { testid: 'info' } },
      el('div', { class: 'info-head' }, icon(type.zone ? `buildings/${type.id}` : type.id, 72), summary),
      mood,
      reasons,
      el('div', { class: 'row' }, turn, type.zone ? change : null, lock),
      el('p', { class: 'note', text: 'Locked buildings never change, empty or get cleared.' }),
    ),
  };
}

export function landPanel(world: () => World, x: number, y: number, onClose: () => void): PanelContent {
  const body = el('ul', { class: 'reasons', data: { testid: 'reasons' } });
  const w0 = world();
  const i = w0.index(x, y);
  const title = (): string => {
    const w = world();
    if (w.road[i]) return w.bridge[i] ? 'Bridge' : w.road[i] === 2 ? 'Motorway' : 'Street';
    if (w.rail[i]) return 'Railway';
    if (w.isWater(x, y)) return 'Water';
    return w.zone[i] ? `Zoned for ${KIND[zoneKind(w.zone[i])].toLowerCase()}` : 'Open land';
  };
  let shown = '';
  const update = (): void => {
    const w = world();
    const items: [string, boolean | null][] = [];
    if (w.road[i]) {
      items.push([`${w.traffic[i]}% full`, w.traffic[i] < 70 ? true : w.traffic[i] > 100 ? false : null]);
      if (w.settings.utilities) items.push([['No power', 'Power is running short', 'Carries power'][w.power[i]], w.power[i] === 2], [['No water', 'Water is running short', 'Carries water'][w.water[i]], w.water[i] === 2]);
    } else if (!w.isWater(x, y)) {
      items.push([`${level(w.landValue[i], ['Low', 'Fair', 'High'])} land value`, w.landValue[i] >= 55 ? true : w.landValue[i] < 25 ? false : null]);
      if (w.pollution[i] >= 15) items.push([level(w.pollution[i], ['A little pollution', 'Polluted', 'Badly polluted']), false]);
      if (w.crime[i] >= 25) items.push([level(w.crime[i], ['Some crime', 'Some crime', 'A lot of crime']), false]);
      if (w.zone[i]) {
        const near = [i - w.width, i + 1, i + w.width, i - 1].filter((n) => w.road[n] === 1);
        if (near.length === 0) items.push(['No street beside it. It can still join a neighbour’s plot', null]);
        else if (w.settings.utilities && !near.some((n) => w.power[n] === 2)) items.push(['The street beside it has no power to spare', false]);
        else if (w.settings.utilities && !near.some((n) => w.water[n] === 2)) items.push(['The street beside it has no water to spare', false]);
        else if (w.demand[zoneKind(w.zone[i])] <= 0) items.push([`No demand for ${KIND[zoneKind(w.zone[i])].toLowerCase()} now`, false]);
        else items.push(['Ready to be built on', true]);
      }
    }
    const key = JSON.stringify(items);
    if (key === shown) return;
    shown = key;
    body.replaceChildren(...items.map(([text, good]) => el('li', { class: good === null ? '' : good ? 'good' : 'bad', text })));
  };
  return { id: 'info', title: title(), body: el('div', { class: 'info' }, body), update, onClose };
}
