// Vehicles: rarity, arcade physics in the XZ plane, lane-following traffic, police.

import { clamp, angleLerp, pick } from './util.js';

export const VEHICLE_TYPES = {
  hatch: { label: 'Hatchback', accel: 11, max: 30, turn: 2.5, len: 3.9, wid: 1.75, height: 1.3, value: 7200, rarity: 'common', colors: [0xb8bec6, 0x7d3b3b, 0x3a5566, 0x5c6a4a] },
  sedan: { label: 'Sedan', accel: 12, max: 33, turn: 2.3, len: 4.5, wid: 1.85, height: 1.35, value: 13400, rarity: 'common', colors: [0xc9cfd6, 0x2c3a48, 0x6f2f34, 0x33473c, 0x8d8878] },
  taxi: { label: 'Deck Taxi', accel: 11.5, max: 31, turn: 2.3, len: 4.6, wid: 1.9, height: 1.4, value: 16800, rarity: 'uncommon', colors: [0xe8c34a] },
  suv: { label: 'SUV', accel: 9.5, max: 28, turn: 1.95, len: 5.0, wid: 2.05, height: 1.75, value: 33600, rarity: 'uncommon', colors: [0x2f3438, 0x5a4a3a, 0x3b4a58, 0x6b6b66] },
  van: { label: 'Cargo Van', accel: 8, max: 25, turn: 1.8, len: 5.6, wid: 2.1, height: 2.1, value: 25800, rarity: 'common', colors: [0xc2c6c9, 0x3f4a52, 0x7a6a4a] },
  scooter: { label: 'Station Scooter', bike: true, accel: 13, max: 27, turn: 3.1, len: 2.0, wid: 0.72, height: 1.45, value: 4200, rarity: 'common', colors: [0xd8dee4, 0x2f6f8a, 0x8a5a3a, 0x3a3f45] },
  motorbike: { label: 'Deck Bike', bike: true, accel: 16, max: 38, turn: 3.0, len: 2.1, wid: 0.78, height: 1.5, value: 18500, rarity: 'uncommon', colors: [0x2a2f36, 0xb04a3a, 0x2f5f8a, 0xc9a13a] },
  sports: { label: 'Sports Coupe', accel: 17, max: 47, turn: 2.7, len: 4.4, wid: 1.9, height: 1.15, value: 82000, rarity: 'rare', colors: [0xc8323c, 0x1f4f8a, 0xd8a12a, 0x2a2a2e] },
  sportbike: { label: 'Falcon Sport Bike', bike: true, accel: 19, max: 48, turn: 3.2, len: 2.15, wid: 0.8, height: 1.55, value: 46000, rarity: 'rare', colors: [0xd03a3a, 0x2a6fd0, 0xf0c040, 0x1c1f24] },
  luxury: { label: 'Luxury Sedan', accel: 14, max: 39, turn: 2.2, len: 5.0, wid: 2.0, height: 1.42, value: 148000, rarity: 'exotic', colors: [0x0f1216, 0x3a3f47, 0x5a5147] },
  police: { label: 'Security Cruiser', accel: 14, max: 38, turn: 2.4, len: 4.7, wid: 1.95, height: 1.5, value: 0, rarity: 'common', colors: [0x1a2733] },
};

export const SPAWN_WEIGHTS = {
  hatch: 22, sedan: 24, taxi: 7, suv: 12, van: 9,
  scooter: 9, motorbike: 6,
  sports: 3, sportbike: 2,
  luxury: 1,
};

export function pickVehicleType(rng, opts = {}) {
  const allowRare = !!opts.allowRare;
  const entries = Object.entries(SPAWN_WEIGHTS).filter(([type]) => {
    const r = VEHICLE_TYPES[type].rarity;
    if (!allowRare && (r === 'rare' || r === 'exotic')) return false;
    return true;
  });
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let roll = rng() * total;
  for (const [type, w] of entries) {
    roll -= w;
    if (roll <= 0) return type;
  }
  return 'sedan';
}

export function createVehicle(type, x, z, opts = {}) {
  const spec = VEHICLE_TYPES[type] || VEHICLE_TYPES.sedan;
  return {
    id: opts.id || Math.floor(Math.random() * 1e9),
    type,
    spec,
    label: spec.label,
    bike: !!spec.bike,
    color: opts.color ?? pick(Math.random, spec.colors),
    x,
    z,
    heading: opts.heading ?? 0,
    speed: 0,
    damage: 0,
    stolen: false,
    owner: opts.owner || 'player',
    plate: opts.plate || randomPlate(),
    parked: true,
    skid: 0,
  };
}

export function randomPlate() {
  const L = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  return `${L[Math.floor(Math.random() * L.length)]}${L[Math.floor(Math.random() * L.length)]}${L[Math.floor(Math.random() * L.length)]}-${Math.floor(1000 + Math.random() * 8999)}`;
}

