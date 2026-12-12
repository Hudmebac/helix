// Station layout: prefab modules, car parks, garages and future construction plots.

import { mulberry32, pick, range, randInt, dist } from './util.js';
import { DISTRICT, SHOP_CATEGORIES, SHOP_NAMES, ITEMS, QUALITY, LOT_TYPES } from './config.js';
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
  downtown: { w: [15, 26], d: [15, 26], h: [30, 78] },
  commercial: { w: [12, 21], d: [12, 19], h: [10, 30] },
  residential: { w: [9, 15], d: [9, 14], h: [7, 13] },
  industrial: { w: [20, 34], d: [16, 28], h: [8, 14] },
  outskirts: { w: [10, 17], d: [9, 14], h: [6, 9] },
};

const DISTRICT_QUALITY = {
  downtown: [['refined', 0.45], ['premium', 0.3], ['standard', 0.25]],
  commercial: [['standard', 0.45], ['refined', 0.35], ['basic', 0.2]],
  residential: [['basic', 0.55], ['standard', 0.45]],
  industrial: [['industrial', 0.8], ['basic', 0.2]],
  outskirts: [['basic', 0.75], ['standard', 0.25]],
};

function pickQuality(rng, district) {
  const table = DISTRICT_QUALITY[district] || DISTRICT_QUALITY.commercial;
  let roll = rng();
  for (const [key, weight] of table) {
    roll -= weight;
    if (roll <= 0) return key;
  }
  return 'basic';
}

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

