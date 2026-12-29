/** The people on the pavements. */
export const PEOPLE = {
  /** Most on screen, and how many residents there are for each. */
  most: 240,
  residentsEach: 14,
  /** Metres a second, and the length of one walk cycle in metres. */
  speed: 1.5,
  cycle: 1.45,
  /** Distance of their line from the edge of the tile, in metres. */
  edge: 1.35,
  /** People are drawn a little larger than life, to read well from above. */
  size: 1.18,
  /** Beyond this camera distance nobody is drawn. */
  range: 560,
  /** Within this distance they are drawn in full detail. */
  near: 95,
  /** Seconds before someone reaches wherever they were going. */
  trip: [40, 140],
  /** Visitors strolling about parks and sights: how many at most, and how near the view they must be. */
  visitors: 150,
  visitRange: 230,
} as const;