export function updateVehiclePhysics(v, dt, input, game) {
  const s = v.spec;
  const throttle = input.throttle || 0;
  v.speed += throttle * s.accel * dt;
  if (input.brake) v.speed *= Math.pow(0.06, dt);
  else if (!throttle) v.speed *= Math.pow(0.55, dt);
  v.speed *= Math.pow(0.985, dt);
  const max = s.max * (1 - v.damage * 0.4);
  v.speed = clamp(v.speed, -max * 0.4, max);
  if (Math.abs(v.speed) < 0.15 && !throttle) v.speed = 0;

  const grip = clamp(Math.abs(v.speed) / 12, 0, 1);
  v.heading += (input.steer || 0) * s.turn * dt * grip * (v.speed < 0 ? -1 : 1);

  const nx = v.x + Math.sin(v.heading) * v.speed * dt;
  const nz = v.z + Math.cos(v.heading) * v.speed * dt;

  const hit = game.blockedAt(nx, nz, 0.85);
  if (hit) {
    const impact = Math.min(1, Math.abs(v.speed) / s.max);
    v.damage = clamp(v.damage + impact * 0.22, 0, 1);
    v.speed *= -0.14;
    game.onCrash(v, impact, hit);
  } else {
    v.x = nx;
    v.z = nz;
    // riding over the kerb is not a crash, but it does slow bikes down
    if (v.bike && Math.abs(v.speed) > 12) v.speed *= Math.pow(0.995, dt * 60);
  }
}

// ---------- ambient traffic ----------

export function createTraffic(net, rng, count) {
  const cars = [];
  for (let i = 0; i < count; i++) {
    const edge = pick(rng, net.edges);
    const dir = edge.oneWay ? 0 : (rng() < 0.5 ? 0 : 1);
    const type = pickVehicleType(rng, { allowRare: false });
    const spec = VEHICLE_TYPES[type];
    cars.push({
      type,
      spec,
      color: pick(rng, spec.colors),
      edge: edge.id,
      dir,
      dist: rng() * edge.length,
      baseSpeed: spec.max * (0.42 + rng() * 0.25),
      speed: spec.max * 0.4,
      x: 0,
      z: 0,
      heading: 0,
      stopped: false,
    });
  }
  for (const car of cars) positionTraffic(car, net);
  return cars;
}

function positionTraffic(car, net) {
  const edge = net.edges[car.edge];
  const offset = net.laneOffsetFor(edge, car.dir);
  const p = net.lanePoint(car.edge, car.dir, car.dist, offset);
  car.x = p.x;
  car.z = p.z;
  car.heading = Math.atan2(p.tx, p.tz);
}

export function updateTraffic(car, dt, net, rng) {
  const edge = net.edges[car.edge];
  const remaining = edge.length - car.dist;
  const endNode = net.nodes[car.dir === 0 ? edge.b : edge.a];
  const axis = net.axisAtNode(car.edge, car.dir);
  const green = net.isGreen(endNode, axis);

  if (!green && remaining < 14) {
    car.stopped = true;
  } else if (green && remaining < 16) {
    car.stopped = false;
  }

  const target = car.stopped ? 0 : car.baseSpeed * (remaining < 30 ? 0.65 : 1);
  car.speed += (target - car.speed) * Math.min(1, dt * 2.4);
  car.dist += car.speed * dt;

  if (car.dist >= edge.length) {
    const node = endNode;
    const next = net.nextAt(node, car.edge, rng);
    if (!next) {
      car.dist = 0;
      return;
    }
    car.edge = next.edge;
    car.dir = next.dir;
    car.dist = 2;
    car.speed = Math.min(car.speed, 12);
  }
  positionTraffic(car, net);
}

// ---------- police ----------

export function driveUnit(unit, dt, target, net) {
  const car = unit.vehicle;
  if (!unit.path || unit.repath <= 0) {
    const from = net.nearestNode(car.x, car.z).node.id;
    const to = net.nearestNode(target.x, target.z).node.id;
    const path = net.findPath(from, to);
    unit.path = path ? path.steps : [];
    unit.idx = 0;
    unit.dist = 0;
    unit.repath = 2.5;
  }
  unit.repath -= dt;

  const speed = 24;
  if (unit.idx < unit.path.length) {
    const step = unit.path[unit.idx];
    const edge = net.edges[step.edge];
    unit.dist += speed * dt;
    const offset = net.laneOffsetFor(edge, step.dir) * 0.6;
    const p = net.lanePoint(step.edge, step.dir, Math.min(unit.dist, edge.length), offset);
    car.x = p.x;
    car.z = p.z;
    car.heading = Math.atan2(p.tx, p.tz);
    car.speed = speed;
    if (unit.dist >= edge.length) {
      unit.idx++;
      unit.dist = 0;
    }
  } else {
    const dx = target.x - car.x;
    const dz = target.z - car.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d > 4) {
      car.x += (dx / d) * speed * dt;
      car.z += (dz / d) * speed * dt;
      car.heading = angleLerp(car.heading, Math.atan2(dx, dz), Math.min(1, dt * 5));
    }
    car.speed = speed;
  }
  return Math.hypot(target.x - car.x, target.z - car.z);
}
