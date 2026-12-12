// Career layer: the station is a workplace, not a single scripted shift.
// A role decides the daily duty pool, payroll and promotion path. Everything
// here is data-driven so the Job Centre and the duty board share one source.

import { mulberry32 } from './util.js';
import { createLife } from './life.js';
import { JOB_SITES } from './jobs.js';

export const DAY_SECONDS = 420;
export const DAILY_DUTIES = 3;
// The score a review needs, with every duty closed, before it promotes. The
// review quotes it in words, so the condition and the text share one number.
export const PROMOTION_SCORE = 84;

// Closing a duty pays a little performance, earns a flat credit bonus at the
// review, and repairs the deck it was posted on plus that deck's main service.
// The duty card quotes these numbers, so the card and the payout cannot drift.
export const DUTY_REWARD = { performance: 1.5, credits: 14, deck: 10, system: 3 };

// One rotating order per day. It gives the shift a second, optional goal and
// points the player at a different part of the station each day. Day one is
// always Clean Sweep, because it teaches the clean-work release.
export const SHIFT_ORDERS = [
  {
    id: 'clean-sweep', title: 'Clean Sweep',
    goal: 'Close 2 duties with clean work',
    detail: 'Release the work hold inside the green band.',
    reward: { credits: 25, performance: 2 },
  },
  {
    id: 'station-pride', title: 'Station Pride',
    goal: 'Lift one deck to 90% condition',
    detail: 'A completed duty raises its deck. One strong deck is enough.',
    reward: { credits: 20, performance: 1 },
  },
  {
    id: 'extra-mile', title: 'Extra Mile',
    goal: 'Close 1 side contract',
    detail: 'Take a contract from the job board and finish it.',
    reward: { credits: 30, performance: 1 },
  },
  {
    id: 'breathing-room', title: 'Breathing Room',
    goal: 'Take 1 break: meal, bench, race or range',
    detail: 'A short break pays back energy and keeps the shift human.',
    reward: { credits: 15, performance: 2 },
  },
  {
    id: 'own-two-feet', title: 'Own Two Feet',
    goal: 'Close all duties without the deck rover',
    detail: 'Walk the station. The rover stays parked for this shift.',
    reward: { credits: 20, performance: 2 },
  },
];

export const SHIFT_ORDER_BY_ID = Object.fromEntries(SHIFT_ORDERS.map((o) => [o.id, o]));

// A crew call is a small timed favour, not a duty: it is optional, it pays in
// credits and trust, and missing it never costs performance. The named crew
// member is the point; the repair is the reason to cross the deck.
export const CREW_CALLS = [
  {
    id: 'generator-knock', crew: 'reyes', area: 'engineering', site: 'generator',
    title: 'Generator knock', work: 'Check the generator mount', hold: 1.7, reward: 20,
    blurb: 'Reyes hears a knock in the generator bay and wants a second pair of eyes.',
    trust: 'engineering',
  },
  {
    id: 'clamp-stick', crew: 'nanda', area: 'hangar', site: 'clamp',
    title: 'Clamp sticking', work: 'Free the docking clamp', hold: 1.8, reward: 20,
    blurb: 'Nanda has a collar motor sticking again and a tug waiting on the pad.',
    trust: 'security',
  },
  {
    id: 'galley-jam', crew: 'okafor', area: 'habitat', site: 'galley',
    title: 'Galley line jammed', work: 'Clear the galley line', hold: 1.6, reward: 15,
    blurb: 'Okafor has a full cart and a jammed service line before the lunch rush.',
    trust: 'medical',
  },
  {
    id: 'duct-rattle', crew: 'ito', area: 'promenade', site: 'filters',
    title: 'Return duct rattle', work: 'Settle the return duct', hold: 1.7, reward: 15,
    blurb: 'Ito can hear the promenade return duct rattling from the store.',
    trust: 'engineering',
  },
  {
    id: 'airlock-seal', crew: 'voss', area: 'promenade', site: 'airlock',
    title: 'Airlock seal check', work: 'Check the airlock seal', hold: 1.8, reward: 20,
    blurb: 'Voss logged an unauthorised opening and wants the vestibule checked before the next arrival.',
    trust: 'security',
  },
  {
    id: 'bunk-latch', crew: 'suni', area: 'habitat', site: 'quarters',
    title: 'Bunk latch broken', work: 'Fix the bunk latch', hold: 1.5, reward: 15,
    blurb: 'Suni has a returning crew member and one bunk that will not latch shut.',
    trust: 'medical',
  },
];

export const CREW_CALL_BY_ID = Object.fromEntries(CREW_CALLS.map((c) => [c.id, c]));

export const DEPARTMENTS = [
  { id: 'command', label: 'COMMAND', icon: '🧭' },
  { id: 'engineering', label: 'ENGINEERING', icon: '⚡' },
  { id: 'flight', label: 'FLIGHT & HANGAR', icon: '🚀' },
  { id: 'logistics', label: 'LOGISTICS', icon: '📦' },
  { id: 'medical', label: 'MEDICAL', icon: '🏥' },
  { id: 'security', label: 'SECURITY', icon: '🛡' },
  { id: 'it', label: 'INFORMATION TECH', icon: '💻' },
  { id: 'research', label: 'RESEARCH', icon: '🔬' },
  { id: 'robotics', label: 'ROBOTICS', icon: '🤖' },
  { id: 'hydroponics', label: 'HYDROPONICS', icon: '🌱' },
  { id: 'hospitality', label: 'HOSPITALITY', icon: '🍽' },
  { id: 'commercial', label: 'COMMERCIAL', icon: '🏢' },
  { id: 'external', label: 'EXTERNAL OPS', icon: '🌌' },
  { id: 'civilian', label: 'CIVILIAN', icon: '👥' },
  { id: 'special', label: 'SPECIAL', icon: '🚨' },
];

