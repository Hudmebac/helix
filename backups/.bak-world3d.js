// City layout: buildings placed along the road network, shops, landmarks.

import { mulberry32, pick, range, randInt, dist } from './util.js';
import { DISTRICT, SHOP_CATEGORIES, SHOP_NAMES, ITEMS } from './config.js';
import { samplePolyline } from './roadnet.js';

export function districtAt(x, z) {
  const r = Math.hypot(x, z);
  const deg = ((Math.atan2(z, x) * 180) / Math.PI + 360) % 360;
  if (r > 540) return 'outskirts';
  if (deg > 12 && deg < 108) return 'industrial';
  if (r < 195) return 'downtown';
  if (r < 340) return 'commercial';
  return 'residential';
}

const SIZE = {
  downtown: { w: [16, 28], d: [16, 28], h: [28, 78] },
  commercial: { w: [12, 22], d: [12, 20], h: [10, 30] },
  residential: { w: [9, 15], d: [9, 14], h: [6.5, 13] },
  industrial: { w: [22, 38], d: [18, 30], h: [7, 13] },
  outskirts: { w: [10, 18], d: [9, 14], h: [5, 8.5] },
};

class Grid {
  constructor(cell = 46) {
    this.cell = cell;
    this.map = new Map();
  }
  key(x, z) {
    return `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`;
  }
  add(b) {
    const k = this.key(b.x, b.z);
    if (!this.map.has(k)) this.map.set(k, []);
    this.map.get(k).push(b);
  }
  near(x, z, radius) {
    const out = [];
    const r = Math.ceil(radius / this.cell);
    const cx = Math.floor(x / this.cell);
    const cz = Math.floor(z / this.cell);
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        const list = this.map.get(`${cx + i},${cz + j}`);
        if (list) out.push(...list);
      }
    }
    return out;
  }
}

export function generateCity(net, seed) {
  const rng = mulberry32(seed ^ 0x2f9c1a7b);
  const buildings = [];
  const grid = new Grid(46);
  let id = 0;

  const tryPlace = (x, z, w, d, rot, district, kind) => {
    // keep clear of junctions and of other buildings
    const nn = net.nearestNode(x, z);
    if (nn.distance < 20) return null;
    for (const o of grid.near(x, z, 60)) {
      if (Math.abs(o.x - x) < (o.w + w) * 0.44 + 3 && Math.abs(o.z - z) < (o.d + d) * 0.44 + 3) return null;
    }
    const size = SIZE[district];
    const h = range(rng, size.h[0], size.h[1]);
    const b = {
      id: ++id,
      x,
      z,
      w,
      d,
      h,
      rot,
      district,
      kind,
      label: '',
      address: '',
      shop: null,
      landmark: null,
      enterable: false,
      door: { x, z },
    };
    buildings.push(b);
    grid.add(b);
    return b;
  };

  for (const edge of net.edges) {
    if (edge.type === 'motorway') continue; // the ring stays open, like a real bypass
    const spec = edge.spec;
    const step = spec.step * (0.85 + rng() * 0.4);
    for (let s = 26; s < edge.length - 26; s += step) {
      for (const side of [-1, 1]) {
        const p = samplePolyline(edge.pts, edge.cum, s);
        const tx = p.tx;
        const tz = p.tz;
        const nx = tz * side;
        const nz = -tx * side;
        const district = districtAt(p.x, p.z);
        const size = SIZE[district];

        // building footprint along / away from the road
        const w = range(rng, size.w[0], size.w[1]);
        const d = range(rng, size.d[0], size.d[1]);
        const setback = range(rng, 3, 10);
        const offset = edge.width / 2 + spec.pavement + setback + d / 2;
        const bx = p.x + nx * offset;
        const bz = p.z + nz * offset;
        const rot = Math.atan2(-tz, tx);

        const kind = district === 'industrial'
          ? (rng() < 0.55 ? 'warehouse' : 'block')
          : district === 'downtown'
            ? (rng() < 0.8 ? 'tower' : 'block')
            : district === 'residential' || district === 'outskirts'
              ? 'house'
              : (rng() < 0.5 ? 'block' : 'tower');

        const b = tryPlace(bx, bz, w, d, rot, district, kind);
        if (!b) continue;
        b.door = { x: bx - nx * (d / 2 + 0.8), z: bz - nz * (d / 2 + 0.8) };
        b.node = net.nearestNode(b.door.x, b.door.z).node.id;
        b.edge = edge.id;
        b.side = side;
        b.address = `${pick(rng, ['Kestrel', 'Halcyon', 'Verity', 'Marlowe', 'Cinder', 'Aurora', 'Bishop', 'Granite', 'Orchard', 'Sabine'])} ${pick(rng, ['Street', 'Avenue', 'Row', 'Way', 'Lane'])} ${randInt(rng, 1, 240)}`;
      }
    }
  }

  assignShops(net, buildings, rng);
  assignLandmarks(net, buildings, rng);

  for (const b of buildings) {
    if (!b.label) {
      b.label = b.shop
        ? b.shop.name
        : b.kind === 'tower'
          ? `${pick(rng, ['Atlas', 'Meridian', 'Vantage', 'Union', 'Halcyon', 'Bishop'])} ${pick(rng, ['Tower', 'House', 'Plaza'])}`
          : b.kind === 'warehouse'
            ? `${pick(rng, ['Harbor', 'Northside', 'Iron', 'Copper'])} ${pick(rng, ['Depot', 'Storage', 'Works'])}`
            : `${b.address}`;
    }
    b.enterable = !!b.shop || !!b.landmark;
  }

  buildings.sort((a, b) => a.id - b.id);
  return { buildings, grid };
}

