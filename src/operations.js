// Station operations: why each deck matters, what breaks, and which service
// a failure starves. The values here are deliberately readable numbers; the
// status terminal shows them directly and the lighting/announcements react.

import { mulberry32 } from './util.js';

export const SYSTEM_DEFS = [
  { id: 'power', label: 'POWER', effect: 'Lighting and machinery; low output dims the decks.' },
  { id: 'oxygen', label: 'OXYGEN', effect: 'Life-support reserve; low oxygen raises crew stress.' },
  { id: 'food', label: 'FOOD', effect: 'Hydroponics and galley stocks; shortages drag morale.' },
  { id: 'water', label: 'WATER', effect: 'Recycler and reserve tanks; shortages drag morale.' },
  { id: 'morale', label: 'CREW MORALE', effect: 'Confidence and cooperation; low morale spreads complaints.' },
  { id: 'security', label: 'SECURITY', effect: 'Patrols and access control; low coverage triggers alerts.' },
];

export const ROOM_DEFS = [
  {
    id: 'engineering', name: 'ENGINEERING', role: 'POWER PRODUCTION',
    system: 'power', effect: 'Low condition browns out lights and slows every powered system.',
  },
  {
    id: 'hangar', name: 'HANGAR BAY', role: 'SUPPLIES & SECURITY',
    system: 'security', effect: 'Docking faults cut resupply and leave the bay uncovered.',
  },
  {
    id: 'cargo', name: 'CARGO DOCK', role: 'WATER RECYCLING',
    system: 'water', effect: 'A bad recycler drops water, then crew morale.',
  },
  {
    id: 'promenade', name: 'PROMENADE', role: 'MORALE & COMMERCE',
    system: 'morale', effect: 'Commercial failures drag crew confidence across the station.',
  },
  {
    id: 'core', name: 'REACTOR CORE', role: 'OXYGEN & STABILITY',
    system: 'oxygen', effect: 'Coolant faults starve life support and destabilise power.',
  },
  {
    id: 'habitat', name: 'HABITAT RING', role: 'FOOD & MEDICAL',
    system: 'food', effect: 'Crop or med-bay failure hits food, oxygen and morale.',
  },
  {
    id: 'circuit', name: 'RACE COMPLEX', role: 'RACING & MORALE',
    system: 'morale', effect: 'A poor race deck surface slows every circuit and drags morale.',
  },
  {
    id: 'rec', name: 'RECREATION DECK', role: 'SPORT & TRAINING',
    system: 'morale', effect: 'A neglected recreation deck drags crew morale and training readiness.',
  },
  {
    id: 'arboretum', name: 'ARBORETUM', role: 'FOOD & OXYGEN',
    system: 'food', effect: 'Dry beds and blocked irrigation reduce food and oxygen reserves.',
  },
  {
    id: 'command', name: 'COMMAND', role: 'SECURITY & COMMS',
    system: 'security', effect: 'Lost comms or access control triggers station alerts.',
  },
  {
    id: 'arrivals', name: 'ARRIVALS', role: 'ENTRY & CUSTOMS',
    system: 'morale', effect: 'Long arrival queues and quarantine failures spill into crew morale.',
  },
  {
    id: 'environment', name: 'ENVIRONMENT', role: 'WATER & ATMOSPHERE',
    system: 'oxygen', effect: 'A stalled scrubber or recycler drains oxygen and water reserves.',
  },
  {
    id: 'fabrication', name: 'FABRICATION', role: 'REPAIRS & PARTS',
    system: 'power', effect: 'A stopped print line starves maintenance and slows every repair.',
  },
  {
    id: 'observation', name: 'OBSERVATION', role: 'WATCH & SIGNALS',
    system: 'security', effect: 'A drifting dish or beacon fault blinds the station watch.',
  },
];

