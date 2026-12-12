// Road network: motorway ring, curved radials, downtown grid with one-way pairs,
// suburban loops and an industrial spur. Junction graph + smooth polylines.

import { mulberry32, clamp, pick } from './util.js';
import { ROAD_TYPES, STREET_PREFIX, STREET_SUFFIX, WORLD } from './config.js';

function catmull(p0, p1, p2, p3, seg) {
  const out = [];
  for (let i = 1; i <= seg; i++) {
    const t = i / seg;
    const t2 = t * t;
    const t3 = t2 * t;
    const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t
      + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2
      + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
    const z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t
      + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2
      + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
    out.push({ x, z });
  }
  return out;
}

function polyMetrics(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  }
  return { cum, length: cum[cum.length - 1] };
}

export function samplePolyline(pts, cum, d) {
  const total = cum[cum.length - 1];
  const dd = clamp(d, 0, total);
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= dd) lo = mid;
    else hi = mid;
  }
  const seg = cum[hi] - cum[lo] || 1;
  const t = (dd - cum[lo]) / seg;
  const ax = pts[lo].x;
  const az = pts[lo].z;
  const bx = pts[hi].x;
  const bz = pts[hi].z;
  const tx = (bx - ax) / seg;
  const tz = (bz - az) / seg;
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx, tz };
}

export class RoadNetwork {
  constructor(seed) {
    this.seed = seed;
    this.rng = mulberry32(seed ^ 0x51ed270b);
    this.nodes = [];
    this.edges = [];
    this.time = 0;
    this.build();
  }

  addNode(x, z, kind = 'junction') {
    const node = {
      id: this.nodes.length,
      x,
      z,
      kind,
      links: [],
      lights: null,
      name: '',
    };
    this.nodes.push(node);
    return node;
  }

  addEdge(a, b, type, opts = {}) {
    const spec = ROAD_TYPES[type];
    const pts = opts.pts || [{ x: a.x, z: a.z }, { x: b.x, z: b.z }];
    const { cum, length } = polyMetrics(pts);
    const edge = {
      id: this.edges.length,
      a: a.id,
      b: b.id,
      type,
      spec,
      width: opts.width || spec.width,
      oneWay: opts.oneWay ?? spec.oneWay,
      pts,
      cum,
      length,
      name: opts.name || `${pick(this.rng, STREET_PREFIX)} ${pick(this.rng, STREET_SUFFIX)}`,
      buildings: 0,
    };
    this.edges.push(edge);
    a.links.push({ edge: edge.id, to: b.id, dir: 0 });
    b.links.push({ edge: edge.id, to: a.id, dir: 1 });
    return edge;
  }

  build() {
    const rng = this.rng;
    const R = WORLD.ring;

    // ---- Motorway ring: curvy closed loop ----
    const ring = [];
    const count = 12;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const r = R * (0.9 + rng() * 0.18);
      ring.push(this.addNode(Math.cos(angle) * r, Math.sin(angle) * r, 'ring'));
    }
    for (let i = 0; i < count; i++) {
      const p0 = ring[(i - 1 + count) % count];
      const p1 = ring[i];
      const p2 = ring[(i + 1) % count];
      const p3 = ring[(i + 2) % count];
      const pts = [{ x: p1.x, z: p1.z }, ...catmull(p0, p1, p2, p3, 16)];
      this.addEdge(p1, p2, 'motorway', { pts });
    }

