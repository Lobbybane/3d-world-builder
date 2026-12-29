/** What moves or smokes on a model: made by scripts/scan-details.ts, in metres from the model's corner. */
export type Point = [number, number, number];
/** x, y, z and how wide it is. */
export type Spot = [number, number, number, number];

export interface Stroll {
  path: number[][];
  loop: boolean;
  /** How many people walk it when it is busy. */
  n: number;
  speed: number;
}

export type RideSpec =
  | { kind: 'wheel'; parts: Record<string, string>; hub: Point; radius: number; cabs: number; pivot: Point; hang: number; period: number }
  | { kind: 'coaster'; parts: { car: string; nose: string }; path: Point[]; up: Point[]; car: Point; nose: Point; cars: number; spacing: number; station: [number, number]; lift: [number, number]; pace?: number }
  | { kind: 'carousel'; parts: { carousel: string }; centre: Point; period: number }
  | { kind: 'drop'; parts: { gondola: string }; rest: Point; low: Point; high: Point };

export interface ModelDetails {
  chimneys?: Spot[];
  rides?: RideSpec[];
  strolls?: Stroll[];
}
