// Station job board: short side contracts posted while the shift runs. Each
// job points at a real fixture on a deck and is worked through the same hold
// interaction as the rest of the station. One contract can be tracked at a
// time; the floating guide arrow follows it until it is closed.

import { mulberry32 } from './util.js';
import { EVA_PREP } from './eva.js';

// Consumables are the physical cost of a repair. The player starts with a
// small field kit; the supply store turns credits back into capability.
export const PARTS = {
  fuse: { id: 'fuse', label: 'Fuse pack', cost: 18, blurb: 'A sealed strip of bus fuses. The usual first suspect.' },
  wiring: { id: 'wiring', label: 'Wiring spool', cost: 22, blurb: 'Shielded deck wiring for chafed or burned runs.' },
  servo: { id: 'servo', label: 'Servo motor', cost: 34, blurb: 'A replacement actuator for doors, clamps and lifts.' },
  belt: { id: 'belt', label: 'Drive belt', cost: 20, blurb: 'Reinforced belt stock for pumps and conveyors.' },
  coolant: { id: 'coolant', label: 'Coolant cell', cost: 42, blurb: 'A sealed reactor-grade charge. Handle with care.' },
  filter: { id: 'filter', label: 'Filter pack', cost: 26, blurb: 'A replacement air and water filter cartridge.' },
  medkit: { id: 'medkit', label: 'Sterile medkit', cost: 30, blurb: 'Sealed packs for med bay and first-aid work.' },
  board: { id: 'board', label: 'Control board', cost: 46, blurb: 'A tested logic board for terminals and security gear.' },
  ration: { id: 'ration', label: 'Ration crate', cost: 16, blurb: 'A compact crate of crew meal packs.' },
  gasket: { id: 'gasket', label: 'Seal gasket', cost: 24, blurb: 'Pressure-rated seals for docking and fluid lines.' },
};

export const SUPPLY_ORDER = ['fuse', 'wiring', 'servo', 'belt', 'coolant', 'filter', 'medkit', 'board', 'ration', 'gasket'];

export const STARTING_PARTS = { fuse: 2, wiring: 2, servo: 1, belt: 1, coolant: 1, filter: 1, medkit: 1, board: 1, ration: 1, gasket: 1 };

