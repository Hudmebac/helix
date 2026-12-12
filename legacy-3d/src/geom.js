// Low-level geometry helpers: everything is merged into vertex-coloured buffers.

import * as THREE from '../vendor/three.module.js';

const _c = new THREE.Color();

function color(hex) {
  if (hex instanceof THREE.Color) return hex;
  return _c.set(hex);
}

export class GeoBuilder {
  constructor() {
    this.pos = [];
    this.norm = [];
    this.col = [];
  }

  get empty() {
    return this.pos.length === 0;
  }

  quad(a, b, c, d, hex) {
    const col = color(hex);
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) {
      this.norm.push(nx, ny, nz);
      this.col.push(col.r, col.g, col.b);
    }
  }

  box(cx, cy, cz, w, h, d, hex, rotY = 0, hexTop = null) {
    const hw = w / 2;
    const hh = h / 2;
    const hd = d / 2;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const P = (x, y, z) => [cx + x * cos + z * sin, cy + y, cz - x * sin + z * cos];
    const a = P(-hw, -hh, -hd);
    const b = P(hw, -hh, -hd);
    const c = P(hw, hh, -hd);
    const e = P(-hw, hh, -hd);
    const f = P(-hw, -hh, hd);
    const g = P(hw, -hh, hd);
    const i = P(hw, hh, hd);
    const j = P(-hw, hh, hd);
    const top = hexTop || hex;
    this.quad(f, g, i, j, hex); // +Z
    this.quad(b, a, e, c, hex); // -Z
    this.quad(g, b, c, i, hex); // +X
    this.quad(a, f, j, e, hex); // -X
    this.quad(e, j, i, c, top); // +Y
    this.quad(a, b, g, f, hex); // -Y
  }

  plate(cx, cy, cz, w, d, hex, rotY = 0) {
    const hw = w / 2;
    const hd = d / 2;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const P = (x, z) => [cx + x * cos + z * sin, cy, cz - x * sin + z * cos];
    this.quad(P(-hw, hd), P(hw, hd), P(hw, -hd), P(-hw, -hd), hex);
  }

  // Ribbon along a polyline in the XZ plane.
  ribbon(pts, halfWidth, y, hex, offset = 0) {
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l;
      const nz = dx / l;
      const ox = nx * offset;
      const oz = nz * offset;
      const a = [p.x + ox - nx * halfWidth, y, p.z + oz - nz * halfWidth];
      const b = [q.x + ox - nx * halfWidth, y, q.z + oz - nz * halfWidth];
      const c = [q.x + ox + nx * halfWidth, y, q.z + oz + nz * halfWidth];
      const d = [p.x + ox + nx * halfWidth, y, p.z + oz + nz * halfWidth];
      this.quad(d, c, b, a, hex);
    }
  }

  disc(cx, cz, y, radius, segments, hex) {
    const col = color(hex);
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      this.pos.push(cx, y, cz,
        cx + Math.cos(a1) * radius, y, cz + Math.sin(a1) * radius,
        cx + Math.cos(a0) * radius, y, cz + Math.sin(a0) * radius);
      for (let k = 0; k < 3; k++) {
        this.norm.push(0, 1, 0);
        this.col.push(col.r, col.g, col.b);
      }
    }
  }

  // Flat annulus: used for pavement platforms around junctions.
  ring(cx, cz, y, rInner, rOuter, segments, hex) {
    const col = color(hex);
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);
      const i0 = [cx + c0 * rInner, y, cz + s0 * rInner];
      const o0 = [cx + c0 * rOuter, y, cz + s0 * rOuter];
      const i1 = [cx + c1 * rInner, y, cz + s1 * rInner];
      const o1 = [cx + c1 * rOuter, y, cz + s1 * rOuter];
      this.pos.push(...i0, ...o0, ...o1, ...i0, ...o1, ...i1);
      for (let k = 0; k < 6; k++) {
        this.norm.push(0, 1, 0);
        this.col.push(col.r, col.g, col.b);
      }
    }
  }

  cylinderY(cx, cy, cz, radius, height, segments, hex) {
    const col = color(hex);
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * radius;
      const z0 = cz + Math.sin(a0) * radius;
      const x1 = cx + Math.cos(a1) * radius;
      const z1 = cz + Math.sin(a1) * radius;
      this.quad([x0, cy, z0], [x1, cy, z1], [x1, cy + height, z1], [x0, cy + height, z0], hex);
    }
    this.disc(cx, cz, cy + height, radius, segments, hex);
  }

  cone(cx, cy, cz, radius, height, segments, hex) {
    const col = color(hex);
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * radius;
      const z0 = cz + Math.sin(a0) * radius;
      const x1 = cx + Math.cos(a1) * radius;
      const z1 = cz + Math.sin(a1) * radius;
      this.pos.push(x0, cy, z0, x1, cy, z1, cx, cy + height, cz);
      const nx = (x0 + x1) / 2 - cx;
      const nz = (z0 + z1) / 2 - cz;
      const l = Math.hypot(nx, nz) || 1;
      for (let k = 0; k < 3; k++) {
        this.norm.push(nx / l, 0.6, nz / l);
        this.col.push(col.r, col.g, col.b);
      }
    }
  }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeBoundingSphere();
    return geo;
  }
}

