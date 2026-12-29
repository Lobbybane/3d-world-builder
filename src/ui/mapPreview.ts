/** Draws a small map of a city's land, for the New City screen. */
import { Color, SRGBColorSpace } from 'three';
import { PALETTE } from '../config/palette.ts';
import type { World } from '../sim/world.ts';

const bytes = (c: Color): [number, number, number] => {
  const hex = c.getHex(SRGBColorSpace);
  return [hex >> 16, (hex >> 8) & 255, hex & 255];
};
const mix = (a: string, b: string, t: number): [number, number, number] => bytes(new Color(a).lerp(new Color(b), t));

export function drawMap(canvas: HTMLCanvasElement, world: World): void {
  const scale = Math.max(1, Math.round(192 / world.width));
  canvas.width = world.width * scale;
  canvas.height = world.height * scale;
  const c = canvas.getContext('2d')!;
  const image = c.createImageData(canvas.width, canvas.height);
  const level = (x: number, y: number): number => {
    const [nw, ne, se, sw] = world.tileCorners(Math.floor(x), Math.floor(y));
    const [u, v] = [x % 1, y % 1];
    return (nw * (1 - u) + ne * u) * (1 - v) + (sw * (1 - u) + se * u) * v;
  };
  const wood = mix(PALETTE.grassDark, PALETTE.waterDeep, 0.25);
  for (let py = 0; py < canvas.height; py++)
    for (let px = 0; px < canvas.width; px++) {
      const x = (px + 0.5) / scale;
      const y = (py + 0.5) / scale;
      const h = level(x, y);
      let color: [number, number, number];
      if (h < 0) color = mix(PALETTE.waterShallow, PALETTE.waterDeep, Math.min(1, -h / 2.5));
      else if (h < 0.35) color = bytes(new Color(PALETTE.sand));
      else color = mix(PALETTE.grass, PALETTE.grassLight, Math.min(1, h / 7));
      const tx = x % 1 - 0.5;
      const ty = y % 1 - 0.5;
      if (h >= 0 && world.trees[world.index(Math.floor(x), Math.floor(y))] && tx * tx + ty * ty < 0.2) color = wood;
      // Light from the north-west, like the city itself.
      const slope = h > 0 ? h - level(Math.max(0, x - 0.7), Math.max(0, y - 0.7)) : 0;
      const light = 1 + Math.max(-0.22, Math.min(0.16, slope * 0.14));
      image.data.set([color[0] * light, color[1] * light, color[2] * light, 255], (py * canvas.width + px) * 4);
    }
  c.putImageData(image, 0, 0);
}