const CAUSES = {
  ELECTRICAL: [
    { id: 'blown-fuse', label: 'Blown fuse bank', finding: 'A fuse in the service bank has blown clean through.', part: 'fuse' },
    { id: 'chafed-wiring', label: 'Chafed wiring', finding: 'A live run has rubbed through its shielding against the frame.', part: 'wiring' },
  ],
  MECHANICAL: [
    { id: 'seized-servo', label: 'Seized servo', finding: 'The actuator servo has seized under load.', part: 'servo' },
    { id: 'stretched-belt', label: 'Stretched drive belt', finding: 'The drive belt has stretched past its tension window.', part: 'belt' },
  ],
  MAINTENANCE: [
    { id: 'worn-belt', label: 'Worn drive belt', finding: 'A drive belt is glazed and slipping under load.', part: 'belt' },
    { id: 'seized-servo', label: 'Seized servo', finding: 'The actuator servo has seized under load.', part: 'servo' },
  ],
  HANGAR: [
    { id: 'clamp-servo', label: 'Clamp servo fault', finding: 'A docking clamp servo is binding at the collar.', part: 'servo' },
    { id: 'collar-gasket', label: 'Collar seal failure', finding: 'The collar gasket has hardened and will not hold pressure.', part: 'gasket' },
  ],
  CARGO: [
    { id: 'lift-belt', label: 'Freight lift belt', finding: 'The freight lift belt is slipping a hand-span short.', part: 'belt' },
    { id: 'pod-gasket', label: 'Pod seal failure', finding: 'A cargo pod seal has failed against its cradle.', part: 'gasket' },
  ],
  HAZMAT: [
    { id: 'hazard-filter', label: 'Saturated hazard filter', finding: 'The hazard scrubber filter is saturated and bypassing.', part: 'filter' },
    { id: 'coolant-line', label: 'Coolant line fracture', finding: 'A coolant line has fractured at the pod coupling.', part: 'coolant' },
  ],
  'LIFE SUPPORT': [
    { id: 'clogged-filter', label: 'Clogged filter', finding: 'The return filter is packed solid with grey particulate.', part: 'filter' },
    { id: 'coolant-starved', label: 'Starved coolant loop', finding: 'The loop is running dry and tripping its thermal cutout.', part: 'coolant' },
  ],
  COMMERCIAL: [
    { id: 'till-fuse', label: 'Store circuit fault', finding: 'A store circuit has cooked its fuse during the lunch rush.', part: 'fuse' },
    { id: 'stock-short', label: 'Missing stock', finding: 'The delivery is short a crate; the storeroom has a spare.', part: 'ration' },
  ],
  CIVILIAN: [
    { id: 'meal-short', label: 'Meal stock short', finding: 'The cart is short of sealed meal packs.', part: 'ration' },
    { id: 'clinic-short', label: 'Clinic stock short', finding: 'The first-aid drawer is out of sterile packs.', part: 'medkit' },
  ],
  SECURITY: [
    { id: 'lock-board', label: 'Lock control fault', finding: 'The lock controller is rejecting valid keycards.', part: 'board' },
    { id: 'camera-servo', label: 'Camera servo fault', finding: 'The camera gimbal servo is stuck looking at the floor.', part: 'servo' },
  ],
  REACTOR: [
    { id: 'coolant-low', label: 'Coolant charge low', finding: 'The loop is a charge short and climbing in temperature.', part: 'coolant' },
    { id: 'control-board', label: 'Control board fault', finding: 'A reactor control board is dropping its handshake.', part: 'board' },
  ],
  MEDICAL: [
    { id: 'sterile-short', label: 'Sterile stock short', finding: 'The med bay is down to its last sterile pack.', part: 'medkit' },
    { id: 'scrubber-filter', label: 'Scrubber filter fault', finding: 'The med bay scrubber is pulling through a dead filter.', part: 'filter' },
  ],
  HYDROPONICS: [
    { id: 'nutrient-filter', label: 'Blocked nutrient filter', finding: 'The nutrient filter is blocked before the grow trays.', part: 'filter' },
    { id: 'ration-crop', label: 'Crop stock failure', finding: 'A whole tray has failed; the galley has a spare ration crate.', part: 'ration' },
  ],
  'IT / DATA': [
    { id: 'node-board', label: 'Failed node board', finding: 'A data-core node is failing its power-on self-test.', part: 'board' },
    { id: 'relay-fuse', label: 'Relay fuse fault', finding: 'The short-range relay has cooked its inline fuse.', part: 'fuse' },
  ],
  CYBERSECURITY: [
    { id: 'corrupt-board', label: 'Corrupted controller', finding: 'A controller board is replaying a corrupted write.', part: 'board' },
    { id: 'access-fuse', label: 'Access circuit fault', finding: 'The access circuit is browning out under audit load.', part: 'fuse' },
  ],
  INVESTIGATION: [
    { id: 'badge-board', label: 'Badge reader fault', finding: 'The badge reader has lost its logic board.', part: 'board' },
    { id: 'medical-trace', label: 'Medical stock trace', finding: 'The crew member was last treated with a missing medkit.', part: 'medkit' },
  ],
};

const DEFAULT_CAUSES = [
  { id: 'worn-servo', label: 'Worn servo', finding: 'The mechanism is binding on a worn servo.', part: 'servo' },
  { id: 'blown-fuse', label: 'Blown fuse', finding: 'A local fuse has blown and taken the fixture offline.', part: 'fuse' },
];

export function causeFor(category, rng) {
  const pool = CAUSES[category] || DEFAULT_CAUSES;
  return pool[Math.floor(rng() * pool.length)];
}

export function departmentForCategory(category) {
  if (category === 'MEDICAL' || category === 'HYDROPONICS') return 'medical';
  if (category === 'SECURITY' || category === 'CYBERSECURITY' || category === 'INVESTIGATION') return 'security';
  return 'engineering';
}