function assignShops(net, buildings, rng) {
  const weights = {
    downtown: { clothing: 3, electronics: 3, general: 3, food: 2, pharmacy: 1, hardware: 1, weapons: 0.2 },
    commercial: { food: 4, general: 4, clothing: 2, electronics: 2, pharmacy: 2, hardware: 1, weapons: 0.6 },
    residential: { food: 4, general: 4, pharmacy: 2, hardware: 1, clothing: 1, electronics: 0.5, weapons: 0.3 },
    industrial: { hardware: 4, weapons: 3, general: 1, food: 1, electronics: 1, clothing: 0, pharmacy: 0 },
    outskirts: { food: 3, general: 3, hardware: 2, pharmacy: 1, clothing: 0, electronics: 0, weapons: 0.4 },
  };

  const candidates = buildings.filter(
    (b) => b.h < 32 && b.kind !== 'warehouse' && (b.district !== 'outskirts' || rng() < 0.5),
  );

  for (const b of candidates) {
    if (rng() > 0.34) continue;
    const table = weights[b.district] || weights.commercial;
    const total = Object.values(table).reduce((a, c) => a + c, 0);
    let roll = rng() * total;
    let category = 'general';
    for (const [key, weight] of Object.entries(table)) {
      roll -= weight;
      if (roll <= 0) {
        category = key;
        break;
      }
    }
    b.shop = {
      category,
      name: pick(rng, SHOP_NAMES[category] || SHOP_NAMES.general),
      markup: 0.9 + rng() * 0.3,
    };
  }

  // Guarantee at least one of every category.
  for (const category of Object.keys(SHOP_CATEGORIES)) {
    if (buildings.some((b) => b.shop && b.shop.category === category)) continue;
    const fallback = candidates
      .filter((b) => !b.shop && !b.landmark)
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    if (!fallback) continue;
    fallback.shop = {
      category,
      name: pick(rng, SHOP_NAMES[category] || SHOP_NAMES.general),
      markup: 1,
    };
  }
}

function assignLandmarks(net, buildings, rng) {
  const take = (predicate, landmark, label) => {
    const b = buildings.find((x) => !x.landmark && !x.shop && predicate(x));
    if (!b) return null;
    b.landmark = landmark;
    b.label = label;
    b.enterable = true;
    return b;
  };

  const police = take((b) => b.district === 'downtown' && b.kind === 'block', 'police', 'Central Precinct');
  const dealership = take((b) => b.district === 'commercial', 'dealership', 'Meridian Motors');
  const scrapyard = take((b) => b.district === 'industrial', 'scrapyard', 'Kessler Salvage');
  const depot = take((b) => b.district === 'industrial' && b.kind === 'warehouse', 'depot', 'Harbor Freight Depot');
  const garage = take((b) => b.district === 'commercial' && b.kind !== 'tower', 'garage', 'Reyes Auto Body');
  const hospital = take((b) => b.district === 'downtown' && b.kind !== 'house', 'hospital', 'St. Alder Hospital');

  if (police) police.h = Math.max(police.h, 24);

  net.landmarks = { police, dealership, scrapyard, depot, garage, hospital };
  net.station = police;
}

export function buildingAt(buildings, x, z, pad = 0) {
  for (const b of buildings) {
    if (Math.abs(x - b.x) <= b.w / 2 + pad && Math.abs(z - b.z) <= b.d / 2 + pad) return b;
  }
  return null;
}

export function nearestBuilding(buildings, x, z, maxDist, filter) {
  let best = null;
  let bd = maxDist;
  for (const b of buildings) {
    if (filter && !filter(b)) continue;
    const d = dist(x, z, b.door.x, b.door.z);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}

export function shopStock(building) {
  if (!building || !building.shop) return [];
  const list = SHOP_CATEGORIES[building.shop.category].stock;
  return list
    .filter((id) => ITEMS[id])
    .map((id) => ({
      id,
      item: ITEMS[id],
      price: Math.round(ITEMS[id].price * building.shop.markup),
    }));
}
