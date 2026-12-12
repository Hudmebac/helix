// Colonists: pavement walking, signal crossings, routines, health and reactions.

import { FIRST_NAMES, LAST_NAMES } from './config.js';
import { clamp, pick, range, dist } from './util.js';

const SHIRTS = [0x6f8fa8, 0xa8705f, 0x6f9468, 0x9b8a5f, 0x7d7396, 0xa89a6d, 0x5f7fa0, 0x9c6478,
  0x5aa0a8, 0x8a8f6a, 0xb08a94, 0x5f6f9c];
const PANTS = [0x2b3038, 0x3a3630, 0x2d3a44, 0x413a33, 0x343a42];
const SKIN = [0xc79a76, 0x8a5f3f, 0xe0b891, 0x6b4630, 0xb98a63, 0xd8b08c];

const SHIFT = {
  day: { start: 8, end: 17 },
  evening: { start: 14, end: 22 },
  night: { start: 22, end: 6 },
};

let nextNpcId = 1;

export function makeNPC(city, rng, id) {
  const homes = city.buildings.filter((b) => b.kind === 'house' || b.kind === 'habitat' || (b.kind === 'block' && b.h < 22));
  const jobs = city.buildings.filter((b) => b.shop || b.kind === 'tower' || b.kind === 'warehouse' || b.kind === 'industrial');
  const social = city.buildings.filter((b) => b.shop && ['food', 'general'].includes(b.shop.category));
  if (!homes.length) return null;
  const home = pick(rng, homes);
  const work = jobs.length ? pick(rng, jobs) : home;
  const shiftKey = rng() < 0.22 ? 'evening' : rng() < 0.1 ? 'night' : 'day';
  return {
    id,
    name: `${pick(rng, FIRST_NAMES)} ${pick(rng, LAST_NAMES)}`,
    occupation: work.shop ? 'Retail Crew' : work.kind === 'industrial' ? 'Fab Operator' : work.kind === 'warehouse' ? 'Cargo Handler' : 'Deck Crew',
    shift: shiftKey,
    offset: Math.round(range(rng, -40, 40)),
    personality: { lawful: range(rng, 0.15, 0.95), nerve: range(rng, 0.1, 0.9) },
    opinion: Math.round(range(rng, -10, 16)),
    memories: [],
    home,
    work,
    hangout: social.length ? pick(rng, social) : home,
    building: home,
    dest: home,
    segKey: 'home',
    trip: null,
    route: null,
    routeIdx: 0,
    waitTime: 0,
    crossing: false,
    x: home.door.x,
    z: home.door.z,
    heading: rng() * Math.PI * 2,
    speed: range(rng, 1.3, 1.8),
    hp: 100,
    down: false,
    fleeing: 0,
    fighting: 0,
    attackCd: 0,
    shirt: pick(rng, SHIRTS),
    pants: pick(rng, PANTS),
    skin: pick(rng, SKIN),
  };
}

export function createNPCs(city, net, rng, count) {
  const npcs = [];
  for (let i = 0; i < count; i++) {
    const n = makeNPC(city, rng, nextNpcId++);
    if (n) npcs.push(n);
  }
  return npcs;
}

export function spawnCitizen(game, count = 1) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const n = makeNPC(game.city, game.rng, nextNpcId++);
    if (n) {
      game.npcs.push(n);
      out.push(n);
    }
  }
  return out;
}

export function segmentFor(npc, minute) {
  const m = ((minute + npc.offset) % 1440 + 1440) % 1440;
  const s = SHIFT[npc.shift] || SHIFT.day;
  const workStart = s.start * 60;
  const workEnd = s.end * 60;
  if (npc.shift === 'night') {
    if (m < 330) return 'work';
    if (m < 420) return 'social';
    if (m < 780) return 'home';
    if (m < 840) return 'errand';
    if (m < 1260) return 'home';
    return 'work';
  }
  if (m < workStart - 60) return 'home';
  if (m < workStart) return 'morning';
  if (m < workEnd) return 'work';
  if (m < workEnd + 90) return 'errand';
  if (m < 1290 && m > 1080) return 'social';
  return 'home';
}

function destinationFor(npc, seg) {
  switch (seg) {
    case 'work': return npc.work || npc.home;
    case 'morning': return npc.hangout || npc.work || npc.home;
    case 'errand': return npc.hangout || npc.home;
    case 'social': return npc.hangout || npc.home;
    default: return npc.home;
  }
}