export const DUTY_TEMPLATES = [
  { id: 'repair-console', title: 'Repair the operations console', work: 'Repair the console relay', blurb: 'A control relay is dropping its handshake during the morning checks.', area: 'engineering', site: 'console', category: 'ELECTRICAL', department: 'engineering', type: 'repair', hold: 1.9 },
  { id: 'repair-generator', title: 'Service the generator bay', work: 'Service the generator', blurb: 'The generator is running a few degrees hotter than its service sheet allows.', area: 'engineering', site: 'generator', category: 'MECHANICAL', department: 'engineering', type: 'repair', hold: 2.2 },
  { id: 'calibrate-bench', title: 'Calibrate the service rig', work: 'Calibrate the workbench rig', blurb: 'The workshop actuator is drifting out of tolerance again.', area: 'engineering', site: 'workbench', category: 'MAINTENANCE', department: 'engineering', type: 'repair', hold: 2.0 },
  { id: 'power-balance', title: 'Balance the power bus', work: 'Balance the distribution bus', blurb: 'Three decks are drawing unevenly from the main bus.', area: 'engineering', site: 'powerbay', category: 'ELECTRICAL', department: 'engineering', type: 'inspect', hold: 2.3 },
  { id: 'reactor-output', title: 'Trim reactor output', work: 'Trim the reactor output', blurb: 'The core is running hot for this orbit. Bring it back into band.', area: 'core', site: 'console', category: 'REACTOR', department: 'engineering', type: 'monitor', hold: 2.1 },
  { id: 'coolant-pump', title: 'Service the coolant pump', work: 'Swap the coolant pump', blurb: 'The primary loop is down on pressure and climbing in temperature.', area: 'core', site: 'coolant', category: 'REACTOR', department: 'engineering', type: 'repair', hold: 2.6 },
  { id: 'containment', title: 'Contain a coolant leak', work: 'Seal the containment line', blurb: 'A containment line is venting into the ring. Keep it away from the deck.', area: 'core', site: 'containment', category: 'REACTOR', department: 'engineering', type: 'emergency', hold: 2.7 },
  { id: 'dock-refuel', title: 'Refuel the docked shuttle', work: 'Connect the fuel line', blurb: 'A shuttle is on the pad with a dry header tank and a waiting pilot.', area: 'hangar', site: 'pad', category: 'HANGAR', department: 'flight', type: 'service', hold: 2.2 },
  { id: 'clamp-service', title: 'Service the docking clamps', work: 'Service the clamp motors', blurb: 'One collar motor is slow to release under load.', area: 'hangar', site: 'clamp', category: 'HANGAR', department: 'flight', type: 'repair', hold: 2.3 },
  { id: 'cargo-load', title: 'Load the outbound cargo', work: 'Load the cargo containers', blurb: 'A pallet of sealed crates is waiting by the hangar apron.', area: 'hangar', site: 'cargo', category: 'CARGO', department: 'logistics', type: 'logistics', hold: 2.0 },
  { id: 'guide-vessel', title: 'Guide an incoming vessel', work: 'Talk the vessel onto the pad', blurb: 'A freighter is holding short and needs a vector before its window closes.', area: 'hangar', site: 'bay', category: 'HANGAR', department: 'flight', type: 'coordination', hold: 1.8 },
  { id: 'sort-cargo', title: 'Sort the incoming stacks', work: 'Sort the delivery stacks', blurb: 'Three manifests landed at once and the labels are a mess.', area: 'cargo', site: 'stacks', category: 'CARGO', department: 'logistics', type: 'logistics', hold: 1.8 },
  { id: 'scan-manifest', title: 'Audit the cargo manifest', work: 'Run the manifest scan', blurb: 'The manifest desk needs a full sweep before the shipment is released.', area: 'cargo', site: 'manifest', category: 'CARGO', department: 'logistics', type: 'records', hold: 1.9 },
  { id: 'freight-lift', title: 'Service the freight lift', work: 'Service the freight lift', blurb: 'The lift is stopping a hand-span short of the deck again.', area: 'cargo', site: 'lift', category: 'MECHANICAL', department: 'engineering', type: 'repair', hold: 2.2 },
  { id: 'hazmat', title: 'Secure a hazardous pod', work: 'Secure the hazard pod', blurb: 'A coolant pod is leaking in the cargo bench cradle.', area: 'cargo', site: 'bench', category: 'HAZMAT', department: 'logistics', type: 'emergency', hold: 2.5 },
  { id: 'store-restock', title: 'Restock the promenade store', work: 'Restock the store shelves', blurb: 'The shelves are bare and the lunch queue is already forming.', area: 'promenade', site: 'store', category: 'COMMERCIAL', department: 'commercial', type: 'service', hold: 1.6 },
  { id: 'customer-dispute', title: 'Resolve a customer dispute', work: 'Settle the customer dispute', blurb: 'Two traders are squared off over a missing crate and a bad receipt.', area: 'promenade', site: 'commercial', category: 'CIVILIAN', department: 'commercial', type: 'social', hold: 1.9 },
  { id: 'airlock-check', title: 'Inspect the airlock vestibule', work: 'Sweep the airlock vestibule', blurb: 'The vestibule seal logged an unauthorised opening overnight.', area: 'promenade', site: 'airlock', category: 'SECURITY', department: 'security', type: 'inspect', hold: 1.8 },
  { id: 'filter-change', title: 'Replace the return filters', work: 'Replace the filter bank', blurb: 'The promenade return duct is running grey and the airflow is down.', area: 'promenade', site: 'filters', category: 'LIFE SUPPORT', department: 'engineering', type: 'maintenance', hold: 2.0 },
  { id: 'med-treat', title: 'Treat the morning queue', work: 'Treat the med bay queue', blurb: 'Three crew are waiting on routine checks before their shift.', area: 'habitat', site: 'medbay', category: 'MEDICAL', department: 'medical', type: 'medical', hold: 2.1 },
  { id: 'medical-stock', title: 'Restock the med bay', work: 'Restock the sterile drawers', blurb: 'The med bay is down to its last sterile pack after a rough night.', area: 'habitat', site: 'medbay', category: 'MEDICAL', department: 'medical', type: 'logistics', hold: 1.7 },
  { id: 'water-crops', title: 'Water the hydroponics beds', work: 'Water the hydroponics beds', blurb: 'The grow beds are dry and the lights are running dim.', area: 'habitat', site: 'crops', category: 'HYDROPONICS', department: 'hydroponics', type: 'agriculture', hold: 1.8 },
  { id: 'harvest', title: 'Harvest the ripe beds', work: 'Harvest the hydroponics yield', blurb: 'A full row is ready before it spoils; the galley is waiting.', area: 'habitat', site: 'crops', category: 'HYDROPONICS', department: 'hydroponics', type: 'agriculture', hold: 1.6 },
  { id: 'galley-service', title: 'Run the galley service', work: 'Run the meal service', blurb: 'The galley has a full cart and a line of crew coming off shift.', area: 'habitat', site: 'galley', category: 'CIVILIAN', department: 'hospitality', type: 'service', hold: 1.7 },
  { id: 'quarters-clean', title: 'Turn over the crew quarters', work: 'Clean the quarters', blurb: 'A returning crew is waiting on a clean rack and fresh linen.', area: 'habitat', site: 'quarters', category: 'CIVILIAN', department: 'hospitality', type: 'service', hold: 1.8 },
  { id: 'mediate', title: 'Mediate a crew dispute', work: 'Mediate the dispute', blurb: 'Two crew are squared off over a missing tool and a long shift.', area: 'habitat', site: 'social', category: 'CIVILIAN', department: 'hospitality', type: 'social', hold: 1.9 },
  { id: 'server-repair', title: 'Repair the data-core node', work: 'Replace the server node', blurb: 'A data-core node is failing its health check before the morning sync.', area: 'command', site: 'servers', category: 'IT / DATA', department: 'it', type: 'repair', hold: 2.2 },
  { id: 'comms-relay', title: 'Restore the comms relay', work: 'Relay the comms handshake', blurb: 'The short-range relay is stuck in a loop and the dock is calling.', area: 'command', site: 'ops', category: 'IT / DATA', department: 'it', type: 'communications', hold: 2.1 },
  { id: 'records-audit', title: 'Audit the station records', work: 'Audit the records office', blurb: 'A badge log and a cargo manifest disagree about the same crate.', area: 'command', site: 'records', category: 'INVESTIGATION', department: 'security', type: 'records', hold: 2.0 },
  { id: 'security-patrol', title: 'Walk the security patrol', work: 'Complete the security sweep', blurb: 'The command deck has a blind spot in its camera coverage.', area: 'command', site: 'security', category: 'SECURITY', department: 'security', type: 'patrol', hold: 1.7 },
  { id: 'clear-arrivals', title: 'Clear the arrivals queue', work: 'Process the arrival queue', blurb: 'A transport has disembarked and reception is backing up.', area: 'arrivals', site: 'reception', category: 'CIVILIAN', department: 'security', type: 'coordination', hold: 1.7 },
  { id: 'baggage-recovery', title: 'Recover missing baggage', work: 'Trace the missing baggage', blurb: 'A passenger’s bag never made it around the carousel.', area: 'arrivals', site: 'baggage', category: 'CARGO', department: 'logistics', type: 'logistics', hold: 2.0 },
  { id: 'quarantine-check', title: 'Inspect the quarantine bay', work: 'Run the quarantine checks', blurb: 'The isolation bay logged an open door during the night.', area: 'arrivals', site: 'quarantine', category: 'MEDICAL', department: 'medical', type: 'medical', hold: 2.1 },
  { id: 'water-recycler', title: 'Service the water recycler', work: 'Flush the recycler loop', blurb: 'The recycler is returning grey water and the reserve is falling.', area: 'environment', site: 'water', category: 'LIFE SUPPORT', department: 'engineering', type: 'repair', hold: 2.2 },
  { id: 'scrubber-service', title: 'Replace an atmosphere scrubber', work: 'Swap the scrubber bank', blurb: 'A scrubber bank is bypassing and oxygen quality is dropping.', area: 'environment', site: 'atmos', category: 'LIFE SUPPORT', department: 'engineering', type: 'maintenance', hold: 2.3 },
  { id: 'pump-service', title: 'Clear the circulation pumps', work: 'Clear the pump intakes', blurb: 'Two circulation pumps are running hot and losing pressure.', area: 'environment', site: 'pumps', category: 'MECHANICAL', department: 'engineering', type: 'repair', hold: 2.0 },
  { id: 'print-bracket', title: 'Restart the print line', work: 'Clear the print head jam', blurb: 'The print line stopped with a replacement bracket half-finished.', area: 'fabrication', site: 'printer', category: 'MECHANICAL', department: 'engineering', type: 'repair', hold: 2.1 },
  { id: 'repair-drone', title: 'Service a cargo drone', work: 'Replace the drone servo', blurb: 'A cargo drone is grounding itself on every approach.', area: 'fabrication', site: 'drone', category: 'MECHANICAL', department: 'engineering', type: 'repair', hold: 2.0 },
  { id: 'parts-inventory', title: 'Count the parts store', work: 'Reconcile the parts inventory', blurb: 'The parts store says it has servos that are not on the shelf.', area: 'fabrication', site: 'parts', category: 'CARGO', department: 'logistics', type: 'records', hold: 1.8 },
  { id: 'beacon-align', title: 'Align the long-range beacon', work: 'Trim the beacon lock', blurb: 'The beacon is drifting off its lock and the watch is losing the plot.', area: 'observation', site: 'beacon', category: 'IT / DATA', department: 'it', type: 'communications', hold: 2.1 },
  { id: 'dish-clean', title: 'Service the comms dish', work: 'Clean and balance the dish', blurb: 'The dish is binding on its azimuth ring after the last dust front.', area: 'observation', site: 'dish', category: 'MAINTENANCE', department: 'engineering', type: 'maintenance', hold: 2.0 },
  { id: 'contact-log', title: 'Log a long-range contact', work: 'Resolve the contact track', blurb: 'A contact has appeared at the edge of the watch plot.', area: 'observation', site: 'watch', category: 'INVESTIGATION', department: 'command', type: 'monitor', hold: 1.8 },
];

