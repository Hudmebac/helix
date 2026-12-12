// Shift generation: the deck stays the same, but the work order changes.
// Every shift: boot power, reset the deck breakers, clear three optional
// contracts (one of them on the service gantry), then cycle the airlock.

import { mulberry32 } from './util.js';
import {
  CONSOLE, COMMS, CLAMP, LEAK, CANISTER, AIRLOCK, ROVER_START, BREAKERS,
  CRATES, BENCHES, PLANTERS, WORKBENCH, CART, CREW, GANTRY, HAZARDS, INCIDENT,
  AREAS, AREA_SOCKETS, AREA_OBSTACLES, SPAWN, CELL,
} from './world.js';

export const THEMES = [
  {
    id: 'terminator',
    name: 'TERMINATOR DAWN',
    tag: 'Sunrise over the dayside limb. Long shadows, cold glass.',
    accent: 0xe8b04b,
    planet: 0x6f9fc4,
    atmo: 0x4f9fd8,
    sun: 0xfff0dc,
    sunIntensity: 3.1,
    ambient: 0x35506a,
    ambientIntensity: 1.3,
    hemiSky: 0x2a4a66,
    hemiGround: 0x0b1016,
    star: 0xffffff,
    debris: 12,
    ring: false,
    aurora: false,
    exterior: 'farm',
  },
  {
    id: 'ringed',
    name: 'RINGED GIANT',
    tag: 'A banded giant fills the observation glass. Amber light on the deck.',
    accent: 0xd9a35a,
    planet: 0xc9b184,
    atmo: 0xe3c489,
    sun: 0xffe2b2,
    sunIntensity: 3.5,
    ambient: 0x4a4032,
    ambientIntensity: 1.25,
    hemiSky: 0x4a4030,
    hemiGround: 0x120e08,
    star: 0xfff4de,
    debris: 8,
    ring: true,
    aurora: false,
    exterior: 'ring',
  },
  {
    id: 'debris',
    name: 'DEBRIS SHEAR',
    tag: 'A shredded upper stage is crossing the window. Keep the hull buttoned.',
    accent: 0xe07a4a,
    planet: 0x51616b,
    atmo: 0x8b7466,
    sun: 0xffb79c,
    sunIntensity: 2.2,
    ambient: 0x3c3030,
    ambientIntensity: 1.15,
    hemiSky: 0x3a2a28,
    hemiGround: 0x0c0908,
    star: 0xffd9c8,
    debris: 54,
    ring: false,
    aurora: false,
    exterior: 'spine',
  },
  {
    id: 'aurora',
    name: 'AURORA PASS',
    tag: 'The magnetosphere is lit. Green curtains over the night side.',
    accent: 0x62e6ff,
    planet: 0x3e7f8f,
    atmo: 0x67efd2,
    sun: 0xdff8ff,
    sunIntensity: 2.7,
    ambient: 0x2c4a52,
    ambientIntensity: 1.35,
    hemiSky: 0x275257,
    hemiGround: 0x081014,
    star: 0xdcfff8,
    debris: 18,
    ring: false,
    aurora: true,
    exterior: 'ring',
  },
  {
    id: 'eclipse',
    name: 'UMBRA TRANSIT',
    tag: 'The star is behind the planet. Running on emergency light only.',
    accent: 0x8fb4e8,
    planet: 0x1b2430,
    atmo: 0x3f6fa0,
    sun: 0xa8c0ff,
    sunIntensity: 1.8,
    ambient: 0x2c3648,
    ambientIntensity: 1.35,
    hemiSky: 0x263244,
    hemiGround: 0x080b11,
    star: 0xdce8ff,
    debris: 22,
    ring: false,
    aurora: false,
    exterior: 'farm',
  },
];

