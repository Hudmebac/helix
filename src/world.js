// Layout of Helix Station. Thirteen numbered decks and fourteen walkable areas:
// Deck 9 is split into two halls, 9A habitat ring and 9B arboretum, so a duty
// can always name one lift landing. Each area has its own bulkheads, fixtures
// and hazards; they share local space and only one is visible at a time, so a
// deck swap is a lift ride rather than a teleport across a map.

import { EVA_AREA, EVA_COLLIDERS, EVA_PREP } from './eva.js';

export const DECK = {
  minX: -46,
  maxX: 46,
  minZ: -12,
  maxZ: 12,
  height: 8,
  name: 'DECK 7 · PROMENADE',
};

// Start at the east end so the shift runs one way down the deck.
export const SPAWN = { x: 23.5, z: 4.6, yaw: 2.6 };

export const AIRLOCK = { x: -45.4, z: 0, r: 2.6 };
export const MEDBAY = { x: -22, z: -10, r: 7.5 };

// New task fixtures at opposite ends of the promenade.
export const COMMS = { x: 41, z: 6.4, y: 1.9, label: 'Comms mast relay' };
export const CLAMP = { x: -40.5, z: -6.8, y: 1.9, label: 'Docking clamp release' };
export const CONSOLE = { x: 30.5, z: -7.0, label: 'Operations console' };
export const SUPPLY_STORE = { x: 24, z: -3.2, label: 'Promenade field stores' };
export const WARDROBE = { x: 17.5, z: -1.6, label: 'Crew locker' };

// ---------- the decks ----------
// Every deck shares the origin; only the active one is rendered. `lift` is the
// car itself, `route` the walkable spot in front of it and `spawn` where a
// passenger steps out. `liftB` is the secondary lobby on larger decks; transit
// uses its car and approach, while arrivals and respawns stay on `lift`.
export const AREAS = {
  arrivals: {
    id: 'arrivals',
    name: 'DECK 1 · ARRIVALS',
    short: 'DECK 1',
    code: '01',
    zone: 'ARRIVALS & CUSTOMS',
    role: 'Passenger processing and station entry',
    facilities: 'RECEPTION · CUSTOMS · QUARANTINE · CREW LOCKERS',
    minX: -28, maxX: 28, minZ: -16, maxZ: 16, height: 9,
    sun: 0.62, ambient: 1.18,
    hotkey: '1',
    lift: {
      x: 26.2, z: 12.2, rot: -Math.PI / 2, bank: 'E',
      route: { x: 23.6, z: 12.2 },
      spawn: { x: 21.2, z: 12.2, yaw: -Math.PI / 2 },
      respawn: { x: 20.8, z: 9.6, yaw: -Math.PI / 2 },
    },
    // The west lift mirrors the east one at the far end of reception. It used
    // to sit in the south-west corner, where the doors opened less than a
    // metre from the quarantine glass and the crew lockers; a lobby there read
    // as part of the isolation bay. Mirroring it keeps the hall symmetrical
    // and leaves quarantine its own corner.
    liftB: {
      x: -26.2, z: 12.2, rot: Math.PI / 2, bank: 'E2',
      route: { x: -23.6, z: 12.2 },
    },
  },
  environment: {
    id: 'environment',
    name: 'DECK 2 · ENVIRONMENT',
    short: 'DECK 2',
    code: '02',
    zone: 'LIFE SUPPORT',
    role: 'Air, water and thermal control',
    facilities: 'WATER RECLAMATION · ATMOSPHERE · FILTER GALLERY · PUMP HALL',
    minX: -28, maxX: 28, minZ: -18, maxZ: 18, height: 10,
    sun: 0.04, ambient: 1.24,
    hotkey: '2',
    lift: {
      x: 26.2, z: 14.2, rot: -Math.PI / 2, bank: 'F',
      route: { x: 23.6, z: 14.2 },
      spawn: { x: 21.2, z: 14.2, yaw: -Math.PI / 2 },
      respawn: { x: 20.4, z: 11.6, yaw: -Math.PI / 2 },
    },
    liftB: {
      x: -26.2, z: -12.2, rot: Math.PI / 2, bank: 'F2',
      route: { x: -23.6, z: -12.2 },
    },
  },
  fabrication: {
    id: 'fabrication',
    name: 'DECK 3 · FABRICATION',
    short: 'DECK 3',
    code: '03',
    zone: 'MAINTENANCE',
    role: 'Fabrication, repairs and drone logistics',
    facilities: 'MACHINE SHOP · PRINT BAY · DRONE CAGES · PARTS STORE',
    minX: -27, maxX: 27, minZ: -17, maxZ: 17, height: 10,
    sun: 0.06, ambient: 1.26,
    hotkey: '3',
    lift: {
      x: 25.2, z: 13.2, rot: -Math.PI / 2, bank: 'G',
      route: { x: 22.6, z: 13.2 },
      // The lift sits on the east wall, so a due-west heading let the chase
      // camera sit inside the car at full zoom. Angle both views toward the shop.
      spawn: { x: 20.2, z: 13.2, yaw: -2.0 },
      respawn: { x: 19.8, z: 10.6, yaw: -2.0 },
    },
    liftB: {
      x: -25.2, z: -10.8, rot: Math.PI / 2, bank: 'G2',
      route: { x: -22.6, z: -10.8 },
    },
  },
  promenade: {
    id: 'promenade',
    name: 'DECK 7 · PROMENADE',
    short: 'DECK 7',
    code: '07',
    zone: 'CREW SERVICES',
    role: 'Transit, trade and crew services',
    facilities: 'OPS CONSOLE · FIELD STORES · CREW LOCKER · AIRLOCK · EVA PREP',
    minX: -46, maxX: 46, minZ: -12, maxZ: 12, height: 8,
    sun: 1, ambient: 1,
    lift: {
      x: 45.2, z: -9.0, rot: -Math.PI / 2,
      route: { x: 42.6, z: -9.0 },
      spawn: { x: 40.2, z: -9.0, yaw: -Math.PI / 2 },
      respawn: { x: 12.6, z: -9.4, yaw: 0 },
    },
    liftB: {
      x: -45.2, z: 8.6, rot: Math.PI / 2, bank: 'A2',
      route: { x: -42.6, z: 8.6 },
    },
  },
  cargo: {
    id: 'cargo',
    name: 'DECK 6 · CARGO DOCK',
    short: 'DECK 6',
    code: '06',
    zone: 'FREIGHT',
    role: 'Freight handling and supply buffer',
    facilities: 'CARGO RACKS · CRANE · COOLANT CELLS',
    minX: -30, maxX: 30, minZ: -18, maxZ: 18, height: 9,
    sun: 0.16, ambient: 1.02,
    lift: {
      x: -29.2, z: 12.6, rot: Math.PI / 2, bank: 'C',
      route: { x: -26.6, z: 12.6 },
      spawn: { x: -24.4, z: 12.6, yaw: Math.PI / 2 },
      respawn: { x: -24.0, z: 10.0, yaw: Math.PI / 2 },
    },
    liftB: {
      x: 29.2, z: -12.6, rot: -Math.PI / 2, bank: 'C2',
      route: { x: 26.6, z: -12.6 },
    },
  },
  core: {
    id: 'core',
    name: 'DECK 8 · REACTOR CORE',
    short: 'DECK 8',
    code: '08',
    zone: 'REACTOR',
    role: 'Primary reactor and coolant control',
    facilities: 'REACTOR CORE · COOLANT LOOPS · CONTROL RING',
    minX: -26, maxX: 26, minZ: -16, maxZ: 16, height: 11,
    sun: 0.08, ambient: 1.45,
    lift: {
      x: 25.2, z: 12.4, rot: -Math.PI / 2,
      route: { x: 22.4, z: 12.4 },
      spawn: { x: 20.2, z: 12.4, yaw: -Math.PI / 2 },
      respawn: { x: 20.5, z: 10.0, yaw: -Math.PI / 2 },
    },
    liftB: {
      x: -25.2, z: -12.4, rot: Math.PI / 2, bank: 'A2',
      route: { x: -22.4, z: -12.4 },
    },
  },
  engineering: {
    id: 'engineering',
    name: 'DECK 4 · ENGINEERING',
    short: 'DECK 4',
    code: '04',
    zone: 'POWER & SYSTEMS',
    role: 'Power generation and distribution',
    facilities: 'GENERATORS · BUS TIE · SERVICE WORKSHOPS',
    minX: -26, maxX: 26, minZ: -17, maxZ: 17, height: 10,
    sun: 0.04, ambient: 1.3,
    lift: {
      x: 24, z: 13, rot: -Math.PI / 2,
      route: { x: 21.2, z: 13 },
      spawn: { x: 18.6, z: 13, yaw: -Math.PI / 2 },
      respawn: { x: 18, z: 10.4, yaw: -Math.PI / 2 },
    },
    liftB: {
      x: -24, z: -8, rot: Math.PI / 2, bank: 'A2',
      route: { x: -21.2, z: -8 },
    },
  },
  hangar: {
    id: 'hangar',
    name: 'DECK 5 · HANGAR BAY',
    short: 'DECK 5',
    code: '05',
    zone: 'LOGISTICS',
    role: 'Docking and external logistics',
    facilities: 'DOCKS 1-4 · FUEL DEPOT · CARGO TUG',
    minX: -33, maxX: 33, minZ: -22, maxZ: 22, height: 12,
    sun: 0.14, ambient: 1.08,
    lift: {
      x: -30, z: 18, rot: Math.PI / 2,
      route: { x: -27.4, z: 18 },
      spawn: { x: -24.8, z: 18, yaw: Math.PI / 2 },
      respawn: { x: -24, z: 15, yaw: Math.PI / 2 },
    },
    liftB: {
      x: 30, z: 18, rot: -Math.PI / 2, bank: 'A2',
      route: { x: 27.4, z: 18 },
    },
  },
  habitat: {
    id: 'habitat',
    name: 'DECK 9A · HABITAT RING',
    short: 'DECK 9A',
    code: '09A',
    zone: 'LIVING SPACES',
    role: 'Crew living, dining and recovery',
    facilities: 'GALLEY · COMMONS · QUARTERS · MED BAY · ARCADE LOUNGE',
    minX: -32, maxX: 32, minZ: -18, maxZ: 18, height: 9,
    sun: 0.08, ambient: 1.34,
    lift: {
      x: 25, z: 12, rot: -Math.PI / 2,
      route: { x: 22.2, z: 12 },
      spawn: { x: 19.6, z: 12, yaw: -Math.PI / 2 },
      respawn: { x: 19, z: 9.4, yaw: -Math.PI / 2 },
    },
    liftB: {
      x: -25, z: -4, rot: Math.PI / 2, bank: 'A2',
      route: { x: -22.2, z: -4 },
    },
  },
  arboretum: {
    id: 'arboretum',
    name: 'DECK 9B · ARBORETUM',
    short: 'DECK 9B',
    code: '09B',
    zone: 'GROWTH & RESEARCH',
    role: 'Food growth and quiet respite',
    facilities: 'ORCHARD · NURSERY · IRRIGATION · REST TERRACE',
    minX: -28, maxX: 28, minZ: -17, maxZ: 17, height: 10,
    sun: 0.55, ambient: 1.22,
    lift: {
      x: -21.8, z: 10, rot: Math.PI / 2, bank: 'B',
      route: { x: -19.0, z: 10 },
      spawn: { x: -16.4, z: 10, yaw: Math.PI / 2 },
      respawn: { x: -16.0, z: 7.2, yaw: Math.PI / 2 },
    },
    liftB: {
      x: 24, z: 12, rot: -Math.PI / 2, bank: 'B2',
      route: { x: 21.2, z: 12 },
    },
  },
  command: {
    id: 'command',
    name: 'DECK 10 · COMMAND',
    short: 'DECK 10',
    code: '10',
    zone: 'BRIDGE & OPS',
    role: 'Command, security and records',
    facilities: 'BRIDGE · OPS · SECURITY · DATA CORE',
    minX: -22, maxX: 22, minZ: -13, maxZ: 13, height: 9,
    sun: 0.72, ambient: 1.15,
    lift: {
      x: 19, z: 10, rot: -Math.PI / 2,
      route: { x: 16.2, z: 10 },
      spawn: { x: 13.6, z: 10, yaw: -Math.PI / 2 },
      respawn: { x: 13.4, z: 7.6, yaw: -Math.PI / 2 },
    },
  },
  circuit: {
    id: 'circuit',
    name: 'DECK 11 · RACE COMPLEX',
    short: 'DECK 11',
    code: '11',
    hotkey: '-',
    zone: 'RACING',
    role: 'Circuit racing and the vehicle bay',
    facilities: 'VELOCITY RING · GAUNTLET · PIT LANE',
    // The race hall is 156 x 225 m (35,100 m²). The pit lane, paddock and
    // marshalling area sit along the south edge so both circuits own the whole
    // northern hall and its run-off.
    minX: -32, maxX: 124, minZ: -205, maxZ: 20, height: 13,
    // A 35,100 m2 hall needs more ambient than a 40 m deck to read at all;
    // the pit lane and paddock have their own practicals in the deck builder.
    sun: 0.36, ambient: 1.76,
    lift: {
      x: 29.2, z: 16, rot: -Math.PI / 2, bank: 'D',
      route: { x: 26.6, z: 16 },
      spawn: { x: 24.2, z: 16, yaw: -Math.PI / 2 },
      respawn: { x: 23.8, z: 13.4, yaw: -Math.PI / 2 },
    },
    liftB: {
      x: -29.2, z: 18, rot: Math.PI / 2, bank: 'D2',
      route: { x: -26.6, z: 18 },
    },
  },
  rec: {
    id: 'rec',
    name: 'DECK 13 · RECREATION',
    short: 'DECK 13',
    code: '13',
    zone: 'RANGE · TRAINING',
    role: 'Range practice and crew training',
    facilities: '35 M RANGE · TRAINING WING',
    // Racing has its own deck, so recreation is a compact hall again: the
    // range lane runs the full width and the training wing fills the east side.
    minX: -32, maxX: 32, minZ: -18, maxZ: 18, height: 9,
    sun: 0.36, ambient: 1.52,
    lift: {
      x: 28.4, z: 13.4, rot: -Math.PI / 2, bank: 'E',
      route: { x: 25.8, z: 13.4 },
      spawn: { x: 23.4, z: 13.4, yaw: -Math.PI / 2 },
      respawn: { x: 23.0, z: 10.8, yaw: -Math.PI / 2 },
    },
    liftB: {
      x: -28.4, z: -13.0, rot: Math.PI / 2, bank: 'E2',
      route: { x: -25.8, z: -13.0 },
    },
  },
  observation: {
    id: 'observation',
    name: 'DECK 12 · OBSERVATION',
    short: 'DECK 12',
    code: '12',
    zone: 'NAVIGATION & COMMS',
    role: 'Long-range watch and station communications',
    facilities: 'OBSERVATION GALLERY · COMMS ARRAY · SIGNAL LAB · BEACON CONTROL',
    minX: -26, maxX: 26, minZ: -15, maxZ: 15, height: 11,
    sun: 0.78, ambient: 1.08,
    hotkey: '=',
    lift: {
      x: 24.2, z: 11.2, rot: -Math.PI / 2, bank: 'H',
      route: { x: 21.6, z: 11.2 },
      spawn: { x: 19.2, z: 11.2, yaw: -Math.PI / 2 },
      respawn: { x: 18.8, z: 8.6, yaw: -Math.PI / 2 },
    },
    liftB: {
      x: -24.2, z: -11.2, rot: Math.PI / 2, bank: 'H2',
      route: { x: -21.6, z: -11.2 },
    },
  },
};