export const DUTY_BY_ID = Object.fromEntries(DUTY_TEMPLATES.map((d) => [d.id, d]));

const DEPT_TASKS = {
  command: ['comms-relay', 'contact-log', 'records-audit', 'security-patrol'],
  engineering: ['repair-console', 'water-recycler', 'scrubber-service', 'pump-service', 'print-bracket', 'repair-drone'],
  flight: ['clear-arrivals', 'baggage-recovery', 'dock-refuel', 'clamp-service'],
  logistics: ['sort-cargo', 'baggage-recovery', 'parts-inventory', 'store-restock'],
  medical: ['quarantine-check', 'med-treat', 'medical-stock', 'filter-change'],
  security: ['clear-arrivals', 'security-patrol', 'airlock-check', 'contact-log'],
  it: ['beacon-align', 'contact-log', 'server-repair', 'comms-relay'],
  research: ['quarantine-check', 'dish-clean', 'reactor-output', 'calibrate-bench'],
  robotics: ['repair-drone', 'print-bracket', 'calibrate-bench'],
  hydroponics: ['water-crops', 'harvest', 'filter-change'],
  hospitality: ['galley-service', 'store-restock', 'quarters-clean'],
  commercial: ['store-restock', 'customer-dispute', 'cargo-load'],
  external: ['airlock-check', 'dish-clean', 'cargo-load'],
  civilian: ['clear-arrivals', 'mediate', 'quarters-clean', 'galley-service'],
  special: ['store-restock', 'records-audit', 'contact-log', 'cargo-load'],
};

