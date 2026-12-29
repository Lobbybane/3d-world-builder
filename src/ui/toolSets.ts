/** The toolbar's groups and the tools in them. */
import { BRIDGE_STYLES } from '../config/roads.ts';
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
  ];
}