// Build a waypoint route that stays on pavements and crosses at signalised zebras.
function buildRoute(net, npc, target) {
  const fromNode = npc.building ? npc.building.node : net.nearestNode(npc.x, npc.z).node.id;
  const path = net.findPath(fromNode, target.node);
  const pts = [];
  if (!path) return [{ x: target.door.x, z: target.door.z }];

  let side = 1;
  for (const step of path.steps) {
    const edge = net.edges[step.edge];
    const off = net.pavementOffset(edge, side);
    const stride = edge.length < 12 ? 4 : 9;
    for (let d = 0; d <= edge.length + 0.01; d += stride) {
      const p = net.lanePoint(step.edge, step.dir, Math.min(d, edge.length), off);
      pts.push({ x: p.x, z: p.z });
    }
    const node = net.nodes[step.to];
    // Some colonists cross to the other pavement at the junction, on the signal.
    if (node.lights && Math.random() < 0.42) {
      const cross = net.crossingAt(node, step.edge, step.dir);
      pts.push({ x: cross.a.x, z: cross.a.z, cross: true, axis: cross.axis, node });
      pts.push({ x: cross.b.x, z: cross.b.z });
      side = -side;
    }
  }

  // Final approach: if the door is across the road, use the nearest crossing.
  pts.push({ x: target.door.x, z: target.door.z, door: true });
  return pts;
}

export function updateNPC(npc, dt, game) {
  if (npc.down) return;
  const net = game.net;

  if (npc.attackCd > 0) npc.attackCd -= dt;
  if (npc.fleeing > 0) npc.fleeing -= dt;
  if (npc.fighting > 0) npc.fighting -= dt;

  if (npc.fleeing > 0) {
    const dx = npc.x - game.player.x;
    const dz = npc.z - game.player.z;
    const l = Math.hypot(dx, dz) || 1;
    const nx = npc.x + (dx / l) * 5.2 * dt;
    const nz = npc.z + (dz / l) * 5.2 * dt;
    if (!game.blockedAt(nx, nz, 0.3)) {
      npc.x = nx;
      npc.z = nz;
    }
    npc.heading = Math.atan2(-dx, -dz);
    npc.trip = null;
    npc.route = null;
    return;
  }
  if (npc.fighting > 0) {
    const dx = game.player.x - npc.x;
    const dz = game.player.z - npc.z;
    const d = Math.hypot(dx, dz) || 1;
    npc.heading = Math.atan2(dx, dz);
    if (d > 1.6) {
      const nx = npc.x + (dx / d) * 3.2 * dt;
      const nz = npc.z + (dz / d) * 3.2 * dt;
      if (!game.blockedAt(nx, nz, 0.3)) {
        npc.x = nx;
        npc.z = nz;
      }
    } else if (npc.attackCd <= 0) {
      npc.attackCd = 1.4;
      game.damagePlayer(5 + Math.random() * 5, npc.name);
    }
    npc.trip = null;
    npc.route = null;
    return;
  }

  const seg = segmentFor(npc, game.clockMinutes);
  if (seg !== npc.segKey) {
    npc.segKey = seg;
    npc.dest = destinationFor(npc, seg);
    npc.trip = null;
    npc.route = null;
  }

  if (!npc.route && npc.building !== npc.dest) {
    npc.route = buildRoute(net, npc, npc.dest);
    npc.routeIdx = 0;
    npc.building = null;
    npc.crossing = false;
  }
  const route = npc.route;
  if (!route) return;

  if (npc.routeIdx >= route.length) {
    npc.building = npc.dest;
    npc.x = npc.dest.door.x;
    npc.z = npc.dest.door.z;
    npc.route = null;
    npc.crossing = false;
    return;
  }

  const wp = route[npc.routeIdx];

  // Wait at the kerb for the signal.
  if (wp.cross && !net.pedClear(wp.node, wp.axis)) {
    npc.crossing = true;
    npc.waitTime += dt;
    npc.heading = Math.atan2(wp.x - npc.x, wp.z - npc.z);
    if (npc.waitTime < 11) return; // jaywalk after a long wait
  } else {
    npc.crossing = false;
    npc.waitTime = 0;
  }

  const dx = wp.x - npc.x;
  const dz = wp.z - npc.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.55) {
    npc.routeIdx++;
    npc.crossing = false;
    npc.waitTime = 0;
    return;
  }
  npc.heading = Math.atan2(dx, dz);
  const step = Math.min(d, npc.speed * dt);
  npc.x += (dx / d) * step;
  npc.z += (dz / d) * step;
}

export function remember(npc, game, text, weight) {
  npc.memories.unshift({ text, day: game.day, time: Math.round(game.clockMinutes) });
  if (npc.memories.length > 8) npc.memories.pop();
  npc.opinion = clamp(npc.opinion + weight, -100, 100);
}

export function nearestNPC(game, x, z, maxDist = 3.2) {
  let best = null;
  let bd = maxDist;
  for (const npc of game.npcs) {
    if (npc.down || npc.building) continue;
    const d = dist(x, z, npc.x, npc.z);
    if (d < bd) {
      bd = d;
      best = npc;
    }
  }
  return best;
}
