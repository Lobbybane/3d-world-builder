/** Which vehicles take to the roads and rails, by the start of their model names. */
export interface Fleet {
  /** Relative number of each family, by model name prefix. */
  families: readonly (readonly [prefix: string, weight: number])[];
}

/** People going to work, to the shops or out for the day. */
export const PRIVATE: Fleet = {
  families: [
    ['car-hatch', 9], ['car-saloon', 7], ['car-estate', 4], ['car-suv', 5], ['car-crossover', 7], ['car-city', 5], ['car-mpv', 3], ['car-people', 2], ['car-executive', 3],
    ['car-tourer', 3], ['car-electric', 2], ['car-coupe', 2], ['car-fastback', 2], ['car-roadster', 1], ['car-spyder', 1], ['car-kei', 1], ['car-explorer', 2], ['car-offroad', 1],
    ['car-heritage', 0.7], ['car-classic', 0.6], ['car-vintage', 0.3], ['car-pickup', 1], ['car-gt', 0.6], ['car-muscle', 0.4], ['car-supercar', 0.3], ['car-hyper', 0.2], ['car-truckster', 0.3],
    ['car-luxury', 0.4], ['car-limo', 0.15], ['car-taxi', 2.5], ['car-learner', 0.6], ['motorhome', 0.7], ['van-camper', 0.5], ['van-kombi', 0.5],
    ['moto-scooter', 0.7], ['moto-moped', 0.5], ['moto-naked', 0.4], ['moto-touring', 0.4], ['moto-classic', 0.3], ['moto-chopper', 0.2], ['cycle-city', 1.6], ['cycle-road', 1.2], ['cycle-ebike', 0.8], ['cycle-mtb', 0.6],
  ],
};

/** Goods from industry to shops, and tradespeople. */
export const GOODS: Fleet = {
  families: [
    ['van-panel', 4], ['van-luton', 3], ['van-boxvan', 3], ['van-highroof', 1], ['van-hightop', 2], ['van-compact', 2], ['van-small', 3], ['van-dropside', 1], ['van-tipper', 1], ['van-refrigerated', 1],
    ['van-post', 1], ['van-utility', 1], ['van-recovery', 0.4], ['van-milkfloat', 0.5], ['van-icecream', 0.4], ['moto-delivery', 0.8], ['cycle-courier', 0.8], ['tractor', 0.3], ['car-pickup', 1],
  ],
};

export const BUSES: Fleet = { families: [['bus-double', 4], ['bus-single', 4], ['bus-minibus', 1], ['bus-coach', 1], ['bus-opentop', 0.5]] };

/** Sent out by the emergency services, and by nobody else. */
export const RESPONSE = {
  fire: ['truck-fire-pump', 'truck-fire-aerial', 'truck-fire-rescue', 'truck-fire-light'],
  police: ['car-police', 'car-police-estate-silver', 'car-police-suv', 'car-police-hatch', 'moto-police'],
  health: ['van-ambulance', 'van-ambulance-panel', 'car-ambulance-estate', 'moto-paramedic'],
} as const;

export const TRAINS = ['train-electric', 'train-sprinter', 'train-steam', 'train-highspeed', 'train-freight'] as const;

/** The model id of a vehicle. */
export const vehicleModel = (name: string): string => `vehicles/${name}_l1_1x1_xp`;

export const DRIVING = {
  /** Most cars on screen, and how many people there are for each one. */
  most: 230,
  peoplePerCar: 11,
  /** Metres a second. */
  street: 9.5,
  motorway: 19,
  corner: 5.5,
  roundabout: 5,
  bend: 3.2,
  /** How far left of the middle of the road, in metres. */
  lane: 1.56,
  /** Seconds for the traffic lights to go round once. */
  lights: 9,
  /** Seconds a stuck vehicle waits before it gives up and goes home. */
  patience: 25,
};

export const TRAIN = { speed: 15, stop: 4, tilesPerTrain: 60, slowdown: 5 };