export const JOB_SITES = {
  engineering: {
    console: { x: 0, z: -12.3, y: 0, name: 'ENGINEERING CONSOLE' },
    generator: { x: -12, z: 8.7, y: 0, name: 'GENERATOR BAY' },
    workbench: { x: 10, z: -5.7, y: 0, name: 'SERVICE BENCH' },
    powerbay: { x: 19, z: -1.4, y: 0, name: 'POWER DISTRIBUTION' },
  },
  hangar: {
    pad: { x: 16.6, z: 1.8, y: 0, name: 'SHUTTLE PAD' },
    clamp: { x: -26, z: -5, y: 0, name: 'DOCKING CLAMPS' },
    cargo: { x: -22, z: -9.2, y: 0, name: 'CARGO APRON' },
    bay: { x: 0, z: 16.4, y: 0, name: 'BAY CONTROL' },
  },
  cargo: {
    stacks: { x: 17.0, z: 7.0, y: 0, name: 'CARGO STACKS' },
    lift: { x: -24, z: 8.2, y: 0, name: 'FREIGHT LIFT' },
    bench: { x: 21.4, z: -11.6, y: 0, name: 'CARGO BENCH' },
    manifest: { x: 4.5, z: 5.2, y: 0, name: 'MANIFEST DESK' },
  },
  promenade: {
    store: { x: 34, z: -1.9, y: 0, name: 'PROMENADE STORE' },
    filters: { x: -13.2, z: 8.5, y: 0, name: 'LIFE-SUPPORT BAY' },
    commercial: { x: 23.2, z: 9.6, y: 0, name: 'COMMERCIAL ROW' },
    airlock: { x: -41.2, z: 2.9, y: 0, name: 'AIRLOCK VESTIBULE' },
    eva: { x: EVA_PREP.x, z: EVA_PREP.z + 1.1, y: 0, name: 'PORT EVA PREP' },
  },
  core: {
    console: { x: 11.2, z: 4.8, y: 0, name: 'REACTOR CONSOLE' },
    coolant: { x: -14.2, z: 5.2, y: 0, name: 'COOLANT LOOP' },
    containment: { x: 0, z: 10.2, y: 0, name: 'CONTAINMENT RING' },
    output: { x: 7.8, z: -5.8, y: 0, name: 'OUTPUT MONITOR' },
  },
  habitat: {
    medbay: { x: -22, z: -8.8, y: 0, name: 'MED BAY' },
    crops: { x: -14, z: 10.8, y: 0, name: 'HYDROPONICS' },
    quarters: { x: 0, z: -9.2, y: 0, name: 'HABITAT QUARTERS' },
    galley: { x: 7, z: 10.6, y: 0, name: 'GALLEY' },
    social: { x: -19, z: 6.6, y: 0, name: 'COMMONS' },
  },
  arboretum: {
    orchard: { x: 0, z: 5.8, y: 0, name: 'ORCHARD BAYS' },
    irrigation: { x: -16, z: 7.8, y: 0, name: 'IRRIGATION RING' },
    nursery: { x: -6, z: 8.6, y: 0, name: 'PROPAGATION NURSERY' },
    seedbank: { x: 17, z: 7.2, y: 0, name: 'SEED VAULT' },
    rest: { x: 12, z: 9.4, y: 0, name: 'ORCHARD BENCH' },
  },
  command: {
    ops: { x: -8, z: -5.8, y: 0, name: 'OPS CONSOLE' },
    servers: { x: 17.6, z: -2, y: 0, name: 'DATA CORE' },
    security: { x: 12, z: 6.4, y: 0, name: 'SECURITY DESK' },
    records: { x: -15, z: -3.6, y: 0, name: 'RECORDS OFFICE' },
  },
  arrivals: {
    reception: { x: -2, z: 7.4, y: 0, name: 'ARRIVALS RECEPTION' },
    quarantine: { x: -18.2, z: -4.6, y: 0, name: 'QUARANTINE BAY' },
    baggage: { x: 12, z: -9.2, y: 0, name: 'BAGGAGE CAROUSEL' },
    lockers: { x: -22.7, z: -10.8, y: 0, name: 'ARRIVALS LOCKERS' },
  },
  environment: {
    water: { x: -20, z: 2.4, y: 0, name: 'WATER RECLAMATION' },
    atmos: { x: -10, z: -11.8, y: 0, name: 'ATMOSPHERE PLANT' },
    filter: { x: 10, z: -11.8, y: 0, name: 'FILTER GALLERY' },
    pumps: { x: 0, z: 2.4, y: 0, name: 'CIRCULATION PUMPS' },
  },
  fabrication: {
    printer: { x: -12, z: 6.6, y: 0, name: 'PRINT BAY' },
    bench: { x: 0, z: 6.6, y: 0, name: 'MACHINE SHOP' },
    drone: { x: 18, z: -5.2, y: 0, name: 'DRONE CAGES' },
    parts: { x: -20.2, z: -1.2, y: 0, name: 'PARTS STORE' },
  },
  observation: {
    beacon: { x: 0, z: -11.0, y: 0, name: 'BEACON CONTROL' },
    dish: { x: 14, z: -6.4, y: 0, name: 'COMMS ARRAY' },
    scope: { x: -14, z: 4.8, y: 0, name: 'OPTICAL TELESCOPE' },
    watch: { x: -6, z: -5.2, y: 0, name: 'WATCH CONSOLE' },
  },
};

