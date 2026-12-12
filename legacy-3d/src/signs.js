// Procedural station signage: one canvas atlas, one merged mesh, real text.

import * as THREE from '../vendor/three.module.js';

const COLS = 16;
const ROWS = 12;
const CW = 224;
const CH = 112;

export class SignAtlas {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = COLS * CW;
    this.canvas.height = ROWS * CH;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.used = 0;
    this.cache = new Map();
    this.pos = [];
    this.uv = [];
    this.norm = [];
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  cellFor(text, sub, tone) {
    const key = `${text}|${sub}|${tone}`;
    if (this.cache.has(key)) return this.cache.get(key);
    if (this.used >= COLS * ROWS) return null;
    const index = this.used++;
    const cx = (index % COLS) * CW;
    const cy = Math.floor(index / COLS) * CH;
    this.drawCell(cx, cy, text, sub, tone);
    this.texture.needsUpdate = true;
    const cell = { cx, cy };
    this.cache.set(key, cell);
    return cell;
  }

  drawCell(x, y, text, sub, tone) {
    const ctx = this.ctx;
    const accent = tone || '#4fd6e8';
    ctx.save();
    ctx.translate(x, y);
    // panel
    ctx.fillStyle = '#0d151c';
    ctx.fillRect(0, 0, CW, CH);
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, CW - 8, CH - 8);
    ctx.globalAlpha = 1;
    ctx.fillStyle = accent;
    ctx.fillRect(4, 4, CW - 8, 7);

    // main text, shrink to fit
    let size = sub ? 30 : 36;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxW = CW - 26;
    for (; size > 14; size -= 2) {
      ctx.font = `700 ${size}px "Segoe UI", Inter, system-ui, sans-serif`;
      if (ctx.measureText(text).width <= maxW) break;
    }
    ctx.fillStyle = '#e8f4fb';
    ctx.fillText(text, CW / 2, sub ? CH * 0.42 : CH * 0.54);
    if (sub) {
      ctx.font = '600 16px "Segoe UI", Inter, system-ui, sans-serif';
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.9;
      ctx.fillText(sub, CW / 2, CH * 0.74);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // corners: [bottomLeft, bottomRight, topRight, topLeft] in world space.
  quad(corners, text, sub, tone) {
    const cell = this.cellFor(text, sub, tone);
    if (!cell) return false;
    const [a, b, c, d] = corners;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const u0 = cell.cx / W;
    const u1 = (cell.cx + CW) / W;
    const v1 = 1 - cell.cy / H;
    const v0 = 1 - (cell.cy + CH) / H;

    const push = (p, u, v) => {
      this.pos.push(p[0], p[1], p[2]);
      this.uv.push(u, v);
    };
    // normal from the quad plane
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
    for (let i = 0; i < 6; i++) this.norm.push(nx, ny, nz);

    push(a, u0, v0);
    push(b, u1, v0);
    push(c, u1, v1);
    push(a, u0, v0);
    push(c, u1, v1);
    push(d, u0, v1);
    return true;
  }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.computeBoundingSphere();
    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    return new THREE.Mesh(geo, mat);
  }
}
