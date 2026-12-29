/**
 * What a model part is made of, read from its material name in the source art. The city material
 * uses it for seasons, snow, rain, lit windows and paint. Pure, so the scripts can use it too.
 */
export const Surface = {
  Plain: 0,
  Lawn: 1,
  Foliage: 2,
  Glass: 3,
  Glow: 4,
  Water: 5,
  Tarmac: 6,
  Wall: 7,
  Roof: 8,
  Metal: 9,
  Glazing: 10,
} as const;
export type Surface = (typeof Surface)[keyof typeof Surface];

const RULES: readonly (readonly [RegExp, Surface])[] = [
  [/^glow|_glow|streetlight_lens/, Surface.Glow],
  [/^glass_tint|windscreen/, Surface.Glazing],
  [/^glass|window|skylight|aqua_glass|caseglass/, Surface.Glass],
  [/^(grass|lawn|pitch|mown|verge|moss)|_grass|meadow|turf/, Surface.Lawn],
  [/^(leaf|hedge|shrub|ivy|flower)|foliage|leaf/, Surface.Foliage],
  [/^(water|pool|ice)|_water/, Surface.Water],
  [/^(asphalt|tarmac)/, Surface.Tarmac],
  [/^roof_|^slate|roof_tile/, Surface.Roof],
  [/^(render|brick|stucco|plaster|cladding)/, Surface.Wall],
  [/^(steel|rail_steel|corrugated|shutter|gilt|chrome|alloy)/, Surface.Metal],
];

export function surfaceOf(materialName: string): Surface {
  const name = materialName.toLowerCase().replace(/^custom_/, '');
  for (const [pattern, surface] of RULES) if (pattern.test(name)) return surface;
  return Surface.Plain;
}