export const OPERATION_FAULTS = [
  {
    id: 'conduit', system: 'power', room: 'engineering', templateId: 'conduit', altTemplateId: 'balance', affectedRooms: ['engineering'],
    label: 'POWER CONDUIT FAULT', detail: 'A generator feed is arcing against its conduit.',
    announce: 'Power fluctuations detected in Sector 4.',
  },
  {
    id: 'coolant', system: 'power', room: 'core', templateId: 'pump', altTemplateId: 'output', affectedRooms: ['reactor'],
    label: 'COOLANT PUMP FAULT', detail: 'The reactor loop is running hot.',
    announce: 'Reactor coolant pressure is falling.',
  },
  {
    id: 'scrubber', system: 'oxygen', room: 'habitat', templateId: 'oxygencrop', altTemplateId: 'filters', affectedRooms: ['medbay', 'canteen'],
    label: 'OXYGEN BED FAULT', detail: 'Scrubber crops have stopped producing.',
    announce: 'Oxygen reserves falling on the habitat ring.',
  },
  {
    id: 'irrigation', system: 'food', room: 'habitat', templateId: 'irrigation', altTemplateId: 'water', affectedRooms: ['canteen'],
    label: 'IRRIGATION FAULT', detail: 'Hydroponics trays are drying out.',
    announce: 'Hydroponics irrigation pressure has dropped.',
  },
  {
    id: 'drybeds', system: 'food', room: 'arboretum', templateId: 'irrigate', altTemplateId: 'pollinate', affectedRooms: ['arboretum', 'nursery'],
    label: 'ORCHARD IRRIGATION FAULT', detail: 'The orchard ring is losing pressure and the grow beds are drying.',
    announce: 'Arboretum irrigation pressure is falling.',
  },
  {
    id: 'recycler', system: 'water', room: 'cargo', templateId: 'recycler', affectedRooms: ['cargo'],
    label: 'WATER RECYCLER FAULT', detail: 'The cargo loop is returning grey water.',
    announce: 'Water recycler fault in the cargo dock.',
  },
  {
    id: 'dispute', system: 'morale', room: 'promenade', templateId: 'dispute', altTemplateId: 'mediate', affectedRooms: ['hub', 'shops'],
    label: 'CREW DISPUTE', detail: 'A dispute is spreading through the promenade.',
    announce: 'Crew welfare request on the promenade.',
  },
  {
    id: 'clamps', system: 'security', room: 'hangar', templateId: 'clamps', altTemplateId: 'guide', affectedRooms: ['hangar'],
    label: 'DOCKING CLAMP FAULT', detail: 'A collar motor is failing under load.',
    announce: 'Docking clamp trouble in the hangar bay.',
  },
  {
    id: 'intrusion', system: 'security', room: 'command', templateId: 'hack', altTemplateId: 'footage', affectedRooms: ['security', 'bridge'],
    label: 'NETWORK INTRUSION', detail: 'Command is tracking an unauthorised access.',
    announce: 'Security alert: unauthorised access in the data core.',
  },
  {
    id: 'surge', system: 'power', room: 'engineering', templateId: 'fuses', altTemplateId: 'calibrate', affectedRooms: ['engineering'],
    label: 'POWER SURGE', detail: 'A feedback surge is cooking the east bus.',
    announce: 'Power surge detected in engineering.',
  },
  {
    id: 'overheat', system: 'power', room: 'core', templateId: 'overload', altTemplateId: 'leak', affectedRooms: ['reactor'],
    label: 'REACTOR OVERHEAT', detail: 'Coolant loss has pushed the core past its warning band.',
    announce: 'Reactor temperature critical.',
  },
  {
    id: 'fire', system: 'security', room: 'cargo', templateId: 'hazard', altTemplateId: 'freight', affectedRooms: ['cargo'],
    label: 'CARGO FIRE', detail: 'A cargo cradle is burning and the suppressors are dry.',
    announce: 'Fire reported in the cargo dock.',
  },
  {
    id: 'medical', system: 'morale', room: 'habitat', templateId: 'meds', altTemplateId: 'firstaid', affectedRooms: ['medbay', 'canteen'],
    label: 'MEDICAL EMERGENCY', detail: 'The med bay is overwhelmed with casualties.',
    announce: 'Medical assistance required on the habitat ring.',
  },
  {
    id: 'lost', system: 'security', room: 'cargo', templateId: 'missing', altTemplateId: 'scan', affectedRooms: ['cargo'],
    label: 'LOST CARGO', detail: 'A sealed pod is missing from the outbound stack.',
    announce: 'Cargo manifest discrepancy in the dock.',
  },
  {
    id: 'theft', system: 'security', room: 'command', templateId: 'footage', altTemplateId: 'corrupt', affectedRooms: ['security', 'shops'],
    label: 'SUPPLY THEFT', detail: 'Station stores are walking off the shelves.',
    announce: 'Security reports a theft from station stores.',
  },
  {
    id: 'dock', system: 'security', room: 'hangar', templateId: 'inspect', altTemplateId: 'guide', affectedRooms: ['hangar'],
    label: 'DOCKING INCIDENT', detail: 'A freighter has scraped the collar under thrust.',
    announce: 'Docking incident in the hangar bay.',
  },
  {
    id: 'ai', system: 'security', room: 'command', templateId: 'server', altTemplateId: 'comms', affectedRooms: ['bridge'],
    label: 'AI MALFUNCTION', detail: 'Command systems are replaying corrupted orders.',
    announce: 'AI control fault in the command core.',
  },
  {
    id: 'arrivals-flow', system: 'morale', room: 'arrivals', templateId: 'arrivals-clear', altTemplateId: 'arrivals-baggage', affectedRooms: ['arrivals', 'customs', 'quarantine'],
    label: 'ARRIVALS BACKLOG', detail: 'A delayed transport has overwhelmed the reception hall.',
    announce: 'Arrivals backlog building on Deck 1.',
  },
  {
    id: 'waterloop', system: 'water', room: 'environment', templateId: 'env-water', altTemplateId: 'env-pumps', affectedRooms: ['environment'],
    label: 'WATER RECLAMATION FAULT', detail: 'The recycler is returning grey water and the reserve is falling.',
    announce: 'Water reclamation fault on Deck 2.',
  },
  {
    id: 'atmosphere', system: 'oxygen', room: 'environment', templateId: 'env-atmos', altTemplateId: 'env-filter', affectedRooms: ['environment'],
    label: 'ATMOSPHERE SCRUBBER FAULT', detail: 'A scrubber bank is bypassing and oxygen quality is dropping.',
    announce: 'Atmosphere fault on Deck 2.',
  },
  {
    id: 'fabline', system: 'power', room: 'fabrication', templateId: 'fab-print', altTemplateId: 'fab-weld', affectedRooms: ['fabrication', 'dronebay'],
    label: 'FABRICATION LINE STOP', detail: 'The print line has stopped with a part half-finished.',
    announce: 'Fabrication line stopped on Deck 3.',
  },
  {
    id: 'signal-drift', system: 'security', room: 'observation', templateId: 'obs-beacon', altTemplateId: 'obs-dish', affectedRooms: ['observatory', 'signal-lab'],
    label: 'SIGNAL DRIFT', detail: 'The long-range beacon is drifting off its lock.',
    announce: 'Signal drift detected on Deck 12.',
  },
  {
    id: 'fatigue', system: 'morale', room: 'habitat', templateId: 'meals', altTemplateId: 'mediate', affectedRooms: ['quarters', 'recreation'],
    label: 'CREW FATIGUE', detail: 'A crew member is running on empty after a double shift.',
    announce: 'Crew fatigue reported on the habitat ring.',
  },
];

