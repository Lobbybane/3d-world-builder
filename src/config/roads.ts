/** Bridge styles, in the order their number is stored. `model` is the start of the model's name. */
export const BRIDGE_STYLES = [
  { id: 'beam', name: 'Beam', model: 'beam', icon: 'bridge-beam' },
  { id: 'arch', name: 'Arch', model: 'arch', icon: 'bridge-arch' },
  { id: 'brick', name: 'Brick arches', model: 'brick-arch-viaduct', icon: 'bridge-brick-arch-viaduct' },
  { id: 'concrete', name: 'Concrete viaduct', model: 'concrete-viaduct', icon: 'bridge-concrete-viaduct' },
  { id: 'truss', name: 'Truss', model: 'truss', icon: 'bridge-truss' },
  { id: 'steelTruss', name: 'Steel truss', model: 'steel-truss', icon: 'bridge-steel-truss' },
  { id: 'cantilever', name: 'Cantilever', model: 'cantilever', icon: 'bridge-cantilever' },
  { id: 'suspension', name: 'Suspension', model: 'suspension', icon: 'bridge-suspension' },
  { id: 'steelSuspension', name: 'Steel suspension', model: 'steel-suspension', icon: 'bridge-steel-suspension' },
  { id: 'cableStayed', name: 'Cable-stayed', model: 'cable-stayed', icon: 'bridge-cable-stayed' },
] as const;

/** Traffic control for a road tile, by number in the `junction` layer. */
export interface JunctionStyle {
  id: string;
  name: string;
  icon: string;
  cost: number;
  /** How much more traffic the tile takes. */
  capacity: number;
  /** Where it fits: where three or more roads meet, or on a straight stretch. */
  at: 'junction' | 'straight';
  hint: string;
}

const crossing = (id: string, name: string, cost: number, hint: string): JunctionStyle => ({ id, name, icon: `${id}Crossing`, cost, capacity: 0.96, at: 'straight', hint });

export const JUNCTIONS: readonly (JunctionStyle | null)[] = [
  null,
  { id: 'trafficlights', name: 'Traffic lights', icon: 'trafficLights', cost: 600, capacity: 1.5, at: 'junction', hint: 'Lets half as much traffic again through a junction' },
  { id: 'roundabout', name: 'Roundabout', icon: 'roundabout', cost: 1500, capacity: 1.8, at: 'junction', hint: 'Keeps a busy junction moving' },
  crossing('zebra', 'Zebra crossing', 120, 'A safe place to cross'),
  crossing('pelican', 'Pelican crossing', 450, 'A crossing with lights'),
  crossing('puffin', 'Puffin crossing', 500, 'A crossing that watches for people'),
  crossing('toucan', 'Toucan crossing', 550, 'For walkers and cyclists'),
  crossing('pegasus', 'Pegasus crossing', 600, 'For walkers and horse riders'),
  { id: 'speedcamera', name: 'Speed camera', icon: 'speedCamera', cost: 350, capacity: 1.05, at: 'straight', hint: 'Calms the street a little' },
  { id: 'speedcameravan', name: 'Speed camera van', icon: 'speedCameraVan', cost: 150, capacity: 1.03, at: 'straight', hint: 'A camera on wheels' },
  { id: 'reservation', name: 'Central reservation', icon: 'centralReservation', cost: 900, capacity: 1.1, at: 'straight', hint: 'Splits the two directions, for a tenth more traffic' },
];