export const JOB_TEMPLATES = [
  // Engineering
  { id: 'fuses', area: 'engineering', site: 'console', category: 'ELECTRICAL', title: 'Replace blown fuses', work: 'Replace the fuse bank', hold: 1.4, min: 40, max: 60, blurb: 'A cooked fuse bank is tripping the east bus.' },
  { id: 'conduit', area: 'engineering', site: 'generator', category: 'MECHANICAL', title: 'Repair damaged conduit', work: 'Repair the power conduit', hold: 2.1, min: 55, max: 80, blurb: 'A generator feed is arcing against its conduit.' },
  { id: 'balance', area: 'engineering', site: 'powerbay', category: 'ELECTRICAL', title: 'Balance station power', work: 'Balance the distribution bus', hold: 2.4, min: 70, max: 95, blurb: 'Three sections are drawing unevenly from the main bus.' },
  { id: 'calibrate', area: 'engineering', site: 'workbench', category: 'MAINTENANCE', title: 'Calibrate station machinery', work: 'Calibrate the service rig', hold: 1.8, min: 45, max: 70, blurb: 'The workshop actuator is drifting out of tolerance.' },

  // Hangar
  { id: 'refuel', area: 'hangar', site: 'pad', category: 'HANGAR', title: 'Refuel docked shuttle', work: 'Connect the fuel line', hold: 2.2, min: 50, max: 75, blurb: 'The shuttle is on the pad with a dry header tank.' },
  { id: 'clamps', area: 'hangar', site: 'clamp', category: 'HANGAR', title: 'Service docking clamps', work: 'Service the clamp motors', hold: 2.6, min: 60, max: 85, blurb: 'One collar motor is slow to release under load.' },
  { id: 'load', area: 'hangar', site: 'cargo', category: 'CARGO', title: 'Load cargo containers', work: 'Load the cargo containers', hold: 2.0, min: 35, max: 55, blurb: 'An outbound stack is waiting by the cargo apron.' },
  { id: 'inspect', area: 'hangar', site: 'pad', category: 'HANGAR', title: 'Inspect shuttle damage', work: 'Inspect the shuttle hull', hold: 2.4, min: 55, max: 80, blurb: 'The incoming shuttle reported a scrape along its flank.' },
  { id: 'guide', area: 'hangar', site: 'bay', category: 'HANGAR', title: 'Guide an incoming vessel', work: 'Talk the vessel onto the pad', hold: 1.8, min: 45, max: 65, blurb: 'A freighter is holding short and needs a vector.' },

  // Cargo
  { id: 'sort', area: 'cargo', site: 'stacks', category: 'CARGO', title: 'Sort incoming deliveries', work: 'Sort the delivery stacks', hold: 1.8, min: 30, max: 45, blurb: 'Three manifests landed at once and nothing is labelled.' },
  { id: 'scan', area: 'cargo', site: 'manifest', category: 'CARGO', title: 'Scan incoming shipments', work: 'Run the manifest scan', hold: 2.0, min: 35, max: 55, blurb: 'The manifest desk needs a full sweep before release.' },
  { id: 'missing', area: 'cargo', site: 'stacks', category: 'CARGO', title: 'Locate a missing container', work: 'Trace the missing container', hold: 2.7, min: 60, max: 85, blurb: 'A sealed pod never arrived at its assigned stack.' },
  { id: 'freight', area: 'cargo', site: 'lift', category: 'MECHANICAL', title: 'Service the cargo lift', work: 'Service the freight lift', hold: 2.2, min: 50, max: 70, blurb: 'The freight lift is stopping a hand-span short of the deck.' },
  { id: 'hazard', area: 'cargo', site: 'bench', category: 'HAZMAT', title: 'Dispose of hazardous cargo', work: 'Secure the hazard pod', hold: 3.0, min: 75, max: 100, blurb: 'A coolant pod is leaking in the cargo bench cradle.' },
  { id: 'recycler', area: 'cargo', site: 'bench', category: 'LIFE SUPPORT', title: 'Repair the water recycler', work: 'Purge the recycler loop', hold: 2.4, min: 55, max: 80, blurb: 'The cargo water loop is returning grey water.' },

  // Promenade
  { id: 'restock', area: 'promenade', site: 'store', category: 'COMMERCIAL', title: 'Restock promenade shelves', work: 'Restock the store shelves', hold: 1.5, min: 30, max: 45, blurb: 'The promenade store is down to bare shelves.' },
  { id: 'delivery', area: 'promenade', site: 'commercial', category: 'COMMERCIAL', title: 'Handle a store delivery', work: 'Sign in the delivery', hold: 1.8, min: 35, max: 55, blurb: 'A pallet is blocking the commercial row.' },
  { id: 'dispute', area: 'promenade', site: 'commercial', category: 'CIVILIAN', title: 'Resolve a customer dispute', work: 'Settle the customer dispute', hold: 2.0, min: 40, max: 60, blurb: 'Two traders are arguing over a missing crate.' },
  { id: 'filters', area: 'promenade', site: 'filters', category: 'LIFE SUPPORT', title: 'Replace air filters', work: 'Replace the filter bank', hold: 2.1, min: 45, max: 65, blurb: 'The promenade return duct is running grey.' },
  { id: 'restricted', area: 'promenade', site: 'airlock', category: 'SECURITY', title: 'Check a restricted area', work: 'Sweep the airlock vestibule', hold: 1.9, min: 40, max: 60, blurb: 'The vestibule seal logged an unauthorised opening.' },

  // Reactor core
  { id: 'output', area: 'core', site: 'console', category: 'REACTOR', title: 'Monitor reactor output', work: 'Trim the reactor output', hold: 1.8, min: 45, max: 65, blurb: 'The core is running a little hot for this orbit.' },
  { id: 'pump', area: 'core', site: 'coolant', category: 'REACTOR', title: 'Replace a coolant pump', work: 'Swap the coolant pump', hold: 2.8, min: 70, max: 95, blurb: 'A primary coolant pump is down on pressure.' },
  { id: 'overload', area: 'core', site: 'console', category: 'REACTOR', title: 'Prevent reactor overload', work: 'Dump the excess load', hold: 3.0, min: 90, max: 120, blurb: 'The reactor is climbing toward its safety ceiling.' },
  { id: 'leak', area: 'core', site: 'containment', category: 'REACTOR', title: 'Contain a coolant leak', work: 'Seal the coolant leak', hold: 2.7, min: 85, max: 110, blurb: 'A containment line is venting into the ring.' },

  // Habitat
  { id: 'meds', area: 'habitat', site: 'medbay', category: 'MEDICAL', title: 'Deliver medical supplies', work: 'Deliver the medical crate', hold: 1.7, min: 30, max: 50, blurb: 'The med bay is short on sterile packs.' },
  { id: 'firstaid', area: 'habitat', site: 'medbay', category: 'MEDICAL', title: 'Restock first-aid stations', work: 'Restock the first-aid station', hold: 1.6, min: 40, max: 60, blurb: 'Two wall stations are empty after the last drill.' },
  { id: 'water', area: 'habitat', site: 'crops', category: 'HYDROPONICS', title: 'Water hydroponics crops', work: 'Water the hydroponics beds', hold: 1.8, min: 20, max: 35, blurb: 'The grow beds are dry and the lights are dim.' },
  { id: 'harvest', area: 'habitat', site: 'crops', category: 'HYDROPONICS', title: 'Harvest the hydroponics yield', work: 'Harvest the ripe beds', hold: 1.6, min: 30, max: 45, blurb: 'A full row is ready before it spoils.' },
  { id: 'pests', area: 'habitat', site: 'crops', category: 'HYDROPONICS', title: 'Clear a hydroponics infestation', work: 'Clear the infested bed', hold: 2.4, min: 45, max: 65, blurb: 'Something is chewing through the nutrient lines.' },
  { id: 'oxygencrop', area: 'habitat', site: 'crops', category: 'LIFE SUPPORT', title: 'Restore oxygen-producing crops', work: 'Restart the oxygen beds', hold: 2.5, min: 60, max: 85, blurb: 'The scrubber beds have stopped producing.' },
  { id: 'irrigation', area: 'habitat', site: 'crops', category: 'HYDROPONICS', title: 'Repair the irrigation system', work: 'Repair the irrigation line', hold: 2.2, min: 50, max: 75, blurb: 'A nutrient line is blocked before the grow trays.' },
  { id: 'meals', area: 'habitat', site: 'galley', category: 'CIVILIAN', title: 'Deliver meals to the habitat', work: 'Run the meal cart', hold: 1.5, min: 25, max: 40, blurb: 'The galley has a full cart and no runner.' },
  { id: 'quarters', area: 'habitat', site: 'quarters', category: 'CIVILIAN', title: 'Clean crew quarters', work: 'Clean the quarters', hold: 1.6, min: 30, max: 45, blurb: 'A returning crew is waiting on a clean rack.' },
  { id: 'mediate', area: 'habitat', site: 'social', category: 'CIVILIAN', title: 'Mediate a crew dispute', work: 'Mediate the dispute', hold: 2.0, min: 40, max: 60, blurb: 'Two crew are squared off over a missing tool.' },

  // Arboretum
  { id: 'pollinate', area: 'arboretum', site: 'orchard', category: 'HYDROPONICS', title: 'Pollinate the orchard bays', work: 'Pollinate the fruiting bays', hold: 1.8, min: 25, max: 45, blurb: 'The orchard is in flower and the pollinator drones are grounded.' },
  { id: 'irrigate', area: 'arboretum', site: 'irrigation', category: 'HYDROPONICS', title: 'Clear the irrigation ring', work: 'Flush the irrigation ring', hold: 2.2, min: 45, max: 70, blurb: 'A mineral blockage is starving the eastern grow beds.' },
  { id: 'seedvault', area: 'arboretum', site: 'seedbank', category: 'LIFE SUPPORT', title: 'Audit the seed vault', work: 'Audit the seed inventory', hold: 1.7, min: 30, max: 50, blurb: 'The vault manifest disagrees with the sample trays.' },
  { id: 'nursery', area: 'arboretum', site: 'nursery', category: 'CIVILIAN', title: 'Resupply the propagation nursery', work: 'Restock the propagation trays', hold: 1.6, min: 25, max: 40, blurb: 'The nursery is out of sterile trays for the next cuttings.' },

  // Command
  { id: 'server', area: 'command', site: 'servers', category: 'IT / DATA', title: 'Repair a server failure', work: 'Replace the server node', hold: 2.3, min: 65, max: 90, blurb: 'A data-core node is failing its health check.' },
  { id: 'comms', area: 'command', site: 'ops', category: 'IT / DATA', title: 'Restore communications', work: 'Relay the comms handshake', hold: 2.2, min: 70, max: 95, blurb: 'The short-range relay is stuck in a loop.' },
  { id: 'corrupt', area: 'command', site: 'servers', category: 'CYBERSECURITY', title: 'Remove corrupted files', work: 'Purge the corrupted records', hold: 2.0, min: 50, max: 75, blurb: 'A bad write is spreading through the archive.' },
  { id: 'hack', area: 'command', site: 'servers', category: 'CYBERSECURITY', title: 'Trace a network intrusion', work: 'Trace the intrusion', hold: 2.8, min: 80, max: 110, blurb: 'Someone is probing the station from inside.' },
  { id: 'footage', area: 'command', site: 'security', category: 'SECURITY', title: 'Review security footage', work: 'Review the camera log', hold: 1.9, min: 50, max: 70, blurb: 'A camera in the cargo deck has a blind spot.' },
  { id: 'crew', area: 'command', site: 'records', category: 'INVESTIGATION', title: 'Locate a missing crew member', work: 'Trace the crew locator', hold: 2.4, min: 75, max: 100, blurb: 'One badge has been stationary for two hours.' },

  // Deck 1: arrivals
  { id: 'arrivals-clear', area: 'arrivals', site: 'reception', category: 'CIVILIAN', title: 'Clear the arrivals queue', work: 'Process the arrival queue', hold: 1.7, min: 30, max: 50, blurb: 'A transport has disembarked and reception is backing up.' },
  { id: 'arrivals-baggage', area: 'arrivals', site: 'baggage', category: 'CARGO', title: 'Recover missing baggage', work: 'Trace the missing baggage', hold: 2.1, min: 40, max: 60, blurb: 'A passenger’s bag never made it around the carousel.' },
  { id: 'arrivals-quarantine', area: 'arrivals', site: 'quarantine', category: 'MEDICAL', title: 'Inspect the quarantine bay', work: 'Run the quarantine checks', hold: 2.2, min: 50, max: 75, blurb: 'The isolation bay logged an open door during the night.' },
  { id: 'arrivals-locker', area: 'arrivals', site: 'lockers', category: 'SECURITY', title: 'Audit the arrival lockers', work: 'Audit the crew lockers', hold: 1.8, min: 35, max: 55, blurb: 'A visitor locker is holding an unclaimed security bag.' },

  // Deck 2: environmental systems
  { id: 'env-water', area: 'environment', site: 'water', category: 'LIFE SUPPORT', title: 'Service the water recycler', work: 'Flush the recycler loop', hold: 2.3, min: 55, max: 80, blurb: 'The recycler is returning grey water and the reserve is falling.' },
  { id: 'env-atmos', area: 'environment', site: 'atmos', category: 'LIFE SUPPORT', title: 'Replace an atmosphere scrubber', work: 'Swap the scrubber bank', hold: 2.4, min: 60, max: 85, blurb: 'A scrubber bank is bypassing and oxygen quality is dropping.' },
  { id: 'env-pumps', area: 'environment', site: 'pumps', category: 'MECHANICAL', title: 'Clear the circulation pumps', work: 'Clear the pump intakes', hold: 2.0, min: 45, max: 70, blurb: 'Two circulation pumps are running hot and losing pressure.' },
  { id: 'env-filter', area: 'environment', site: 'filter', category: 'LIFE SUPPORT', title: 'Change the filter gallery', work: 'Replace the filter bank', hold: 1.9, min: 40, max: 65, blurb: 'The filter gallery is packed solid with grey particulate.' },

  // Deck 3: fabrication
  { id: 'fab-print', area: 'fabrication', site: 'printer', category: 'MAINTENANCE', title: 'Restart the print line', work: 'Clear the print head jam', hold: 2.2, min: 50, max: 75, blurb: 'The print line stopped with a replacement bracket half-finished.' },
  { id: 'fab-drone', area: 'fabrication', site: 'drone', category: 'MECHANICAL', title: 'Service a cargo drone', work: 'Replace the drone servo', hold: 2.1, min: 45, max: 65, blurb: 'A cargo drone is grounding itself on every approach.' },
  { id: 'fab-parts', area: 'fabrication', site: 'parts', category: 'CARGO', title: 'Count the parts store', work: 'Reconcile the parts inventory', hold: 1.8, min: 30, max: 50, blurb: 'The parts store says it has servos that are not on the shelf.' },
  { id: 'fab-weld', area: 'fabrication', site: 'bench', category: 'MECHANICAL', title: 'Repair a fractured bracket', work: 'Weld the replacement bracket', hold: 2.5, min: 60, max: 85, blurb: 'A structural bracket has cracked before it ever left the shop.' },

  // Deck 12: observation
  { id: 'obs-beacon', area: 'observation', site: 'beacon', category: 'IT / DATA', title: 'Align the long-range beacon', work: 'Trim the beacon lock', hold: 2.2, min: 50, max: 75, blurb: 'The beacon is drifting off its lock and the watch is losing the plot.' },
  { id: 'obs-dish', area: 'observation', site: 'dish', category: 'MAINTENANCE', title: 'Service the comms dish', work: 'Clean and balance the dish', hold: 2.0, min: 45, max: 70, blurb: 'The dish is binding on its azimuth ring after the last dust front.' },
  { id: 'obs-watch', area: 'observation', site: 'watch', category: 'INVESTIGATION', title: 'Log a long-range contact', work: 'Resolve the contact track', hold: 1.8, min: 35, max: 55, blurb: 'A contact has appeared at the edge of the watch plot.' },
  { id: 'obs-scope', area: 'observation', site: 'scope', category: 'IT / DATA', title: 'Recalibrate the telescope', work: 'Recalibrate the optics', hold: 1.9, min: 40, max: 60, blurb: 'The optical telescope is a degree off true after the last slew.' },
];