// Event metadata drives the event log, severity badges and job priority without
// duplicating the fault definitions above.
export const EVENT_META = {
  conduit: { type: 'maintenance', severity: 'high', department: 'engineering' },
  coolant: { type: 'hazard', severity: 'high', department: 'engineering' },
  scrubber: { type: 'life-support', severity: 'high', department: 'medical' },
  irrigation: { type: 'life-support', severity: 'medium', department: 'medical' },
  drybeds: { type: 'life-support', severity: 'medium', department: 'medical' },
  recycler: { type: 'maintenance', severity: 'medium', department: 'engineering' },
  dispute: { type: 'social', severity: 'low', department: 'medical' },
  clamps: { type: 'maintenance', severity: 'high', department: 'engineering' },
  intrusion: { type: 'security', severity: 'critical', department: 'security' },
  surge: { type: 'hazard', severity: 'high', department: 'engineering' },
  overheat: { type: 'hazard', severity: 'critical', department: 'engineering' },
  fire: { type: 'hazard', severity: 'critical', department: 'security' },
  medical: { type: 'medical', severity: 'high', department: 'medical' },
  lost: { type: 'logistics', severity: 'medium', department: 'security' },
  theft: { type: 'security', severity: 'high', department: 'security' },
  dock: { type: 'hazard', severity: 'high', department: 'security' },
  ai: { type: 'security', severity: 'critical', department: 'security' },
  fatigue: { type: 'crew', severity: 'medium', department: 'medical' },
  'arrivals-flow': { type: 'social', severity: 'medium', department: 'security' },
  waterloop: { type: 'life-support', severity: 'high', department: 'engineering' },
  atmosphere: { type: 'life-support', severity: 'critical', department: 'engineering' },
  fabline: { type: 'maintenance', severity: 'medium', department: 'engineering' },
  'signal-drift': { type: 'security', severity: 'high', department: 'security' },
};

