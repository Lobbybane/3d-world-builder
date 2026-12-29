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