function roadDistance(net, x, z) {
  let best = Infinity;
  for (const edge of net.edges) {
    for (let i = 0; i < edge.pts.length; i += 2) {
      const p = edge.pts[i];
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

export function generateCity(net, seed) {
  const rng = mulberry32(seed ^ 0x2f9c1a7b);
  const buildings = [];
  const parkings = [];
  const plots = [];
  const grid = new Grid(46);
  let id = 0;

  const blocked = (x, z, w, d, pad = 3) => {
    for (const o of grid.near(x, z, 60)) {
      if (Math.abs(o.x - x) < (o.w + w) * 0.44 + pad && Math.abs(o.z - z) < (o.d + d) * 0.44 + pad) return true;
    }
    return false;
  };

  const tryPlace = (x, z, w, d, rot, district, kind, extra = {}) => {
    const nn = net.nearestNode(x, z);
    if (nn.distance < (nn.node.radius || 10) + 8) return null;
    if (blocked(x, z, w, d)) return null;
    const size = SIZE[district] || SIZE.commercial;
    const quality = extra.quality || pickQuality(rng, district);
    const q = QUALITY[quality];
    const h = extra.h || range(rng, size.h[0], size.h[1]) * q.heightMul;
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
      quality,
      tier: q.tier,
      label: '',
      address: '',
      shop: null,
      landmark: null,
      enterable: false,
      built: true,
      door: { x, z },
      ...extra,
    };
    buildings.push(b);
    grid.add(b);
    return b;
  };

  // ---------- car parks and garages ----------
  const parkingCandidates = [];
  for (const edge of net.edges) {
    if (edge.type === 'motorway' || edge.oneWay) continue;
    for (let s = 34; s < edge.length - 34; s += 62 + rng() * 50) {
      parkingCandidates.push({ edge, s });
    }
  }
  shuffle(rng, parkingCandidates);

  let parkingSpots = 0;
  for (const cand of parkingCandidates) {
    if (parkingSpots >= 14) break;
    const { edge, s } = cand;
    const p = samplePolyline(edge.pts, edge.cum, s);
    const side = rng() < 0.5 ? 1 : -1;
    const nx = p.tz * side;
    const nz = -p.tx * side;
    const isGarage = rng() < 0.3;
    const t = LOT_TYPES[isGarage ? 'garage' : 'carpark'];
    const w = t.w;
    const d = t.d;
    const offset = edge.width / 2 + edge.spec.pavement + 3 + d / 2;
    const x = p.x + nx * offset;
    const z = p.z + nz * offset;
    const nn = net.nearestNode(x, z);
    if (nn.distance < (nn.node.radius || 10) + 6) continue;
    if (blocked(x, z, w + 6, d + 6, 6)) continue;

    const rot = Math.atan2(-p.tx, p.tz);
    const lot = {
      id: `P${parkings.length + 1}`,
      kind: isGarage ? 'garage' : 'carpark',
      x,
      z,
      w,
      d,
      rot,
      levels: isGarage ? 3 : 1,
      name: `${isGarage ? 'GARAGE' : 'PARK'} ${String.fromCharCode(65 + (parkings.length % 6))}${parkings.length + 1}`,
      edge: edge.id,
      node: net.nearestNode(x, z).node.id,
      door: { x, z },
      bays: [],
      enterable: false,
      shop: null,
      landmark: null,
    };
    lot.bays = makeBays(lot, t.cap, rng);
    parkings.push(lot);
    grid.add({ x, z, w, d });
    parkingSpots++;
  }

  // ---------- expansion plots ----------
  const plotCandidates = [];
  for (const edge of net.edges) {
    if (edge.type === 'motorway') continue;
    for (let s = 40; s < edge.length - 40; s += 46 + rng() * 40) {
      plotCandidates.push({ edge, s });
    }
  }
  shuffle(rng, plotCandidates);
  let plotCount = 0;
  for (const cand of plotCandidates) {
    if (plotCount >= 26) break;
    const { edge, s } = cand;
    const p = samplePolyline(edge.pts, edge.cum, s);
    const side = rng() < 0.5 ? 1 : -1;
    const nx = p.tz * side;
    const nz = -p.tx * side;
    const w = 26;
    const d = 22;
    const offset = edge.width / 2 + edge.spec.pavement + 4 + d / 2;
    const x = p.x + nx * offset;
    const z = p.z + nz * offset;
    const nn = net.nearestNode(x, z);
    if (nn.distance < (nn.node.radius || 10) + 6) continue;
    if (blocked(x, z, w + 4, d + 4, 5)) continue;
    const district = districtAt(x, z);
    plots.push({
      id: `LOT-${String.fromCharCode(65 + (plotCount % 6))}${Math.floor(plotCount / 6) + 1}`,
      x,
      z,
      w,
      d,
      rot: Math.atan2(-p.tx, p.tz),
      district,
      state: 'empty',
      kind: null,
      quality: null,
      node: net.nearestNode(x, z).node.id,
      door: { x: x - nx * (d / 2 + 3), z: z - nz * (d / 2 + 3) },
      label: `PLOT ${String.fromCharCode(65 + (plotCount % 6))}${Math.floor(plotCount / 6) + 1}`,
      shop: null,
      landmark: null,
      enterable: false,
      built: false,
      h: 0,
      tier: 0,
    });
    grid.add({ x, z, w, d });
    plotCount++;
  }

  // ---------- modules along the decks ----------
  for (const edge of net.edges) {
    if (edge.type === 'motorway') continue;
    const spec = edge.spec;
    const step = spec.step * (1.18 + rng() * 0.6);
    for (let s = 30; s < edge.length - 30; s += step) {
      for (const side of [-1, 1]) {
        const p = samplePolyline(edge.pts, edge.cum, s);
        const tx = p.tx;
        const tz = p.tz;
        const nx = tz * side;
        const nz = -tx * side;
        const district = districtAt(p.x, p.z);
        const size = SIZE[district];
        const w = range(rng, size.w[0], size.w[1]);
        const d = range(rng, size.d[0], size.d[1]);
        const setback = range(rng, 2.5, 7);
        const offset = edge.width / 2 + spec.pavement + setback + d / 2;
        const bx = p.x + nx * offset;
        const bz = p.z + nz * offset;
        const rot = Math.atan2(-tz, tx);

        const kind = district === 'industrial'
          ? (rng() < 0.55 ? 'warehouse' : 'block')
          : district === 'downtown'
            ? (rng() < 0.78 ? 'tower' : 'block')
            : district === 'residential' || district === 'outskirts'
              ? 'habitat'
              : (rng() < 0.5 ? 'block' : 'tower');

        const b = tryPlace(bx, bz, w, d, rot, district, kind);
        if (!b) continue;
        b.door = { x: bx - nx * (d / 2 + 0.9), z: bz - nz * (d / 2 + 0.9) };
        b.node = net.nearestNode(b.door.x, b.door.z).node.id;
        b.edge = edge.id;
        b.side = side;
        b.address = `${pick(rng, ['Kestrel', 'Halcyon', 'Verity', 'Marlowe', 'Cinder', 'Aurora', 'Bishop', 'Granite', 'Orchard', 'Sabine'])} ${pick(rng, ['Deck', 'Ring', 'Spur', 'Arc', 'Walk'])} ${randInt(rng, 1, 240)}`;
      }
    }
  }

  assignShops(net, buildings, rng, parkings);
  assignLandmarks(net, buildings, rng);

  for (const b of buildings) {
    if (!b.label) {
      b.label = b.shop
        ? b.shop.name
        : b.kind === 'tower'
          ? `${pick(rng, ['Atlas', 'Meridian', 'Vantage', 'Union', 'Halcyon', 'Bishop'])} ${pick(rng, ['Spire', 'Core', 'Deck'])}`
          : b.kind === 'warehouse'
            ? `${pick(rng, ['Harbor', 'Northside', 'Iron', 'Copper'])} ${pick(rng, ['Bay', 'Store', 'Works'])}`
            : `${b.address}`;
    }
    b.enterable = !!b.shop || !!b.landmark;
  }

  buildings.sort((a, b) => a.id - b.id);
  return { buildings, grid, parkings, plots };
}

export function makeBays(lot, count, rng) {
  const bays = [];
  const cos = Math.cos(lot.rot);
  const sin = Math.sin(lot.rot);
  const local = (u, v) => ({ x: lot.x + u * cos + v * sin, z: lot.z - u * sin + v * cos });
  const rows = lot.kind === 'garage' ? [0] : [-lot.d / 2 + 3.4, lot.d / 2 - 3.4];
  const perRow = Math.max(4, Math.floor(lot.w / 2.8));
  for (const v of rows) {
    for (let i = 0; i < perRow; i++) {
      const u = -lot.w / 2 + 2.2 + i * ((lot.w - 4.4) / Math.max(1, perRow - 1));
      const p = local(u, v);
      bays.push({
        x: p.x,
        z: p.z,
        heading: lot.rot + (v < 0 ? 0 : Math.PI),
        level: lot.kind === 'garage' && rng() < 0.55 ? 1 : 0,
        taken: false,
      });
      if (bays.length >= count) return bays;
    }
  }
  return bays;
}

function shuffle(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function assignShops(net, buildings, rng, parkings) {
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
      markup: 0.9 + rng() * 0.3 + b.tier * 0.08,
    };
  }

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

  // A retail unit in the main car park keeps the deck alive.
  for (const lot of parkings) {
    lot.shop = null;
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

  const police = take((b) => b.district === 'downtown' && b.kind !== 'habitat', 'police', 'Station Security');
  const dealership = take((b) => b.district === 'commercial', 'dealership', 'Helix Motors');
  const scrapyard = take((b) => b.district === 'industrial', 'scrapyard', 'Salvage Bay');
  const depot = take((b) => b.district === 'industrial' && b.kind === 'warehouse', 'depot', 'Cargo Dock');
  const garage = take((b) => b.district === 'commercial' && b.kind !== 'tower', 'garage', 'Deck Auto');
  const hospital = take((b) => b.district === 'downtown' && b.kind !== 'habitat', 'hospital', 'Med Bay');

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

export function nearestParking(parkings, x, z, maxDist) {
  let best = null;
  let bd = maxDist;
  for (const lot of parkings) {
    const d = dist(x, z, lot.door.x, lot.door.z);
    if (d < bd) {
      bd = d;
      best = lot;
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

export { roadDistance };