// Standing room for the portable task rigs. Gantry sockets sit above the
// module wall, so they can only be worked from the catwalk.
const FLOOR_SOCKETS = [
  { id: 'f1', x: -30, z: 3.6 },
  { id: 'f2', x: -20, z: -2.4 },
  { id: 'f3', x: -8, z: 5.6 },
  { id: 'f4', x: 4, z: 4.8 },
  { id: 'f5', x: 10, z: 7.8 },
  { id: 'f6', x: 18, z: 6.4 },
  { id: 'f7', x: 27, z: 3.2 },
  { id: 'f8', x: 34, z: 6.0 },
  { id: 'f9', x: -24, z: 7.2 },
  { id: 'f10', x: 1, z: -2.0 },
  { id: 'f11', x: -34, z: 1.2 },
  { id: 'f12', x: 24, z: -2.2 },
].map((s) => ({ ...s, y: 0, zone: 'deck' }));

const GANTRY_SOCKETS = [-30, -24, -10, -5, 7, 12, 18, 29].map((x, i) => ({
  id: `g${i + 1}`, x, z: -9.9, y: GANTRY.y, zone: 'gantry',
}));

const NEW_KINDS = ['scrubber', 'latch', 'gyro', 'relay', 'valve', 'pump', 'beacon'];
const FIXED_KINDS = ['comms', 'clamp', 'seal'];