// A chain is not a scripted mission: it is a probability attached to an
// unresolved event. The target can already be active, in which case the chain
// has nowhere new to go.
export const EVENT_ESCALATIONS = {
  conduit: { delay: 55, chance: 0.7, target: 'surge' },
  surge: { delay: 45, chance: 0.6, target: 'overheat' },
  coolant: { delay: 55, chance: 0.65, target: 'overheat' },
  overheat: { delay: 45, chance: 0.55, target: 'fire' },
  scrubber: { delay: 55, chance: 0.5, target: 'medical' },
  irrigation: { delay: 55, chance: 0.45, target: 'fatigue' },
  recycler: { delay: 55, chance: 0.4, target: 'lost' },
  clamps: { delay: 55, chance: 0.55, target: 'dock' },
  intrusion: { delay: 55, chance: 0.55, target: 'theft' },
  lost: { delay: 50, chance: 0.5, target: 'theft' },
  dock: { delay: 50, chance: 0.5, target: 'lost' },
  ai: { delay: 55, chance: 0.5, target: 'theft' },
  medical: { delay: 50, chance: 0.45, target: 'fatigue' },
  'arrivals-flow': { delay: 45, chance: 0.4, target: 'theft' },
  waterloop: { delay: 50, chance: 0.55, target: 'atmosphere' },
  atmosphere: { delay: 45, chance: 0.5, target: 'medical' },
  fabline: { delay: 50, chance: 0.45, target: 'conduit' },
  'signal-drift': { delay: 50, chance: 0.5, target: 'intrusion' },
};