const ROLE_DEFS = [
  // Command
  ['station-commander', 'Station Commander', 'command', 3, 190, 'Oversees station operations, issues priority directives and handles emergencies.', null, null, ['security-patrol', 'comms-relay', 'records-audit']],
  ['executive-officer', 'Executive Officer', 'command', 2, 155, 'Coordinates departments and tracks station performance.', 'station-commander', null],
  ['operations-officer', 'Operations Officer', 'command', 2, 130, 'Monitors station systems and assigns work across the decks.', 'executive-officer', null],
  ['communications-officer', 'Communications Officer', 'command', 1, 100, 'Handles station communications and manages incoming ships.', 'operations-officer', null],
  // Engineering
  ['chief-engineer', 'Chief Engineer', 'engineering', 3, 185, 'Manages engineering staff and approves major upgrades.', 'station-commander', null, ['power-balance', 'reactor-output', 'repair-generator', 'calibrate-bench']],
  ['maintenance-engineer', 'Maintenance Engineer', 'engineering', 1, 100, 'Repairs machinery and keeps the power systems running.', 'chief-engineer', null, ['repair-console', 'repair-generator', 'calibrate-bench', 'filter-change']],
  ['electrical-technician', 'Electrical Technician', 'engineering', 1, 90, 'Repairs wiring and restores lighting across the station.', 'maintenance-engineer', null, ['repair-console', 'power-balance', 'filter-change']],
  ['mechanical-technician', 'Mechanical Technician', 'engineering', 1, 90, 'Maintains moving equipment and repairs doors.', 'maintenance-engineer', null, ['calibrate-bench', 'freight-lift', 'repair-generator']],
  ['reactor-technician', 'Reactor Technician', 'engineering', 2, 140, 'Monitors the reactor and handles coolant systems.', 'chief-engineer', null, ['reactor-output', 'coolant-pump', 'containment', 'power-balance']],
  ['systems-engineer', 'Systems Engineer', 'engineering', 2, 130, 'Diagnoses faults and maintains station infrastructure.', 'chief-engineer', null, ['repair-console', 'server-repair', 'filter-change']],
  ['construction-engineer', 'Construction Engineer', 'engineering', 2, 125, 'Expands station modules and builds new facilities.', 'chief-engineer', null, ['repair-generator', 'calibrate-bench', 'freight-lift']],
  // Flight
  ['dock-master', 'Dock Master', 'flight', 3, 165, 'Controls docking operations and the hangar schedule.', null, null, ['dock-refuel', 'clamp-service', 'guide-vessel']],
  ['landing-controller', 'Landing Controller', 'flight', 2, 115, 'Coordinates arrivals and departure windows.', 'dock-master', null, ['guide-vessel', 'dock-refuel', 'clamp-service']],
  ['cargo-pilot', 'Cargo Pilot', 'flight', 2, 110, 'Delivers supplies between the station and nearby traffic.', 'dock-master', null, ['cargo-load', 'dock-refuel', 'guide-vessel']],
  ['shuttle-pilot', 'Shuttle Pilot', 'flight', 2, 105, 'Transports personnel and small priority loads.', 'dock-master', null, ['guide-vessel', 'airlock-check', 'cargo-load']],
  ['fuel-technician', 'Fuel Technician', 'flight', 1, 85, 'Refuels vessels and checks fuel lines.', 'landing-controller', null, ['dock-refuel', 'clamp-service', 'filter-change']],
  ['ship-mechanic', 'Ship Mechanic', 'flight', 1, 90, 'Repairs visiting ships and keeps the pad equipment serviceable.', 'landing-controller', null, ['clamp-service', 'calibrate-bench', 'dock-refuel']],
  ['hangar-supervisor', 'Hangar Supervisor', 'flight', 2, 120, 'Oversees bay operations and the docking crews.', 'dock-master', null, ['clamp-service', 'cargo-load', 'guide-vessel']],
  // Logistics
  ['quartermaster', 'Quartermaster', 'logistics', 3, 155, 'Controls inventory and signs off on station supply.', 'dock-master', null, ['parts-inventory', 'scan-manifest', 'store-restock']],
  ['supply-officer', 'Supply Officer', 'logistics', 2, 115, 'Tracks resources and keeps the reserve accounts honest.', 'quartermaster', null, ['scan-manifest', 'store-restock', 'freight-lift']],
  ['warehouse-operative', 'Warehouse Operative', 'logistics', 1, 80, 'Moves stock between the cargo decks and the store.', 'supply-officer', null, ['cargo-load', 'sort-cargo', 'store-restock']],
  ['cargo-handler', 'Cargo Handler', 'logistics', 1, 80, 'Loads and unloads freight all day long.', 'supply-officer', null, ['cargo-load', 'sort-cargo', 'freight-lift']],
  ['delivery-technician', 'Delivery Technician', 'logistics', 1, 75, 'Delivers supplies around the station.', 'supply-officer', null, ['store-restock', 'cargo-load', 'quarters-clean']],
  ['procurement-officer', 'Procurement Officer', 'logistics', 2, 115, 'Purchases resources and negotiates the station’s standing orders.', 'quartermaster', null, ['scan-manifest', 'customer-dispute', 'store-restock']],
  // Medical
  ['chief-medical-officer', 'Chief Medical Officer', 'medical', 3, 190, 'Oversees the med bay and its clinical standards.', null, null, ['med-treat', 'medical-stock', 'records-audit']],
  ['doctor', 'Doctor', 'medical', 2, 150, 'Treats patients and runs the morning clinic.', 'chief-medical-officer', null, ['med-treat', 'medical-stock', 'filter-change']],
  ['surgeon', 'Surgeon', 'medical', 2, 160, 'Performs operations and handles the difficult cases.', 'chief-medical-officer', null, ['med-treat', 'medical-stock', 'records-audit']],
  ['nurse', 'Nurse', 'medical', 1, 100, 'Assists patients and keeps the ward moving.', 'doctor', null, ['med-treat', 'medical-stock', 'quarters-clean']],
  ['medical-technician', 'Medical Technician', 'medical', 1, 85, 'Operates and maintains the med bay equipment.', 'doctor', null, ['medical-stock', 'filter-change', 'med-treat']],
  ['pharmacist', 'Pharmacist', 'medical', 1, 95, 'Produces medicines and tracks controlled stock.', 'doctor', null, ['medical-stock', 'records-audit', 'med-treat']],
  ['medical-researcher', 'Medical Researcher', 'medical', 2, 120, 'Studies disease patterns and the crew’s long-term health.', 'chief-medical-officer', null, ['records-audit', 'med-treat', 'server-repair']],
  ['paramedic', 'Paramedic', 'medical', 1, 105, 'Responds to emergencies and stabilises casualties.', 'doctor', null, ['med-treat', 'airlock-check', 'filter-change']],
  // Security
  ['chief-security-officer', 'Chief Security Officer', 'security', 3, 175, 'Runs the security division and the station’s response posture.', null, null, ['security-patrol', 'records-audit', 'airlock-check']],
  ['security-officer', 'Security Officer', 'security', 1, 95, 'Patrols the station and keeps the peace.', 'chief-security-officer', null, ['security-patrol', 'airlock-check', 'mediate']],
  ['investigator', 'Investigator', 'security', 2, 125, 'Solves incidents and follows the paper trail.', 'chief-security-officer', null, ['records-audit', 'security-patrol', 'airlock-check']],
  ['brig-officer', 'Brig Officer', 'security', 1, 90, 'Handles prisoners and keeps the brig secure.', 'chief-security-officer', null, ['security-patrol', 'records-audit', 'mediate']],
  ['emergency-response-officer', 'Emergency Response Officer', 'security', 2, 130, 'Handles active threats and coordinates emergency crews.', 'chief-security-officer', null, ['airlock-check', 'security-patrol', 'hazmat']],
  ['surveillance-specialist', 'Surveillance Specialist', 'security', 1, 90, 'Monitors camera systems and spots the gaps.', 'investigator', null, ['security-patrol', 'records-audit', 'server-repair']],
  ['customs-officer', 'Customs Officer', 'security', 1, 90, 'Inspects arrivals and checks cargo declarations.', 'investigator', null, ['clear-arrivals', 'baggage-recovery', 'scan-manifest']],
  // IT
  ['it-administrator', 'IT Administrator', 'it', 2, 120, 'Maintains station systems and the data core.', 'executive-officer', null, ['server-repair', 'comms-relay', 'records-audit']],
  ['network-specialist', 'Network Specialist', 'it', 1, 95, 'Repairs communications and keeps the network alive.', 'it-administrator', null, ['comms-relay', 'server-repair', 'filter-change']],
  ['systems-analyst', 'Systems Analyst', 'it', 1, 95, 'Diagnoses issues before they become outages.', 'it-administrator', null, ['server-repair', 'records-audit', 'power-balance']],
  ['cybersecurity-officer', 'Cybersecurity Officer', 'it', 2, 135, 'Prevents hacking and audits access.', 'it-administrator', null, ['server-repair', 'records-audit', 'security-patrol']],
  ['ai-technician', 'AI Technician', 'it', 2, 130, 'Maintains station AI and its learning loops.', 'it-administrator', null, ['server-repair', 'comms-relay', 'records-audit']],
  ['data-archivist', 'Data Archivist', 'it', 1, 85, 'Stores records and keeps the archive searchable.', 'it-administrator', null, ['records-audit', 'server-repair', 'scan-manifest']],
  // Research
  ['research-director', 'Research Director', 'research', 3, 180, 'Oversees research projects and the lab budget.', null, null, ['reactor-output', 'records-audit', 'water-crops']],
  ['scientist', 'Scientist', 'research', 1, 100, 'Conducts experiments and writes up what went wrong.', 'research-director', null, ['reactor-output', 'water-crops', 'server-repair']],
  ['xenobiologist', 'Xenobiologist', 'research', 2, 125, 'Studies alien life and the station’s containment samples.', 'research-director', null, ['water-crops', 'records-audit', 'filter-change']],
  ['physicist', 'Physicist', 'research', 2, 125, 'Researches energy systems and the reactor’s stranger corners.', 'research-director', null, ['reactor-output', 'containment', 'power-balance']],
  ['chemist', 'Chemist', 'research', 1, 95, 'Creates compounds and tests the water supply.', 'research-director', null, ['filter-change', 'medical-stock', 'water-crops']],
  ['robotics-scientist', 'Robotics Scientist', 'research', 2, 130, 'Designs robots and tests autonomous systems.', 'research-director', null, ['calibrate-bench', 'freight-lift', 'server-repair']],
  ['materials-researcher', 'Materials Researcher', 'research', 2, 120, 'Studies new resources and hull samples.', 'research-director', null, ['cargo-load', 'calibrate-bench', 'airlock-check']],
  // Robotics
  ['robotics-engineer', 'Robotics Engineer', 'robotics', 2, 125, 'Builds robots and keeps the automated deck moving.', null, null, ['repair-drone', 'print-bracket', 'calibrate-bench']],
  ['drone-operator', 'Drone Operator', 'robotics', 1, 90, 'Controls drones and runs the cargo sweeps.', 'robotics-engineer', null, ['cargo-load', 'airlock-check', 'freight-lift']],
  ['automation-specialist', 'Automation Specialist', 'robotics', 2, 125, 'Improves station efficiency and tunes the automated systems.', 'robotics-engineer', null, ['power-balance', 'calibrate-bench', 'server-repair']],
  ['robot-maintenance-technician', 'Robot Maintenance Technician', 'robotics', 1, 90, 'Repairs service units and their charging docks.', 'robotics-engineer', null, ['calibrate-bench', 'freight-lift', 'filter-change']],
  ['ai-developer', 'AI Developer', 'robotics', 2, 135, 'Improves autonomous systems and their decision loops.', 'robotics-engineer', null, ['server-repair', 'calibrate-bench', 'records-audit']],
  // Hydroponics
  ['botanist', 'Botanist', 'hydroponics', 1, 90, 'Grows crops and keeps the grow decks green.', null, null, ['water-crops', 'harvest', 'filter-change']],
  ['agricultural-technician', 'Agricultural Technician', 'hydroponics', 1, 85, 'Maintains the farms and the nutrient lines.', 'botanist', null, ['water-crops', 'harvest', 'freight-lift']],
  ['food-production-specialist', 'Food Production Specialist', 'hydroponics', 2, 110, 'Increases output without burning the beds out.', 'botanist', null, ['harvest', 'galley-service', 'water-crops']],
  ['environmental-technician', 'Environmental Technician', 'hydroponics', 1, 90, 'Monitors growth systems and the air around them.', 'botanist', null, ['water-recycler', 'scrubber-service', 'filter-change']],
  // Hospitality
  ['head-chef', 'Head Chef', 'hospitality', 3, 145, 'Oversees food production and the galley roster.', null, null, ['galley-service', 'store-restock', 'quarters-clean']],
  ['cook', 'Chef', 'hospitality', 1, 85, 'Prepares meals and keeps the line moving.', 'head-chef', null, ['galley-service', 'store-restock', 'harvest']],
  ['service-worker', 'Service Worker', 'hospitality', 1, 70, 'Maintains the canteen and clears the tables.', 'head-chef', null, ['galley-service', 'quarters-clean', 'mediate']],
  ['bartender', 'Bartender', 'hospitality', 1, 75, 'Runs the recreation facilities and hears every rumour.', 'head-chef', null, ['mediate', 'galley-service', 'store-restock']],
  ['housekeeping-staff', 'Housekeeping Staff', 'hospitality', 1, 70, 'Cleans the station areas and turns over the racks.', 'head-chef', null, ['quarters-clean', 'filter-change', 'store-restock']],
  // Commercial
  ['shop-owner', 'Shop Owner', 'commercial', 2, 115, 'Runs the promenade stores and their staff.', null, null, ['store-restock', 'customer-dispute', 'cargo-load']],
  ['merchant', 'Merchant', 'commercial', 1, 90, 'Sells goods and works the commercial row.', 'shop-owner', null, ['store-restock', 'customer-dispute', 'scan-manifest']],
  ['trading-representative', 'Trading Representative', 'commercial', 2, 110, 'Negotiates contracts with visiting traffic.', 'shop-owner', null, ['customer-dispute', 'comms-relay', 'records-audit']],
  ['equipment-vendor', 'Equipment Vendor', 'commercial', 1, 90, 'Sells specialist gear and knows what the decks need.', 'shop-owner', null, ['store-restock', 'calibrate-bench', 'cargo-load']],
  ['broker', 'Broker', 'commercial', 2, 115, 'Arranges trade deals and moves the paperwork.', 'shop-owner', null, ['records-audit', 'comms-relay', 'customer-dispute']],
  // External operations
  ['eva-specialist', 'EVA Specialist', 'external', 2, 130, 'Conducts spacewalks and handles the outside work.', null, null, ['airlock-check', 'cargo-load', 'filter-change']],
  ['hull-technician', 'Hull Technician', 'external', 1, 100, 'Repairs exterior damage and pressure seals.', 'eva-specialist', null, ['airlock-check', 'containment', 'calibrate-bench']],
  ['satellite-technician', 'Satellite Technician', 'external', 1, 95, 'Maintains external sensors and the comms array.', 'eva-specialist', null, ['beacon-align', 'dish-clean', 'comms-relay']],
  ['salvage-operator', 'Salvage Operator', 'external', 1, 95, 'Recovers debris and brings useful parts home.', 'eva-specialist', null, ['cargo-load', 'airlock-check', 'scan-manifest']],
  ['recovery-specialist', 'Recovery Specialist', 'external', 1, 100, 'Retrieves lost cargo and stranded crew.', 'eva-specialist', null, ['cargo-load', 'airlock-check', 'mediate']],
  // Civilian
  ['passenger', 'Passenger', 'civilian', 1, 40, 'A temporary visitor with a berth and a schedule.', null, null, ['mediate', 'quarters-clean', 'galley-service']],
  ['tourist', 'Tourist', 'civilian', 1, 30, 'Visits the station and gets in the way of the real work.', null, null, ['mediate', 'store-restock', 'galley-service']],
  ['contractor', 'Contractor', 'civilian', 1, 85, 'Performs specialist jobs without a permanent berth.', null, null, ['calibrate-bench', 'repair-generator', 'cargo-load']],
  ['diplomat', 'Diplomat', 'civilian', 2, 115, 'Visits for negotiations and expects the station at its best.', null, null, ['comms-relay', 'mediate', 'records-audit']],
  ['vip-guest', 'VIP Guest', 'civilian', 2, 125, 'Generates special missions wherever they walk.', null, null, ['galley-service', 'quarters-clean', 'comms-relay']],
  // Special roles
  ['smuggler', 'Smuggler', 'special', 1, 105, 'Hides illegal cargo and knows which manifests not to sign.', null, null, ['cargo-load', 'store-restock', 'records-audit']],
  ['informant', 'Informant', 'special', 1, 95, 'Provides intelligence and trades in quiet conversations.', null, null, ['mediate', 'records-audit', 'security-patrol']],
  ['corporate-agent', 'Corporate Agent', 'special', 2, 135, 'Carries secret objectives and a company card.', null, null, ['records-audit', 'comms-relay', 'customer-dispute']],
  ['saboteur', 'Saboteur', 'special', 1, 120, 'Damages systems and makes it look like wear.', null, null, ['power-balance', 'repair-console', 'freight-lift']],
  ['journalist', 'Journalist', 'special', 1, 80, 'Investigates station events and asks the wrong questions.', null, null, ['records-audit', 'mediate', 'security-patrol']],
  ['fugitive', 'Fugitive', 'special', 1, 0, 'Hiding aboard the station with a borrowed identity.', null, null, ['quarters-clean', 'cargo-load', 'mediate']],
  ['bounty-hunter', 'Bounty Hunter', 'special', 2, 125, 'Tracks targets through manifests and camera logs.', null, null, ['records-audit', 'security-patrol', 'airlock-check']],
  ['hacker', 'Hacker', 'special', 2, 130, 'Infiltrates systems and leaves no obvious trace.', null, null, ['server-repair', 'comms-relay', 'records-audit']],
  ['religious-leader', 'Religious Leader', 'special', 1, 75, 'Influences morale and holds the crew together.', null, null, ['mediate', 'galley-service', 'quarters-clean']],
  ['black-market-dealer', 'Black Market Dealer', 'special', 2, 125, 'Operates illegal trade behind the commercial row.', null, null, ['store-restock', 'cargo-load', 'customer-dispute']],
];