// The EVA volume is reached from the port suit-prep hatch rather than the
// transit lift, so it is deliberately kept out of AREA_ORDER.
AREAS.exterior = EVA_AREA;

// Low decks first, high decks last. The two Deck 9 halls (9A then 9B) stay
// together so the directory reads like a real station plan rather than a list
// of room names.
export const AREA_ORDER = [
  'arrivals', 'environment', 'fabrication', 'engineering', 'hangar', 'cargo',
  'promenade', 'core', 'habitat', 'arboretum', 'command', 'circuit', 'observation', 'rec',
];

// Number keys let a player call a deck without hunting for it in the lift UI.
// Deck 9 is two halls, so the arboretum is 9B and gets B; Deck 10-12 use 0, -
// and =.
export const TRANSIT_KEYS = {
  '1': 'arrivals', '2': 'environment', '3': 'fabrication',
  '4': 'engineering', '5': 'hangar', '6': 'cargo',
  '7': 'promenade', '8': 'core', '9': 'habitat', 'b': 'arboretum',
  '0': 'command', '-': 'circuit', '=': 'observation',
};

AREAS.command.hotkey = '0';
AREAS.arboretum.hotkey = 'b';
AREAS.engineering.hotkey = '4';
AREAS.hangar.hotkey = '5';
AREAS.cargo.hotkey = '6';
AREAS.promenade.hotkey = '7';
AREAS.core.hotkey = '8';
AREAS.habitat.hotkey = '9';
AREAS.observation.hotkey = '=';

// ---------- section decks ----------
// Each deck is a shell plus a list of solid props. The scene builds the meshes
// and staticColliders() turns the same list into footprints, so the route
// planner and the body always agree about what is furniture.
// `tint` is optional and only used by props that draw their own shell (the
// storage containers and parked race pods), so one prop type can appear in a
// few deck-appropriate colours without a second material for every instance.
const prop = (type, x, z, w, d, h, rot = 0, tint = null) => ({ type, x, z, w, d, h, rot, tint });

