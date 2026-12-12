// Citizens: routine, path finding along the road graph, health and reactions.

import { FIRST_NAMES, LAST_NAMES } from './config.js';
import { clamp, pick, range, dist, angleLerp } from './util.js';

const SHIRTS = [0x6f8fa8, 0xa8705f, 0x6f9468, 0x9b8a5f, 0x7d7396, 0xa89a6d, 0x5f7fa0, 0x9c6478];
const PANTS = [0x2b3038, 0x3a3630, 0x2d3a44, 0x413a33];
const SKIN = [0xc79a76, 0x8a5f3f, 0xe0b891, 0x6b4630, 0xb98a63];

const SHIFT = {
  day: { start: 8, end: 17 },
  evening: { start: 14, end: 22 },
  night: { start: 22, end: 6 },
};

export function createNPCs(city, net, rng, count) {
  const homes = city.buildings.filter((b) => b.kind === 'house' || (b.kind === 'block' && b.h < 22));
  const jobs = city.buildings.filter((b) => b.shop || b.kind === 'tower' || b.kind === 'warehouse');
  const social = city.buildings.filter((b) => b.shop && ['food', 'general'].includes(b.shop.category));
  const npcs = [];
  if (!homes.length) return npcs;

  for (let i = 0; i < count; i++) {
    const home = pick(rng, homes);
    const work = jobs.length ? pick(rng, jobs) : home;
    const shiftKey = rng() < 0.22 ? 'evening' : rng() < 0.1 ? 'night' : 'day';
    const npc = {
      id: i + 1,
      name: `${pick(rng, FIRST_NAMES)} ${pick(rng, LAST_NAMES)}`,
      occupation: work.shop ? 'Shop Assistant' : work.kind === 'warehouse' ? 'Dock Worker' : 'Office Worker',
      shift: shiftKey,
      offset: Math.round(range(rng, -40, 40)),
      personality: {
        lawful: range(rng, 0.15, 0.95),
        nerve: range(rng, 0.1, 0.9),
      },
      opinion: Math.round(range(rng, -10, 16)),
      memories: [],
      home,
      work,
      hangout: social.length ? pick(rng, social) : home,
      building: home,
      dest: home,
      segKey: 'home',
      trip: null,
      x: home.door.x,
      z: home.door.z,
      heading: rng() * Math.PI * 2,
      speed: range(rng, 1.35, 1.9),
      hp: 100,
      down: false,
      fleeing: 0,
      fighting: 0,
      attackCd: 0,
      shirt: pick(rng, SHIRTS),
      pants: pick(rng, PANTS),
      skin: pick(rng, SKIN),
    };
    npcs.push(npc);
  }
  return npcs;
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

function planTrip(npc, net, target) {
  const from = npc.building ? npc.building.node : net.nearestNode(npc.x, npc.z).node.id;
  const path = net.findPath(from, target.node);
  npc.trip = {
    steps: path ? path.steps : [],
    idx: 0,
    dist: 0,
    phase: 'walk',
    target,
  };
  npc.building = null;
}

function stepStart(net, step) {
  const edge = net.edges[step.edge];
  return step.dir === 0 ? edge.pts[0] : edge.pts[edge.pts.length - 1];
}

export function updateNPC(npc, dt, game) {
  if (npc.down) return;
  const net = game.net;

  if (npc.attackCd > 0) npc.attackCd -= dt;
  if (npc.fleeing > 0) npc.fleeing -= dt;
  if (npc.fighting > 0) npc.fighting -= dt;

  // reactive states override the routine
  if (npc.fleeing > 0) {
    const dx = npc.x - game.player.x;
    const dz = npc.z - game.player.z;
    const l = Math.hypot(dx, dz) || 1;
    npc.x += (dx / l) * 5.6 * dt;
    npc.z += (dz / l) * 5.6 * dt;
    npc.heading = Math.atan2(-dx, -dz);
    npc.trip = null;
    return;
  }
  if (npc.fighting > 0) {
    const dx = game.player.x - npc.x;
    const dz = game.player.z - npc.z;
    const d = Math.hypot(dx, dz) || 1;
    npc.heading = Math.atan2(dx, dz);
    if (d > 1.6) {
      npc.x += (dx / d) * 3.4 * dt;
      npc.z += (dz / d) * 3.4 * dt;
    } else if (npc.attackCd <= 0) {
      npc.attackCd = 1.4;
      game.damagePlayer(5 + Math.random() * 5, npc.name);
    }
    npc.trip = null;
    return;
  }

  const seg = segmentFor(npc, game.clockMinutes);
  if (seg !== npc.segKey) {
    npc.segKey = seg;
    npc.dest = destinationFor(npc, seg);
  }

  if (!npc.trip && npc.building !== npc.dest) {
    planTrip(npc, net, npc.dest);
  }
  const trip = npc.trip;
  if (!trip) return;

  if (trip.phase === 'walk') {
    if (trip.idx >= trip.steps.length) {
      trip.phase = 'door';
    } else {
      const step = trip.steps[trip.idx];
      const edge = net.edges[step.edge];
      if (trip.dist === 0) {
        const start = stepStart(net, step);
        const d = dist(npc.x, npc.z, start.x, start.z);
        if (d > 3) {
          const dx = start.x - npc.x;
          const dz = start.z - npc.z;
          npc.heading = Math.atan2(dx, dz);
          npc.x += (dx / d) * npc.speed * dt;
          npc.z += (dz / d) * npc.speed * dt;
          return;
        }
      }
      trip.dist += npc.speed * dt;
      const offset = edge.width / 2 + (edge.spec.pavement || 1) * 0.5;
      const p = net.lanePoint(step.edge, step.dir, Math.min(trip.dist, edge.length), offset);
      npc.x = p.x;
      npc.z = p.z;
      npc.heading = Math.atan2(p.tx, p.tz);
      if (trip.dist >= edge.length) {
        trip.idx++;
        trip.dist = 0;
      }
      return;
    }
  }

  if (trip.phase === 'door') {
    const dx = trip.target.door.x - npc.x;
    const dz = trip.target.door.z - npc.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.4) {
      npc.building = trip.target;
      npc.dest = trip.target;
      npc.x = trip.target.door.x;
      npc.z = trip.target.door.z;
      npc.trip = null;
      return;
    }
    npc.heading = Math.atan2(dx, dz);
    npc.x += (dx / d) * npc.speed * dt;
    npc.z += (dz / d) * npc.speed * dt;
  }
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
