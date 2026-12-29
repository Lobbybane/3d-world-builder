/** How much the graphics card may be asked to draw in one frame, shadows included. */
export const DRAWING = {
  /** Above `most` triangles models get simpler, below `calm` they may get finer again. */
  most: 1_350_000,
  calm: 1_150_000,
  /** Steps up and down at each look, five times a second, and the furthest it goes. */
  tighten: 1.08,
  relax: 1.03,
  furthest: 4,
} as const;
