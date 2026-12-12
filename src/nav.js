// Route planner. A walkable lattice is baked for each deck from the same box
// colliders the player uses, then linked at ladders, so the drawn route goes
// where a body can actually walk instead of straight through a bulkhead.

import { blocked } from './util.js';

const STEP = 2.6;
const CLEAR_R = 0.52;

function segmentClear(ax, az, bx, bz, y, colliders) {
  const d = Math.hypot(bx - ax, bz - az);
  const n = Math.max(2, Math.ceil(d / 0.45));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (blocked(ax + (bx - ax) * t, az + (bz - az) * t, CLEAR_R, colliders, y)) return false;
  }
  return true;
}

export function buildNav(bounds, colliders, { y = 0, inset = 1.7 } = {}) {
  const nodes = [];
  const grid = new Map();
  const key = (x, z) => `${Math.round(x / STEP)}|${Math.round(z / STEP)}`;

  const add = (x, z, ny = y) => {
    const node = { x, z, y: ny, edges: [] };
    nodes.push(node);
    return node;
  };

  for (let x = bounds.minX + inset; x <= bounds.maxX - inset; x += STEP) {
    for (let z = bounds.minZ + inset; z <= bounds.maxZ - inset; z += STEP) {
      if (blocked(x, z, CLEAR_R, colliders, y)) continue;
      const n = add(x, z);
      grid.set(key(x, z), n);
    }
  }

  const link = (a, b, mult = 1) => {
    if (!a || !b || a === b) return;
    if (a.edges.some((e) => e.to === b)) return;
    const cost = Math.hypot(a.x - b.x, a.z - b.z) * mult;
    a.edges.push({ to: b, cost });
    b.edges.push({ to: a, cost });
  };

  for (const n of nodes) {
    const east = grid.get(key(n.x + STEP, n.z));
    const south = grid.get(key(n.x, n.z + STEP));
    if (east && segmentClear(n.x, n.z, east.x, east.z, y, colliders)) link(n, east);
    if (south && segmentClear(n.x, n.z, south.x, south.z, y, colliders)) link(n, south);
    const diag = grid.get(key(n.x + STEP, n.z + STEP));
    if (east && south && diag && segmentClear(n.x, n.z, diag.x, diag.z, y, colliders)) link(n, diag);
  }

  function nearest(x, z, ty = y) {
    let best = null;
    let bestD = Infinity;
    for (const n of nodes) {
      const d = Math.hypot(n.x - x, n.z - z) + Math.abs(n.y - ty) * 2.4;
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  // A*; the graph is small, and the heuristic keeps it well under a frame.
  function route(ax, az, ay, bx, bz, by) {
    const start = nearest(ax, az, ay);
    const goal = nearest(bx, bz, by);
    if (!start || !goal) return null;
    if (start === goal) return [{ x: ax, z: az, y: ay }, { x: bx, z: bz, y: by }];

    const open = new Set([start]);
    const g = new Map([[start, 0]]);
    const f = new Map([[start, Math.hypot(start.x - goal.x, start.z - goal.z)]]);
    const prev = new Map();
    while (open.size) {
      let cur = null;
      let bestF = Infinity;
      for (const n of open) {
        const v = f.get(n) ?? Infinity;
        if (v < bestF) { bestF = v; cur = n; }
      }
      if (!cur) break;
      if (cur === goal) break;
      open.delete(cur);
      for (const e of cur.edges) {
        const ng = (g.get(cur) ?? Infinity) + e.cost;
        if (ng < (g.get(e.to) ?? Infinity)) {
          prev.set(e.to, cur);
          g.set(e.to, ng);
          const h = Math.hypot(e.to.x - goal.x, e.to.z - goal.z) + Math.abs(e.to.y - goal.y) * 2.4;
          f.set(e.to, ng + h);
          open.add(e.to);
        }
      }
    }
    if (!prev.has(goal) && start !== goal) return null;
    const out = [];
    let n = goal;
    while (n) {
      out.push({ x: n.x, z: n.z, y: n.y });
      n = prev.get(n);
    }
    out.reverse();
    out[0] = { x: ax, z: az, y: ay };
    out.push({ x: bx, z: bz, y: by });
    return out;
  }

  return { nodes, add, link, nearest, route, segmentClear, colliders, bounds };
}

// Link a raised walkway to the floor through a ladder, so a route to a gantry
// rig descends, crosses the deck and climbs instead of flying over the rails.
export function linkLadder(nav, base, top) {
  const toe = nav.nearest(base.x, base.z + 1.5, 0);
  const head = nav.nearest(top.x, top.z - 1.7, top.y);
  const b = nav.add(base.x, base.z, 0);
  const t = nav.add(top.x, top.z, top.y);
  if (toe) nav.link(b, toe);
  if (head) nav.link(t, head);
  nav.link(b, t, 3.2);
  return { base: b, top: t };
}