export function createJobBoard(seed = Date.now()) {
  return {
    rng: mulberry32((seed >>> 0) ^ 0x9e3779b9),
    credits: 0,
    available: [],
    active: null,
    nextIn: 38,
    serial: 0,
    max: 4,
  };
}

function buildJob(board, t, rewardScale = 1, urgent = false) {
  const site = JOB_SITES[t.area][t.site];
  const range = t.max - t.min;
  const cause = causeFor(t.category, board.rng);
  return {
    id: `JOB-${String(++board.serial).padStart(2, '0')}`,
    templateId: t.id,
    title: t.title,
    category: t.category,
    blurb: t.blurb,
    work: t.work,
    hold: t.hold,
    area: t.area,
    site: t.site,
    location: site.name,
    x: site.x,
    y: site.y || 0,
    z: site.z,
    reward: Math.round(((t.min + board.rng() * range) * rewardScale) / 5) * 5,
    window: urgent ? 240 : 180 + Math.floor(board.rng() * 100),
    expiresIn: urgent ? 9999 : 300 + Math.floor(board.rng() * 150),
    timeLeft: 0,
    urgent,
    faultId: null,
    // Every contract starts as a report, not a diagnosis. The cause and the
    // part it needs are only revealed when the player investigates the site.
    cause,
    investigated: false,
    requiredPart: cause.part,
    requirements: [cause.part],
    department: departmentForCategory(t.category),
    priority: urgent ? 'critical' : t.hold >= 2.4 ? 'high' : 'normal',
    generatedByEvent: null,
  };
}

