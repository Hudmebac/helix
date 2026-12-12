// Procedural city: blocks, buildings, road graph, pathfinding.

import {
  TILE, BLOCKS, PITCH, WORLD_W, WORLD_H,
  districtAt, BUILDING_TYPES, BUSINESS_PREFIX, BUSINESS_SUFFIX,
  STREET_PREFIX, STREET_SUFFIX, VEHICLE_TYPES,
} from './config.js';
import { mulberry32, pick, randInt, clamp, pointInRect, dist } from './util.js';

const NODES_PER_SIDE = BLOCKS + 1;
export const nodeIndex = (i, j) => i * NODES_PER_SIDE + j;

export function generateWorld(seed) {
  buildingId = 0; // ids must be stable across regenerations so saves can reference them
  const rng = mulberry32(seed);
  const world = {
    seed,
    buildings: [],
    blocks: [],
    nodes: [],
    streets: [],
    stations: [],
    dealership: null,
    scrapyard: null,
    depot: null,
    jail: null,
  };

  for (let i = 0; i < NODES_PER_SIDE; i++) {
    for (let j = 0; j < NODES_PER_SIDE; j++) {
      world.nodes.push({
        i,
        j,
        idx: nodeIndex(i, j),
        x: i * PITCH * TILE,
        y: j * PITCH * TILE,
      });
    }
  }

  // Street names: horizontal roads (by row), vertical roads (by column).
  for (let j = 0; j < NODES_PER_SIDE; j++) {
    world.streets.push({
      axis: 'h',
      index: j,
      name: `${pick(rng, STREET_PREFIX)} ${pick(rng, STREET_SUFFIX)}`,
    });
  }
  for (let i = 0; i < NODES_PER_SIDE; i++) {
    world.streets.push({
      axis: 'v',
      index: i,
      name: `${pick(rng, STREET_PREFIX)} ${pick(rng, STREET_SUFFIX)}`,
    });
  }

  for (let bi = 0; bi < BLOCKS; bi++) {
    for (let bj = 0; bj < BLOCKS; bj++) {
      const district = districtAt(bi, bj);
      const x0 = bi * PITCH + 2;
      const y0 = bj * PITCH + 2;
      const lotSize = PITCH - 4; // 12 tiles interior
      world.blocks.push({
        bi, bj, district,
        x: x0 * TILE,
        y: y0 * TILE,
        w: lotSize * TILE,
        h: lotSize * TILE,
      });
      buildBlock(world, rng, bi, bj, district);
    }
  }

  for (const b of world.buildings) {
    assignBuildingIdentity(b, world, rng);
  }

  pickLandmarks(world, rng);
  connectRoadGraph(world);
  return world;
}

function buildBlock(world, rng, bi, bj, district) {
  const x0 = bi * PITCH + 2;
  const y0 = bj * PITCH + 2;
  const size = PITCH - 4;

  const pushLot = (lx, ly, lw, lh, type) => {
    const inset = 12;
    const rect = {
      x: (x0 + lx) * TILE + inset,
      y: (y0 + ly) * TILE + inset,
      w: lw * TILE - inset * 2,
      h: lh * TILE - inset * 2,
    };
    addBuilding(world, type, rect, district, rng);
  };

  if (district === 'rural') {
    const roll = rng();
    if (roll < 0.5) {
      pushLot(0, 0, size, size, 'forest');
    } else if (roll < 0.78) {
      pushLot(0, 0, size, size, 'farm');
    } else {
      pushLot(0, 0, 5, 4, 'house');
      pushLot(6, 0, 6, 5, 'farm');
      pushLot(0, 5, 12, 7, 'forest');
    }
    return;
  }

  if (district === 'downtown') {
    if (rng() < 0.32) {
      pushLot(1, 1, 10, 10, rng() < 0.72 ? 'office' : 'warehouse');
    } else {
      for (let a = 0; a < 2; a++) {
        for (let b = 0; b < 2; b++) {
          pushLot(a * 6, b * 6, 6, 6, rng() < 0.62 ? 'office' : rng() < 0.5 ? 'shop' : 'cafe');
        }
      }
    }
    return;
  }

  if (district === 'commercial') {
    const chain = ['shop', 'cafe', 'restaurant', 'bar', 'shop', 'club', 'garage', 'market'];
    for (let a = 0; a < 2; a++) {
      for (let b = 0; b < 2; b++) {
        pushLot(a * 6, b * 6, 6, 6, pick(rng, chain));
      }
    }
    return;
  }

  if (district === 'residential') {
    if (rng() < 0.28) {
      pushLot(2, 2, 8, 8, 'apartment');
    } else {
      for (let a = 0; a < 2; a++) {
        for (let b = 0; b < 2; b++) {
          pushLot(a * 6, b * 6, 6, 6, rng() < 0.14 ? 'park' : 'house');
        }
      }
    }
    return;
  }

  if (district === 'wealth') {
    if (rng() < 0.55) {
      pushLot(0, 0, 12, 12, 'mansion');
    } else if (rng() < 0.3) {
      pushLot(2, 2, 8, 8, 'apartment');
    } else {
      for (let a = 0; a < 2; a++) {
        for (let b = 0; b < 2; b++) {
          pushLot(a * 6, b * 6, 6, 6, rng() < 0.25 ? 'park' : 'house');
        }
      }
    }
    return;
  }

  if (district === 'industrial') {
    if (rng() < 0.42) {
      pushLot(1, 1, 10, 10, pick(rng, ['warehouse', 'factory', 'scrapyard', 'garage']));
    } else {
      for (let a = 0; a < 2; a++) {
        for (let b = 0; b < 2; b++) {
          pushLot(a * 6, b * 6, 6, 6, pick(rng, ['warehouse', 'factory', 'garage', 'scrapyard']));
        }
      }
    }
    return;
  }

  // port
  if (rng() < 0.5) {
    pushLot(1, 1, 10, 10, rng() < 0.65 ? 'warehouse' : 'dock');
  } else {
    for (let a = 0; a < 2; a++) {
      for (let b = 0; b < 2; b++) {
        pushLot(a * 6, b * 6, 6, 6, rng() < 0.7 ? 'warehouse' : 'dock');
      }
    }
  }
}