function normTaskIds(ids, dept) {
  const cleaned = [...new Set((ids && ids.length ? ids : DEPT_TASKS[dept]).filter((id) => DUTY_BY_ID[id]))];
  while (cleaned.length < DAILY_DUTIES) {
    const fallback = DEPT_TASKS[dept].find((id) => !cleaned.includes(id));
    if (!fallback) break;
    cleaned.push(fallback);
  }
  return cleaned;
}

const roles = ROLE_DEFS.map(([id, title, dept, tier, pay, summary, next, prev, tasks]) => ({
  id, title, dept, tier, pay, summary, next, prev, tasks: normTaskIds(tasks, dept),
}));

// A demotion needs a real previous post, not just a lower grade. Where the
// hand-authored ladder is silent, infer it from the roles that name this post
// as their next step, preferring a lower-paid post in the same structure.
const MANUAL_PREV = {
  'maintenance-engineer': 'electrical-technician',
  'reactor-technician': 'electrical-technician',
  'investigator': 'security-officer',
  'robotics-engineer': 'robot-maintenance-technician',
  'botanist': 'agricultural-technician',
  'paramedic': 'nurse',
  'security-officer': 'brig-officer',
  'cargo-handler': 'warehouse-operative',
  'eva-specialist': 'hull-technician',
  'smuggler': 'informant',
};
for (const role of roles) {
  if (MANUAL_PREV[role.id]) {
    role.prev = MANUAL_PREV[role.id];
    continue;
  }
  if (role.prev) continue;
  const candidates = roles.filter((r) => r.next === role.id && r.tier < role.tier && r.pay < role.pay);
  candidates.sort((a, b) => b.tier - a.tier || b.pay - a.pay);
  if (candidates[0]) role.prev = candidates[0].id;
}