// The physical station is thirteen numbered decks and fourteen walkable areas
// (Deck 9 is two halls, 9A and 9B); these are the named rooms players actually
// navigate. Each room derives its condition
// from a parent deck and the service that keeps it usable, so the directory
// stays live without a second simulation.
export const STATION_ROOMS = [
  { id: 'bridge', name: 'COMMAND BRIDGE', deck: 'command', purpose: 'Station command and threat picture', effect: 'Low bridge readiness weakens security response.', rooms: ['command'], systems: ['security'] },
  { id: 'observation', name: 'OBSERVATION DECK', deck: 'command', purpose: 'Long-range watch and crew respite', effect: 'A neglected deck drags morale.', rooms: ['command'], systems: ['morale'] },
  { id: 'officers', name: 'OFFICER AREA', deck: 'command', purpose: 'Briefings, records and command staff', effect: 'Low condition slows coordination.', rooms: ['command'], systems: ['morale'] },
  { id: 'security', name: 'SECURITY', deck: 'command', purpose: 'Cameras, armoury and holding cells', effect: 'Low coverage raises threat and locks access.', rooms: ['command'], systems: ['security'] },
  { id: 'hub', name: 'CENTRAL HUB', deck: 'promenade', purpose: 'Transit, commerce and station social life', effect: 'Low condition spreads complaints through the ring.', rooms: ['promenade'], systems: ['morale'] },
  { id: 'shops', name: 'SHOPS', deck: 'promenade', purpose: 'Trade, supplies and crew spending', effect: 'Empty shops drag morale and slow resupply.', rooms: ['promenade'], systems: ['morale'] },
  { id: 'medbay', name: 'MEDBAY', deck: 'habitat', purpose: 'Treatment, surgery and recovery', effect: 'Low condition slows recovery and raises crew stress.', rooms: ['habitat'], systems: ['oxygen'] },
  { id: 'canteen', name: 'CANTEEN', deck: 'habitat', purpose: 'Meals and crew gathering', effect: 'Food shortages empty the tables and hit morale.', rooms: ['habitat'], systems: ['food'] },
  { id: 'recreation', name: 'ARCADE LOUNGE', deck: 'habitat', purpose: 'Hologames, viewing and stress relief', effect: 'Low morale makes arguments more likely.', rooms: ['habitat'], systems: ['morale'] },
  { id: 'quarters', name: 'CREW QUARTERS', deck: 'habitat', purpose: 'Bunks, showers and personal storage', effect: 'Poor quarters reduce rest and morale.', rooms: ['habitat'], systems: ['morale'] },
  { id: 'arboretum', name: 'ARBORETUM', deck: 'arboretum', purpose: 'Orchard bays, open air and crew respite', effect: 'Dry beds reduce food, oxygen and crew morale.', rooms: ['arboretum'], systems: ['food', 'oxygen'] },
  { id: 'nursery', name: 'PROPAGATION NURSERY', deck: 'arboretum', purpose: 'Seed vault, cuttings and irrigation control', effect: 'A neglected nursery weakens the next harvest.', rooms: ['arboretum'], systems: ['food'] },
  { id: 'engineering', name: 'ENGINEERING', deck: 'engineering', purpose: 'Power routing, cooling and machinery', effect: 'Damage browns out lights across the station.', rooms: ['engineering'], systems: ['power'] },
  { id: 'reactor', name: 'REACTOR CORE', deck: 'core', purpose: 'Primary power and coolant stability', effect: 'Instability drains power and oxygen.', rooms: ['core'], systems: ['power'] },
  { id: 'cargo', name: 'CARGO HUB', deck: 'cargo', purpose: 'Food, water, medical stock and spares', effect: 'Lost cargo becomes a water or supply shortage.', rooms: ['cargo'], systems: ['water'] },
  { id: 'hangar', name: 'HANGAR', deck: 'hangar', purpose: 'Docking, fuel and external cargo', effect: 'Docking faults delay ships and supplies.', rooms: ['hangar'], systems: ['security'] },
  { id: 'racecomplex', name: 'RACE COMPLEX', deck: 'circuit', purpose: 'Velocity Ring, Gauntlet and pit lane', effect: 'A poor deck surface slows every circuit and drags morale.', rooms: ['circuit'], systems: ['morale'] },
  { id: 'pulserange', name: 'PULSE RANGE', deck: 'rec', purpose: 'Target practice and crew certification', effect: 'Range faults leave the crew rusty and lower morale.', rooms: ['rec'], systems: ['security'] },
  { id: 'training', name: 'TRAINING WING', deck: 'rec', purpose: 'Movement, jump and reaction drills', effect: 'Training neglect reduces fitness and morale.', rooms: ['rec'], systems: ['morale'] },
  { id: 'arrivals', name: 'ARRIVALS HALL', deck: 'arrivals', purpose: 'Passenger reception, customs and quarantine', effect: 'A stalled arrival flow leaves crews waiting and morale slipping.', rooms: ['arrivals'], systems: ['morale'] },
  { id: 'customs', name: 'CUSTOMS', deck: 'arrivals', purpose: 'Baggage checks, manifests and entry control', effect: 'Sloppy customs work lets problems aboard the station.', rooms: ['arrivals'], systems: ['security'] },
  { id: 'quarantine', name: 'QUARANTINE', deck: 'arrivals', purpose: 'Medical screening and isolation berths', effect: 'A neglected quarantine bay risks a crew-wide outbreak.', rooms: ['arrivals'], systems: ['oxygen'] },
  { id: 'environment', name: 'WATER RECLAMATION', deck: 'environment', purpose: 'Water recycling, reserve tanks and pump control', effect: 'A dirty recycler drains water and then crew morale.', rooms: ['environment'], systems: ['water'] },
  { id: 'atmosphere', name: 'ATMOSPHERE PLANT', deck: 'environment', purpose: 'Scrubbers, oxygen reserve and filter gallery', effect: 'A stalled scrubber lowers oxygen across the station.', rooms: ['environment'], systems: ['oxygen'] },
  { id: 'fabrication', name: 'FABRICATION BAY', deck: 'fabrication', purpose: 'Print line, machine shop and parts store', effect: 'A stopped line makes every repair slower and more expensive.', rooms: ['fabrication'], systems: ['power'] },
  { id: 'dronebay', name: 'DRONE CAGES', deck: 'fabrication', purpose: 'Service drones, charging racks and flight checks', effect: 'Grounded drones leave cargo and inspection work undone.', rooms: ['fabrication'], systems: ['power'] },
  { id: 'observatory', name: 'OBSERVATION GALLERY', deck: 'observation', purpose: 'Long-range watch, planet study and crew respite', effect: 'A blind watch deck raises the risk of missing a contact.', rooms: ['observation'], systems: ['morale'] },
  { id: 'signal-lab', name: 'SIGNAL LAB', deck: 'observation', purpose: 'Beacon control, telemetry and comms analysis', effect: 'Signal drift breaks navigation and security updates.', rooms: ['observation'], systems: ['security'] },
];

