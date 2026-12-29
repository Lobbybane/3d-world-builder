/** The toolbar's groups and the tools in them. */
import { BRIDGE_STYLES } from '../config/roads.ts';
import { BUILDINGS, type BuildingGroup, type BuildingType } from '../config/buildings.ts';
import { turnedSize } from '../sim/commands/building.ts';
import { elbow, type Tool, type ToolOption } from './tools.ts';

export interface ToolSet {
  id: string;
  name: string;
  icon: string;
  /** Key that opens it, and moves to its next tool when pressed again. */
  key: string;
  tools: Tool[];
}

let bridge = 1;
const bridgeStyle: ToolOption = {
  label: 'Bridges',
  choices: BRIDGE_STYLES.map((b) => ({ id: b.id, name: b.name, icon: b.icon })),
  get: () => BRIDGE_STYLES[bridge].id,
  set: (id) => {
    bridge = BRIDGE_STYLES.findIndex((b) => b.id === id);
  },
};

/** Shared by all building tools, so the next one faces the same way. */
const hand = { turn: 0, seed: 1 };

function buildingTool(t: BuildingType, section?: string): Tool {
  /** The building's middle sits under the pointer. */
  const place = (at: { x: number; y: number }): { id: string; x: number; y: number; turn: number } => {
    const { w, h } = turnedSize(t.id, hand.turn);
    return { id: t.id, x: at.x - Math.floor((w - 1) / 2), y: at.y - Math.floor((h - 1) / 2), turn: hand.turn };
  };
  return {
    id: t.id,
    name: t.name,
    icon: t.zone ? `buildings/${t.id}` : t.id,
    section,
    hint: 'Click to place it. Press R to turn it',
    about: describe(t),
    price: t.cost,
    command: ({ to }) => ({ type: 'placeBuilding', ...place(to), seed: hand.seed }),
    ghost: ({ to }) => place(to),
    actions: [
      { name: 'Turn', key: 'R', code: 'KeyR', run: () => (hand.turn = (hand.turn + 1) % 4) },
      ...(t.zone ? [{ name: 'New paint', key: 'V', code: 'KeyV', run: () => void hand.seed++ }] : []),
    ],
  };
}

/** What a building does, in a few words. */
export function describe(t: BuildingType): string {
  const parts = [`${t.w} × ${t.h} tiles`];
  if (t.people) parts.push(t.zone === 1 ? `${t.people} residents` : `${t.people} jobs`);
  if (t.power) parts.push(`${t.power.toLocaleString('en')} power`);
  if (t.water) parts.push(`${t.water.toLocaleString('en')} water`);
  if (t.service && t.capacity) parts.push(`serves ${t.capacity.toLocaleString('en')} people within ${t.range} tiles by road`);
  if (t.landValue) parts.push(`lifts land value within ${t.range} tiles`);
  if (t.pollution) parts.push('pollutes');
  if (t.noise && t.noise >= 20) parts.push('noisy');
  if (t.nearWater) parts.push('needs water beside it');
  return `${t.blurb ? `${t.blurb}. ` : ''}${parts.join(', ')}`;
}

const inGroup = (group: BuildingGroup, section?: string): Tool[] => [...BUILDINGS.values()].filter((t) => t.group === group).map((t) => buildingTool(t, section));

export function toolSets(): ToolSet[] {
  return [
    {
      id: 'roads',
      name: 'Roads',
      icon: 'road',
      key: '1',
      tools: [
        {
          id: 'street',
          name: 'Road',
          icon: 'road',
          hint: 'Drag to draw a road. Cross water to build a bridge',
          options: [bridgeStyle],
          command: (drag, game) => ({ type: 'placeRoad', path: elbow(game.world.width, drag), kind: 1, bridge }),
        },
      ],
    },
    { id: 'buildings', name: 'Buildings', icon: 'commercial', key: '3', tools: [...inGroup('homes', 'Homes'), ...inGroup('shops', 'Shops and offices'), ...inGroup('industry', 'Industry')] },
    { id: 'utilities', name: 'Utilities', icon: 'powerPlant', key: '4', tools: [...inGroup('power', 'Power'), ...inGroup('water', 'Water')] },
    {
      id: 'services',
      name: 'Services',
      icon: 'fireStation',
      key: '5',
      tools: [...inGroup('fire', 'Fire'), ...inGroup('police', 'Police'), ...inGroup('health', 'Health'), ...inGroup('education', 'Education')],
    },
    { id: 'parks', name: 'Parks', icon: 'smallPark', key: '6', tools: inGroup('parks') },
    { id: 'leisure', name: 'Leisure', icon: 'footballStadium', key: '7', tools: inGroup('leisure') },
    { id: 'landmarks', name: 'Landmarks', icon: 'townHall', key: '8', tools: inGroup('landmarks') },
    { id: 'transport', name: 'Transport', icon: 'station', key: '9', tools: inGroup('transport') },
  ];
}
