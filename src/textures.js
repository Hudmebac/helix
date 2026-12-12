// Procedural canvas textures so the whole station ships as code, no image files.

import * as THREE from '../vendor/three.module.js';

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function finish(c, repeatX = 1, repeatY = 1, aniso = 4) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = aniso;
  return t;
}

// 4x4 deck plates per tile: seams, bolts, wear.
export function deckTexture(repeatX = 18, repeatY = 6) {
  const S = 512;
  const c = canvas(S);
  const g = c.getContext('2d');
  g.fillStyle = '#3a444d';
  g.fillRect(0, 0, S, S);
  const cell = S / 4;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const shade = 0.9 + ((x * 7 + y * 13) % 5) * 0.035;
      g.fillStyle = `rgb(${Math.round(72 * shade)},${Math.round(80 * shade)},${Math.round(88 * shade)})`;
      g.fillRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4);
      // stamped centre panel
      g.strokeStyle = 'rgba(255,255,255,0.03)';
      g.strokeRect(x * cell + 12, y * cell + 12, cell - 24, cell - 24);
      // corner bolts
      g.fillStyle = 'rgba(150,165,178,0.22)';
      for (const [ox, oy] of [[9, 9], [cell - 9, 9], [9, cell - 9], [cell - 9, cell - 9]]) {
        g.beginPath();
        g.arc(x * cell + ox, y * cell + oy, 2.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // noise
  const img = g.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  return finish(c, repeatX, repeatY);
}

// Bulkhead panelling: large plates, vertical seams, a painted band.
export function hullTexture(repeatX = 8, repeatY = 2) {
  const S = 512;
  const c = canvas(S);
  const g = c.getContext('2d');
  g.fillStyle = '#66707a';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 3; x++) {
      const w = S / 3;
      const h = S / 2;
      g.fillStyle = (x + y) % 2 ? '#6e7882' : '#646e78';
      g.fillRect(x * w + 3, y * h + 3, w - 6, h - 6);
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.lineWidth = 2;
      g.strokeRect(x * w + 3, y * h + 3, w - 6, h - 6);
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.fillRect(x * w + 3, y * h + 3, w - 6, 4);
    }
  }
  // painted service band
  g.fillStyle = 'rgba(196,124,36,0.55)';
  g.fillRect(0, S * 0.62, S, 26);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(0, S * 0.62 + 26, S, 3);
  // grime
  for (let i = 0; i < 120; i++) {
    g.fillStyle = `rgba(20,24,28,${0.03 + Math.random() * 0.05})`;
    g.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 40, 2 + Math.random() * 3);
  }
  return finish(c, repeatX, repeatY);
}

// Console display texture.
export function screenTexture(kind = 'ops') {
  const S = 256;
  const c = canvas(S);
  const g = c.getContext('2d');
  g.fillStyle = '#06111a';
  g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(79,214,232,0.25)';
  g.lineWidth = 1;
  for (let y = 8; y < S; y += 12) {
    g.beginPath();
    g.moveTo(8, y);
    g.lineTo(S - 8, y);
    g.stroke();
  }
  g.fillStyle = '#4fd6e8';
  g.font = 'bold 26px ui-monospace, Consolas, monospace';
  g.fillText(kind === 'ops' ? 'OPS 07' : 'AUX BUS', 12, 34);
  g.fillStyle = 'rgba(79,214,232,0.75)';
  g.font = '13px ui-monospace, Consolas, monospace';
  for (let i = 0; i < 6; i++) {
    const w = 40 + Math.random() * 150;
    g.fillRect(12, 58 + i * 20, w, 6);
  }
  g.fillStyle = '#e8b04b';
  g.font = 'bold 15px ui-monospace, Consolas, monospace';
  g.fillText(kind === 'ops' ? 'LIFE SUPPORT  OK' : 'ROUTE AUX  ??', 12, S - 20);
  return finish(c, 1, 1);
}

// Banded planet with clouds; used on the big sphere outside.
export function planetTexture() {
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#dfeaf3');
  grad.addColorStop(0.18, '#5f93b8');
  grad.addColorStop(0.42, '#2f6b96');
  grad.addColorStop(0.6, '#27597f');
  grad.addColorStop(0.82, '#3d7fa0');
  grad.addColorStop(1, '#dbe8f1');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // continents
  g.fillStyle = 'rgba(74,98,74,0.85)';
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * W;
    const y = H * (0.22 + Math.random() * 0.55);
    const w = 30 + Math.random() * 120;
    const h = 12 + Math.random() * 60;
    g.beginPath();
    g.ellipse(x, y, w, h, Math.random(), 0, Math.PI * 2);
    g.fill();
  }
  // clouds
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    const r = 20 + Math.random() * 90;
    const cl = g.createRadialGradient(x, y, 0, x, y, r);
    cl.addColorStop(0, 'rgba(255,255,255,0.5)');
    cl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = cl;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// Soft radial glow for lamps, stars and the sun.
export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const S = 128;
  const c = canvas(S);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
