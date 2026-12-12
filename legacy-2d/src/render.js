// Canvas renderer: districts, roads, buildings, entities, lighting, maps.

import { TILE, BLOCKS, PITCH, ROAD_W, WORLD_W, DISTRICTS, VEHICLE_TYPES } from './config.js';
import { clamp, dist } from './util.js';

const ROAD_PX = ROAD_W * TILE;

export function resizeCanvas(canvas, ctx) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return dpr;
}

export function render(ctx, game) {
  const dpr = game.dpr;
  const cssW = ctx.canvas.width / dpr;
  const cssH = ctx.canvas.height / dpr;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0a0d10';
  ctx.fillRect(0, 0, cssW, cssH);

  const cam = game.camera;
  const zoom = game.zoom;
  const halfW = cssW / (2 * zoom) + 120;
  const halfH = cssH / (2 * zoom) + 120;
  const view = { x0: cam.x - halfW, y0: cam.y - halfH, x1: cam.x + halfW, y1: cam.y + halfH };

  ctx.save();
  ctx.translate(cssW / 2, cssH / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -cam.y);

  drawGround(ctx, game, view);
  drawRoads(ctx, game, view);
  drawBuildings(ctx, game, view);
  drawWorldMarkers(ctx, game);
  drawEntities(ctx, game, view);

  ctx.restore();

  drawLighting(ctx, game, cssW, cssH);
  drawScreenFx(ctx, game, cssW, cssH);
}

function drawGround(ctx, game, view) {
  const { world } = game;
  ctx.fillStyle = '#0e1215';
  ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);

  for (const blk of world.blocks) {
    if (blk.x + blk.w < view.x0 || blk.x > view.x1 || blk.y + blk.h < view.y0 || blk.y > view.y1) continue;
    ctx.fillStyle = '#1c2329';
    ctx.fillRect(blk.x, blk.y, blk.w, blk.h);
    const d = DISTRICTS[blk.district];
    ctx.fillStyle = d.pad;
    ctx.fillRect(blk.x + 16, blk.y + 16, blk.w - 32, blk.h - 32);
  }
}