export const STATION_DECK_ORDER = [
  'observation', 'circuit', 'rec', 'command', 'habitat', 'arboretum', 'core', 'promenade',
  'cargo', 'hangar', 'engineering', 'fabrication', 'environment', 'arrivals',
];

export function stationRoomCondition(room, operations) {
  if (!room || !operations) return 100;
  let total = 0;
  let count = 0;
  for (const id of room.rooms || []) {
    total += operations.rooms[id] || 0;
    count++;
  }
  for (const id of room.systems || []) {
    total += operations.systems[id] || 0;
    count++;
  }
  return count ? total / count : 100;
}

export function stationRoomFault(room, operations) {
  if (!room || !operations) return null;
  return operations.faults.find((f) => f.room === room.deck
    && (!f.affectedRooms || f.affectedRooms.includes(room.id))) || null;
}

export const SYSTEM_ORDER = SYSTEM_DEFS.map((s) => s.id);

export const ROOM_BY_ID = Object.fromEntries(ROOM_DEFS.map((r) => [r.id, r]));

export const SYSTEM_BY_ID = Object.fromEntries(SYSTEM_DEFS.map((s) => [s.id, s]));

export function primarySystemForRoom(area) {
  return ROOM_BY_ID[area] ? ROOM_BY_ID[area].system : 'morale';
}

export function createOperations(seed, powered = false) {
  const rng = mulberry32((seed >>> 0) ^ 0x51a7d3);
  return {
    rng,
    systems: {
      power: powered ? 79 : 28,
      oxygen: 73,
      food: 66,
      water: 74,
      morale: 63,
      security: 72,
    },
    rooms: {
      engineering: powered ? 82 : 62,
      hangar: 82,
      cargo: 76,
      promenade: 82,
      core: 80,
      habitat: 83,
      arboretum: 84,
      command: 81,
      circuit: 78,
      rec: 80,
      arrivals: 84,
      environment: 80,
      fabrication: 82,
      observation: 81,
    },
    faults: [],
    nextFault: 55 + rng() * 22,
    crewCheckIn: 38,
    announceIn: 26,
    chatterIn: 38,
    crewCount: 0,
    visitors: 0,
    warned: {},
  };
}

export function systemTone(value) {
  if (value < 35) return 'crit';
  if (value < 60) return 'warn';
  return 'ok';
}

export function formatSystem(value) {
  return `${Math.max(0, Math.min(100, Math.round(value)))}%`;
}