const KIND = {
  comms: {
    name: 'COMMS MAST', label: 'Realign the comms mast', hold: 2.0, radius: 3.2,
    stages: [
      { label: 'Trim the comms mast', hold: 1.2 },
      { label: 'Lock the comms channel', hold: 1.3 },
    ],
    x: COMMS.x, z: COMMS.z, y: 0,
    done: 'Comms mast realigned. The tug has a clear channel.',
    toast: 'COMMS RESTORED', tone: 'comms',
  },
  clamp: {
    name: 'DOCKING CLAMP', label: 'Release the docking clamp', hold: 2.0, radius: 3.0,
    stages: [
      { label: 'Arm the clamp release', hold: 1.2 },
      { label: 'Release the docking clamp', hold: 1.3 },
    ],
    x: CLAMP.x, z: CLAMP.z, y: 0,
    done: 'Docking clamp released. The collar is free.',
    toast: 'CLAMP RELEASED', tone: 'clamp',
  },
  seal: {
    name: 'COOLANT LEAK', label: 'Seal the coolant riser', hold: 2.4, radius: 3.1,
    x: LEAK.x, z: LEAK.z, y: 0,
    done: 'Riser sealed. Med bay pressure is holding.',
    toast: 'COOLANT LINE SEALED', tone: 'seal',
  },
  scrubber: {
    name: 'CO₂ SCRUBBER', label: 'Cycle the CO₂ scrubber', hold: 2.4, radius: 3.0,
    stages: [
      { label: 'Open the scrubber bypass', hold: 1.1 },
      { label: 'Cycle the CO₂ bed', hold: 1.5 },
    ],
    w: 1.4, d: 0.9, h: 1.75,
    done: 'Scrubber bed cycled. CO₂ is falling back into the green.',
    toast: 'ATMOSPHERE STABLE', tone: 'scrubber',
  },
  latch: {
    name: 'CARGO LATCH', label: 'Release the cargo latch', hold: 1.5, radius: 3.0,
    stages: [
      { label: 'Pull the latch pins', hold: 0.9 },
      { label: 'Throw the cargo latch', hold: 1.0 },
    ],
    w: 1.3, d: 0.9, h: 1.3,
    done: 'Cargo latch thrown. The pallet is free of the deck rails.',
    toast: 'CARGO RELEASED', tone: 'latch',
  },
  gyro: {
    name: 'NAV GYRO', label: 'Spin up the navigation gyro', hold: 2.8, radius: 2.9,
    stages: [
      { label: 'Unlock the gyro gimbal', hold: 1.2 },
      { label: 'Spin up the navigation gyro', hold: 1.7 },
    ],
    w: 1.15, d: 0.95, h: 1.95,
    done: 'Gyro at speed. Attitude hold is back on the primary ring.',
    toast: 'GYRO ONLINE', tone: 'gyro',
  },
  relay: {
    name: 'RELAY JUNCTION', label: 'Patch the relay junction', hold: 1.9, radius: 3.0,
    stages: [
      { label: 'Patch the relay bank', hold: 1.0 },
      { label: 'Verify the telemetry channel', hold: 1.1 },
    ],
    w: 1.35, d: 0.8, h: 1.8,
    done: 'Relay junction patched. Telemetry is clean end to end.',
    toast: 'TELEMETRY RESTORED', tone: 'relay',
  },
  valve: {
    name: 'BLEED VALVE', label: 'Bleed the coolant manifold', hold: 2.2, radius: 3.0,
    stages: [
      { label: 'Crack the bleed valve', hold: 1.0 },
      { label: 'Bleed the coolant manifold', hold: 1.4 },
    ],
    w: 1.5, d: 0.85, h: 1.6,
    done: 'Manifold bled. Line pressure is back in the green band.',
    toast: 'MANIFOLD BLED', tone: 'valve',
  },
  pump: {
    name: 'BILGE PUMP', label: 'Prime the bilge pump', hold: 2.6, radius: 3.0,
    stages: [
      { label: 'Prime the bilge pump', hold: 1.2 },
      { label: 'Bring the pump up to pressure', hold: 1.5 },
    ],
    w: 1.35, d: 0.9, h: 1.75,
    done: 'Bilge primed and pulling. The sump is falling fast.',
    toast: 'BILGE PUMPING', tone: 'pump',
  },
  beacon: {
    name: 'NAV BEACON', label: 'Raise the navigation beacon', hold: 2.0, radius: 3.0,
    stages: [
      { label: 'Extend the beacon mast', hold: 1.0 },
      { label: 'Light the navigation beacon', hold: 1.1 },
    ],
    w: 0.95, d: 0.95, h: 2.3,
    done: 'Beacon mast extended and lit. Traffic control has us on the scope.',
    toast: 'BEACON LIT', tone: 'beacon',
  },
  // Deck 6 work: a freight winch, worked from the deck rail.
  crane: {
    name: 'CARGO CRANE', label: 'Recover the cargo crane', hold: 2.8, radius: 3.2,
    visual: 'crane',
    stages: [
      { label: 'Unclamp the crane winch', hold: 1.3 },
      { label: 'Recover the crane hook', hold: 1.5 },
    ],
    w: 2.5, d: 1.2, h: 2.5,
    done: 'Crane hook recovered and stowed. The freight rail is clear.',
    toast: 'CARGO CRANE RECOVERED', tone: 'crane',
  },
  // Deck 8 work: needs the coolant cell from Deck 6 before it can run.
  purge: {
    name: 'CORE PURGE', label: 'Run the core purge', hold: 2.6, radius: 3.2,
    visual: 'valve', needsCell: true,
    stages: [
      { label: 'Install the coolant cell', hold: 1.4 },
      { label: 'Run the core purge', hold: 1.5 },
    ],
    w: 1.5, d: 0.85, h: 1.6,
    done: 'Core purge complete. The reflector is back inside its thermal band.',
    toast: 'CORE PURGED', tone: 'purge',
  },
};