function drawRoads(ctx, game, view) {
  const { world } = game;
  ctx.fillStyle = '#151a1e';

  for (let i = 0; i <= BLOCKS; i++) {
    const x = i * PITCH * TILE;
    if (x + ROAD_PX < view.x0 || x - ROAD_PX > view.x1) continue;
    ctx.fillRect(x - ROAD_PX / 2, view.y0, ROAD_PX, view.y1 - view.y0);
  }
  for (let j = 0; j <= BLOCKS; j++) {
    const y = j * PITCH * TILE;
    if (y + ROAD_PX < view.y0 || y - ROAD_PX > view.y1) continue;
    ctx.fillRect(view.x0, y - ROAD_PX / 2, view.x1 - view.x0, ROAD_PX);
  }

  // Lane markings
  ctx.strokeStyle = 'rgba(226, 236, 245, 0.13)';
  ctx.lineWidth = 2;
  ctx.setLineDash([16, 22]);
  ctx.beginPath();
  for (let i = 0; i <= BLOCKS; i++) {
    const x = i * PITCH * TILE;
    if (x < view.x0 - ROAD_PX || x > view.x1 + ROAD_PX) continue;
    ctx.moveTo(x, view.y0);
    ctx.lineTo(x, view.y1);
  }
  for (let j = 0; j <= BLOCKS; j++) {
    const y = j * PITCH * TILE;
    if (y < view.y0 - ROAD_PX || y > view.y1 + ROAD_PX) continue;
    ctx.moveTo(view.x0, y);
    ctx.lineTo(view.x1, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawBuildings(ctx, game, view) {
  const { world, player } = game;
  for (const b of world.buildings) {
    if (b.x + b.w < view.x0 || b.x > view.x1 || b.y + b.h < view.y0 || b.y > view.y1) continue;
    const spec = b.spec;
    const open = !!spec.open;

    if (open) {
      ctx.fillStyle = spec.roof;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      // deterministic scatter of trees / crop rows
      const seedCount = b.type === 'forest' ? 22 : b.type === 'farm' ? 7 : 12;
      for (let i = 0; i < seedCount; i++) {
        const rx = b.x + ((Math.sin(b.id * 12.9898 + i * 78.233) * 43758.5453) % 1 + 1) % 1 * (b.w - 24) + 12;
        const ry = b.y + ((Math.sin(b.id * 39.3468 + i * 11.135) * 24634.6345) % 1 + 1) % 1 * (b.h - 24) + 12;
        if (b.type === 'farm') {
          ctx.fillStyle = i % 2 ? '#3a4a22' : '#44551f';
          ctx.fillRect(b.x + 18, ry, b.w - 36, 8);
        } else {
          ctx.fillStyle = i % 3 === 0 ? '#2a4a2c' : '#23401f';
          ctx.beginPath();
          ctx.arc(rx, ry, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.beginPath();
          ctx.arc(rx + 2, ry + 3, 9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      continue;
    }

    // shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fillRect(b.x + 7, b.y + 9, b.w, b.h);

    // body
    ctx.fillStyle = spec.wall;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = spec.roof;
    ctx.fillRect(b.x + 5, b.y + 5, b.w - 10, b.h - 10);

    // roof detail
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(b.x + 12, b.y + 12, Math.max(8, b.w - 24), 7);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    const acCount = b.w > 170 ? 2 : 1;
    for (let i = 0; i < acCount; i++) {
      ctx.fillRect(b.x + b.w - 38 - i * 26, b.y + b.h - 34, 14, 14);
    }

    // awning strip on the street-facing side
    if (b.enterable) {
      ctx.fillStyle = 'rgba(232, 176, 75, 0.5)';
      const d = b.door;
      const onVertical = Math.abs(d.x - b.x) < 2 || Math.abs(d.x - (b.x + b.w)) < 2;
      if (onVertical) {
        const w = 5;
        ctx.fillRect(d.x < b.x + b.w / 2 ? b.x : b.x + b.w - w, d.y - 26, w, 52);
      } else {
        const h = 5;
        ctx.fillRect(d.x - 26, d.y < b.y + b.h / 2 ? b.y : b.y + b.h - h, 52, h);
      }
    }

    // outline + ownership / sale highlight
    let stroke = 'rgba(0,0,0,0.5)';
    if (b.owned) stroke = 'rgba(95, 208, 138, 0.55)';
    else if (b.forSale) stroke = 'rgba(232, 176, 75, 0.5)';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = b.owned || b.forSale ? 2 : 1;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);

    if (player.home === b) {
      ctx.fillStyle = 'rgba(95, 208, 138, 0.9)';
      ctx.fillRect(b.x + b.w - 16, b.y + 6, 10, 10);
    }

    if (b.landmark) {
      const colors = { jail: '#4f9dd6', dealership: '#e8b04b', scrapyard: '#c07a3a', depot: '#a98bff', garage: '#5fd08a' };
      ctx.fillStyle = colors[b.landmark] || '#ffffff';
      ctx.globalAlpha = 0.9;
      ctx.fillRect(b.x + 8, b.y + 8, 12, 12);
      ctx.globalAlpha = 1;
    }

    if ((b.forSale || b.owned || b.landmark) && game.zoom > 0.85) {
      ctx.fillStyle = 'rgba(9, 12, 15, 0.72)';
      const label = b.label;
      ctx.font = '600 9px "Segoe UI", system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      ctx.fillRect(b.x + 6, b.y + b.h - 20, tw + 10, 15);
      ctx.fillStyle = b.owned ? '#9fe3b8' : b.landmark ? '#dfe7ee' : '#e8c182';
      ctx.fillText(label, b.x + 11, b.y + b.h - 9);
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawVehicle(ctx, v, game) {
  const s = v.spec;
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.rotate(v.heading);

  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  roundRect(ctx, -s.len / 2 + 2, -s.wid / 2 + 3, s.len, s.wid, 5);
  ctx.fill();

  ctx.fillStyle = v.color;
  roundRect(ctx, -s.len / 2, -s.wid / 2, s.len, s.wid, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // windscreen + roof
  ctx.fillStyle = 'rgba(20, 30, 40, 0.55)';
  roundRect(ctx, s.len * 0.02, -s.wid / 2 + 2.5, s.len * 0.34, s.wid - 5, 2);
  ctx.fill();

  if (v.stolen) {
    ctx.fillStyle = 'rgba(226, 84, 63, 0.85)';
    ctx.fillRect(-s.len / 2 + 3, -1, 4, 4);
  }
  if (v.owner === 'police') {
    const t = performance.now() / 130;
    ctx.fillStyle = Math.floor(t) % 2 ? '#3f8fe0' : '#e2543f';
    ctx.fillRect(-2, -s.wid / 2 - 1, 5, 3);
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawNPC(ctx, npc, game) {
  const bob = Math.sin(game.elapsed * 6 + npc.phase) * 1.6;
  const inside = !!npc.building;
  ctx.globalAlpha = inside ? 0.28 : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.arc(npc.x + 1, npc.y + 3, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = npc.shirt;
  ctx.beginPath();
  ctx.arc(npc.x, npc.y + bob, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = npc.hair;
  ctx.beginPath();
  ctx.arc(npc.x, npc.y + bob - 3.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx, game) {
  const p = game.player;
  if (p.vehicle) return;
  const bob = Math.sin(game.elapsed * 8) * 1.4;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(p.x + 1, p.y + 4, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4fd6e8';
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0d1114';
  ctx.beginPath();
  ctx.arc(p.x + Math.cos(p.heading) * 2.5, p.y + bob + Math.sin(p.heading) * 2.5, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(79, 214, 232, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 13 + Math.sin(game.elapsed * 3) * 1.5, 0, Math.PI * 2);
  ctx.stroke();
}

function drawEntities(ctx, game, view) {
  const p = game.player;
  const items = [];

  for (const npc of game.npcs) {
    if (npc.x < view.x0 || npc.x > view.x1 || npc.y < view.y0 || npc.y > view.y1) continue;
    items.push({ y: npc.y, kind: 'npc', ref: npc });
  }
  for (const v of game.vehicles) {
    if (v.x < view.x0 || v.x > view.x1 || v.y < view.y0 || v.y > view.y1) continue;
    items.push({ y: v.y, kind: 'vehicle', ref: v });
  }
  for (const car of game.traffic) {
    if (car.x < view.x0 || car.x > view.x1 || car.y < view.y0 || car.y > view.y1) continue;
    items.push({ y: car.y, kind: 'traffic', ref: car });
  }
  for (const u of game.crime.units) {
    items.push({ y: u.vehicle.y, kind: 'police', ref: u.vehicle });
  }
  items.push({ y: p.y, kind: 'player', ref: p });

  items.sort((a, b) => a.y - b.y);

  for (const it of items) {
    if (it.kind === 'npc') drawNPC(ctx, it.ref, game);
    else if (it.kind === 'vehicle') drawVehicle(ctx, it.ref, game);
    else if (it.kind === 'traffic') drawVehicle(ctx, it.ref, game);
    else if (it.kind === 'police') drawVehicle(ctx, it.ref, game);
    else if (it.kind === 'player') {
      if (p.vehicle) {
        ctx.strokeStyle = 'rgba(79, 214, 232, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.vehicle.x, p.vehicle.y, 26, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawPlayer(ctx, game);
    }
  }
}

function drawWorldMarkers(ctx, game) {
  const t = game.elapsed;

  if (game.gig) {
    const point = game.gig.stage === 0 ? game.gig.from : game.gig.to;
    const pulse = 1 + Math.sin(t * 4) * 0.12;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#e8b04b';
    ctx.fillStyle = 'rgba(232, 176, 75, 0.18)';
    ctx.lineWidth = 2.5;
    const s = 16 * pulse;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.restore();
  }

  for (const c of game.crime.cases) {
    if (c.state === 'cold' || c.state === 'closed') continue;
    const wanted = c.state === 'warrant';
    ctx.strokeStyle = wanted ? 'rgba(226, 84, 63, 0.7)' : 'rgba(79, 200, 232, 0.42)';
    ctx.lineWidth = 2;
    const r = 46 + Math.sin(t * 2.5 + c.id) * 8;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (game.focus && game.focus.kind === 'building') {
    const b = game.focus.target;
    ctx.strokeStyle = 'rgba(79, 214, 232, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6);
  }
}

function drawLighting(ctx, game, w, h) {
  const light = game.lightLevel;
  if (light <= 0.01) return;

  ctx.save();
  ctx.fillStyle = `rgba(6, 10, 20, ${0.6 * light})`;
  ctx.fillRect(0, 0, w, h);

  const cam = game.camera;
  const zoom = game.zoom;
  const toScreen = (x, y) => [
    (x - cam.x) * zoom + w / 2,
    (y - cam.y) * zoom + h / 2,
  ];

  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i <= BLOCKS; i++) {
    for (let j = 0; j <= BLOCKS; j++) {
      const [sx, sy] = toScreen(i * PITCH * TILE, j * PITCH * TILE);
      if (sx < -220 || sy < -220 || sx > w + 220 || sy > h + 220) continue;
      const r = 170 * zoom;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, `rgba(255, 214, 150, ${0.16 * light})`);
      g.addColorStop(0.5, `rgba(255, 190, 120, ${0.06 * light})`);
      g.addColorStop(1, 'rgba(255, 190, 120, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
  }

  const p = game.player;
  const [px, py] = toScreen(p.x, p.y);
  const rg = ctx.createRadialGradient(px, py, 0, px, py, 240 * zoom);
  rg.addColorStop(0, `rgba(180, 220, 255, ${0.1 * light})`);
  rg.addColorStop(1, 'rgba(180, 220, 255, 0)');
  ctx.fillStyle = rg;
  ctx.fillRect(px - 240, py - 240, 480, 480);

  if (p.vehicle) {
    const angle = p.vehicle.heading;
    const hx = px + Math.cos(angle) * 90 * zoom;
    const hy = py + Math.sin(angle) * 90 * zoom;
    const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, 210 * zoom);
    hg.addColorStop(0, `rgba(255, 245, 210, ${0.2 * light})`);
    hg.addColorStop(1, 'rgba(255, 245, 210, 0)');
    ctx.fillStyle = hg;
    ctx.fillRect(hx - 210, hy - 210, 420, 420);
  }

  ctx.restore();
}

function drawScreenFx(ctx, game, w, h) {
  const vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.78);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  const warrant = game.crime.activeWarrant;
  if (warrant) {
    const pulse = 0.1 + Math.sin(game.elapsed * 3.2) * 0.05;
    const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
    edge.addColorStop(0, 'rgba(226, 84, 63, 0)');
    edge.addColorStop(1, `rgba(226, 84, 63, ${pulse})`);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, w, h);
  }
}

// ---------- Maps ----------

export function buildMapTexture(world, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const scale = size / WORLD_W;

  ctx.fillStyle = '#0b0f12';
  ctx.fillRect(0, 0, size, size);

  for (const blk of world.blocks) {
    const d = DISTRICTS[blk.district];
    ctx.fillStyle = d.pad;
    ctx.fillRect(blk.x * scale, blk.y * scale, blk.w * scale, blk.h * scale);
  }

  ctx.fillStyle = '#2b343c';
  const roadWidth = Math.max(1.5, ROAD_PX * scale);
  for (let i = 0; i <= BLOCKS; i++) {
    ctx.fillRect(i * PITCH * TILE * scale - roadWidth / 2, 0, roadWidth, size);
    ctx.fillRect(0, i * PITCH * TILE * scale - roadWidth / 2, size, roadWidth);
  }

  for (const b of world.buildings) {
    if (b.spec.open) continue;
    ctx.fillStyle = b.landmark ? '#8a97a3' : '#38424c';
    ctx.fillRect(b.x * scale, b.y * scale, Math.max(1, b.w * scale), Math.max(1, b.h * scale));
  }
  return canvas;
}

const landmarkColors = {
  jail: '#4f9dd6', dealership: '#e8b04b', scrapyard: '#c07a3a', depot: '#a98bff', garage: '#5fd08a',
};

export function renderMinimap(canvas, game) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  if (!game.mapTexture) game.mapTexture = buildMapTexture(game.world, size);
  const scale = size / WORLD_W;

  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(game.mapTexture, 0, 0, size, size);

  // viewport indicator
  const viewW = (ctx.canvas.width / game.dpr / game.zoom) * scale;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(game.camera.x * scale - viewW / 2, game.camera.y * scale - viewW / 2, viewW, viewW);

  for (const b of game.world.buildings) {
    if (!b.landmark) continue;
    ctx.fillStyle = landmarkColors[b.landmark] || '#fff';
    ctx.fillRect(b.door.x * scale - 2.5, b.door.y * scale - 2.5, 5, 5);
  }

  if (game.gig) {
    const point = game.gig.stage === 0 ? game.gig.from : game.gig.to;
    ctx.fillStyle = '#e8b04b';
    ctx.fillRect(point.x * scale - 2, point.y * scale - 2, 4, 4);
  }

  for (const u of game.crime.units) {
    ctx.fillStyle = '#e2543f';
    ctx.fillRect(u.vehicle.x * scale - 1.5, u.vehicle.y * scale - 1.5, 3, 3);
  }

  ctx.fillStyle = '#4fd6e8';
  ctx.beginPath();
  ctx.arc(game.player.x * scale, game.player.y * scale, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(79,214,232,0.4)';
  ctx.beginPath();
  ctx.arc(game.player.x * scale, game.player.y * scale, 7, 0, Math.PI * 2);
  ctx.stroke();
}

export function renderFullMap(canvas, game) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const scale = size / WORLD_W;
  if (!game.fullMapTexture) game.fullMapTexture = buildMapTexture(game.world, size);
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(game.fullMapTexture, 0, 0, size, size);

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
  for (const blk of game.world.blocks) {
    if (blk.bi % 4 !== 2 || blk.bj % 4 !== 2) continue;
    ctx.fillStyle = DISTRICTS[blk.district].accent;
    ctx.globalAlpha = 0.55;
    ctx.fillText(DISTRICTS[blk.district].name, blk.x * scale + 4, blk.y * scale + 14);
    ctx.globalAlpha = 1;
  }

  for (const b of game.world.buildings) {
    if (!b.landmark) continue;
    ctx.fillStyle = landmarkColors[b.landmark] || '#fff';
    ctx.beginPath();
    ctx.arc(b.door.x * scale, b.door.y * scale, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(b.label, b.door.x * scale + 8, b.door.y * scale + 3.5);
  }

  for (const o of game.economy.offers()) {
    if (o.building.district === 'rural' && o.kind === 'property') continue;
    ctx.fillStyle = o.kind === 'business' ? 'rgba(232,176,75,0.8)' : 'rgba(95,208,138,0.75)';
    ctx.fillRect(o.building.x * scale, o.building.y * scale, Math.max(2, o.building.w * scale), Math.max(2, o.building.h * scale));
  }

  for (const c of game.crime.cases) {
    if (c.state === 'cold' || c.state === 'closed') continue;
    ctx.strokeStyle = c.state === 'warrant' ? '#e2543f' : 'rgba(79,200,232,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c.x * scale, c.y * scale, 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (game.gig) {
    const point = game.gig.stage === 0 ? game.gig.from : game.gig.to;
    ctx.fillStyle = '#e8b04b';
    ctx.beginPath();
    ctx.arc(point.x * scale, point.y * scale, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#4fd6e8';
  ctx.beginPath();
  ctx.arc(game.player.x * scale, game.player.y * scale, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(79,214,232,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(game.player.x * scale, game.player.y * scale, 11, 0, Math.PI * 2);
  ctx.stroke();

  // legend
  ctx.fillStyle = 'rgba(8,11,14,0.8)';
  ctx.fillRect(12, size - 78, 210, 66);
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  ctx.strokeRect(12, size - 78, 210, 66);
  const legend = [
    ['#4fd6e8', 'You'],
    ['#e2543f', 'Police'],
    ['#e8b04b', 'Business / contract'],
    ['#5fd08a', 'Property for sale'],
  ];
  ctx.font = '600 9px "Segoe UI", system-ui, sans-serif';
  legend.forEach(([c, label], i) => {
    ctx.fillStyle = c;
    ctx.fillRect(24, size - 66 + i * 15, 7, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText(label, 38, size - 59 + i * 15);
  });
}