export function dashed(pts, cum, offset, y, width, dash, gap, hex) {
  const builder = new GeoBuilder();
  const total = cum[cum.length - 1];
  for (let d = 0; d < total; d += dash + gap) {
    const seg = [];
    const step = 1.2;
    for (let t = 0; t <= dash; t += step) {
      const s = sample(pts, cum, Math.min(total, d + t));
      seg.push(s);
    }
    builder.ribbon(seg, width / 2, y, hex, offset);
  }
  return builder;
}

export function sample(pts, cum, d) {
  const total = cum[cum.length - 1];
  const dd = Math.max(0, Math.min(total, d));
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= dd) lo = mid;
    else hi = mid;
  }
  const seg = cum[hi] - cum[lo] || 1;
  const t = (dd - cum[lo]) / seg;
  return {
    x: pts[lo].x + (pts[hi].x - pts[lo].x) * t,
    z: pts[lo].z + (pts[hi].z - pts[lo].z) * t,
  };
}

export function carGeometry(spec, bodyHex, police = false) {
  const b = new GeoBuilder();
  const L = spec.len;
  const W = spec.wid;
  const H = spec.height || 1.25;

  if (spec.bike) {
    // two wheels on the centreline, slim tank, rider silhouette
    for (const sz of [-1, 1]) {
      b.cylinderY(0, 0.28, sz * L * 0.36, 0.09, 0.5, 8, 0x14161a);
      b.box(0, 0.3, sz * L * 0.36, 0.16, 0.6, 0.6, 0x14161a);
    }
    b.box(0, 0.62, 0, W * 0.5, 0.34, L * 0.62, bodyHex);
    b.box(0, 0.86, L * 0.1, W * 0.42, 0.16, L * 0.34, bodyHex);
    b.box(0, 0.74, -L * 0.34, W * 0.42, 0.5, 0.22, bodyHex);
    b.box(0, 1.12, -L * 0.06, 0.42, 0.5, 0.34, 0x2a3038); // rider
    b.box(0, 1.42, -L * 0.02, 0.26, 0.26, 0.28, 0x1b2026); // helmet
    b.box(0, 0.92, L * 0.42, W * 0.3, 0.14, 0.1, 0xfff2c8);
    b.box(0, 0.92, -L * 0.44, W * 0.3, 0.12, 0.1, 0xb02a20);
    return b.build();
  }

  b.box(0, H * 0.42, 0, W, H * 0.62, L, bodyHex);
  b.box(0, H * 0.88, -L * 0.06, W * 0.86, H * 0.42, L * 0.46, 0x1b2126); // glasshouse
  b.box(0, H * 0.92, -L * 0.06, W * 0.88, H * 0.1, L * 0.5, bodyHex);
  // wheels
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(sx * (W / 2 - 0.02), 0.34, sz * L * 0.3, 0.24, 0.62, 0.62, 0x14161a);
    }
  }
  // lights
  b.box(0, H * 0.55, -L / 2 - 0.02, W * 0.7, 0.16, 0.1, 0xfff2c8);
  b.box(0, H * 0.55, L / 2 + 0.02, W * 0.7, 0.14, 0.1, 0xb02a20);
  if (police) {
    b.box(0, H * 1.14, -L * 0.06, W * 0.55, 0.12, 0.36, 0x2f6fd0);
    b.box(0, H * 1.14, L * 0.1, W * 0.55, 0.12, 0.2, 0xd04a3a);
  }
  return b.build();
}

export function characterGeometry(shirt, pants, skin) {
  const b = new GeoBuilder();
  b.box(0, 1.15, 0, 0.44, 0.6, 0.26, shirt);
  b.box(0, 0.65, 0, 0.4, 0.55, 0.24, pants);
  b.box(0, 1.6, 0, 0.24, 0.24, 0.24, skin); // head
  b.box(-0.28, 1.16, 0, 0.14, 0.5, 0.16, shirt);
  b.box(0.28, 1.16, 0, 0.14, 0.5, 0.16, shirt);
  return b.build();
}