// ---------- the shifts ----------
// Three rotations, each with its own deck work and clock. `powered` shifts
// start with the promenade bus already up, so the work is the deck contracts
// rather than the cold-start sequence.
export const SHIFTS = [
  {
    id: 'coldstart',
    code: 'HX-07 · COLD START',
    name: 'COLD START',
    deck: 'DECK 7 · PROMENADE',
    start: 'promenade',
    powered: false,
    limit: 420,
    tag: 'Emergency light on Deck 7. Three minutes to bring the deck up, seven to the window.',
    brief:
      'Deck 7 is on emergency light and the docking tug has seven minutes on its window. Boot the ops console, ' +
      'reset all three deck breakers, then clear this rotation\'s contracted work. The transit lift at the east end ' +
      'reaches every deck, 4 through 10; some rotations send you across the stack. Finish at the airlock.',
  },
  {
    id: 'dockrun',
    code: 'HX-06 · DOCK RUN',
    name: 'DOCK RUN',
    deck: 'DECK 6 · CARGO DOCK',
    start: 'cargo',
    powered: true,
    limit: 330,
    kinds: [
      { kind: 'crane', area: 'cargo' },
      { kind: 'latch', area: 'cargo' },
      { kind: 'relay', area: 'core' },
    ],
    tag: 'Freight deck, hot rail, and a tug waiting on the collar. Five and a half minutes.',
    brief:
      'Deck 7 is already lit; you are starting on the freight deck. Recover the cargo crane and throw the latch ' +
      'on Deck 6, patch the relay bank on Deck 8, then ride back to Deck 7 and cycle the airlock before the tug ' +
      'burns its window. The lift is at the west end of this deck; the clock does not stop for the ride.',
  },
  {
    id: 'coresurvey',
    code: 'HX-08 · CORE SURVEY',
    name: 'CORE SURVEY',
    deck: 'DECK 8 · REACTOR CORE',
    start: 'core',
    powered: true,
    limit: 360,
    cell: true,
    kinds: [
      { kind: 'purge', area: 'core' },
      { kind: 'gyro', area: 'core' },
      { kind: 'valve', area: 'cargo' },
    ],
    tag: 'The reflector is running hot and the spare cell is two decks down.',
    brief:
      'Start on the reactor deck. The core purge needs the coolant cell from the Deck 6 cargo bench, so take the ' +
      'lift down before you can run the rig. The nav gyro is on this deck and the coolant valve is on Deck 6; finish ' +
      'at the Deck 7 airlock. Six minutes, no cargo shortcuts.',
  },
];

export function shiftById(id) {
  return SHIFTS.find((s) => s.id === id) || SHIFTS[0];
}

const OBSTACLE_SPOTS = [
  { x: -28, z: 5.4 }, { x: -18, z: 8.4 }, { x: -10, z: 2.2 },
  { x: 0, z: 8.4 }, { x: 8, z: 0.8 }, { x: 20, z: 2.6 },
  { x: 30, z: 6.2 }, { x: 36, z: -0.6 }, { x: -30, z: -3.2 },
  { x: 2, z: -5.2 }, { x: 16, z: -3.0 }, { x: -13, z: -3.1 },
];

// Optional standing orders, drawn per shift. They only touch the rating: the
// contracted work is always the same, but a clean shift is worth more.
const DIRECTIVES = [
  {
    id: 'contact', label: 'No hazard contact',
    detail: 'Clear the deck without taking steam, arc or coolant damage.',
  },
  {
    id: 'reserve', label: 'Suit above 35%',
    detail: 'Never let suit power fall below thirty-five percent.',
  },
  {
    id: 'selfreliant', label: 'No wall chargers',
    detail: 'Finish the rotation without topping up at a deck charger.',
  },
  {
    id: 'quickboot', label: 'Deck powered in 2:00',
    detail: 'Console booted and all three breakers closed inside two minutes.',
  },
  {
    id: 'onfoot', label: 'Stay on foot',
    detail: 'Finish the rotation without boarding the deck rover.',
  },
];

function shuffle(arr, rng) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function tooClose(x, z, list, dist) {
  return list.some((p) => Math.hypot(p.x - x, p.z - z) < dist);
}

// Contract rigs must never be parked inside a hazard's damage zone: the work
// has to be doable without standing in venting steam or an arc flash.
function hazardClear(x, z, area = 'promenade', margin = 1.4) {
  for (const h of HAZARDS) {
    if ((h.area || 'promenade') !== area) continue;
    if (Math.hypot(x - h.x, z - h.z) < h.radius + margin) return false;
  }
  if (area === 'promenade' && Math.hypot(x - INCIDENT.x, z - INCIDENT.z) < INCIDENT.radius + margin) return false;
  return true;
}