export const HANGAR_PROPS = [
  prop('pad', 9, -8, 17, 19, 0.05),
  prop('shuttle', 9, -8, 8.4, 14.5, 5.2, 0.35),
  prop('rack', -30, 8, 2.2, 10, 2.8),
  prop('rack', -30, -4, 2.2, 8, 2.8),
  prop('rack', 30, 9, 2.2, 9, 2.8),
  prop('crate', -24, -16, 3.2, 2.4, 2.4, 0.1),
  prop('crate', -20.2, -16.6, 2.8, 2.1, 1.8, -0.12),
  prop('crate', -24.2, -12.4, 2.4, 2.0, 1.4, 0.2),
  prop('crate', -14, -18, 3.4, 2.2, 2.6),
  prop('crate', 23.6, -17, 3.0, 2.2, 2.2, -0.2),
  prop('crate', 27.2, -15.4, 2.4, 2.0, 1.4, 0.14),
  prop('tank', 27, 2, 3.6, 3.6, 4.6),
  prop('tank', 27, -5, 3.6, 3.6, 4.6),
  prop('pump', 23, -5, 1.6, 1.1, 1.9, Math.PI / 2),
  prop('pump', 23, 2, 1.6, 1.1, 1.9, Math.PI / 2),
  prop('console', -16, 17, 3.0, 1.2, 1.2, Math.PI),
  prop('console', -10, 17, 3.0, 1.2, 1.2, Math.PI),
  prop('forklift', 3, 14, 2.3, 1.5, 1.9, 0.45),
  prop('forklift', 7.5, 15.5, 2.3, 1.5, 1.9, -0.2),
  prop('post', -27, 1, 0.7, 0.7, 7.2),
  prop('post', 30.6, 1, 0.7, 0.7, 7.2),
  prop('crane', 0, 1, 54, 1.4, 7.0),
  prop('planter', -16.5, 20.2, 2.0, 1.4, 1.0),
];

