// Citizens: identity, routine, movement, memory and opinion.

import { FIRST_NAMES, LAST_NAMES } from './config.js';
import { findPath, nearestNode } from './world.js';
import { clamp, pick, range, dist } from './util.js';

const SHIRTS = [
  '#7fa8c0', '#c08a7f', '#8fb08a', '#b0a17f', '#9a92b8', '#c0b087',
  '#7f9ac0', '#b87f9a', '#8a9a7f', '#c09a9a', '#6f8f9f', '#a8a08a',
];

const OCCUPATION_SHIFTS = {
  Analyst: 'day', 'Account Manager': 'day', 'Office Worker': 'day', Recruiter: 'day',
  Barista: 'day', 'Retail Clerk': 'day', Nurse: 'evening', Courier: 'day',
  Mechanic: 'day', Teacher: 'day', Driver: 'evening', 'Line Cook': 'evening',
  Groundskeeper: 'day', 'Private Chef': 'evening', Stockist: 'night',
  'Stall Keeper': 'day', Waiter: 'evening', Bartender: 'evening',
  Promoter: 'evening', Salesperson: 'day', 'Forklift Operator': 'day',
  'Dock Hand': 'night', 'Assembly Worker': 'day', 'Shift Supervisor': 'evening',
  Dispatcher: 'night',
};

export function createNPCs(world, rng, count) {
  const homes = world.buildings.filter((b) => b.homes > 0);
  const jobs = world.buildings.filter((b) => b.jobs && b.jobs.length > 0);
  const socials = world.buildings.filter((b) =>
    ['bar', 'restaurant', 'club', 'cafe', 'park', 'market'].includes(b.type));
  const shops = world.buildings.filter((b) => ['shop', 'market', 'cafe'].includes(b.type));
  const cafes = world.buildings.filter((b) => ['cafe', 'market'].includes(b.type));

  const npcs = [];
  if (!homes.length) return npcs;

  for (let i = 0; i < count; i++) {
    const home = pick(rng, homes);
    const work = jobs.length ? pick(rng, jobs) : null;
    const occupation = work ? pick(rng, work.jobs) : 'Resident';
    const shift = OCCUPATION_SHIFTS[occupation] || 'day';

    const npc = {
      id: i + 1,
      name: `${pick(rng, FIRST_NAMES)} ${pick(rng, LAST_NAMES)}`,
      occupation,
      shift,
      offset: Math.round(range(rng, -45, 45)),
      personality: {
        lawful: range(rng, 0.15, 0.95),
        sociable: range(rng, 0.2, 0.95),
        nerve: range(rng, 0.1, 0.9),
      },
      opinion: Math.round(range(rng, -12, 18)),
      memories: [],
      home,
      work,
      hangout: socials.length ? pick(rng, socials) : home,
      shop: shops.length ? pick(rng, shops) : home,
      cafe: cafes.length ? pick(rng, cafes) : home,
      building: home,
      dest: home,
      segKey: 'home',
      trip: null,
      x: home.door.x,
      y: home.door.y,
      heading: rng() * Math.PI * 2,
      speed: range(rng, 46, 64),
      phase: rng() * Math.PI * 2,
      shirt: pick(rng, SHIRTS),
      hair: pick(rng, ['#2b2320', '#4a3527', '#8a6a44', '#1c1c1e', '#6a5540']),
    };
    npcs.push(npc);
  }
  return npcs;
}

export function segmentFor(npc, minuteOfDay) {
  const m = ((minuteOfDay + npc.offset) % 1440 + 1440) % 1440;
  if (npc.shift === 'night') {
    if (m < 300) return 'work';
    if (m < 420) return 'social';
    if (m < 780) return 'home';
    if (m < 840) return 'errand';
    if (m < 1140) return 'home';
    if (m < 1200) return 'errand';
    if (m < 1260) return 'social';
    return 'work';
  }
  if (npc.shift === 'evening') {
    if (m < 480) return 'home';
    if (m < 540) return 'errand';
    if (m < 720) return 'social';
    if (m < 1320) return 'work';
    if (m < 1380) return 'social';
    return 'home';
  }
  if (m < 420) return 'home';
  if (m < 480) return 'morning';
  if (m < 1020) return 'work';
  if (m < 1110) return 'errand';
  if (m < 1290) return 'social';
  return 'home';
}

function resolveDest(npc, seg) {
  switch (seg) {
    case 'work': return npc.work || npc.hangout || npc.home;
    case 'morning': return npc.cafe || npc.work || npc.home;
    case 'errand': return npc.shop || npc.hangout || npc.home;
    case 'social': return npc.hangout || npc.home;
    default: return npc.home;
  }
}

function planTrip(npc, world, target) {
  const startNode = npc.building ? npc.building.node : nearestNode(world, npc.x, npc.y);
  const path = findPath(world, startNode, target.node) || [startNode];
  const points = [];
  if (npc.building) points.push({ x: npc.building.access.x, y: npc.building.access.y });
  for (const idx of path) {
    const n = world.nodes[idx];
    points.push({ x: n.x, y: n.y });
  }
  points.push({ x: target.access.x, y: target.access.y });
  points.push({ x: target.door.x, y: target.door.y });

  // Drop a duplicate leading waypoint if we are already on it.
  if (points.length > 1 && dist(points[0].x, points[0].y, npc.x, npc.y) < 12) points.shift();

  npc.trip = { points, idx: 0, target, startedAt: 0 };
  npc.building = null;
}

export function updateNPC(npc, dt, game) {
  const seg = segmentFor(npc, game.minuteOfDay);
  if (seg !== npc.segKey) {
    npc.segKey = seg;
    npc.dest = resolveDest(npc, seg);
  }
  if (!npc.dest) npc.dest = npc.home;

  if (npc.building !== npc.dest && !npc.trip) {
    planTrip(npc, game.world, npc.dest);
  }

  const trip = npc.trip;
  if (!trip) return;

  const wp = trip.points[trip.idx];
  if (!wp) {
    arrive(npc, trip);
    return;
  }
  const dx = wp.x - npc.x;
  const dy = wp.y - npc.y;
  const d = Math.hypot(dx, dy);
  if (d < 7) {
    trip.idx++;
    if (trip.idx >= trip.points.length) arrive(npc, trip);
    return;
  }
  const step = Math.min(d, npc.speed * dt);
  npc.x += (dx / d) * step;
  npc.y += (dy / d) * step;
  npc.heading = Math.atan2(dy, dx);
}

function arrive(npc, trip) {
  npc.building = trip.target;
  npc.dest = trip.target;
  npc.trip = null;
  npc.x = trip.target.door.x;
  npc.y = trip.target.door.y;
}

export function remember(npc, game, text, weight, tone = 'dim') {
  npc.memories.unshift({ text, day: game.day, time: game.clockMinutes, tone });
  if (npc.memories.length > 10) npc.memories.pop();
  npc.opinion = clamp(npc.opinion + weight, -100, 100);
}

export function isOutside(npc) {
  return !npc.building;
}

export function npcAt(x, y, game, maxDist = 90) {
  let best = null;
  let bestD = maxDist;
  for (const npc of game.npcs) {
    if (!npc.building) continue; // talk to people at their destinations
    const d = dist(x, y, npc.x, npc.y);
    if (d < bestD) {
      bestD = d;
      best = npc;
    }
  }
  return best;
}
