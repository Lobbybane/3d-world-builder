/** The toolbar's groups and the tools in them. */
import { BRIDGE_STYLES, JUNCTIONS } from '../config/roads.ts';
import { BUILDINGS, type BuildingGroup, type BuildingType } from '../config/buildings.ts';
import { PALETTE, ZONE_COLORS } from '../config/palette.ts';
import type { Game } from '../sim/game.ts';
import { turnedSize } from '../sim/commands/building.ts';
import { elbow, type Tool, type ToolOption } from './tools.ts';

export interface ToolSet {
  id: string;
  name: string;
  icon: string;
  /** Key that opens it, and moves to its next tool when pressed again. */
  key: string;
  tools: Tool[];
  /** Opens as one slim row with its first tool already in hand. */
  ready?: boolean;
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

let height = 'any';
const zoneHeight: ToolOption = {
  label: 'Height',
  choices: [{ id: 'any', name: 'Any' }, { id: 'low', name: 'Low' }],
  get: () => height,
  set: (id) => (height = id),
};

function zoneTool(id: string, name: string, iconName: string, kind: number, hint: string): Tool {
  return {
    id: `zone-${id}`, name, icon: iconName, hint, color: ZONE_COLORS[kind], options: kind ? [zoneHeight] : undefined,
    command: ({ from, to }) => ({ type: 'zone', zone: kind && height === 'low' ? kind + 3 : kind, x0: from.x, y0: from.y, x1: to.x, y1: to.y }),
  };
}

const lineTool = (id: 'wire' | 'wall', name: string, iconName: string, hint: string, section: string): Tool => ({
  id, name, icon: iconName, hint, section,
  command: (drag, game) => ({ type: id, path: elbow(game.world.width, drag) }),
});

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

let brush = 3;
const brushSize: ToolOption = {
  label: 'Brush',
  choices: [1, 3, 5, 9].map((n) => ({ id: `brush-${n}`, name: ['', 'Tiny', '', 'Small', '', 'Medium', '', '', '', 'Large'][n] })),
  get: () => `brush-${brush}`,
  set: (id) => (brush = Number(id.split('-')[1])),
};

/** A land tool aims for one level through a whole stroke, so dragging makes a shelf and another click goes a step further. */
function landTool(id: string, name: string, iconName: string, hint: string, way: 'raise' | 'lower' | 'level', aim: (corners: readonly number[]) => number): Tool {
  let level = 0;
  const from = (tile: { x: number; y: number }, game: Game): number => aim(game.world.tileCorners(tile.x, tile.y));
  return {
    id, name, icon: iconName, hint, brush: true, options: [brushSize],
    begin: (tile, game) => (level = from(tile, game)),
    command: ({ to, dragging }, game) => ({ type: 'land', x: to.x, y: to.y, size: brush, way, level: dragging ? level : from(to, game) }),
  };
}
const highest = (c: readonly number[]): number => Math.max(...c);
const lowest = (c: readonly number[]): number => Math.min(...c);

let species = 0;
const treeKind: ToolOption = {
  label: 'Kind',
  choices: ['Mixed', 'Oak', 'Pine', 'Maple', 'Birch', 'Lime', 'Cherry', 'Poplar', 'Cedar'].map((name, k) => ({ id: `tree-${k}`, name, icon: k ? `trees/${k}` : 'arboretum' })),
  get: () => `tree-${species}`,
  set: (id) => (species = Number(id.split('-')[1])),
};

const LAND: Tool[] = [
  landTool('raise', 'Raise', 'raiseLand', 'Click to raise the ground a step, or drag to spread the same height', 'raise', (c) => highest(c) + (highest(c) === lowest(c) ? 1 : 0)),
  landTool('lower', 'Lower', 'lowerLand', 'Click to lower the ground a step, or drag to spread the same height', 'lower', (c) => lowest(c) - (highest(c) === lowest(c) ? 1 : 0)),
  landTool('level', 'Level', 'trees/level', 'Drag to bring the land to the height where you started', 'level', (c) => Math.round(c.reduce((a, b) => a + b, 0) / 4)),
  landTool('lake', 'Water', 'trees/lake', 'Drag to dig a lake, a river or a stretch of sea', 'lower', () => -2),
  landTool('fill', 'Fill in', 'trees/fill', 'Drag over water to turn it into dry land', 'raise', () => 1),
  {
    id: 'plant', name: 'Trees', icon: 'arboretum', hint: 'Drag to plant trees', brush: true, options: [brushSize, treeKind],
    command: ({ to }) => ({ type: 'trees', x: to.x, y: to.y, size: brush, species }),
  },
  {
    id: 'fell', name: 'Clear trees', icon: 'bulldoze', hint: 'Drag to take trees away and nothing else', brush: true, options: [brushSize], color: PALETTE.bad,
    command: ({ to }) => ({ type: 'trees', x: to.x, y: to.y, size: brush, species: -1 }),
  },
];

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
      ready: true,
      tools: [
        {
          id: 'street',
          name: 'Road',
          icon: 'road',
          hint: 'Drag to draw a road. Cross water to build a bridge',
          options: [bridgeStyle],
          command: (drag, game) => ({ type: 'placeRoad', path: elbow(game.world.width, drag), kind: 1, bridge }),
        },
        {
          id: 'motorway',
          name: 'Motorway',
          icon: 'motorway',
          hint: 'Drag to lay a fast road, two tiles wide. Run a road straight into its side to join it',
          command: (drag, game) => ({ type: 'motorway', path: elbow(game.world.width, drag) }),
        },
        ...JUNCTIONS.flatMap((j, style): Tool[] =>
          j
            ? [{
                id: j.id, name: j.name, icon: j.icon, section: j.at === 'junction' ? 'Where roads meet' : 'On straight roads', price: j.cost,
                hint: `${j.hint}. Click ${j.at === 'junction' ? 'where three or four roads meet' : 'a straight stretch of road'}`,
                command: ({ to }, game) => ({ type: 'junction', tile: game.world.index(to.x, to.y), style }),
              }]
            : [],
        ),
      ],
    },
    {
      id: 'zones',
      name: 'Zones',
      icon: 'residential',
      key: '2',
      tools: [
        zoneTool('homes', 'Homes', 'residential', 1, 'Drag beside a street. Homes build themselves where there is power, water and work'),
        zoneTool('shops', 'Shops', 'commercial', 2, 'Drag beside a street. Shops and offices need customers and goods'),
        zoneTool('industry', 'Industry', 'industrial', 3, 'Drag beside a street, away from homes: industry brings jobs, noise and smoke'),
        zoneTool('clear', 'Clear zone', 'bulldoze', 0, 'Drag to take a zone away. Buildings grown there go with it'),
      ],
    },
    { id: 'buildings', name: 'Buildings', icon: 'commercial', key: '3', tools: [...inGroup('homes', 'Homes'), ...inGroup('shops', 'Shops and offices'), ...inGroup('industry', 'Industry')] },
    { id: 'utilities', name: 'Utilities', icon: 'powerPlant', key: '4', tools: [...inGroup('power', 'Power'), ...inGroup('water', 'Water'), lineTool('wire', 'Power line', 'powerLine', 'Drag to carry power across open country', 'Lines'), lineTool('wall', 'Flood wall', 'floodWall', 'Drag to build a wall, just for looks', 'Lines')] },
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
    { id: 'transport', name: 'Transport', icon: 'station', key: '9', tools: [{ id: 'rail', name: 'Railway', icon: 'rail', hint: 'Drag to lay track. Put two or more stations on it and trains will call', command: (drag, game) => ({ type: 'rail', path: elbow(game.world.width, drag) }) }, ...inGroup('transport')] },
    { id: 'land', name: 'Land', icon: 'raiseLand', key: '0', ready: true, tools: LAND },
  ];
}