export const ROLES = roles;

export const ROLE_BY_ID = Object.fromEntries(ROLES.map((r) => [r.id, r]));

export const ROLES_BY_DEPARTMENT = Object.fromEntries(
  DEPARTMENTS.map((d) => [d.id, ROLES.filter((r) => r.dept === d.id)]),
);

export function defaultRole() {
  return ROLE_BY_ID['maintenance-engineer'] || ROLES[0];
}

function dutyFromTemplate(t, role, serial, rotation = false) {
  const site = JOB_SITES[t.area][t.site];
  return {
    id: `DUTY-${serial}`,
    templateId: t.id,
    title: t.title,
    work: t.work,
    blurb: t.blurb,
    roleId: role.id,
    department: t.department,
    category: t.category,
    type: t.type,
    area: t.area,
    site: t.site,
    location: site.name,
    x: site.x,
    y: site.y || 0,
    z: site.z,
    hold: t.hold,
    done: false,
    clean: false,
    urgent: false,
    rotation: !!rotation,
  };
}

// A day is a mix, not the role's whole task list on repeat. Two core duties
// keep the post's identity at every grade; the third is a station rotation
// drawn only from the department, the next post (training for a promotion) or
// another job on the same decks. The wider station is never used, so a day
// cannot drift into unrelated work. If the local pool is empty, a third core
// duty fills the day instead.
//
// `previous` is yesterday's template ids. The picker prefers unseen duties and
// replaces repeats when alternatives exist, so the same three jobs do not come
// back as a set.
export function generateDuties(role, rng, count = DAILY_DUTIES, options = {}) {
  const day = Math.max(1, Math.floor(Number(options.day) || 1));
  const previous = new Set((options.previous || []).filter((id) => DUTY_BY_ID[id]));
  const history = Array.isArray(options.history)
    ? options.history.filter((ids) => Array.isArray(ids)).map((ids) => ids.filter((id) => DUTY_BY_ID[id])).filter((ids) => ids.length)
    : [];
  const recent = new Set([...previous, ...history.flat()]);
  const core = [...new Set(role.tasks)].filter((id) => DUTY_BY_ID[id]);
  const coreSet = new Set(core);
  const areas = new Set(core.map((id) => DUTY_BY_ID[id].area));
  const nextRole = role.next ? ROLE_BY_ID[role.next] : null;

  // The rotation stays close to the post: the department's own work, the next
  // post or another job on the same decks.
  const local = [...new Set([
    ...(DEPT_TASKS[role.dept] || []),
    ...((nextRole && nextRole.tasks) || []),
    ...DUTY_TEMPLATES.filter((t) => areas.has(t.area)).map((t) => t.id),
  ].filter((id) => DUTY_BY_ID[id] && !coreSet.has(id)))];

  const shuffle = (ids) => {
    const out = [...ids];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const take = (ids, n) => ids.slice(0, Math.max(0, n));
  const preferFresh = (ids, n, exclude = new Set()) => {
    const fresh = shuffle(ids.filter((id) => !recent.has(id) && !exclude.has(id)));
    const stale = shuffle(ids.filter((id) => recent.has(id) && !exclude.has(id)));
    return take([...fresh, ...stale], n);
  };

  // Day one teaches the post itself: all core duties, no rotation.
  if (day <= 1) {
    const picked = take(shuffle(core), count);
    return picked.map((id, i) => dutyFromTemplate(DUTY_BY_ID[id], role, i + 1));
  }

  // Two core duties at every grade. The extra is the station rotation.
  const coreTarget = Math.min(core.length, Math.max(0, count - 1));
  const rotationTarget = Math.max(0, count - coreTarget);
  const pickedCore = preferFresh(core, coreTarget);
  let rotationId = preferFresh(local, rotationTarget, new Set(pickedCore))[0] || null;
  let picked = [...pickedCore, ...(rotationId ? [rotationId] : [])];

  // An empty local pool falls back to a third core duty, not station work.
  if (picked.length < count) {
    picked.push(...preferFresh(core, count - picked.length, new Set(picked)));
  }

  // Keep at least two changes from yesterday when the role's own pool can
  // supply them. Swap the rotation first, then a core duty.
  if (previous.size) {
    const freshTarget = Math.min(2, Math.max(1, count - 1));
    const freshCount = () => picked.filter((id) => !previous.has(id)).length;
    if (freshCount() < freshTarget && rotationId) {
      const alt = shuffle(local.filter((id) => !picked.includes(id) && !previous.has(id)))[0];
      if (alt) {
        picked = picked.map((id) => (id === rotationId ? alt : id));
        rotationId = alt;
      }
    }
    if (freshCount() < freshTarget) {
      for (let i = 0; i < pickedCore.length; i++) {
        const alt = shuffle(core.filter((id) => !picked.includes(id) && !previous.has(id)))[0];
        if (!alt) break;
        picked[i] = alt;
      }
    }
  }

  // A five-day memory stops a set loop. Try a rotation swap first, then a core
  // swap, so the day keeps its two-core shape.
  if (history.length) {
    const setKey = (ids) => [...ids].sort().join('+');
    const seenSets = new Set(history.map(setKey));
    if (seenSets.has(setKey(picked))) {
      const rotationAlt = rotationId
        ? shuffle(local.filter((id) => !picked.includes(id))).find((candidate) => {
          const trial = picked.map((id) => (id === rotationId ? candidate : id));
          return !seenSets.has(setKey(trial));
        })
        : null;
      if (rotationAlt) {
        picked = picked.map((id) => (id === rotationId ? rotationAlt : id));
        rotationId = rotationAlt;
      } else {
        let swapped = false;
        for (let i = 0; i < pickedCore.length && !swapped; i++) {
          for (const candidate of shuffle(core.filter((id) => !picked.includes(id)))) {
            const trial = [...picked];
            trial[i] = candidate;
            if (!seenSets.has(setKey(trial))) {
              picked = trial;
              swapped = true;
              break;
            }
          }
        }
      }
    }
  }

  // Fill any shortfall from the role's own work, never the wider station.
  for (const id of [...core, ...local]) {
    if (picked.length >= count) break;
    if (!picked.includes(id)) picked.push(id);
  }
  picked = [...new Set(picked)].slice(0, count);

  return picked.map((id, i) => dutyFromTemplate(DUTY_BY_ID[id], role, i + 1, id === rotationId));
}

export function createCareer(roleId, seed = Date.now()) {
  const role = ROLE_BY_ID[roleId] || defaultRole();
  const rng = mulberry32((seed >>> 0) ^ 0x51ed270b);
  return {
    roleId: role.id,
    seed: seed >>> 0,
    day: 1,
    grade: 1,
    elapsed: 0,
    daySeconds: DAY_SECONDS,
    performance: 65,
    warnings: 0,
    duties: generateDuties(role, rng),
    dutyHistory: [],
    emergency: null,
    emergenciesResolved: 0,
    order: null,
    call: null,
    callStarted: false,
    cleanCloses: 0,
    jobsDone: 0,
    activitiesDone: 0,
    usedRover: false,
    stationStart: null,
    lastReview: null,
    ending: false,
    rng,
  };
}

// ---------- saved career day ----------
// A career day is the promise the progression makes: closing the tab should
// not throw away the duties, the clock and the review that was waiting.
// Duties are stored by template so a content fix reaches a saved day too.
export const CAREER_SAVE_VERSION = 2;

const clampValue = (value, lo, hi, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, n));
};