let buildingId = 0;

function addBuilding(world, type, rect, district, rng) {
  const spec = BUILDING_TYPES[type];
  if (!spec) return;
  const b = {
    id: ++buildingId,
    type,
    district,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    label: spec.label,
    spec,
    jobs: spec.jobs ? spec.jobs.slice() : [],
    homes: spec.homes || 0,
    enterable: !!spec.enter || !!spec.service,
    forSale: false,
    owned: false,
    ownerName: null,
    address: null,
    door: { x: rect.x + rect.w / 2, y: rect.y + rect.h },
    access: { x: rect.x + rect.w / 2, y: rect.y + rect.h },
    node: 0,
  };
  world.buildings.push(b);
}

function assignBuildingIdentity(b, world, rng) {
  const spec = b.spec;
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;

  const i = clamp(Math.round(cx / (PITCH * TILE)), 0, BLOCKS);
  const j = clamp(Math.round(cy / (PITCH * TILE)), 0, BLOCKS);
  const roadX = i * PITCH * TILE;
  const roadY = j * PITCH * TILE;
  const dx = Math.abs(cx - roadX);
  const dy = Math.abs(cy - roadY);

  if (dx <= dy) {
    const faceRight = roadX > cx;
    b.door = { x: faceRight ? b.x + b.w : b.x, y: cy };
    b.access = { x: roadX, y: cy };
  } else {
    const faceDown = roadY > cy;
    b.door = { x: cx, y: faceDown ? b.y + b.h : b.y };
    b.access = { x: cx, y: roadY };
  }
  b.node = nodeIndex(i, j);

  if (BUILDING_TYPES[b.type].jobs || b.type === 'shop' || b.type === 'bar') {
    const suffix = BUSINESS_SUFFIX[b.type];
    if (suffix) {
      b.label = `${pick(rng, BUSINESS_PREFIX)} ${pick(rng, suffix)}`;
    } else if (b.type === 'apartment' || b.type === 'house' || b.type === 'mansion') {
      b.label = `${pick(rng, STREET_PREFIX)} ${b.type === 'mansion' ? 'Estate' : b.type === 'apartment' ? 'Apartments' : 'Residence'}`;
    }
  }

  b.address = `${pick(rng, STREET_PREFIX)} ${pick(rng, STREET_SUFFIX)} ${randInt(rng, 1, 240)}`;
}

function pickLandmarks(world, rng) {
  const byType = (t) => world.buildings.filter((b) => b.type === t);

  const police = byType('police');
  const garages = byType('garage');
  const dealers = byType('dealership');
  const scrapyards = byType('scrapyard');
  const warehouses = byType('warehouse');
  const schools = byType('school');

  // Ensure landmarks exist even if the procedural roll skipped them.
  const claim = (list, fallbackType, from) => {
    if (list.length) return list[0];
    const cand = from.find((b) => b.type === fallbackType || b.type === 'shop' || b.type === 'office');
    if (cand) {
      cand.type = fallbackType;
      cand.spec = BUILDING_TYPES[fallbackType];
      cand.label = BUILDING_TYPES[fallbackType].label;
      cand.enterable = true;
    }
    return cand;
  };

  const shops = world.buildings.filter((b) => ['shop', 'market', 'cafe', 'restaurant'].includes(b.type));
  const anyOffice = world.buildings.filter((b) => ['office', 'warehouse', 'factory'].includes(b.type));

  world.jail = claim(police, 'police', anyOffice);
  if (world.jail) world.jail.label = 'Central Precinct';
  world.dealership = claim(dealers, 'dealership', shops);
  if (world.dealership) world.dealership.label = 'Meridian Motors';
  world.scrapyard = claim(scrapyards, 'scrapyard', anyOffice);
  if (world.scrapyard) world.scrapyard.label = 'Kessler Salvage';
  world.depot = claim(warehouses, 'warehouse', anyOffice);
  if (world.depot) world.depot.label = 'Harbor Freight Depot';
  world.garage = garages.length ? garages[0] : null;
  if (world.garage) world.garage.label = 'Reyes Auto Body';
  world.school = schools.length ? schools[0] : null;

  if (world.jail) world.stations.push(world.jail);
  // Additional precincts for larger cities.
  for (const p of byType('police').slice(1, 3)) world.stations.push(p);
}