function staticClear(x, z) {
  const fixed = [
    ...CRATES, ...BENCHES, ...PLANTERS, WORKBENCH, CART, CREW,
    { x: CONSOLE.x, z: CONSOLE.z, w: 3.6, d: 1.4 },
    { x: COMMS.x, z: COMMS.z, w: 1.4, d: 2.3 },
    { x: CLAMP.x, z: CLAMP.z, w: 2.2, d: 1.2 },
    { x: ROVER_START.x, z: ROVER_START.z, w: 3.2, d: 2.4 },
    { x: AIRLOCK.x, z: AIRLOCK.z, w: 2, d: 4 },
  ];
  for (const c of fixed) {
    const hw = (c.w || 2) / 2 + 1.0;
    const hd = (c.d || 2) / 2 + 1.0;
    if (Math.abs(x - c.x) < hw && Math.abs(z - c.z) < hd) return false;
  }
  if (z < -7.2 && z > -11) return false; // under the gantry service strip
  for (const h of HAZARDS) {
    if (Math.hypot(x - h.x, z - h.z) < h.radius + 1.5) return false;
  }
  if (Math.hypot(x - INCIDENT.x, z - INCIDENT.z) < INCIDENT.radius + 1.4) return false;
  for (const s of GANTRY.stairs) {
    if (x > s.x0 - 1.4 && x < s.x1 + 1.4 && z > s.z0 - 1.2 && z < s.z1 + 1.2) return false;
  }
  for (const l of GANTRY.ladders) {
    if (Math.hypot(x - l.x, z - l.z) < 2.4) return false;
  }
  return true;
}

