// Deck 11 race complex and the Deck 13 recreation hall: vehicles, track
// layouts, the pulse range and the movement course. These are voluntary
// activities, so none of them touch the career clock or the emergency timer.

// Racing lives on Deck 11. Each circuit sets its own lap count so a recreation
// break does not turn into an endurance commitment.

export const VEHICLES = {
  utility: {
    id: 'utility',
    name: 'M-3 Utility',
    short: 'ROVER',
    role: 'BALANCED',
    blurb: 'The deck rover that already knows every service corridor. Forgiving, stable and quick enough to learn a new layout.',
    color: 0x8a9299,
    accent: 0xd97a2b,
    frame: 0x2e363c,
    scale: 1,
    maxSpeed: 13,
    accel: 9,
    reverse: 5,
    steer: 1.9,
    kit: 'utility',
  },
  vector: {
    id: 'vector',
    name: 'Vector S-9',
    short: 'VECTOR',
    role: 'SPRINT',
    blurb: 'A low, light circuit machine with a wide rear wing. Quick in a straight line, with assisted cornering that keeps the big Velocity oval forgiving.',
    color: 0x2c819d,
    accent: 0x62e6ff,
    frame: 0x17303b,
    scale: 0.88,
    maxSpeed: 16,
    accel: 13,
    reverse: 6,
    steer: 2.8,
    cornerAssist: 1.1,
    kit: 'sprint',
  },
  mule: {
    id: 'mule',
    name: 'Mule H-2',
    short: 'MULE',
    role: 'HAULER',
    blurb: 'A wide-tracked heavy hauler with a reinforced cargo frame. Lower top speed, but it carries speed through contact and tight corners.',
    color: 0xa5824a,
    accent: 0xffc45a,
    frame: 0x3d3020,
    scale: 1.12,
    maxSpeed: 10.5,
    accel: 7.5,
    reverse: 4.2,
    steer: 1.6,
    kit: 'haul',
  },
};

export const VEHICLE_LIST = Object.values(VEHICLES);
export const VEHICLE_BY_ID = Object.fromEntries(VEHICLE_LIST.map((v) => [v.id, v]));

function orient(gates, lastHeading = null) {
  return gates.map((g, i) => {
    const next = gates[i + 1];
    const prev = gates[i - 1];
    let dx = 0;
    let dz = 1;
    if (next) {
      dx = next.x - g.x;
      dz = next.z - g.z;
    } else if (prev) {
      dx = g.x - prev.x;
      dz = g.z - prev.z;
    }
    const heading = i === gates.length - 1 && lastHeading !== null
      ? lastHeading
      : Math.atan2(dx, dz);
    return { ...g, rot: heading };
  });
}

// The circuit occupies the 156 x 225 m race hall. The ring is a true
// oval: 141 m and 82 m straights joined by 26 m radius corners, so every bend
// is a sweep a driver can steer through instead of a right angle to survive.
// Checkpoint 6 (-22, -100) sits on the long back straight, 74 m before the
// south-west bend, and no gate stands on a corner apex.
const VELOCITY_GATES = orient([
  { x: 56, z: -195 },
  { x: 20, z: -195 },
  { x: -4.89, z: -193.43 },
  { x: -15.92, z: -185.71 },
  { x: -22, z: -156 },
  { x: -22, z: -128 },
  { x: -22, z: -100 },
  { x: -22, z: -72 },
  { x: -22, z: -44 },
  { x: -18.52, z: -15 },
  { x: -9, z: -5.48 },
  { x: 30, z: -2 },
  { x: 60, z: -2 },
  { x: 99, z: -5.48 },
  { x: 108.52, z: -15 },
  { x: 112, z: -55 },
  { x: 112, z: -85 },
  { x: 112, z: -115 },
  { x: 112, z: -145 },
  { x: 108.52, z: -182 },
  { x: 99, z: -191.52 },
  { x: 80, z: -195 },
]);

// The Gauntlet keeps its alternating technical character but now uses the
// full depth of the hall. Its five parallel traverses are spaced far enough
// apart that braking, turning and recovering no longer happen in one another's
// wheel tracks.
const GAUNTLET_GATES = orient([
  { x: -10.6, z: -140 },
  { x: 15.9, z: -140 },
  { x: 46.1, z: -140 },
  { x: 72.6, z: -140 },
  { x: 84, z: -113.5 },
  { x: 68.9, z: -86.9 },
  { x: 46.1, z: -86.9 },
  { x: 19.6, z: -86.9 },
  { x: -6.9, z: -86.9 },
  { x: -22, z: -60.4 },
  { x: -14.4, z: -28.5 },
  { x: -14, z: -2 },
  { x: 19.6, z: -2 },
  { x: 42.4, z: -2 },
  { x: 65.1, z: -7.3 },
  { x: 80.2, z: -33.8 },
  { x: 82.1, z: -71 },
  { x: 68.9, z: -108.2 },
  { x: 46.1, z: -129.4 },
  { x: 23.4, z: -129.4 },
]);

