// Vehicles: arcade physics, ambient traffic, police cruisers.

import { VEHICLE_TYPES } from './config.js';
import { angleLerp, clamp, pick, dist } from './util.js';
import { isBlocked, randomPlate } from './world.js';

export function createVehicle(type, x, y, opts = {}) {
  const spec = VEHICLE_TYPES[type] || VEHICLE_TYPES.sedan;
  return {
    id: opts.id || Math.floor(Math.random() * 1e9),
    type,
    spec,
    label: spec.label,
    color: opts.color || spec.colors[0],
    x,
    y,
    heading: opts.heading ?? 0,
    speed: 0,
    damage: 0,
    stolen: false,
    owner: opts.owner || 'player',
    parked: true,
    plate: opts.plate || randomPlate(Math.random),
    driver: null,
    hitCooldown: 0,
  };
}

export function updateVehiclePhysics(v, dt, input, game) {
  const world = game.world;
  const s = v.spec;

  if (v.hitCooldown > 0) v.hitCooldown -= dt;

  const throttle = input.throttle || 0;
  v.speed += throttle * s.accel * dt;
  if (input.brake) v.speed *= Math.pow(0.06, dt);
  else if (!throttle) v.speed *= Math.pow(0.55, dt);
  v.speed *= Math.pow(0.985, dt);

  const max = s.max * (1 - v.damage * 0.45);
  v.speed = clamp(v.speed, -max * 0.42, max);
  if (Math.abs(v.speed) < 2 && !throttle) v.speed = 0;

  const grip = clamp(Math.abs(v.speed) / 110, 0, 1);
  v.heading += (input.steer || 0) * s.turn * dt * grip * (v.speed < 0 ? -1 : 1);

  const nx = v.x + Math.cos(v.heading) * v.speed * dt;
  const ny = v.y + Math.sin(v.heading) * v.speed * dt;

  const blocked = isBlocked(world, nx, ny, 4);
  if (blocked) {
    if (v.hitCooldown <= 0) {
      const impact = Math.abs(v.speed) / s.max;
      v.damage = clamp(v.damage + impact * 0.13, 0, 1);
      if (impact > 0.25) {
        game.noise(v.x, v.y, 220, impact > 0.6 ? 0.55 : 0.28);
        game.emit(`Impact — ${Math.round(impact * 100)}% force`, 'dim');
      }
      v.hitCooldown = 0.45;
    }
    v.speed *= -0.16;
  } else {
    v.x = nx;
    v.y = ny;
  }
}

export function createTraffic(world, rng, count) {
  const cars = [];
  const types = ['hatch', 'sedan', 'sedan', 'suv', 'van', 'taxi', 'sports'];
  for (let i = 0; i < count; i++) {
    const a = Math.floor(rng() * world.nodes.length);
    const node = world.nodes[a];
    const neighbours = world.adjacency[a];
    const b = pick(rng, neighbours);
    const type = pick(rng, types);
    const spec = VEHICLE_TYPES[type];
    cars.push({
      type,
      spec,
      color: pick(rng, spec.colors),
      x: node.x + (rng() - 0.5) * 20,
      y: node.y + (rng() - 0.5) * 20,
      heading: 0,
      speed: 96 + rng() * 46,
      from: a,
      to: b,
      plate: randomPlate(rng),
    });
  }
  return cars;
}

export function updateTraffic(car, dt, world, rng) {
  const target = world.nodes[car.to];
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const d = Math.hypot(dx, dy);

  if (d < 30) {
    const options = world.adjacency[car.to].filter((n) => n !== car.from);
    const next = options.length ? pick(rng, options) : pick(rng, world.adjacency[car.to]);
    car.from = car.to;
    car.to = next;
    return;
  }

  const desired = Math.atan2(dy, dx);
  car.heading = angleLerp(car.heading, desired, 6 * dt);
  const step = Math.min(d, car.speed * dt);
  car.x += Math.cos(car.heading) * step;
  car.y += Math.sin(car.heading) * step;
}

// --- Police ---

export function spawnPolice(game, x, y) {
  const car = createVehicle('police', x, y, {
    owner: 'police',
    color: '#1a2733',
    heading: Math.random() * Math.PI * 2,
  });
  car.parked = false;
  game.vehicles.push(car);
  return car;
}

export function driveToward(car, tx, ty, dt, speed = 300) {
  const dx = tx - car.x;
  const dy = ty - car.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return d;
  const desired = Math.atan2(dy, dx);
  car.heading = angleLerp(car.heading, desired, clamp(9 * dt, 0, 1));
  const step = Math.min(d, speed * dt);
  car.x += Math.cos(car.heading) * step;
  car.y += Math.sin(car.heading) * step;
  car.speed = speed;
  return d;
}

export function damageText(v) {
  const pct = Math.round(v.damage * 100);
  if (pct < 10) return 'Pristine';
  if (pct < 30) return 'Scuffed';
  if (pct < 55) return 'Damaged';
  if (pct < 78) return 'Wrecked';
  return 'Barely running';
}

export function vehicleNear(game, x, y, maxDist = 76) {
  let best = null;
  let bestD = maxDist;
  for (const v of game.vehicles) {
    if (v.owner === 'police') continue;
    const d = dist(x, y, v.x, v.y);
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  return best;
}