export function generateShift(seed = Date.now(), missionId = 'coldstart') {
  const mission = shiftById(missionId);
  const rng = mulberry32((seed >>> 0) || 1);
  const theme = THEMES[Math.floor(rng() * THEMES.length)];

  let picks;
  if (mission.kinds) {
    picks = mission.kinds.map((k) => ({ ...k }));
  } else {
    // Always at least one portable rig, so every cold start uses the gantry.
    const newPick = shuffle(NEW_KINDS, rng).slice(0, rng() < 0.55 ? 2 : 1);
    const fixedPick = shuffle(FIXED_KINDS, rng).slice(0, 3 - newPick.length);
    picks = shuffle([...newPick, ...fixedPick], rng).map((kind) => ({ kind, area: 'promenade' }));
  }

  const sockets = shuffle([
    ...FLOOR_SOCKETS.filter((s) => hazardClear(s.x, s.z)),
    ...GANTRY_SOCKETS,
  ], rng);
  const gantrySockets = sockets.filter((s) => s.zone === 'gantry');
  const usedSockets = [];
  let forcedGantry = true;
  const props = [];
  const tasks = [];

  for (const pick of picks) {
    const kindId = pick.kind;
    const def = KIND[kindId];
    const area = pick.area || 'promenade';
    // Fixed rigs only exist on the promenade; elsewhere every contract gets a
    // socket from its deck's standing room.
    if (FIXED_KINDS.includes(kindId) && area === 'promenade') {
      tasks.push({
        id: kindId, kind: kindId, name: def.name, label: def.label,
        hold: def.hold, radius: def.radius, x: def.x, z: def.z, y: def.y,
        stages: def.stages, area,
        fixed: true, doneText: def.done, toast: def.toast,
      });
      continue;
    }

    let socket;
    if (area !== 'promenade') {
      const options = shuffle(AREA_SOCKETS[area] || [], rng).filter(
        (s) => hazardClear(s.x, s.z, area) && !tooClose(s.x, s.z, usedSockets, 2.8),
      );
      socket = options[0] || (AREA_SOCKETS[area] || [])[0];
    } else if (forcedGantry && gantrySockets.length) {
      socket = gantrySockets.find((s) => !usedSockets.includes(s)) || gantrySockets[0];
      forcedGantry = false;
    } else {
      socket = sockets.find((s) => !usedSockets.includes(s) && !usedSockets.some((u) => Math.hypot(u.x - s.x, u.z - s.z) < 2.8));
    }
    if (!socket && area === 'promenade') socket = sockets.find((s) => !usedSockets.includes(s)) || sockets[0];
    if (!socket) continue;
    usedSockets.push(socket);
    const rot = socket.zone === 'gantry' ? 0 : (area === 'promenade' ? (socket.z > 2 ? Math.PI : 0) : (socket.rot || 0));
    const sy = socket.y || 0;
    props.push({
      id: kindId, kind: kindId, visual: def.visual || kindId, area,
      x: socket.x, z: socket.z, y: sy, rot,
      w: def.w, d: def.d, h: def.h, socket: socket.id,
    });
    tasks.push({
      id: kindId, kind: kindId, name: def.name, label: def.label,
      hold: def.hold, radius: def.radius, x: socket.x, z: socket.z, y: sy,
      w: def.w, d: def.d, h: def.h, rot, socket: socket.id, area,
      stages: def.stages, needsCell: !!def.needsCell,
      doneText: def.done, toast: def.toast,
    });
  }

  // Cargo pods that were left out for the next rotation. They move each shift.
  const obstacles = [];
  if (picks.some((p) => (p.area || 'promenade') === 'promenade')) {
    const freeSpots = shuffle(OBSTACLE_SPOTS, rng).filter((p) => {
      if (!staticClear(p.x, p.z)) return false;
      if (tooClose(p.x, p.z, usedSockets, 3.2)) return false;
      return true;
    });
    const podCount = 2 + (rng() < 0.6 ? 1 : 0);
    for (const spot of freeSpots.slice(0, podCount)) {
      obstacles.push({
        x: spot.x, z: spot.z,
        w: 1.45 + rng() * 0.55,
        d: 1.1 + rng() * 0.4,
        h: 0.95 + rng() * 0.55,
        rot: (rng() - 0.5) * 0.8,
      });
    }
  }
  for (const area of ['cargo', 'core']) {
    if (!picks.some((p) => p.area === area)) continue;
    const spots = shuffle(AREA_OBSTACLES[area] || [], rng).slice(0, 2);
    for (const spot of spots) {
      obstacles.push({
        area,
        x: spot.x, z: spot.z,
        w: 1.45 + rng() * 0.5,
        d: 1.1 + rng() * 0.35,
        h: 0.95 + rng() * 0.5,
        rot: (rng() - 0.5) * 0.8,
      });
    }
  }

  const power = {
    id: 'power', kind: 'power', name: 'OPS CONSOLE', label: 'Boot the operations console',
    hold: 1.4, radius: 3.6, x: CONSOLE.x, z: CONSOLE.z, y: 0, area: 'promenade',
  };
  const breakers = {
    id: 'breakers', kind: 'breakers', name: 'DECK BREAKERS', label: 'Reset the deck breakers',
    hold: 1.6, radius: 2.8, x: BREAKERS[1].x, z: BREAKERS[1].z, y: 0, area: 'promenade',
  };
  const airlock = {
    id: 'airlock', kind: 'airlock', name: 'AIRLOCK', label: 'Cycle the docking airlock',
    hold: 2.6, radius: 3.8, x: AIRLOCK.x, z: AIRLOCK.z, y: 0, area: 'promenade',
  };

  // Drawn last so the deck layout for a given seed stays stable.
  const directives = shuffle(DIRECTIVES, rng).slice(0, 2);

  return {
    seed: seed >>> 0,
    theme,
    mission,
    startArea: mission.start,
    spawn: mission.start === 'promenade' ? { ...SPAWN } : { ...AREAS[mission.start].lift.spawn },
    cell: mission.cell ? { ...CELL } : null,
    tasks: [power, breakers, ...tasks, airlock],
    optionals: tasks,
    props,
    obstacles,
    directives,
    socketsUsed: usedSockets.map((s) => s.id),
  };
}
