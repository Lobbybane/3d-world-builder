/** Every rule and look of the city that can be switched while playing. */
import type { Command } from '../sim/commands/index.ts';
import type { Plan } from '../sim/plan.ts';
import { SEASONS, TIMES, WEATHERS, type Settings } from '../sim/settings.ts';
import { el } from './dom.ts';
import type { PanelContent } from './sidePanel.ts';

type Pick = { [K in keyof Settings]: { key: K; name: string; choices: readonly (readonly [Settings[K], string])[]; hint?: string } }[keyof Settings];

const titled = <T extends string>(list: readonly T[], auto: string): (readonly [T, string])[] => list.map((v) => [v, v === 'auto' ? auto : v[0].toUpperCase() + v.slice(1)] as const);
const onOff = [[true, 'On'], [false, 'Off']] as const;

const RULES: Pick[] = [
  { key: 'money', name: 'Money', choices: [['unlimited', 'Unlimited'], ['budget', 'Budget']] },
  { key: 'demand', name: 'Demand', choices: [['real', 'Realistic'], ['high', 'Always high']] },
  { key: 'utilities', name: 'Power and water needs', choices: onOff },
  { key: 'pollution', name: 'Pollution', choices: onOff },
  { key: 'crime', name: 'Crime', choices: onOff },
  { key: 'fire', name: 'Fires', choices: onOff },
];
const LOOKS: Pick[] = [
  { key: 'time', name: 'Time of day', choices: titled(TIMES, 'Changes') },
  { key: 'weather', name: 'Weather', choices: titled(WEATHERS, 'Changes') },
  { key: 'season', name: 'Season', choices: titled(SEASONS, 'Changes') },
];

/** One row of joined-up radio buttons per setting. */
export function settingRows(get: () => Settings, set: (change: Partial<Settings>) => void, group: string, which: 'rules' | 'looks'): { rows: HTMLElement[]; update: () => void } {
  const inputs: { input: HTMLInputElement; on: () => boolean }[] = [];
  const rows = (which === 'rules' ? RULES : LOOKS).map((pick) =>
    el(
      'fieldset',
      { class: 'setting' },
      el('legend', { text: pick.name }),
      el(
        'div',
        { class: 'segments' },
        ...(pick.choices as readonly (readonly [Settings[keyof Settings], string])[]).map(([value, name]) => {
          const input = el('input', { attr: { type: 'radio', name: `${group}-${pick.key}`, value: String(value) }, data: { testid: `${group}-${pick.key}-${value}` }, on: { change: () => set({ [pick.key]: value }) } });
          inputs.push({ input, on: () => get()[pick.key] === value });
          return el('label', {}, input, el('span', { text: name }));
        }),
      ),
    ),
  );
  const update = (): void => {
    for (const { input, on } of inputs) input.checked = on();
  };
  update();
  return { rows, update };
}

export function settingsPanel(get: () => Settings, run: (command: Command) => Plan, extra: HTMLElement[] = []): PanelContent {
  const set = (change: Partial<Settings>): void => void run({ type: 'settings', change });
  const rules = settingRows(get, set, 'set', 'rules');
  const looks = settingRows(get, set, 'set', 'looks');
  return {
    id: 'settings', title: 'Settings',
    body: el('div', { class: 'settings' }, ...rules.rows, el('h3', { text: 'Sky and seasons' }), ...looks.rows, ...extra),
    update: () => {
      rules.update();
      looks.update();
    },
  };
}
