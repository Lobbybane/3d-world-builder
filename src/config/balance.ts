/** Every number that shapes how a city behaves. One tick is one day; a month is 30 ticks. */
export const TICKS_PER_SECOND = 2.5;
export const MONTH = 30;
export const YEAR = MONTH * 12;
export const SPEEDS = [0, 1, 2, 4] as const;

/** Indexed by zone kind: 0 unused, 1 homes, 2 shops, 3 industry. */
export const UTILITIES = {
  /** Units used per resident or worker. */
  power: [0, 0.1, 0.15, 0.28],
  water: [0, 0.08, 0.05, 0.1],
  /** Units used by a hand-placed building, per tile. */
  servicePower: 1,
  serviceWater: 0.6,
};

export const DEMAND = {
  /** Share of residents who work, and jobs a growing city wants per worker. */
  workers: 0.5,
  jobsPerWorker: 1.08,
  /** Jobs wanted before anyone lives here, so an empty map gets going. */
  starterJobs: 60,
  /** Of the jobs wanted, how many are in shops and offices. */
  shopShare: 0.5,
  /** Shops are held back when goods run short: jobs in industry needed per job in shops. */
  goods: 0.45,
  /** Residents one shop job needs as customers. */
  customers: 3,
  /** How far off target gives full demand: a share of the target, plus a fixed part. */
  slack: 0.14,
  slackBase: 30,
  /** Points of demand lost per percent of tax over the usual rate. */
  tax: 6,
  usualTax: 9,
};

export const GROWTH = {
  /** Lots tried per tick at full demand, plus one more for every so many empty lots. */
  tries: 0.7,
  triesPerLots: 90,
  /** Chance that a try aims for a 3x3 or a 2x2 lot. */
  large: 0.16,
  medium: 0.4,
  /** Land value needed for each tier, 1 to 6. */
  tierValue: [0, 0, 32, 42, 52, 62, 72],
  lowRiseTier: 3,
  /** Days before a building may be rebuilt bigger, and chance per tick and hundred buildings. */
  rebuildAge: 75,
  rebuild: 0.5,
  rebuildDemand: 12,
};

export const WELLBEING = {
  /** Every building is looked at once in this many ticks. */
  every: 15,
  start: 65,
  step: 5,
  /** At or below this a building is abandoned; it reopens once things look at least this good. */
  abandon: 4,
  reopen: 45,
  /** Share of free places filled or emptied at each look. */
  moveIn: 0.22,
  missing: -70,
};

export const LAND = {
  base: 27,
  water: 16,
  waterRange: 5,
  /** All four services together. */
  services: 24,
  parks: 0.75,
  parksMost: 32,
  shops: 8,
  trees: 6,
  pollution: 0.55,
  noise: 0.18,
  crime: 0.25,
  traffic: 0.05,
  empty: 10,
  /** Biggest change per update. */
  step: 3,
};

export const POLLUTION = {
  /** From industry of each tier; dense works are dirtier. */
  industry: [0, 14, 17, 20, 26, 30, 34],
  industryRange: 4,
  /** How much of that a lot of each width gives off. */
  size: [0, 0.3, 0.65, 1],
  traffic: 0.1,
  tree: 5,
  /** From how much of it homes suffer. */
  bother: 18,
};

export const NOISE = { industry: 22, industryRange: 3, shops: 8, shopsRange: 2, traffic: 0.22, bother: 38 };

export const CRIME = { perPerson: 0.32, shops: 1.6, range: 3, empty: 16, base: 4, police: 0.92, bother: 28 };

export const FIRE = {
  /** Chance per building per tick, by zone kind (0 is hand-placed buildings). */
  chance: [0.000004, 0.000012, 0.000014, 0.00003],
  /** Days a fire lasts, and how much faster full cover puts it out. */
  burns: 26,
  cover: 5,
  spread: 0.012,
};

export const TRAFFIC = {
  /** Time to cross a tile, and the furthest anyone will travel. */
  street: 10,
  motorway: 4,
  furthest: 480,
  /** Trips a day that fill one tile. */
  streetCapacity: 900,
  motorwayCapacity: 4200,
  /** Capacity left where streets cross without traffic control. */
  plainJunction: 0.7,
  /** Extra crossing time at full and at worst congestion. */
  slow: 14,
  shopTrips: 0.35,
  goodsTrips: 0.5,
  visitorTrips: 2.2,
  /** Every road tile is visited once in about this many ticks, at most so many a tick. */
  cycle: 60,
  most: 26,
  /** Paths kept for cars to drive along. */
  samples: 320,
  /** Share of trips that leave the road where public transport is close. */
  bus: 0.18,
  train: 0.34,
  stopRange: 5,
};

export const BUDGET = {
  start: 60_000,
  /** Paid to every town each month, so that even a tiny one can climb out of debt. */
  grant: 250,
  /** Monthly income per person and percent of tax. */
  tax: [0, 0.062, 0.094, 0.082],
  lowestTax: 0,
  highestTax: 20,
  street: 0.35,
  motorway: 1.6,
  bridge: 3,
  rail: 0.5,
  /** Loans, always on offer. */
  loans: [
    { amount: 10_000, months: 24, interest: 0.06 },
    { amount: 30_000, months: 48, interest: 0.1 },
    { amount: 80_000, months: 72, interest: 0.16 },
  ],
  mostLoans: 6,
  /** In debt, services are cut back by one point per this much owed, never below the floor. */
  cutEvery: 600,
  fundingFloor: 50,
  history: 240,
};