export function connectRoadGraph(world) {
  world.adjacency = world.nodes.map((n) => {
    const list = [];
    if (n.i > 0) list.push(nodeIndex(n.i - 1, n.j));
    if (n.i < BLOCKS) list.push(nodeIndex(n.i + 1, n.j));
    if (n.j > 0) list.push(nodeIndex(n.i, n.j - 1));
    if (n.j < BLOCKS) list.push(nodeIndex(n.i, n.j + 1));
    return list;
  });
}

export function nearestNode(world, x, y) {
  const i = clamp(Math.round(x / (PITCH * TILE)), 0, BLOCKS);
  const j = clamp(Math.round(y / (PITCH * TILE)), 0, BLOCKS);
  return nodeIndex(i, j);
}

const pathCache = new Map();

export function findPath(world, startIdx, goalIdx) {
  if (startIdx === goalIdx) return [startIdx];
  const key = startIdx * 1000 + goalIdx;
  const cached = pathCache.get(key);
  if (cached) return cached;

  const n = world.nodes.length;
  const best = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  best[startIdx] = 0;

  for (;;) {
    let u = -1;
    let bd = Infinity;
    for (let k = 0; k < n; k++) {
      if (!done[k] && best[k] < bd) {
        bd = best[k];
        u = k;
      }
    }
    if (u < 0) break;
    if (u === goalIdx) break;
    done[u] = 1;
    const nu = world.nodes[u];
    for (const v of world.adjacency[u]) {
      const nv = world.nodes[v];
      const w = Math.abs(nv.i - nu.i) + Math.abs(nv.j - nu.j);
      const tentative = best[u] + w;
      if (tentative < best[v]) {
        best[v] = tentative;
        prev[v] = u;
      }
    }
  }

  if (prev[goalIdx] < 0) {
    pathCache.set(key, null);
    return null;
  }
  const path = [];
  let cur = goalIdx;
  while (cur >= 0) {
    path.push(cur);
    cur = prev[cur];
  }
  path.reverse();
  pathCache.set(key, path);
  return path;
}

export function buildingAt(world, x, y) {
  for (const b of world.buildings) {
    if (b.spec && b.spec.open) continue;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}

export function isBlocked(world, x, y, pad = 0) {
  if (x < 40 || y < 40 || x > WORLD_W - 40 || y > WORLD_H - 40) return true;
  for (const b of world.buildings) {
    if (b.spec && b.spec.open) continue;
    if (
      x >= b.x - pad && x <= b.x + b.w + pad &&
      y >= b.y - pad && y <= b.y + b.h + pad
    ) return b;
  }
  return null;
}

export function nearestBuilding(world, x, y, maxDist, filter) {
  let best = null;
  let bestD = maxDist;
  for (const b of world.buildings) {
    if (filter && !filter(b)) continue;
    const d = dist(x, y, b.door.x, b.door.y);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

export function districtAtPoint(x, y) {
  const bi = clamp(Math.floor(x / (PITCH * TILE)), 0, BLOCKS - 1);
  const bj = clamp(Math.floor(y / (PITCH * TILE)), 0, BLOCKS - 1);
  return districtAt(bi, bj);
}

export function buildingsOfType(world, type) {
  return world.buildings.filter((b) => b.type === type);
}

// Spawn a set of parked cars along kerbs, plus ambient traffic seeds.
export function scatterVehicles(world, rng, count) {
  const vehicles = [];
  const types = ['hatch', 'sedan', 'sedan', 'suv', 'van', 'sports', 'luxury', 'moto'];
  const candidates = world.buildings.filter((b) => !b.spec.open && b.district !== 'rural');
  let id = 0;
  for (let n = 0; n < count; n++) {
    const b = pick(rng, candidates);
    const type = pick(rng, types);
    const spec = VEHICLE_TYPES[type];
    const side = rng() < 0.5 ? 1 : -1;
    const x = b.access.x + side * 34;
    const y = b.access.y + (rng() - 0.5) * 60;
    if (isBlocked(world, x, y, 6)) continue;
    vehicles.push({
      id: ++id,
      type,
      spec,
      label: spec.label,
      color: pick(rng, spec.colors),
      x,
      y,
      heading: rng() * Math.PI * 2,
      speed: 0,
      damage: 0,
      stolen: false,
      owner: 'npc',
      parked: true,
      plate: randomPlate(rng),
      driver: null,
    });
  }
  return vehicles;
}

export function randomPlate(rng) {
  const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  const a = letters[Math.floor(rng() * letters.length)];
  const b = letters[Math.floor(rng() * letters.length)];
  const c = letters[Math.floor(rng() * letters.length)];
  const num = String(Math.floor(rng() * 9000) + 1000);
  return `${a}${b}${c}-${num}`;
}