// Written from live state; careerFromSave and lifeFromSave are the only places
// values are validated, so a corrupt save is repaired on read.
export function careerSavePayload(career, life = null, station = null) {
  if (!career) return null;
  return {
    v: CAREER_SAVE_VERSION,
    seed: career.seed >>> 0,
    roleId: career.roleId,
    day: career.day,
    grade: career.grade,
    elapsed: career.elapsed,
    daySeconds: career.daySeconds,
    performance: career.performance,
    warnings: career.warnings,
    duties: (career.duties || []).map((d) => ({ templateId: d.templateId, done: !!d.done, clean: !!d.clean, rotation: !!d.rotation })),
    dutyHistory: (career.dutyHistory || []).slice(-5).map((ids) => (Array.isArray(ids) ? ids.filter((id) => DUTY_BY_ID[id]) : []))
      .filter((ids) => ids.length),
    emergency: career.emergency ? { ...career.emergency } : null,
    emergenciesResolved: career.emergenciesResolved,
    order: career.order ? { ...career.order } : null,
    call: career.call ? { ...career.call } : null,
    callStarted: !!career.callStarted,
    cleanCloses: Math.max(0, Math.floor(Number(career.cleanCloses) || 0)),
    jobsDone: Math.max(0, Math.floor(Number(career.jobsDone) || 0)),
    activitiesDone: Math.max(0, Math.floor(Number(career.activitiesDone) || 0)),
    usedRover: !!career.usedRover,
    stationStart: career.stationStart == null || !Number.isFinite(Number(career.stationStart))
      ? null
      : Math.round(Number(career.stationStart) * 10) / 10,
    station: station ? {
      systems: { ...(station.systems || {}) },
      rooms: { ...(station.rooms || {}) },
    } : null,
    lastReview: career.lastReview || null,
    finished: !!career.ending,
    life: life ? { fitness: life.fitness, wellbeing: life.wellbeing, energy: life.energy, used: { ...life.used } } : null,
  };
}