export function makeJob(board, preferredArea) {
  const used = new Set([
    ...board.available.map((j) => j.templateId),
    board.active ? board.active.templateId : null,
  ].filter(Boolean));
  let pool = JOB_TEMPLATES.filter((t) => !used.has(t.id));
  if (preferredArea) {
    const local = pool.filter((t) => t.area === preferredArea);
    if (local.length) pool = local;
  }
  if (!pool.length) pool = JOB_TEMPLATES;
  const t = pool[Math.floor(board.rng() * pool.length)];
  return buildJob(board, t);
}

export function makeJobForTemplate(board, templateId, rewardScale = 1.35) {
  const t = JOB_TEMPLATES.find((x) => x.id === templateId);
  return t ? buildJob(board, t, rewardScale, true) : null;
}

export function fillJobBoard(board) {
  // Seed the first board with a local job and two off-deck jobs so the player
  // immediately sees how the lift and guide arrow work together.
  const seeds = ['promenade', 'engineering', 'habitat', 'arboretum'];
  for (const area of seeds) board.available.push(makeJob(board, area));
  board.nextIn = 42;
  return board;
}

export function jobTier(job) {
  if (!job) return 'ROUTINE';
  if (job.urgent) return 'CRITICAL';
  if (job.hold >= 2.4 || job.reward >= 80) return 'MODERATE';
  return 'ROUTINE';
}

export function jobClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