export const ARRIVALS_PROPS = [
  prop('counter', -2, 9.2, 12.0, 1.2, 1.1, Math.PI),
  prop('console', -8.2, 9.2, 3.0, 1.2, 1.2, Math.PI),
  prop('console', 4.2, 9.2, 3.0, 1.2, 1.2, Math.PI),
  prop('bench', -18, 12.1, 4.0, 1.0, 0.9, Math.PI),
  prop('bench', -10, 12.1, 3.2, 1.0, 0.9, Math.PI),
  prop('bench', 8, 12.1, 3.2, 1.0, 0.9, Math.PI),
  prop('bench', 15, 12.1, 3.2, 1.0, 0.9, Math.PI),
  prop('medbed', -20, -8.4, 2.4, 1.0, 1.0),
  prop('medbed', -16.8, -8.4, 2.4, 1.0, 1.0),
  prop('locker', -23.5, -13.6, 1.2, 0.8, 2.2),
  prop('locker', -22.0, -13.6, 1.2, 0.8, 2.2),
  prop('table', -13, 2.0, 2.0, 1.6, 0.8),
  prop('chair', -14.6, 2.0, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', -11.4, 2.0, 0.7, 0.7, 0.9, -Math.PI / 2),
  prop('table', 7, 2.0, 2.0, 1.6, 0.8),
  prop('chair', 5.4, 2.0, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', 8.6, 2.0, 0.7, 0.7, 0.9, -Math.PI / 2),
  prop('vendor', 20, -9.0, 1.3, 0.9, 2.2),
  prop('rack', 24, -4.0, 1.4, 4.0, 2.4, Math.PI / 2),
  prop('planter', -24, 3.0, 2.0, 1.4, 1.0),
  prop('planter', 24, 3.0, 2.0, 1.4, 1.0),
  prop('planter', -6, -13.0, 1.8, 1.3, 1.0),
  prop('planter', 6, -13.0, 1.8, 1.3, 1.0),
  // The carousel is custom geometry, so it gets an explicit solid footprint
  // instead of a second, visible bench underneath it.
  prop('collider', 12, -11.4, 5.0, 2.0, 0.9),
  // Arrival arch posts and the three quarantine glass walls.
  prop('collider', -10.5, 6.6, 0.65, 0.8, 5.2),
  prop('collider', 10.5, 6.6, 0.65, 0.8, 5.2),
  prop('collider', -24.7, -9.2, 0.12, 5.0, 2.4),
  prop('collider', -15.3, -9.2, 0.12, 5.0, 2.4),
  prop('collider', -20, -11.7, 9.4, 0.12, 2.4),
];

export const ENVIRONMENT_PROPS = [
  prop('tank', -20, -6.0, 4.0, 4.0, 5.0),
  prop('tank', -20, 7.0, 4.0, 4.0, 5.0),
  prop('tank', 20, -6.0, 4.0, 4.0, 5.0),
  prop('tank', 20, 7.0, 4.0, 4.0, 5.0),
  prop('pump', -14, 0.5, 1.6, 1.1, 1.9, Math.PI / 2),
  prop('pump', -7, 0.5, 1.6, 1.1, 1.9, Math.PI / 2),
  prop('pump', 7, 0.5, 1.6, 1.1, 1.9, Math.PI / 2),
  prop('pump', 14, 0.5, 1.6, 1.1, 1.9, Math.PI / 2),
  prop('console', -10, -14.2, 3.0, 1.2, 1.2),
  prop('console', 0, -14.2, 3.0, 1.2, 1.2),
  prop('console', 10, -14.2, 3.0, 1.2, 1.2),
  prop('workbench', -7, 10.0, 4.0, 1.2, 1.1, Math.PI),
  prop('workbench', 7, 10.0, 4.0, 1.2, 1.1, Math.PI),
  prop('rack', -24, 2.0, 1.4, 4.0, 2.4, Math.PI / 2),
  prop('rack', 24, 2.0, 1.4, 4.0, 2.4, Math.PI / 2),
  prop('crate', -22, 12.0, 2.2, 1.8, 1.8, 0.15),
  prop('crate', 22, 11.4, 2.0, 1.6, 1.5, -0.12),
  prop('locker', -20.5, -13.8, 1.2, 0.8, 2.2),
  prop('locker', 20.5, -13.8, 1.2, 0.8, 2.2),
  prop('planter', -24, -10.0, 1.8, 1.3, 1.0),
  prop('planter', 24, -10.0, 1.8, 1.3, 1.0),
  // The working machinery is custom geometry in the deck builder; these are
  // its solid footprints: recycler drums, filter presses and scrubber fans.
  prop('collider', -20, -1.4, 3.9, 2.4, 2.7),
  prop('collider', -25.0, 6.4, 3.9, 2.4, 2.7),
  prop('collider', 24, -3.4, 2.2, 1.8, 3.0),
  prop('collider', 24, -6.8, 2.2, 1.8, 3.0),
  prop('collider', -10, -15.9, 2.9, 1.3, 3.4),
  prop('collider', 10, -15.9, 2.9, 1.3, 3.4),
];

export const FABRICATION_PROPS = [
  prop('workbench', -12, 9.0, 4.2, 1.2, 1.1, Math.PI),
  prop('workbench', 0, 9.0, 4.2, 1.2, 1.1, Math.PI),
  prop('workbench', 12, 9.0, 4.2, 1.2, 1.1, Math.PI),
  prop('console', -8, -14.2, 3.0, 1.2, 1.2),
  prop('console', 0, -14.2, 3.0, 1.2, 1.2),
  prop('console', 8, -14.2, 3.0, 1.2, 1.2),
  prop('rack', -23, 0.0, 1.5, 5.0, 2.4, Math.PI / 2),
  prop('rack', 23, 0.0, 1.5, 5.0, 2.4, Math.PI / 2),
  prop('crate', -20, -8.0, 2.6, 2.0, 2.0, 0.15),
  prop('crate', -20, -5.0, 2.0, 1.8, 1.4, -0.12),
  prop('crate', 19.5, -7.5, 2.2, 1.8, 1.7, 0.2),
  prop('forklift', 18, 3.0, 2.3, 1.5, 1.9, -0.45),
  prop('server', 21.5, -11.0, 1.5, 3.0, 2.4, Math.PI / 2),
  prop('locker', -20, -13.6, 1.2, 0.8, 2.2),
  prop('locker', -18.6, -13.6, 1.2, 0.8, 2.2),
  prop('planter', -24, 10.5, 1.8, 1.3, 1.0),
];

export const OBSERVATION_PROPS = [
  prop('console', -8, -8.0, 3.2, 1.3, 1.2),
  prop('console', 0, -8.0, 3.2, 1.3, 1.2),
  prop('console', 8, -8.0, 3.2, 1.3, 1.2),
  prop('table', 8, 3.0, 2.0, 1.6, 0.8),
  prop('chair', 6.2, 3.0, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', 9.8, 3.0, 0.7, 0.7, 0.9, -Math.PI / 2),
  prop('bench', -16, 8.0, 4.0, 1.0, 0.9),
  prop('bench', 16, 8.0, 4.0, 1.0, 0.9),
  prop('planter', -18, 2.0, 1.8, 1.3, 1.0),
  prop('planter', 18, 2.0, 1.8, 1.3, 1.0),
  prop('rack', 22, -5.0, 1.4, 4.0, 2.4, Math.PI / 2),
  prop('server', -21.5, -6.0, 1.5, 3.0, 2.4, Math.PI / 2),
  prop('locker', 15.5, 11.5, 1.2, 0.8, 2.2),
  prop('locker', 14.0, 11.5, 1.2, 0.8, 2.2),
  // The telescope and dish are custom set pieces; these are their invisible
  // collision volumes, not a second layer of visible pedestal props.
  prop('collider', -14, 2.4, 3.0, 3.0, 1.4),
  prop('collider', 14, -9.6, 2.4, 2.4, 1.0),
];

export const HABITAT_PROPS = [
  prop('table', -22, 0, 1.8, 1.8, 0.8),
  prop('table', -22, 4.5, 1.8, 1.8, 0.8),
  prop('table', -17.5, 2.2, 1.8, 1.8, 0.8),
  prop('table', -12, 6, 1.8, 1.8, 0.8),
  prop('counter', -22, 10.5, 11, 1.1, 1.1, Math.PI),
  prop('vendor', -9, 14, 1.3, 0.9, 2.2, Math.PI),
  prop('vendor', -6.5, 14, 1.3, 0.9, 2.2, Math.PI),
  prop('medbed', -24, -12, 2.4, 1.0, 1.0),
  prop('medbed', -20.8, -12, 2.4, 1.0, 1.0),
  prop('bunk', -4, -13, 2.2, 1.1, 1.8, Math.PI),
  prop('bunk', 0, -13, 2.2, 1.1, 1.8, Math.PI),
  prop('bunk', 4, -13, 2.2, 1.1, 1.8, Math.PI),
  prop('locker', -8, -13.2, 1.1, 0.7, 2.2, Math.PI),
  prop('locker', -6.6, -13.2, 1.1, 0.7, 2.2, Math.PI),
  prop('arcade', 15, -13.2, 1.0, 0.8, 2.2),
  prop('arcade', 16.6, -13.2, 1.0, 0.8, 2.2),
  prop('arcade', 18.2, -13.2, 1.0, 0.8, 2.2),
  prop('vr', 23, -8, 2.5, 2.5, 2.6),
  prop('pool', 20, 3, 2.8, 1.5, 1.0),
  prop('bench', 24, 7, 1.2, 2.2, 1.4),
  prop('counter', 6, 13, 9, 1.1, 1.1, Math.PI),
  prop('rack', 2.5, 14.2, 7.0, 0.7, 2.4, Math.PI),
  prop('planter', -14, 13, 1.8, 1.3, 1.0),
  prop('planter', 12, 13, 1.8, 1.3, 1.0),
  // Square to a table edge, two per table, so the west cluster seats face the
  // surface they belong to instead of a random compass point.
  prop('chair', -23.3, 0, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', -20.7, 0, 0.7, 0.7, 0.9, -Math.PI / 2),
  prop('chair', -23.3, 4.5, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', -20.7, 4.5, 0.7, 0.7, 0.9, -Math.PI / 2),
  prop('chair', -18.8, 2.2, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', -16.2, 2.2, 0.7, 0.7, 0.9, -Math.PI / 2),
  // central mess table, so the middle of the ring is not dead space
  prop('table', 0, 6, 2.2, 2.2, 0.8),
  prop('chair', -1.8, 6, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', 1.8, 6, 0.7, 0.7, 0.9, -Math.PI / 2),
  prop('chair', 0, 4.2, 0.7, 0.7, 0.9, 0),
  prop('chair', 0, 7.8, 0.7, 0.7, 0.9, Math.PI),
  // The galley has a real hot line and a seated dining block instead of a
  // single serving counter. Four chairs per table make it a usable canteen.
  prop('table', 7, 8.2, 2.0, 1.6, 0.8),
  prop('chair', 7, 6.95, 0.7, 0.7, 0.9, 0),
  prop('chair', 7, 9.45, 0.7, 0.7, 0.9, Math.PI),
  prop('chair', 5.55, 8.2, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', 8.45, 8.2, 0.7, 0.7, 0.9, -Math.PI / 2),
  prop('table', 11, 8.2, 2.0, 1.6, 0.8),
  prop('chair', 11, 6.95, 0.7, 0.7, 0.9, 0),
  prop('chair', 11, 9.45, 0.7, 0.7, 0.9, Math.PI),
  prop('chair', 9.55, 8.2, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', 12.45, 8.2, 0.7, 0.7, 0.9, -Math.PI / 2),
  prop('table', 15, 8.2, 2.0, 1.6, 0.8),
  prop('chair', 15, 6.95, 0.7, 0.7, 0.9, 0),
  prop('chair', 15, 9.45, 0.7, 0.7, 0.9, Math.PI),
  prop('chair', 13.55, 8.2, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', 16.45, 8.2, 0.7, 0.7, 0.9, -Math.PI / 2),
  // Commons: a low social table and a soft bench under the west lamps.
  prop('table', -19, 7.8, 2.0, 1.6, 0.8),
  prop('chair', -20.5, 7.8, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', -17.5, 7.8, 0.7, 0.7, 0.9, -Math.PI / 2),
  prop('bench', -19, 9.25, 3.2, 1.0, 0.9),
  // Quarters: a small reading table and extra lockers at the edge of the racks.
  prop('table', 8, -9.2, 1.8, 1.4, 0.8),
  prop('chair', 6.5, -9.2, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', 9.5, -9.2, 0.7, 0.7, 0.9, -Math.PI / 2),
  prop('locker', 8, -13.2, 1.1, 0.7, 2.2, Math.PI),
  // Med bay prep and recovery seating.
  prop('console', -22, -6.4, 2.8, 1.1, 1.2),
  prop('bench', -17.2, -11.8, 3.0, 1.0, 0.9),
];

export const ARBORETUM_PROPS = [
  // Two working grow beds and a central orchard bed. They are solid: the
  // player walks the aisles, not through the crops.
  prop('gardenbed', 0, 2, 13, 3.4, 0.95),
  prop('gardenbed', -11, -6, 5.0, 2.2, 0.8),
  prop('gardenbed', 11, -6, 5.0, 2.2, 0.8),
  prop('tank', -18, 4, 3.2, 3.2, 4.2),
  prop('console', -6, 10.2, 3.0, 1.2, 1.2, Math.PI),
  prop('console', 16, 10.2, 3.0, 1.2, 1.2, Math.PI),
  prop('rack', 19, 5, 1.4, 4.0, 2.4, Math.PI / 2),
  prop('rack', -5, -11, 5.0, 0.7, 2.4, Math.PI),
  prop('table', 10, 10.2, 2.0, 2.0, 0.8),
  prop('chair', 8.2, 10.2, 0.7, 0.7, 0.9, Math.PI / 2),
  prop('chair', 11.8, 10.2, 0.7, 0.7, 0.9, -Math.PI / 2),
  prop('bench', -3, 7.4, 4.0, 1.0, 0.9),
  prop('bench', 4, -10.4, 4.0, 1.0, 0.9),
  prop('planter', -10, 10, 2.0, 1.4, 1.0),
  prop('planter', 14, -10, 2.0, 1.4, 1.0),
  prop('locker', 18, -10, 1.2, 0.8, 2.2),
  // The rest terrace gets benches on both sides and a shaded planter, so the
  // orchard break reads as a place to sit rather than a single interaction
  // marker in the middle of a working garden.
  prop('bench', 12, 8.4, 4.0, 1.0, 0.9),
  prop('bench', 15.5, 8.4, 2.4, 1.0, 0.9),
  prop('bench', -18, 8.4, 4.0, 1.0, 0.9),
  prop('bench', -12, -9.5, 4.0, 1.0, 0.9),
  prop('planter', 18, 8.8, 1.4, 1.2, 1.0),
];

export const ENGINEERING_PROPS = [
  prop('generator', -12, 5, 4.2, 3.0, 3.6),
  prop('generator', 0, 5, 4.2, 3.0, 3.6),
  prop('generator', 12, 5, 4.2, 3.0, 3.6),
  prop('tank', -20, 11, 3.4, 3.4, 4.4),
  prop('tank', 21.5, 9.5, 3.4, 3.4, 4.4),
  prop('console', -18, -14.4, 3.0, 1.2, 1.2),
  prop('console', 0, -14.4, 3.0, 1.2, 1.2),
  prop('console', 18, -14.4, 3.0, 1.2, 1.2),
  prop('workbench', -10, -8, 4.0, 1.2, 1.1),
  prop('workbench', 10, -8, 4.0, 1.2, 1.1),
  prop('workbench', 19, -4, 3.0, 1.2, 1.1),
  prop('rack', 23, 1, 1.6, 4.0, 2.4),
  prop('server', 22.5, 5.6, 1.5, 3.0, 2.4),
  prop('locker', -23.5, -14.2, 1.2, 0.8, 2.2),
  prop('locker', -22, -14.2, 1.2, 0.8, 2.2),
  prop('crate', -23, 3, 2.2, 2.0, 1.7, 0.2),
  prop('planter', -23.5, 14, 1.8, 1.3, 1.0),
];

export const COMMAND_PROPS = [
  prop('console', -8, -9, 3.2, 1.3, 1.2),
  prop('console', 0, -10, 3.2, 1.3, 1.2),
  prop('console', 8, -9, 3.2, 1.3, 1.2),
  prop('chair', 0, -6.4, 1.5, 1.5, 1.7, Math.PI),
  prop('table', -7, 2, 2.4, 1.4, 0.9),
  prop('console', 14, 4, 4.0, 1.4, 1.2, Math.PI),
  prop('server', 20.3, -2, 1.4, 3.0, 2.4),
  prop('server', 20.3, -5.2, 1.4, 3.0, 2.4),
  prop('bunk', -18, 9, 2.2, 1.1, 1.8, Math.PI),
  prop('workbench', -18, 4.4, 2.6, 1.2, 1.1),
  prop('console', -15, -6, 2.6, 1.2, 1.2, Math.PI),
  prop('planter', -20, -10, 1.6, 1.2, 1.0),
  prop('planter', 16.5, -10.5, 1.6, 1.2, 1.0),
];

// Deck 11: race control, the pit lane and the yards inside the oval. All of
// it sits clear of both circuit lines, so the deck reads as a real venue
// without putting anything on the racing line.
export const CIRCUIT_PROPS = [
  prop('console', 18, -14, 3.4, 1.4, 1.2, 0),
  prop('console', 26, -14, 3.4, 1.4, 1.2, 0),
  prop('bench', 11, -14, 3.2, 1.0, 0.9, 0),
  prop('bench', 33, -14, 3.2, 1.0, 0.9, 0),
  prop('rack', 22, -19, 7.0, 0.8, 2.2, 0),
  // Pit-lane furniture, kept out of the D2 lift landing.
  prop('locker', -22.8, 16.2, 1.2, 0.8, 2.2, 0),
  prop('locker', -21.4, 16.2, 1.2, 0.8, 2.2, 0),
  prop('bench', -14, 17.2, 4.2, 1.0, 0.9, 0),
  prop('planter', 21, 4, 1.6, 1.2, 1.0),
  prop('planter', 40, -19, 1.6, 1.2, 1.0),
  // Paddock yard behind the start line: containers, tyres, spare power units
  // and two parked race pods. It sits in the infield 25 m clear of both
  // circuit lines, so it fills the empty middle of the hall without becoming
  // an obstacle on the racing line.
  prop('container', 10, -168, 6.4, 2.6, 2.9, 0, 0xb5533a),
  prop('container', 10, -172.6, 6.4, 2.6, 2.9, 0, 0x3f6f86),
  prop('container', 17.6, -168, 6.4, 2.6, 2.9, 0, 0x7d8a54),
  prop('crate', 26, -170, 3.0, 2.4, 2.2, 0.1),
  prop('tyres', 30.5, -168.5, 2.2, 2.2, 1.35),
  prop('engine', 34.5, -171.5, 2.6, 2.0, 1.7, 0.2),
  prop('racer', 44, -168, 2.6, 4.4, 1.1, 0.2, 0x2c819d),
  prop('racer', 51, -171.4, 2.6, 4.4, 1.1, -0.15, 0xd97a2b),
  prop('rack', 60, -168, 7.0, 0.8, 2.2, 0),
  prop('workbench', 66, -171.6, 3.2, 1.2, 1.1, 0),
  prop('crate', 66, -167, 2.4, 1.8, 1.6, -0.12),
  // Service yard in the middle infield, beside the south straight.
  prop('container', 34, -50, 6.4, 2.6, 2.9, 0, 0x3f6f86),
  prop('container', 34, -54.6, 6.4, 2.6, 2.9, 0, 0xb5533a),
  prop('engine', 27, -47.4, 2.6, 2.0, 1.7, -0.3),
  prop('tyres', 42, -51, 2.2, 2.2, 1.35),
  prop('crate', 46, -56, 2.6, 2.0, 1.9, 0.2),
];

// Deck 13: the firing booth, the training console and the arcade wall. These
// used to share a list with the race furniture, which left the range dressing
// standing in the race deck's pit lane and the recreation hall bare.
export const REC_PROPS = [
  prop('console', 8.4, 10.4, 2.8, 1.2, 1.2, Math.PI),
  prop('bench', 12.6, 10.4, 2.0, 0.9, 0.9, 0),
  prop('planter', -20, 13.2, 1.6, 1.2, 1.0),
  prop('console', 4, 16.2, 2.8, 1.2, 1.2, 0),
  // The arcade wall and bench sit 0.1 m off the north bulkhead; at the old
  // 20 m deck depth they stood clear, but this hall's wall starts at 17.5.
  prop('arcade', 10, 17.0, 1.0, 0.8, 2.2, Math.PI),
  prop('arcade', 11.6, 17.0, 1.0, 0.8, 2.2, Math.PI),
  prop('arcade', 13.2, 17.0, 1.0, 0.8, 2.2, Math.PI),
  // Pulled off the bulkhead so the bench faces the wall display instead of
  // being parked nose-first against a blank wall.
  prop('bench', 22, 14.6, 3.0, 1.0, 0.9, 0),
];

export const AREA_PROPS = {
  arrivals: ARRIVALS_PROPS,
  environment: ENVIRONMENT_PROPS,
  fabrication: FABRICATION_PROPS,
  engineering: ENGINEERING_PROPS,
  hangar: HANGAR_PROPS,
  cargo: [],
  promenade: [],
  core: [],
  habitat: HABITAT_PROPS,
  arboretum: ARBORETUM_PROPS,
  command: COMMAND_PROPS,
  circuit: CIRCUIT_PROPS,
  rec: REC_PROPS,
  observation: OBSERVATION_PROPS,
};

export function areaOf(id) {
  return AREAS[id] || AREAS.promenade;
}

// Where each named room actually sits on its deck. The directory plan is
// schematic; these anchors are what let a click on the map become a real
// waypoint. Each point is a walkable spot in front of the room's main fixture,
// not a fixture collider.
export const ROOM_ANCHORS = {
  // Deck 10 · command
  bridge: { area: 'command', x: -4.2, z: -7.2 },
  observation: { area: 'command', x: -18, z: 10.6 },
  officers: { area: 'command', x: -15, z: -3.6 },
  security: { area: 'command', x: 12, z: 6.4 },
  // Deck 7 · promenade
  hub: { area: 'promenade', x: 0, z: 4.0 },
  // Shops is the storefront pair (field stores and crew locker) on the north
  // side of the spine, not the window wall 12 m away.
  shops: { area: 'promenade', x: 23.2, z: 0.8 },
  // Deck 9A · habitat ring
  medbay: { area: 'habitat', x: -22, z: -8.8 },
  canteen: { area: 'habitat', x: 7, z: 10.6 },
  recreation: { area: 'habitat', x: 20.5, z: -8.0 },
  quarters: { area: 'habitat', x: 0, z: -9.2 },
  // Deck 9B · arboretum
  arboretum: { area: 'arboretum', x: 0, z: 5.8 },
  nursery: { area: 'arboretum', x: -6, z: 8.6 },
  // Working decks
  engineering: { area: 'engineering', x: -12, z: 8.7 },
  reactor: { area: 'core', x: 0, z: 10.2 },
  cargo: { area: 'cargo', x: 17, z: 7 },
  hangar: { area: 'hangar', x: 16.6, z: 1.8 },
  racecomplex: { area: 'circuit', x: 20, z: 14.2 },
  pulserange: { area: 'rec', x: 8.2, z: 8 },
  training: { area: 'rec', x: 2, z: 13 },
  arrivals: { area: 'arrivals', x: -2, z: 7.4 },
  customs: { area: 'arrivals', x: 12, z: -9.2 },
  quarantine: { area: 'arrivals', x: -17.4, z: -4.6 },
  environment: { area: 'environment', x: -20, z: 2.4 },
  atmosphere: { area: 'environment', x: -10, z: -11.8 },
  fabrication: { area: 'fabrication', x: -12, z: 6.6 },
  dronebay: { area: 'fabrication', x: 18, z: -5.2 },
  observatory: { area: 'observation', x: -14, z: 4.8 },
  'signal-lab': { area: 'observation', x: 14, z: -6.4 },
};

// Module doors cut into the -z bulkhead.
export const MODULES = [
  { id: 'habitat7a', x: -27, label: 'HABITAT 7A', w: 6.4 },
  { id: 'galley', x: -15, label: 'GALLEY', w: 5.2 },
  { id: 'storage', x: -3, label: 'STORAGE', w: 5.2 },
  { id: 'medbay', x: 9, label: 'MED BAY', w: 5.9 },
  { id: 'workshop', x: 21, label: 'WORKSHOP', w: 6.4 },
];

// Three breakers, one per deck section.
export const BREAKERS = [
  { id: 'A', x: -25, z: -11.5, section: 0, label: 'Breaker A · habitat ring' },
  { id: 'B', x: 1.5, z: -11.5, section: 1, label: 'Breaker B · life support' },
  { id: 'C', x: 22, z: -11.5, section: 2, label: 'Breaker C · docking systems' },
];

export const SECTIONS = [
  { min: -46, max: -46 + 92 / 3, lights: [1] },
  { min: -46 + 92 / 3, max: -46 + (92 / 3) * 2, lights: [2] },
  { min: -46 + (92 / 3) * 2, max: 46, lights: [3] },
];

// A cracked coolant riser in the med bay. Needs sealant and a steady hand.
export const LEAK = { x: 9.9, z: -11.05, y: 1.75, label: 'Coolant riser · med bay' };

// Sealant canister, sitting on the workshop bench.
export const CANISTER = { x: 18.9, z: -8.8, y: 1.24, label: 'Sealant canister' };
export const WORKBENCH = { x: 18.9, z: -9.2, w: 3.6, d: 1.3, h: 1.02 };
export const CART = { x: -12.4, z: -9.1, w: 1.4, d: 1.0, h: 1.15 };

// ---------- deck 6: cargo dock ----------
export const CARGO_STACKS = [
  { x: -18.0, z: -12.6, w: 4.2, d: 3.0, h: 2.6, rot: 0.06 },
  { x: -9.2, z: -14.0, w: 3.0, d: 2.2, h: 1.8, rot: -0.1 },
  { x: 20.4, z: 10.2, w: 4.4, d: 3.0, h: 2.9, rot: 0.2 },
  { x: -22.4, z: 4.0, w: 2.6, d: 4.2, h: 2.3, rot: -0.06 },
];
export const CARGO_CRANE = { y: 6.3, z: -8.6, legs: [-25, 25], half: 29.4 };
export const CELL_BENCH = { x: 21.4, z: -14.2, w: 2.6, d: 1.1, h: 1.0 };
// A coolant cell for the reactor purge, waiting on the cargo bench.
export const CELL = { x: 21.4, z: -13.5, y: 1.18, area: 'cargo', label: 'Coolant cell' };

// ---------- deck 8: reactor core ----------
export const CORE_HOUSING = { x: 0, z: 0, w: 7.4, d: 7.4, h: 7.0 };
export const CORE_PYLONS = [
  { x: -17, z: 10 }, { x: -17, z: -10 }, { x: 17, z: -10 },
];
export const CORE_PIPES = [
  { x0: 0, z0: 0, x1: -21, z1: 0 },
  { x0: 0, z0: 0, x1: 21, z1: 0 },
  { x0: 0, z0: 0, x1: 0, z1: 13 },
  { x0: 0, z0: 0, x1: 0, z1: -13 },
];

// Where portable rigs can stand on each deck.
export const AREA_SOCKETS = {
  cargo: [
    { id: 'c1', x: -18, z: 8.4, rot: 0 },
    { id: 'c2', x: -7, z: 2.4, rot: 0 },
    { id: 'c3', x: 8, z: 9.2, rot: Math.PI },
    { id: 'c4', x: 16.5, z: -6.2, rot: 0 },
    { id: 'c5', x: -13, z: -6.8, rot: 0 },
    { id: 'c6', x: 7.5, z: -13.6, rot: Math.PI },
  ],
  core: [
    { id: 'k1', x: -15.5, z: -6.5, rot: 0 },
    { id: 'k2', x: 14.2, z: -6.4, rot: 0 },
    { id: 'k3', x: -13.5, z: 7.6, rot: Math.PI },
    { id: 'k4', x: 12.6, z: 7.4, rot: Math.PI },
    { id: 'k5', x: -6, z: -11.5, rot: 0 },
    { id: 'k6', x: -6.5, z: 12.4, rot: Math.PI },
  ],
};

// Loose pods for the freight lifts. Purely set dressing, but solid.
export const AREA_OBSTACLES = {
  cargo: [
    { x: -24, z: -4 }, { x: -3, z: -14.4 }, { x: 24.5, z: 2.5 },
    { x: 9, z: -3.4 }, { x: -10, z: -11.5 }, { x: 14.5, z: 14.5 },
  ],
  core: [
    { x: -21, z: -3 }, { x: 19.5, z: -3 }, { x: 4, z: 12 }, { x: -9, z: 3.4 },
  ],
};

export const CRATES = [
  { x: 6.0, z: -9.0, w: 2.4, d: 1.8, h: 1.6, rot: 0.1 },
  { x: 8.4, z: -9.35, w: 1.8, d: 1.6, h: 1.2, rot: -0.2 },
  { x: 3.0, z: -10.0, w: 1.6, d: 1.2, h: 2.2, rot: 0 },
  { x: -18.5, z: 8.6, w: 2.2, d: 1.7, h: 1.5, rot: 0.3 },
  { x: 25.5, z: 7.4, w: 2.6, d: 1.9, h: 1.7, rot: -0.15 },
  { x: 31.0, z: 8.7, w: 1.5, d: 1.5, h: 2.4, rot: 0.4 },
  { x: 34.0, z: -9.0, w: 2.2, d: 1.6, h: 1.5, rot: 0.18 },
  { x: -38.2, z: 10.8, w: 2.0, d: 1.5, h: 1.3, rot: -0.25 },
];

export const BENCHES = [
  { x: -14, z: 10.4, w: 5.2, d: 1.1 },
  { x: 16, z: 10.4, w: 5.2, d: 1.1 },
];

export const PLANTERS = [
  { x: -22, z: 10.2, w: 2.2, d: 1.6 },
  { x: 27.5, z: 10.2, w: 2.2, d: 1.6 },
];

export const ROVER_START = { x: 14.5, z: 0.5, heading: -Math.PI / 2 };

// A raised service gantry runs above the module wall. Stairs at the outer ends,
// ladders at mid-span, and a 2.8 m jump gap across the centre.
export const GANTRY = {
  y: 2.6,
  zMin: -10.4,
  zMax: -7.8,
  spans: [
    { x0: -34, x1: 0.4 },
    { x0: 3.2, x1: 34 },
  ],
  stairs: [
    { x0: -38, x1: -34, z0: -10.0, z1: -8.0, highX: -34, top: 2.6 },
    { x0: 34, x1: 38, z0: -10.0, z1: -8.0, highX: 34, top: 2.6 },
  ],
  ladders: [
    { x: -18, z: -7.62, w: 1.2, d: 1.0, top: 2.6, topZ: -8.8 },
    { x: 22, z: -7.62, w: 1.2, d: 1.0, top: 2.6, topZ: -8.8 },
  ],
  supports: [-30, -14, -5, 9, 26],
};

export const PLATFORMS = GANTRY.spans.map((s) => ({
  x0: s.x0, x1: s.x1, z0: GANTRY.zMin, z1: GANTRY.zMax, y: GANTRY.y,
}));

// ---------- suit support ----------
// Wall-mounted recharge points with finite reserves. Like a pressure deck's
// health and hazard-suit stations, they are a detour, not a reset button.
export const CHARGERS = [
  { id: 'health', kind: 'health', area: 'promenade', x: 12.6, z: -11.62, y: 1.15, label: 'Med bay health station' },
  { id: 'suit', kind: 'suit', area: 'promenade', x: -21, z: -11.62, y: 1.15, label: 'Habitat suit charger' },
  { id: 'cargo-health', kind: 'health', area: 'cargo', x: -22, z: -17.5, y: 1.15, label: 'Cargo first-aid station' },
  { id: 'core-suit', kind: 'suit', area: 'core', x: 23.4, z: -15.5, y: 1.15, label: 'Core suit charger' },
  { id: 'hangar-health', kind: 'health', area: 'hangar', x: -31.4, z: -18, y: 1.15, label: 'Hangar first-aid station' },
  { id: 'engineering-suit', kind: 'suit', area: 'engineering', x: 24.4, z: -14.5, y: 1.15, label: 'Engineering suit charger' },
  { id: 'habitat-health', kind: 'health', area: 'habitat', x: 25.4, z: -14.2, y: 1.15, label: 'Habitat health station' },
  { id: 'arboretum-health', kind: 'health', area: 'arboretum', x: 21.8, z: -12.4, y: 1.15, label: 'Arboretum first-aid station' },
  { id: 'command-suit', kind: 'suit', area: 'command', x: -20.4, z: 10, y: 1.15, label: 'Command suit charger' },
  { id: 'arrivals-health', kind: 'health', area: 'arrivals', x: 24.8, z: -13.2, y: 1.15, label: 'Arrivals first-aid station' },
  { id: 'environment-suit', kind: 'suit', area: 'environment', x: 24.8, z: 8.4, y: 1.15, label: 'Environment suit charger' },
  { id: 'fabrication-health', kind: 'health', area: 'fabrication', x: 23.8, z: 8.6, y: 1.15, label: 'Fabrication first-aid station' },
  { id: 'observation-suit', kind: 'suit', area: 'observation', x: -22.6, z: 10.4, y: 1.15, label: 'Observation suit charger' },
];

// Deck hazards. Each is telegraphed and avoidable, and none of them reach the
// catwalk, so the gantry stays a safe route.
// Deck hazards are meant to be routed around, not walked through. Contact
// splits across suit power and health, so a hard crossing costs real resources
// and a careless one can force an emergency revival.
export const HAZARDS = [
  { id: 'vent', kind: 'vent', area: 'promenade', x: -30.5, z: 5.6, radius: 2.2, dps: 55, label: 'Steam vent' },
  { id: 'arc', kind: 'arc', area: 'promenade', x: 31.5, z: 2.6, radius: 1.9, dps: 45, label: 'Live junction' },
  { id: 'drip', kind: 'drip', area: 'promenade', x: -9.5, z: 9.4, radius: 1.5, dps: 22, label: 'Coolant drip' },
  { id: 'cargo-vent', kind: 'vent', area: 'cargo', x: -8.5, z: 12.0, radius: 2.0, dps: 50, label: 'Cargo steam vent' },
  { id: 'cargo-arc', kind: 'arc', area: 'cargo', x: 12.0, z: 2.0, radius: 1.8, dps: 42, label: 'Cargo junction' },
  { id: 'core-drip', kind: 'drip', area: 'core', x: 0, z: -10.8, radius: 2.2, dps: 30, label: 'Core heat bloom' },
  { id: 'core-vent', kind: 'vent', area: 'core', x: 8.5, z: 9.4, radius: 1.8, dps: 50, label: 'Core bleed vent' },
  { id: 'hangar-vent', kind: 'vent', area: 'hangar', x: 18, z: 14, radius: 2.0, dps: 50, label: 'Fuel-line vent' },
  { id: 'engineering-arc', kind: 'arc', area: 'engineering', x: -4, z: -4, radius: 1.8, dps: 46, label: 'Busbar arc' },
  { id: 'habitat-drip', kind: 'drip', area: 'habitat', x: 12, z: -9, radius: 1.5, dps: 20, label: 'Galley drip' },
  { id: 'arboretum-drip', kind: 'drip', area: 'arboretum', x: -18, z: 6.2, radius: 1.4, dps: 16, label: 'Irrigation drip' },
];

// The scripted set piece: the coolant main lets go when the deck comes up.
export const INCIDENT = {
  x: -3.5, z: 4.4, radius: 2.7, dps: 50,
  label: 'Coolant main rupture', delay: 1.4, duration: 34,
};

export function inRect(x, z, x0, x1, z0, z1) {
  return x >= x0 && x <= x1 && z >= z0 && z <= z1;
}

function stairHeight(s, x) {
  const t = (x - s.x0) / (s.x1 - s.x0);
  return s.highX === s.x1 ? t * s.top : (1 - t) * s.top;
}

// Highest walkable surface at the player's feet, with a step-up allowance.
export function groundHeightAt(x, z, feetY = 0) {
  const reach = feetY + 0.55;
  let best = 0;
  for (const p of PLATFORMS) {
    if (p.y > reach) continue;
    if (inRect(x, z, p.x0, p.x1, p.z0, p.z1)) best = Math.max(best, p.y);
  }
  for (const s of GANTRY.stairs) {
    if (!inRect(x, z, s.x0, s.x1, s.z0, s.z1)) continue;
    const h = stairHeight(s, x);
    if (h <= reach) best = Math.max(best, h);
  }
  return best;
}

// `fromTop` widens the grab zone back over the landing pad, so stepping off the
// catwalk onto a ladder doesn't mean finding a few centimetres of edge.
export function ladderAt(x, z, fromTop = false) {
  for (const l of GANTRY.ladders) {
    const zMin = fromTop ? Math.min(l.z - l.d / 2, l.topZ - 0.55) : l.z - l.d / 2;
    if (Math.abs(x - l.x) <= l.w / 2 && z >= zMin && z <= l.z + l.d / 2) return l;
  }
  return null;
}

// Colliders with a vertical base, so gantry railings only stop people on the gantry.
export function gantryColliders() {
  const out = [];
  for (const s of GANTRY.spans) {
    const xs = [s.x0 + 0.2, s.x1 - 0.2];
    const segments = [];
    let start = xs[0];
    for (const l of GANTRY.ladders) {
      if (l.x - 0.8 <= start || l.x + 0.8 >= xs[1]) continue;
      if (l.x > s.x0 && l.x < s.x1) {
        segments.push([start, l.x - 0.8]);
        start = l.x + 0.8;
      }
    }
    segments.push([start, xs[1]]);
    for (const [a, b] of segments) {
      if (b - a < 0.4) continue;
      out.push({ x: (a + b) / 2, z: -7.85, w: b - a, d: 0.12, h: 1.1, base: GANTRY.y, kind: 'rail' });
    }
  }
  for (const x of GANTRY.supports) {
    out.push({ x, z: -8.04, w: 0.22, d: 0.22, h: 2.5, kind: 'gantry-post' });
  }
  return out;
}

// Crew on watch. They are landmarks as much as characters.
export const CREW = [
  { id: 'voss', area: 'promenade', name: 'VOSS', role: 'Dock officer', x: -42.0, z: 4.7, yaw: Math.PI / 2, suit: 0x3a4650, hi: 0xe0a23a },
  { id: 'ito', area: 'promenade', name: 'ITO', role: 'Technician', x: 33.1, z: -6.5, yaw: -Math.PI / 2, suit: 0x2f4652, hi: 0x4fd6e8 },
  { id: 'reyes', area: 'engineering', name: 'REYES', role: 'Engineer', x: 14.0, z: 10.5, yaw: -Math.PI / 2, suit: 0x46403a, hi: 0xffb45a },
  { id: 'nanda', area: 'hangar', name: 'NANDA', role: 'Dock master', x: -19.0, z: 14.2, yaw: 0.8, suit: 0x37464f, hi: 0x62d9a0 },
  { id: 'okafor', area: 'habitat', name: 'OKAFOR', role: 'Cook', x: 7.4, z: 14.35, yaw: Math.PI, suit: 0x4b3f46, hi: 0xffcf8a },
  { id: 'suni', area: 'habitat', name: 'SUNI', role: 'Mess attendant', x: 5.6, z: 11.8, yaw: 0, suit: 0x4d4440, hi: 0xffc46a },
  { id: 'dov', area: 'habitat', name: 'DOV', role: 'Deck hand', x: 12.4, z: 10.1, yaw: -2.5, suit: 0x3d4a52, hi: 0x8fd8a8 },
  { id: 'sol', area: 'habitat', name: 'SOL', role: 'Doctor', x: -18.4, z: -7.2, yaw: 1.2, suit: 0x374a55, hi: 0x62e6ff },
  { id: 'chen', area: 'command', name: 'CHEN', role: 'Comms officer', x: 14.0, z: 5.4, yaw: Math.PI, suit: 0x2e3f55, hi: 0x7fc8ff },
  { id: 'sato', area: 'command', name: 'SATO', role: 'Security officer', x: 6.2, z: 6.2, yaw: -1.2, suit: 0x2e3f55, hi: 0xff8a62 },
  { id: 'hale', area: 'command', name: 'HALE', role: 'Station commander', x: -2.0, z: -4.0, yaw: 0.2, suit: 0x263643, hi: 0xe8c56a },
  { id: 'mira', area: 'arboretum', name: 'MIRA', role: 'Botanist', x: 6.2, z: 6.0, yaw: -1.2, suit: 0x3f5547, hi: 0x8fe8b0 },
  { id: 'cass', area: 'arboretum', name: 'CASS', role: 'Grow technician', x: -9.0, z: 6.6, yaw: 1.3, suit: 0x4a5141, hi: 0xc8e878 },
  { id: 'juno', area: 'habitat', name: 'JUNO', role: 'Medic', x: -8.0, z: 8.0, yaw: -0.6, suit: 0x3c4a52, hi: 0x8fd8ff },
  { id: 'tara', area: 'promenade', name: 'TARA', role: 'Store keeper', x: 26.2, z: -3.2, yaw: -1.4, suit: 0x4d403d, hi: 0xe8b06a },
  { id: 'rui', area: 'promenade', name: 'RUI', role: 'Deck hand', x: -17.0, z: 1.0, yaw: 0.4, suit: 0x394b56, hi: 0x6fc8e8 },
  { id: 'pia', area: 'promenade', name: 'PIA', role: 'Deck hand', x: 21.1, z: -5.6, yaw: 0.5, suit: 0x45505a, hi: 0x9fdcff },
  { id: 'bex', area: 'cargo', name: 'BEX', role: 'Stevedore', x: 5.0, z: 11.0, yaw: -1.2, suit: 0x54483a, hi: 0xffb45a },
  { id: 'lin', area: 'core', name: 'LIN', role: 'Reactor technician', x: -9.0, z: 7.5, yaw: 1.5, suit: 0x37474f, hi: 0x7fe8d0 },
  { id: 'orson', area: 'engineering', name: 'ORSON', role: 'Systems technician', x: -4.5, z: 11.5, yaw: 1.1, suit: 0x43423b, hi: 0xffcf7a },
  { id: 'vik', area: 'circuit', name: 'VIK', role: 'Race steward', x: -4.0, z: 8.5, yaw: -0.8, suit: 0x394752, hi: 0xffc45a },
  { id: 'ana', area: 'rec', name: 'ANA', role: 'Range officer', x: -8.0, z: 14.0, yaw: 1.4, suit: 0x3b4d48, hi: 0x62e6ff },
  { id: 'ida', area: 'arrivals', name: 'IDA', role: 'Arrivals officer', x: -12.0, z: 6.6, yaw: -0.4, suit: 0x3c4d5a, hi: 0xe8c56a },
  { id: 'moss', area: 'arrivals', name: 'MOSS', role: 'Quarantine medic', x: -18.4, z: -4.6, yaw: 1.2, suit: 0x405158, hi: 0x8fe8c8 },
  { id: 'priya', area: 'environment', name: 'PRIYA', role: 'Water engineer', x: -16.0, z: 4.0, yaw: -1.2, suit: 0x334d53, hi: 0x62e6ff },
  { id: 'dal', area: 'environment', name: 'DAL', role: 'Atmosphere technician', x: 9.0, z: -6.0, yaw: 0.6, suit: 0x3f4d45, hi: 0x9fe0a0 },
  { id: 'sena', area: 'environment', name: 'SENA', role: 'Pump technician', x: 23.6, z: -1.6, yaw: -1.9, suit: 0x2f4a52, hi: 0x7fe8d0 },
  { id: 'bolt', area: 'environment', name: 'BOLT', role: 'Filter technician', x: -5.5, z: -12.5, yaw: 0.5, suit: 0x3c4a45, hi: 0xc8e878 },
  { id: 'kade', area: 'fabrication', name: 'KADE', role: 'Fabricator', x: -10.0, z: 4.6, yaw: -1.0, suit: 0x4f463a, hi: 0xffb45a },
  { id: 'nix', area: 'fabrication', name: 'NIX', role: 'Drone technician', x: 12.0, z: -5.0, yaw: 0.4, suit: 0x344650, hi: 0x62e6ff },
  { id: 'orlov', area: 'observation', name: 'ORLOV', role: 'Watch officer', x: -9.0, z: 4.6, yaw: 1.4, suit: 0x2f3e51, hi: 0x8fd6ff },
  { id: 'sen', area: 'observation', name: 'SEN', role: 'Signals analyst', x: 7.0, z: 4.0, yaw: -1.2, suit: 0x3e4650, hi: 0xe8c56a },
];

export const MISSION = {
  code: 'HX-07 · COLD START',
  deck: 'DECK 7 · PROMENADE',
  timeLimit: 7 * 60,
  clockStart: 7 * 60 + 12,
  brief:
    'Deck 7 is running on emergency light and the docking tug is holding off the port side. ' +
    'Boot the ops console, bring all three sections back up, realign the comms mast, seal the ' +
    'coolant riser in the med bay, release the docking clamp and cycle the airlock before the ' +
    'tug burns its window.',
};

function liftCollider(def, lift = def.lift) {
  return { x: lift.x, z: lift.z, w: 1.7, d: 3.2, h: 4.8, kind: 'lift' };
}

export function staticColliders(plan = null, area = 'promenade') {
  const out = [];
  if (area === 'promenade') {
    for (const c of CRATES) out.push({ x: c.x, z: c.z, w: c.w, d: c.d, h: c.h, rot: c.rot, kind: 'crate' });
    for (const b of BENCHES) out.push({ x: b.x, z: b.z, w: b.w, d: b.d, h: 0.9, kind: 'bench' });
    for (const p of PLANTERS) out.push({ x: p.x, z: p.z, w: p.w, d: p.d, h: 1.0, kind: 'planter' });
    out.push({ x: CONSOLE.x, z: CONSOLE.z, w: 3.6, d: 1.4, h: 1.1, kind: 'console' });
    out.push({ x: WORKBENCH.x, z: WORKBENCH.z, w: WORKBENCH.w, d: WORKBENCH.d, h: WORKBENCH.h, kind: 'bench' });
    out.push({ x: CART.x, z: CART.z, w: CART.w, d: CART.d, h: CART.h, kind: 'cart' });
    out.push({ x: SUPPLY_STORE.x, z: SUPPLY_STORE.z, w: 2.8, d: 1.15, h: 1.5, kind: 'supply' });
    out.push({ x: WARDROBE.x, z: WARDROBE.z, w: 1.9, d: 0.9, h: 2.1, kind: 'wardrobe' });
    out.push({ x: WARDROBE.x, z: WARDROBE.z + 0.83, w: 1.75, d: 0.52, h: 0.55, kind: 'wardrobe-bench' });
    out.push({ x: EVA_PREP.x, z: EVA_PREP.z, w: 2.2, d: 1.0, h: 2.4, kind: 'eva-prep' });
    // The comms desk is rotated 90°, so its footprint is long in z: 1.0 m x 2.2 m.
    out.push({ x: COMMS.x, z: COMMS.z, w: 1.15, d: 2.3, h: 1.7, kind: 'comms' });
    out.push({ x: CLAMP.x, z: CLAMP.z, w: 2.2, d: 1.2, h: 1.4, kind: 'clamp' });
    // The live junction has a real cabinet; the floor hazards do not.
    for (const h of HAZARDS) {
      if (h.area !== 'promenade') continue;
      if (h.kind === 'arc') out.push({ x: h.x, z: h.z, w: 1.0, d: 0.66, h: 1.75, kind: 'junction' });
    }
    // The coolant manifold is a small deck fitting, so it gets a small footprint.
    out.push({ x: INCIDENT.x, z: INCIDENT.z, w: 0.64, d: 0.64, h: 0.95, kind: 'rupture' });
    out.push(...gantryColliders());
  } else if (area === 'cargo') {
    for (const c of CARGO_STACKS) out.push({ x: c.x, z: c.z, w: c.w, d: c.d, h: c.h, rot: c.rot, kind: 'crate' });
    for (const x of CARGO_CRANE.legs) out.push({ x, z: CARGO_CRANE.z, w: 0.9, d: 0.9, h: CARGO_CRANE.y, kind: 'crane-leg' });
    out.push({ x: CELL_BENCH.x, z: CELL_BENCH.z, w: CELL_BENCH.w, d: CELL_BENCH.d, h: CELL_BENCH.h, kind: 'bench' });
    for (const h of HAZARDS) {
      if (h.area !== 'cargo') continue;
      if (h.kind === 'arc') out.push({ x: h.x, z: h.z, w: 1.0, d: 0.66, h: 1.75, kind: 'junction' });
    }
  } else if (area === 'core') {
    out.push({ ...CORE_HOUSING, kind: 'core' });
    for (const p of CORE_PYLONS) out.push({ x: p.x, z: p.z, w: 1.7, d: 1.7, h: 3.2, kind: 'pylon' });
    for (const h of HAZARDS) {
      if (h.area !== 'core') continue;
      if (h.kind === 'arc') out.push({ x: h.x, z: h.z, w: 1.0, d: 0.66, h: 1.75, kind: 'junction' });
    }
  } else if (area === 'exterior') {
    for (const c of EVA_COLLIDERS) out.push({ ...c, kind: c.kind || 'exterior-prop' });
  } else if (AREA_PROPS[area]) {
    for (const p of AREA_PROPS[area]) {
      if (p.type === 'pad' || p.type === 'crane') continue;
      out.push({ x: p.x, z: p.z, w: p.w, d: p.d, h: p.h, rot: p.rot || 0, kind: p.type });
    }
    for (const h of HAZARDS) {
      if (h.area !== area) continue;
      if (h.kind === 'arc') out.push({ x: h.x, z: h.z, w: 1.0, d: 0.66, h: 1.75, kind: 'junction' });
    }
    if (area === 'rec') {
      // The range backstop and target wall are drawn by the deck builder, not
      // taken from the prop list. Give them footprints so the player cannot
      // walk into the wall behind the targets.
      out.push({ x: AREAS.rec.minX + 1.4, z: 8.2, w: 0.5, d: 14, h: 5.8, kind: 'wall' });
      out.push({ x: AREAS.rec.minX + 1.95, z: 8.2, w: 0.42, d: 12.4, h: 2.8, kind: 'wall' });
    }
  }
  // Crew are solid on every deck, including the service decks that do not
  // use a prop list. Keeping this in one place avoids clipping when the crew
  // roster grows.
  for (const c of CREW) {
    if ((c.area || 'promenade') === area) {
      out.push({ x: c.x, z: c.z, w: 0.62, d: 0.62, h: 1.9, kind: 'crew' });
    }
  }
  if (AREAS[area] && area !== 'exterior') {
    out.push(liftCollider(AREAS[area]));
    if (AREAS[area].liftB) out.push(liftCollider(AREAS[area], AREAS[area].liftB));
  }
  if (plan) {
    for (const p of plan.props || []) {
      if ((p.area || 'promenade') !== area) continue;
      out.push({ x: p.x, z: p.z, w: p.w, d: p.d, h: p.h, rot: p.rot || 0, base: p.y || 0, kind: 'task-prop' });
    }
    for (const o of plan.obstacles || []) {
      if ((o.area || 'promenade') !== area) continue;
      out.push({ x: o.x, z: o.z, w: o.w, d: o.d, h: o.h, rot: o.rot || 0, kind: 'cargo' });
    }
  }
  return out;
}

export function sectionAt(x) {
  const i = SECTIONS.findIndex((s) => x >= s.min && x < s.max);
  return i < 0 ? SECTIONS.length - 1 : i;
}
