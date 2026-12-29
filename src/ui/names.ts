/** Makes up a name for a new city. */
import { hash01 } from '../sim/rng.ts';

const FIRST = ['Rose', 'Oak', 'Maple', 'Amber', 'Willow', 'Fern', 'Honey', 'Copper', 'Clover', 'Bramble', 'Hazel', 'Silver', 'Apple', 'Juniper', 'Marl', 'Thistle', 'Penny', 'Lark', 'Otter', 'Kettle'];
const LAST = ['wick', 'ford', 'bridge', 'ton', 'haven', 'field', 'bourne', 'mouth', 'well', 'dale', 'combe', 'stead', 'minster', 'brook'];

export function cityName(seed: number): string {
  return FIRST[Math.floor(hash01(seed, 21) * FIRST.length)] + LAST[Math.floor(hash01(seed, 22) * LAST.length)];
}