export function careerFromSave(saved) {
  if (!saved || saved.v !== CAREER_SAVE_VERSION) return null;
  const role = ROLE_BY_ID[saved.roleId];
  if (!role) return null;
  const duties = [];
  for (const [i, d] of (Array.isArray(saved.duties) ? saved.duties : []).entries()) {
    const t = DUTY_BY_ID[d && d.templateId];
    if (!t) continue;
    duties.push({ ...dutyFromTemplate(t, role, i + 1, !!d.rotation), done: !!d.done, clean: !!d.clean });
  }
  if (!duties.length) return null;
  const seed = (Number(saved.seed) >>> 0) || 1;
  const career = {
    roleId: role.id,
    seed,
    day: Math.max(1, Math.floor(Number(saved.day)) || 1),
    grade: Math.max(1, Math.floor(Number(saved.grade)) || 1),
    elapsed: clampValue(saved.elapsed, 0, Number(saved.daySeconds) || DAY_SECONDS, 0),
    daySeconds: Number(saved.daySeconds) || DAY_SECONDS,
    performance: clampValue(saved.performance, 0, 100, 65),
    warnings: Math.max(0, Math.floor(Number(saved.warnings) || 0)),
    duties,
    dutyHistory: Array.isArray(saved.dutyHistory)
      ? saved.dutyHistory.map((ids) => (Array.isArray(ids) ? ids.filter((id) => DUTY_BY_ID[id]) : []))
        .filter((ids) => ids.length).slice(-5)
      : [],
    emergency: null,
    emergenciesResolved: Math.max(0, Math.floor(Number(saved.emergenciesResolved) || 0)),
    order: saved.order && SHIFT_ORDER_BY_ID[saved.order.id]
      ? { id: saved.order.id, done: !!saved.order.done, failed: !!saved.order.failed }
      : null,
    call: null,
    callStarted: !!saved.callStarted,
    cleanCloses: Math.max(0, Math.floor(Number(saved.cleanCloses) || 0)),
    jobsDone: Math.max(0, Math.floor(Number(saved.jobsDone) || 0)),
    activitiesDone: Math.max(0, Math.floor(Number(saved.activitiesDone) || 0)),
    usedRover: !!saved.usedRover,
    stationStart: saved.stationStart == null || !Number.isFinite(Number(saved.stationStart))
      ? null
      : Math.round(Number(saved.stationStart) * 10) / 10,
    station: saved.station && typeof saved.station === 'object' ? {
      systems: saved.station.systems && typeof saved.station.systems === 'object' ? { ...saved.station.systems } : {},
      rooms: saved.station.rooms && typeof saved.station.rooms === 'object' ? { ...saved.station.rooms } : {},
    } : null,
    lastReview: saved.lastReview || null,
    ending: !!saved.finished,
    rng: mulberry32((seed ^ 0x9e3779b9) >>> 0),
  };
  const em = saved.emergency;
  if (em && em.title && JOB_SITES[em.area]?.[em.site]) {
    const limit = Math.max(10, Number(em.limit) || 90);
    career.emergency = {
      ...em,
      limit,
      // A closed tab should not eat the response window, but an event that was
      // already answered or missed stays settled.
      timeLeft: clampValue(em.timeLeft, 1, limit, limit),
      resolved: !!em.resolved,
      failed: !!em.failed,
      done: !!em.done,
    };
  }
  // The call is rebuilt from its data definition so an old save cannot carry
  // a fixture that no longer exists. An answered or missed call stays settled.
  const callDef = saved.call && CREW_CALL_BY_ID[saved.call.id];
  if (callDef && JOB_SITES[callDef.area]?.[callDef.site]) {
    const site = JOB_SITES[callDef.area][callDef.site];
    const limit = Math.max(20, Number(saved.call.limit) || 120);
    career.call = {
      ...callDef, x: site.x, y: site.y || 0, z: site.z, location: site.name,
      limit, timeLeft: clampValue(saved.call.timeLeft, 0, limit, limit),
      resolved: !!saved.call.resolved, done: !!saved.call.done, missed: !!saved.call.missed,
    };
    career.callStarted = true;
  }
  // A day saved before its call was due still gets its one emergency; a call
  // that was already answered or missed stays settled.
  career.emergencyChecked = !!career.emergency || career.ending;
  return career;
}

// The crew body that carries the day, restored beside the career so both halves
// of the format are validated in one file.
export function lifeFromSave(saved) {
  const life = createLife();
  if (!saved || typeof saved !== 'object') return life;
  life.fitness = clampValue(saved.fitness, 0, 100, life.fitness);
  life.wellbeing = clampValue(saved.wellbeing, 0, 100, life.wellbeing);
  life.energy = clampValue(saved.energy, 0, 100, life.energy);
  if (saved.used && typeof saved.used === 'object') life.used = { ...saved.used };
  return life;
}

const EMERGENCIES = {
  engineering: [
    { id: 'em-coolant', title: 'COOLANT SURGE', work: 'Contain the coolant surge', area: 'core', site: 'containment', hold: 2.2 },
    { id: 'em-power', title: 'POWER ARC', work: 'Isolate the arcing bus', area: 'engineering', site: 'powerbay', hold: 2.4 },
    { id: 'em-generator', title: 'GENERATOR FIRE', work: 'Vent the generator fire', area: 'engineering', site: 'generator', hold: 2.6 },
  ],
  medical: [
    { id: 'em-cardiac', title: 'CARDIAC EMERGENCY', work: 'Stabilise the patient', area: 'habitat', site: 'medbay', hold: 2.2 },
    { id: 'em-outbreak', title: 'WARD OUTBREAK', work: 'Seal the ward outbreak', area: 'habitat', site: 'medbay', hold: 2.5 },
  ],
  security: [
    { id: 'em-breach', title: 'HULL BREACH ALERT', work: 'Secure the breach', area: 'promenade', site: 'airlock', hold: 2.4 },
    { id: 'em-intruder', title: 'INTRUDER ALERT', work: 'Sweep the command deck', area: 'command', site: 'security', hold: 2.2 },
  ],
  flight: [
    { id: 'em-clamp', title: 'DOCKING CLAMP FAILURE', work: 'Release the failed clamp', area: 'hangar', site: 'clamp', hold: 2.5 },
    { id: 'em-approach', title: 'UNCONTROLLED APPROACH', work: 'Talk the ship down', area: 'hangar', site: 'bay', hold: 2.3 },
  ],
  logistics: [
    { id: 'em-fire', title: 'CARGO FIRE', work: 'Vent the cargo fire', area: 'cargo', site: 'bench', hold: 2.4 },
    { id: 'em-spill', title: 'HAZARD SPILL', work: 'Contain the hazard spill', area: 'cargo', site: 'bench', hold: 2.5 },
  ],
  command: [
    { id: 'em-comms', title: 'COMMS BLACKOUT', work: 'Restore the comms relay', area: 'command', site: 'ops', hold: 2.3 },
    { id: 'em-intruder', title: 'INTRUDER ALERT', work: 'Sweep the command deck', area: 'command', site: 'security', hold: 2.2 },
  ],
  it: [
    { id: 'em-hack', title: 'NETWORK INTRUSION', work: 'Trace the intrusion', area: 'command', site: 'servers', hold: 2.4 },
    { id: 'em-core', title: 'DATA CORE FAILURE', work: 'Stabilise the data core', area: 'command', site: 'servers', hold: 2.5 },
  ],
  default: [
    { id: 'em-medical', title: 'MEDICAL EMERGENCY', work: 'Respond to the casualty', area: 'habitat', site: 'medbay', hold: 2.2 },
    { id: 'em-power', title: 'POWER FAILURE', work: 'Restore the local bus', area: 'engineering', site: 'powerbay', hold: 2.4 },
  ],
};

export function rollEmergency(career, role) {
  if (career.emergency || career.day < 2) return null;
  if (career.rng() > 0.22) return null;
  const pool = EMERGENCIES[role.dept] || EMERGENCIES.default;
  const t = pool[Math.floor(career.rng() * pool.length)];
  const site = JOB_SITES[t.area][t.site];
  return {
    id: `EM-${career.day}`,
    title: t.title,
    work: t.work,
    area: t.area,
    site: t.site,
    location: site.name,
    x: site.x,
    y: site.y || 0,
    z: site.z,
    hold: t.hold,
    timeLeft: 90,
    limit: 90,
    urgent: true,
    done: false,
    resolved: false,
  };
}
