/** Blades that turn on the wind: which part of which model, in metres from the model's corner. */
export interface Rotor {
  model: string;
  hub: [number, number, number];
  radius: number;
  axis: 'x' | 'z';
  /** The slice along the axis that holds the blades and nothing else. */
  from: number;
  to: number;
  speed: number;
}

export const ROTORS: readonly Rotor[] = [
  { model: 'buildings/windturbine_l1_1x1_a', hub: [6.5, 26.05, 6.9], radius: 7.5, axis: 'z', from: 6.35, to: 7.6, speed: 1.1 },
  { model: 'buildings/windfarm_l1_3x3_a', hub: [7.8, 24, 11.3], radius: 7, axis: 'z', from: 11.05, to: 12, speed: 1.15 },
  { model: 'buildings/windfarm_l1_3x3_a', hub: [16.9, 24, 32.3], radius: 7, axis: 'z', from: 32.05, to: 33, speed: 1.0 },
  { model: 'buildings/windfarm_l1_3x3_a', hub: [30.95, 24, 13.9], radius: 7, axis: 'z', from: 13.55, to: 14.5, speed: 1.22 },
  { model: 'buildings/windmill_l1_2x2_a', hub: [13, 20.55, 14.3], radius: 10.4, axis: 'z', from: 14.16, to: 15.6, speed: 0.5 },
  { model: 'buildings/windpump_l1_1x1_a', hub: [6.15, 25.05, 4.95], radius: 3.95, axis: 'x', from: 5.85, to: 6.5, speed: 1.6 },
];