export const RACE_TRACKS = {
  velocity: {
    id: 'velocity',
    name: 'Velocity Ring',
    short: 'DECK 11',
    area: 'circuit',
    blurb: 'The race hall carries a full-size endurance oval: 141 m straights, 26 m radius corners and 12 m checkpoint arches. The Vector has room to breathe through every bend.',
    vehicle: 'vector',
    gates: VELOCITY_GATES,
    gateWidth: 12.4,
    gateHeight: 6.0,
    gateBox: { halfWidth: 11.6, halfDepth: 6.4 },
    startBox: { halfWidth: 12.0, halfDepth: 6.6 },
    // The lap is now 610 m instead of 449 m, so fifteen laps keep the race
    // distance and the sitting close to the previous twenty-lap event.
    laps: 15,
    start: { x: VELOCITY_GATES[0].x, z: VELOCITY_GATES[0].z, heading: VELOCITY_GATES[0].rot },
    bestKey: 'helix.race.best.velocity',
    lifeKey: 'race-velocity',
    reward: 'FITNESS +5 · WELLBEING +6',
  },
  gauntlet: {
    id: 'gauntlet',
    name: 'Gauntlet Run',
    short: 'DECK 11',
    area: 'circuit',
    blurb: 'A deep technical circuit through the southern half of the race hall. Wide checkpoint arches, long braking zones and five separated traverses give the heavy Mule space to rotate without clipping the furniture.',
    vehicle: 'mule',
    gates: GAUNTLET_GATES,
    gateWidth: 10.4,
    gateHeight: 5.2,
    gateBox: { halfWidth: 9.6, halfDepth: 5.8 },
    startBox: { halfWidth: 10.0, halfDepth: 6.2 },
    laps: 20,
    start: { x: GAUNTLET_GATES[0].x, z: GAUNTLET_GATES[0].z, heading: GAUNTLET_GATES[0].rot },
    bestKey: 'helix.race.best.gauntlet',
    lifeKey: 'race-gauntlet',
    reward: 'FITNESS +4 · WELLBEING +7',
  },
};

export const TRACK_LIST = Object.values(RACE_TRACKS);

// Session shape: the full track distance is an endurance commitment, so the
// default event is a short sprint. Records are kept separately by mode.
export const SPRINT_LAPS = 5;
export const RACE_MODES = [
  { id: 'sprint', label: 'SPRINT', detail: '5 LAPS · SHORT SITTING' },
  { id: 'endurance', label: 'ENDURANCE', detail: 'FULL DISTANCE · SEPARATE RECORD' },
];
export const TRACK_BY_ID = Object.fromEntries(TRACK_LIST.map((t) => [t.id, t]));

export const CIRCUIT_PIT = { x: 20, z: 16, heading: -Math.PI / 2 };
export const CIRCUIT_BAYS = [
  { x: 8, z: 16, heading: -Math.PI / 2 },
  { x: 14, z: 16, heading: -Math.PI / 2 },
  { x: 20, z: 16, heading: -Math.PI / 2 },
];

// The range is a long east-to-west lane. The firing line sits near the east
// edge of the rec deck and the target wall is the far west wall, giving new
// shooters room to learn without every target filling the screen.
export const REC_RANGE = {
  console: { x: 8.4, z: 10.4 },
  start: { x: 8.2, z: 8, heading: -Math.PI / 2 },
  lane: { x: 8.2, z: 8, length: 35.8 },
  targets: [
    { x: -27.6, z: 3.4, y: 2.05 },
    { x: -27.6, z: 5.3, y: 2.45 },
    { x: -27.6, z: 7.2, y: 1.85 },
    { x: -27.6, z: 9.1, y: 2.5 },
    { x: -27.6, z: 11.0, y: 2.0 },
    { x: -27.6, z: 12.9, y: 2.4 },
  ],
  reward: 'WELLBEING +3 · ACCURACY LOGGED',
  lifeKey: 'weapon-range',
};

// Four range guns with deliberately forgiving help. The assist value is a
// screen-space radius: aim near a target and the shot still lands. This keeps
// the range readable for a new shooter while giving each gun its own rhythm.
export const RANGE_WEAPONS = [
  {
    id: 'pulse', name: 'Pulse Pistol', short: 'PULSE',
    assist: 0.28, cooldown: 0.24, reach: 120, auto: false, color: 0x62e6ff,
    barrel: 0.34, bore: 1, body: 1, bodyLength: 1,
    tip: 'Balanced · forgiving aim assist',
  },
  {
    id: 'scatter', name: 'Scatter Blaster', short: 'SCATTER',
    assist: 0.38, cooldown: 0.72, reach: 80, auto: false, color: 0xffbf63,
    barrel: 0.29, bore: 1.7, body: 1.16, bodyLength: 1.05,
    tip: 'Wide arc · huge assist · heavy shot',
  },
  {
    id: 'rail', name: 'Rail Carbine', short: 'RAIL',
    assist: 0.24, cooldown: 0.62, reach: 190, auto: false, color: 0x9fe8ff,
    barrel: 0.68, bore: 0.72, body: 1.04, bodyLength: 1.25,
    tip: 'Long reach · assisted line · heavy hit',
  },
  {
    id: 'smg', name: 'Burst SMG', short: 'SMG',
    assist: 0.32, cooldown: 0.14, reach: 100, auto: true, color: 0x9dffb0,
    barrel: 0.23, bore: 0.95, body: 0.92, bodyLength: 0.92,
    tip: 'Hold LMB · fast auto · easy tracking',
  },
];

export const RANGE_WEAPON_BY_ID = Object.fromEntries(RANGE_WEAPONS.map((w) => [w.id, w]));

export const TRAINING = {
  console: { x: 4, z: 15 },
  start: { x: 2, z: 13, heading: Math.atan2(8 - 2, 13 - 13) },
  gates: [
    { x: 8, z: 13 },
    { x: 14, z: 15, jump: true },
    { x: 20, z: 13 },
    { x: 24, z: 8 },
    { x: 18, z: 5, jump: true },
    { x: 12, z: 7 },
    // Kept clear of the firing booth console at 8.4/10.4, whose footprint
    // starts at x 7.0; the old 6/10 pad put a post inside it.
    { x: 5.2, z: 10.6 },
  ],
  energyCost: 12,
  reward: 'FITNESS +6 · WELLBEING +4 · ENERGY −12',
  lifeKey: 'training-course',
  bestKey: 'helix.training.best',
};

export const TRAINING_GATES = TRAINING.gates;