    // ---- Downtown grid, with one-way pairs ----
    const dt = [];
    const spacing = 96;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        dt.push(this.addNode(i * spacing + (rng() - 0.5) * 12, j * spacing + (rng() - 0.5) * 12, 'downtown'));
      }
    }
    const at = (i, j) => dt[i * 3 + j];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        if (i < 2) {
          const oneWay = (i + j) % 2 === 0;
          this.addEdge(at(i, j), at(i + 1, j), oneWay ? 'oneway' : 'street', {
            oneWay,
            name: oneWay ? `${pick(rng, STREET_PREFIX)} ${pick(rng, STREET_SUFFIX)} (one way)` : undefined,
          });
        }
        if (j < 2) {
          const oneWay = (i + j) % 2 === 1;
          this.addEdge(at(i, j), at(i, j + 1), oneWay ? 'oneway' : 'street', {
            oneWay,
            name: oneWay ? `${pick(rng, STREET_PREFIX)} ${pick(rng, STREET_SUFFIX)} (one way)` : undefined,
          });
        }
      }
    }

    // ---- Radials: ring -> downtown, curved ----
    const radialRing = [0, 2, 4, 6, 8, 10];
    const radialInner = [at(0, 1), at(1, 0), at(1, 2), at(2, 1), at(1, 1), at(0, 1)];
    radialRing.forEach((idx, k) => {
      const a = ring[idx];
      const b = radialInner[k % radialInner.length];
      if (a.links.some((l) => l.to === b.id)) return;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const bend = (k % 2 ? 1 : -1) * (70 + rng() * 90);
      const mid1 = { x: a.x + dx * 0.33 + nx * bend * 0.6, z: a.z + dz * 0.33 + nz * bend * 0.6 };
      const mid2 = { x: a.x + dx * 0.68 + nx * bend * 0.35, z: a.z + dz * 0.68 + nz * bend * 0.35 };
      const pts = [
        { x: a.x, z: a.z },
        ...catmull(a, a, mid1, mid2, 18),
        ...catmull(a, mid1, mid2, b, 18),
        ...catmull(mid1, mid2, b, b, 10),
      ];
      this.addEdge(a, b, k % 2 === 0 ? 'dual' : 'street', { pts });
    });

    // ---- Suburban loops outside the ring ----
    for (let i = 0; i < count; i++) {
      if (rng() < 0.25) continue;
      const a = ring[i];
      const b = ring[(i + 1) % count];
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const outward = 1.34 + rng() * 0.16;
      const mid = this.addNode(mx * outward, mz * outward, 'suburb');
      const pts1 = [{ x: a.x, z: a.z }, ...catmull(a, a, { x: mx * 1.1, z: mz * 1.1 }, mid, 14)];
      this.addEdge(a, mid, rng() < 0.3 ? 'oneway' : 'street', { pts: pts1, oneWay: rng() < 0.3 });
      const pts2 = [{ x: mid.x, z: mid.z }, ...catmull(mid, mid, { x: mx * 1.1, z: mz * 1.1 }, b, 14)];
      this.addEdge(mid, b, 'street', { pts: pts2 });
    }

    // ---- Industrial / port spur to the south-east ----
    const seIndex = ring.reduce((best, n, i) => (n.x + n.z > ring[best].x + ring[best].z ? i : best), 0);
    const se = ring[seIndex];
    const port = this.addNode(se.x * 1.72, se.z * 1.72, 'port');
    const bendSeed = this.addNode((se.x + port.x) / 2 + 60, (se.z + port.z) / 2 - 40, 'industrial');
    this.addEdge(se, bendSeed, 'dual', {
      pts: [{ x: se.x, z: se.z }, { x: (se.x + bendSeed.x) / 2 + 20, z: (se.z + bendSeed.z) / 2 }, { x: bendSeed.x, z: bendSeed.z }],
    });
    this.addEdge(bendSeed, port, 'dual', {
      pts: [{ x: bendSeed.x, z: bendSeed.z }, { x: (bendSeed.x + port.x) / 2 - 30, z: (bendSeed.z + port.z) / 2 }, { x: port.x, z: port.z }],
    });
    // A loop inside the port estate.
    const portB = this.addNode(port.x + 120, port.z - 40, 'port');
    this.addEdge(port, portB, 'street');
    this.addEdge(portB, bendSeed, 'street');

    // ---- Traffic lights on every junction with 3+ approaches ----
    for (const node of this.nodes) {
      if (node.links.length >= 3) {
        node.lights = {
          offset: (node.id * 1.73) % 12,
          poles: [],
        };
      }
    }

    // ---- Junction footprint (shared by road mesh, crossings and pedestrians) ----
    for (const node of this.nodes) {
      const widths = node.links.map((l) => this.edges[l.edge].width);
      const biggest = widths.length ? Math.max(...widths) : 8;
      node.radius = Math.max(5.2, biggest * 0.62 + 2.6);
      node.pavement = Math.max(...node.links.map((l) => this.edges[l.edge].spec.pavement || 0), 0);
    }

    // ---- World bounds ----
    let maxR = 0;
    for (const n of this.nodes) maxR = Math.max(maxR, Math.hypot(n.x, n.z));
    this.extent = maxR + 120;
  }

  // ---------- pavements & crossings ----------

  // Signed offset from the centreline onto the pavement, in travel space.
  pavementOffset(edge, side) {
    const pw = edge.spec.pavement || 0;
    return side * (edge.width / 2 + (pw ? pw * 0.55 : 0.9));
  }

  // The zebra crossing serving a junction from one approach.
  crossingAt(node, edgeId, dir) {
    const edge = this.edges[edgeId];
    const back = Math.min(edge.length - 0.5, (node.radius || 9) + 3.4);
    const c = dir === 0 ? back : edge.length - back;
    const p = this.pointAt(edgeId, dir, Math.max(0.5, Math.min(edge.length - 0.5, c)));
    const off = (edge.width / 2 + (edge.spec.pavement || 0) * 0.55) * 1.02;
    const rx = p.tz;
    const rz = -p.tx;
    return {
      node,
      edgeId,
      dir,
      axis: Math.abs(p.tx) >= Math.abs(p.tz) ? 'ew' : 'ns',
      distance: c,
      a: { x: p.x + rx * off, z: p.z + rz * off },
      b: { x: p.x - rx * off, z: p.z - rz * off },
    };
  }

  // Pedestrians may cross when the traffic they are walking in front of is stopped.
  pedClear(node, crossAxis) {
    if (!node.lights) return true;
    if (!this.isGreen(node, crossAxis)) return true; // that axis is red
    return this.lightPhase(node) >= 11; // short all-red window
  }

  pedSignal(node, axis) {
    if (!node.lights) return 'walk';
    return this.pedClear(node, axis) ? 'walk' : 'wait';
  }

  // ---------- traffic lights ----------
  lightPhase(node) {
    if (!node.lights) return 1;
    return (this.time + node.lights.offset) % 12;
  }

  isGreen(node, axis) {
    if (!node.lights) return true;
    const p = this.lightPhase(node);
    if (p < 5) return axis === 'ew';
    if (p >= 6 && p < 11) return axis === 'ns';
    return false; // all-red clearance
  }

  lightColor(node, axis) {
    if (!node.lights) return 0x2f6f43;
    return this.isGreen(node, axis) ? 0x35d06c : 0xd0342a;
  }

  // ---------- geometry helpers ----------
  pointAt(edgeId, dir, distance) {
    const edge = this.edges[edgeId];
    const d = dir === 0 ? distance : edge.length - distance;
    const s = samplePolyline(edge.pts, edge.cum, d);
    if (dir === 1) {
      s.tx = -s.tx;
      s.tz = -s.tz;
    }
    return s;
  }

  lanePoint(edgeId, dir, distance, laneOffset) {
    const s = this.pointAt(edgeId, dir, distance);
    const rx = s.tz;
    const rz = -s.tx;
    return { x: s.x + rx * laneOffset, z: s.z + rz * laneOffset, tx: s.tx, tz: s.tz };
  }

  laneOffsetFor(edge, dir) {
    if (edge.oneWay) return edge.spec.lanes > 1 ? edge.width * 0.18 : 0;
    return dir === 0 ? edge.width * 0.24 : -edge.width * 0.24;
  }

  axisAtNode(edgeId, dir) {
    const edge = this.edges[edgeId];
    const s = this.pointAt(edgeId, dir, dir === 0 ? edge.length : 0);
    return Math.abs(s.tx) >= Math.abs(s.tz) ? 'ew' : 'ns';
  }

  // ---------- graph queries ----------
  nearestNode(x, z) {
    let best = null;
    let bd = Infinity;
    for (const n of this.nodes) {
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return { node: best, distance: Math.sqrt(bd) };
  }

  nextAt(node, incomingEdge, rng) {
    let options = node.links.filter((l) => l.edge !== incomingEdge);
    if (!options.length) options = node.links.slice();
    if (!options.length) return null;
    // Prefer staying on the same class of road.
    const incoming = incomingEdge != null ? this.edges[incomingEdge] : null;
    const same = options.filter((l) => this.edges[l.edge].type === (incoming ? incoming.type : ''));
    const pool = same.length && rng() < 0.72 ? same : options;
    return pick(rng, pool);
  }

  travelDir(edgeId, fromNodeId) {
    return this.edges[edgeId].a === fromNodeId ? 0 : 1;
  }

  findPath(fromNodeId, toNodeId) {
    if (fromNodeId === toNodeId) return { steps: [], length: 0 };
    const dist = new Map();
    const prev = new Map();
    const visited = new Set();
    dist.set(fromNodeId, 0);
    const queue = [fromNodeId];

    while (queue.length) {
      queue.sort((a, b) => dist.get(a) - dist.get(b));
      const cur = queue.shift();
      if (visited.has(cur)) continue;
      visited.add(cur);
      if (cur === toNodeId) break;

      const node = this.nodes[cur];
      for (const link of node.links) {
        const edge = this.edges[link.edge];
        if (edge.oneWay && link.dir === 1) continue;
        const nd = dist.get(cur) + edge.length;
        if (nd < (dist.get(link.to) ?? Infinity)) {
          dist.set(link.to, nd);
          prev.set(link.to, { from: cur, edge: link.edge, dir: link.dir });
          queue.push(link.to);
        }
      }
    }

    if (!prev.has(toNodeId)) return null;
    const steps = [];
    let cur = toNodeId;
    while (cur !== fromNodeId) {
      const p = prev.get(cur);
      if (!p) return null;
      steps.push({ from: p.from, to: cur, edge: p.edge, dir: p.dir });
      cur = p.from;
    }
    steps.reverse();
    return { steps, length: dist.get(toNodeId) };
  }
}
