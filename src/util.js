// Small math helpers, no dependencies.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

// Frame-rate independent smoothing.
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

export function segmentCircle(ax, az, bx, bz, cx, cz, r) {
  const vx = bx - ax;
  const vz = bz - az;
  const len2 = vx * vx + vz * vz || 1;
  let t = ((cx - ax) * vx + (cz - az) * vz) / len2;
  t = clamp(t, 0, 1);
  const px = ax + vx * t - cx;
  const pz = az + vz * t - cz;
  return px * px + pz * pz <= r * r;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deck-level collision against the box colliders of one area. Shared by the
// player, the rovers and the route planner, so the route follows the same
// space the body can actually squeeze through.
export function blocked(x, z, r, colliders, feetY = 0) {
  for (const c of colliders) {
    const h = c.h === undefined ? 2 : c.h;
    const base = c.base || 0;
    // vertical overlap between the body and the fixture
    if (feetY + 0.12 > base + h) continue;
    if (feetY + 1.72 < base) continue;
    const hw = (c.w || c.width) / 2;
    const hd = (c.d || c.depth) / 2;
    const rot = c.rot || 0;
    const cos = Math.cos(-rot);
    const sin = Math.sin(-rot);
    const dx = x - c.x;
    const dz = z - c.z;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) < hw + r && Math.abs(lz) < hd + r) return c;
  }
  return null;
}
