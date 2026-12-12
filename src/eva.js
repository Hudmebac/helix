// Port-side EVA: the suit prep inside Deck 7 and the open-space work sites
// outside the hull. This module is data only so the world, scene, UI and the
// interaction layer can share one set of coordinates.

export const EVA_PREP = {
  x: -43.35, z: -2.65, name: 'PORT EVA PREP',
  label: 'EVA prep · put on spacesuit',
};

export const EVA_RETURN = {
  x: -56.0, z: 0, y: 2.35, name: 'PORT AIRLOCK',
};

// The exterior is deliberately hand-authored around the port hatch. The
// station hull stays to the east; the working volume is the black outside it.
export const EVA_AREA = {
  id: 'exterior',
  name: 'PORT EVA · OPEN SPACE',
  short: 'EVA',
  code: 'EVA',
  zone: 'HULL & SPACELANE',
  minX: -108, maxX: -48, minZ: -42, maxZ: 42, height: 52,
  sun: 1.05, ambient: 0.95,
  lift: {
    x: -49.2, z: 0, rot: -Math.PI / 2,
    route: { x: -54.4, z: 0 },
    spawn: { x: -56.0, z: 0, yaw: -Math.PI / 2, y: 2.35 },
    respawn: { x: -56.0, z: 0, yaw: -Math.PI / 2, y: 2.35 },
  },
};

export const EVA_SITES = {
  mine: { x: -76.6, z: 8.0, y: 2.3, name: 'ASTEROID FACE' },
  security: { x: -60.5, z: 17.5, y: 2.5, name: 'SECURITY SWEEP' },
  transport: { x: -68.0, z: -10.5, y: 2.1, name: 'TRANSPORT HATCH' },
  hull: { x: -50.6, z: -27.0, y: 3.4, name: 'HULL BREACH' },
  ship: { x: -68.0, z: -25.6, y: 2.1, name: 'DOCKED TRANSPORT' },
};

// One EVA task per excursion. The reward is deliberately modest: this is a
// recreation loop and a route into the outside trades, not a credit printer.
export const EVA_TASKS = [
  {
    id: 'eva-mine', site: 'mine', kind: 'mining',
    label: 'Cut a ferrous ore sample', short: 'MINE', hold: 2.8, reward: 45,
    doneText: 'Ferrous sample cut and bagged for cargo.',
    toast: 'EVA SAMPLE SECURED · +45 CR', boostArea: 'cargo', system: 'water', amount: 2,
  },
  {
    id: 'eva-security', site: 'security', kind: 'security',
    label: 'Sweep the blind side of the hull', short: 'PATROL', hold: 2.2, reward: 35,
    doneText: 'Blind-side sweep complete. No unauthorised contact.',
    toast: 'SECURITY SWEEP LOGGED · +35 CR', boostArea: 'command', system: 'security', amount: 2,
  },
  {
    id: 'eva-transport', site: 'transport', kind: 'transport',
    label: 'Hand off the outbound cargo pod', short: 'TRANSFER', hold: 2.4, reward: 40,
    doneText: 'Cargo pod handed to the transport crew.',
    toast: 'OUTBOUND POD TRANSFERRED · +40 CR', boostArea: 'hangar', system: 'security', amount: 2,
  },
  {
    id: 'eva-hull', site: 'hull', kind: 'hull',
    label: 'Scan the hull breach', short: 'SURVEY', hold: 2.1, reward: 30,
    doneText: 'Breach scan uplinked. Engineering has a work packet.',
    toast: 'HULL SCAN UPLINKED · +30 CR', boostArea: 'engineering', system: 'power', amount: 2,
  },
];

// Solid outside structures. They are real boxes so the jetpack slides along
// the station instead of swimming through it.
export const EVA_COLLIDERS = [
  { x: -46.5, z: 0, w: 4.0, d: 64, h: 18, kind: 'station-hull' },
  { x: -84, z: 8, w: 12, d: 11, h: 10, kind: 'asteroid' },
  { x: -68, z: -18, w: 8, d: 15, h: 6, kind: 'transport' },
  { x: -60.5, z: 20, w: 2.4, d: 2.4, h: 4, kind: 'beacon' },
  { x: -50.6, z: -27, w: 1.5, d: 1.5, h: 4.5, kind: 'hull-clamp' },
];
