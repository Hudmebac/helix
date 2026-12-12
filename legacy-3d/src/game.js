// Game orchestrator for the 3D build.

import {
  SEED, MIN_PER_SEC, WALK_SPEED, RUN_SPEED, ITEMS, SHOP_CATEGORIES, SHOP_NAMES, QUALITY, TECH_NODES, STATION,
} from './config.js';
import { RoadNetwork } from './roadnet.js';
import { generateCity, nearestBuilding, districtAt, nearestParking, makeBays } from './world3d.js';
import { createNPCs, updateNPC, nearestNPC, spawnCitizen } from './npc.js';
import { createVehicle, updateVehiclePhysics, createTraffic, updateTraffic, VEHICLE_TYPES, pickVehicleType } from './vehicle.js';
import { Station, BUILD_KINDS } from './station.js';
import { CrimeSystem } from './crime.js';
import { Economy } from './economy.js';
import { Inventory, navDestinations } from './inventory.js';
import { attack } from './combat.js';
import { Scene3D } from './scene3d.js';
import { UI } from './ui.js';
import { readSave, writeSave, serialize, applySave, clearSave } from './save.js';
import { clamp, dist, mulberry32, money, clockText, pick } from './util.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.rng = mulberry32(SEED ^ 0x9e3779b9);

    this.net = new RoadNetwork(SEED);
    this.city = generateCity(this.net, SEED);
    this.npcs = createNPCs(this.city, this.net, this.rng, 150);
    this.station = new Station(this);
    this.parkings = this.city.parkings;
    this.plots = this.city.plots;
    this.vehicles = [];
    this.spawnParkedVehicles();
    this.traffic = createTraffic(this.net, this.rng, 24);
    this.citizenTimer = 0;
    this.crashCooldown = 0;

    this.player = {
      name: 'Alex Reyes',
      x: 0, z: 0, heading: 0,
      money: 9500, civic: 42, notoriety: 0, heat: 0,
      hp: 100, armor: 0,
      needs: { energy: 88, hunger: 78, hygiene: 82 },
      vehicle: null, home: null,
      properties: [], businesses: [], record: [],
      moving: false,
      groundY: 0.19,
    };

    this.inventory = new Inventory(this);
    this.equipped = null;
    this.nextAttackAt = 0;
    this.attackAnim = 0;

    this.day = 1;
    this.clockMinutes = 8 * 60;
    this.speed = 1;
    this.started = false;
    this.saveDisabled = false;
    this.autosaveTimer = 0;
    this.elapsed = 0;
    this.focus = null;
    this.gig = null;
    this.nav = null;
    this.keys = new Set();
    this.feed = [];
    this.feedVersion = 0;
    this.look = { yaw: 0, pitch: -0.05, offset: 0, glance: 0 };
    this.steerVisual = 0;

    this.crime = new CrimeSystem(this);
    this.economy = new Economy(this);
    this.scene = new Scene3D(this, canvas);
    this.scene.build(this.net, this.city);
    this.scene.createTrafficMeshes(this.traffic);
    this.ui = new UI(this);

    this.spawnPlayer();
    this.bindInput();
    this.scene.resize();
    window.addEventListener('resize', () => this.scene.resize());

    window.addEventListener('pagehide', () => this.saveNow(false));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.saveNow(false);
    });

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- setup ----------
  spawnParkedVehicles() {
    const rng = this.rng;
    const allowRare = this.station ? this.station.hasTech('shipyard') : false;

    // Most of the fleet lives in bays, not on the deck.
    for (const lot of this.city.parkings) {
      const fill = lot.kind === 'garage' ? 0.3 : 0.42;
      for (const bay of lot.bays) {
        if (rng() > fill) continue;
        if (this.vehicles.length >= 82) break;
        const type = pickVehicleType(rng, { allowRare });
        const v = createVehicle(type, bay.x, bay.z, { owner: 'npc', heading: bay.heading });
        v.parked = true;
        v.lotId = lot.id;
        bay.taken = true;
        this.vehicles.push(v);
      }
    }

    // A handful at the kerb so the deck is not empty.
    for (const edge of this.net.edges) {
      if (edge.type === 'motorway' || this.vehicles.length >= 96) continue;
      for (let d = 30; d < edge.length - 24; d += 80 + rng() * 60) {
        if (rng() > 0.4) continue;
        const side = rng() < 0.5 ? 1 : -1;
        const p = this.net.lanePoint(edge.id, 0, d, side * (edge.width / 2 - 1.1));
        const type = pickVehicleType(rng, { allowRare: false });
        const v = createVehicle(type, p.x, p.z, {
          owner: 'npc',
          heading: Math.atan2(p.tx, p.tz) + (side > 0 ? 0 : Math.PI),
        });
        v.parked = true;
        this.vehicles.push(v);
      }
    }
  }

  spawnPlayer() {
    const homes = this.city.buildings.filter((b) => b.kind === 'block' || b.kind === 'house' || b.kind === 'habitat');
    // Start in the core, where the station actually looks like a station.
    const home = homes.find((b) => b.district === 'downtown') || homes.find((b) => b.district === 'commercial') || homes[0] || this.city.buildings[0];
    this.player.home = home;
    home.owned = true;
    home.ownerName = this.player.name;
    home.label = 'Your Apartment';
    this.player.x = home.door.x + 2;
    this.player.z = home.door.z + 2;
    this.player.heading = Math.atan2(home.door.x - home.x, home.door.z - home.z);
    this.look.yaw = this.player.heading;

    const node = this.net.nearestNode(home.door.x, home.door.z).node;
    const edge = this.net.edges[node.links[0].edge];
    const p = this.net.lanePoint(edge.id, 0, 18, edge.width / 2 - 1.2);
    const car = createVehicle('sedan', p.x, p.z, {
      owner: 'player',
      color: 0x8d8878,
      plate: 'ALX-0417',
      heading: Math.atan2(p.tx, p.tz),
    });
    this.vehicles.push(car);
    this.homeCar = car;
  }

  start(restored = false) {
    this.started = true;
    this.speed = 1;
    this.autosaveTimer = 0;
    if (restored) {
      this.emit('Session restored', 'good', true);
      return;
    }
    this.emit('You step out into the city.', 'dim');
    this.emit(`You have ${money(this.player.money)} and a sedan with a dented door.`, 'money');
    this.emit('Click to look around · WASD to walk · E to interact', 'dim');
  }

  // ---------- accessors ----------
  totalMinutes() { return (this.day - 1) * 1440 + this.clockMinutes; }
  minutesPerSecond() { return MIN_PER_SEC; }
  moneyText(n) { return money(n); }
  timeText() { return clockText(this.clockMinutes); }
  itemDef(id) { return ITEMS[id] || null; }

  districtName() {
    return this.economy.districtName(districtAt(this.player.x, this.player.z));
  }

  placeName(x, z) {
    const nn = this.net.nearestNode(x, z);
    const link = nn.node.links[0];
    return link ? this.net.edges[link.edge].name : 'the city';
  }

  // ---------- loop ----------
  frame(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000 || 0);
    this.lastFrame = now;
    this.elapsed += dt;
    if (this.started) {
      this.update(dt);
      this.autosaveTimer += dt;
      if (this.autosaveTimer > 15) {
        this.autosaveTimer = 0;
        this.saveNow(false);
      }
    }
    this.scene.update(dt);
    this.scene.render();
    this.ui.update();
    requestAnimationFrame((t) => this.frame(t));
  }

  update(dt) {
    this.net.time += dt;
    if (this.attackAnim > 0) this.attackAnim -= dt;
    if (this.speed === 0) {
      this.focus = this.computeFocus();
      return;
    }

    this.clockMinutes += dt * this.speed * MIN_PER_SEC;
    while (this.clockMinutes >= 1440) {
      this.clockMinutes -= 1440;
      this.day++;
      this.onNewDay();
    }

    this.updatePlayer(dt);
    for (const npc of this.npcs) updateNPC(npc, dt, this);
    for (const car of this.traffic) updateTraffic(car, dt, this.net, this.rng);
    this.crime.update(dt);
    this.station.update(dt);
    this.updateCitizens(dt);
    this.updateNeeds(dt);
    this.updateNav();
    this.updateGig();
    if (this.crashCooldown > 0) this.crashCooldown -= dt;
    this.focus = this.computeFocus();
  }

  updatePlayer(dt) {
    const p = this.player;
    const k = this.keys;
    const fwd = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const strafe = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);

    if (p.vehicle) {
      const steer = (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0);
      this.steerVisual += (steer - this.steerVisual) * Math.min(1, dt * 8);
      updateVehiclePhysics(p.vehicle, dt, {
        throttle: fwd,
        steer,
        brake: k.has(' '),
      }, this);
      p.x = p.vehicle.x;
      p.z = p.vehicle.z;
      p.heading = p.vehicle.heading;
      p.moving = Math.abs(p.vehicle.speed) > 0.5;
      p.groundY = 0.02;
      this.look.offset = clamp(this.look.offset, -2.4, 2.4);
      if (fwd !== 0) this.look.offset *= Math.pow(0.35, dt);
      return;
    }

    const yaw = this.look.yaw;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = -Math.cos(yaw);
    const rz = Math.sin(yaw);
    let mx = fx * fwd + rx * strafe;
    let mz = fz * fwd + rz * strafe;
    const len = Math.hypot(mx, mz);
    p.moving = len > 0.01;
    if (!p.moving) {
      p.heading = yaw;
      this.steerVisual *= Math.pow(0.1, dt);
      return;
    }
    mx /= len;
    mz /= len;
    const speed = (k.has('shift') ? RUN_SPEED : WALK_SPEED) * (p.needs.energy < 15 ? 0.75 : 1);
    const nx = p.x + mx * speed * dt;
    const nz = p.z + mz * speed * dt;
    if (!this.blockedAt(nx, p.z, 0.35) && !this.vehicleAt(nx, p.z, 0.5)) p.x = nx;
    if (!this.blockedAt(p.x, nz, 0.35) && !this.vehicleAt(p.x, nz, 0.5)) p.z = nz;
    p.heading = Math.atan2(mx, mz);
    p.steerVisual = 0;
    p.groundY = this.groundHeightAt(p.x, p.z);
  }

  // Colonists arrive as the station grows; too many bodies hurts the frame rate.
  updateCitizens(dt) {
    this.citizenTimer += dt;
    if (this.citizenTimer < 4) return;
    this.citizenTimer = 0;
    const pop = this.station.population;
    const target = Math.min(230, 110 + Math.floor(Math.max(0, pop - 240) / 9));
    if (this.npcs.length < target) {
      spawnCitizen(this, Math.min(2, target - this.npcs.length));
    }
  }

  updateNeeds(dt) {
    const p = this.player;
    const hours = (dt * this.speed * MIN_PER_SEC) / 60;
    p.needs.energy = clamp(p.needs.energy - hours * 4.2, 0, 100);
    p.needs.hunger = clamp(p.needs.hunger - hours * 5.0, 0, 100);
    p.needs.hygiene = clamp(p.needs.hygiene - hours * 2.6, 0, 100);
    if (p.hp < 100 && this.damageCooldown <= 0) p.hp = Math.min(100, p.hp + dt * 1.4);
    if (this.damageCooldown > 0) this.damageCooldown -= dt;

    // Starving actually costs you; the rest is flavour.
    if (p.needs.hunger <= 0) {
      p.hp = Math.max(0, p.hp - dt * 0.9);
      if (p.hp <= 0) this.hospitalise('starvation');
      this.hungerWarned = (this.hungerWarned || 0) + dt;
      if (this.hungerWarned > 25) {
        this.hungerWarned = 0;
        this.emit('You are starving — eat something', 'crime', true);
      }
    } else {
      this.hungerWarned = 0;
    }
  }

  updateNav() {
    if (!this.nav) return;
    const d = dist(this.player.x, this.player.z, this.nav.x, this.nav.z);
    this.nav.distance = d;
    if (d < 9) {
      this.emit(`Arrived: ${this.nav.label}`, 'good', true);
      this.clearNav();
    }
  }

  updateGig() {
    if (!this.gig) return;
    if (this.totalMinutes() > this.gig.deadline + 200) {
      this.gig = null;
      this.emit('Contract expired', 'dim', true);
    }
  }

  onNewDay() {
    this.economy.settleDay();
    this.player.heat = Math.max(0, this.player.heat - 10);
    this.emit(`Day ${this.day}`, 'dim');
  }

  // ---------- collisions ----------
  blockedAt(x, z, pad = 0) {
    const limit = this.net.extent + 40;
    if (Math.abs(x) > limit || Math.abs(z) > limit) return { outOfBounds: true };
    for (const b of this.city.buildings) {
      if (Math.abs(x - b.x) > b.w + b.d + 4 + pad || Math.abs(z - b.z) > b.w + b.d + 4 + pad) continue;
      const dx = x - b.x;
      const dz = z - b.z;
      const cos = Math.cos(b.rot);
      const sin = Math.sin(b.rot);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) < b.w / 2 + pad && Math.abs(lz) < b.d / 2 + pad) return b;
    }
    return null;
  }

  // Height of the walking surface: raised pavement or road deck.
  groundHeightAt(x, z) {
    for (const n of this.net.nodes) {
      const dx = x - n.x;
      const dz = z - n.z;
      const r = n.radius || 8;
      if (dx * dx + dz * dz < r * r) return 0.03;
    }
    for (const e of this.net.edges) {
      const hw = e.width / 2;
      const pts = e.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i].x;
        const az = pts[i].z;
        const vx = pts[i + 1].x - ax;
        const vz = pts[i + 1].z - az;
        const l2 = vx * vx + vz * vz || 1;
        let t = ((x - ax) * vx + (z - az) * vz) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ddx = ax + vx * t - x;
        const ddz = az + vz * t - z;
        if (ddx * ddx + ddz * ddz < hw * hw) return 0.03;
      }
    }
    return 0.19;
  }

  // Solid vehicles: you cannot walk through a parked car.
  vehicleAt(x, z, pad = 0.5) {
    for (const v of this.vehicles) {
      if (this.player.vehicle === v) continue;
      const dx = x - v.x;
      const dz = z - v.z;
      if (Math.abs(dx) > 4.5 || Math.abs(dz) > 4.5) continue;
      const cos = Math.cos(v.heading);
      const sin = Math.sin(v.heading);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) < v.spec.wid / 2 + pad && Math.abs(lz) < v.spec.len / 2 + pad) return v;
    }
    return null;
  }

  onCrash(v, impact, hit) {
    if (impact < 0.12 || this.crashCooldown > 0) return;
    this.crashCooldown = 0.4;
    this.noise(v.x, v.z, 30, impact);
    if (impact > 0.55) {
      this.emit(`${v.label}: heavy impact, hull integrity ${Math.round((1 - v.damage) * 100)}%`, 'crime', true);
    } else if (impact > 0.25) {
      this.emit('You scrape along the structure', 'dim');
    }
    if (v.damage > 0.99) {
      v.speed = 0;
      this.emit(`${v.label} is wrecked — it will barely move`, 'crime', true);
    }
  }

  rayWall(x, z, dx, dz, maxT) {
    for (let t = 1; t < maxT; t += 1.6) {
      if (this.blockedAt(x + dx * t, z + dz * t, 0)) return t;
    }
    return maxT;
  }

  noise(x, z, radius, intensity) {
    for (const unit of this.crime.units) {
      if (dist(x, z, unit.vehicle.x, unit.vehicle.z) < radius) {
        this.player.heat = clamp(this.player.heat + 6 * intensity, 0, 100);
        break;
      }
    }
  }

  muzzleFlash(t, dx, dz) {
    this.scene.tracer(this.player.x, this.player.z, dx, dz, t);
  }

  damagePlayer(amount, source) {
    const p = this.player;
    const mitigated = amount * (1 - p.armor);
    p.hp -= mitigated;
    this.damageCooldown = 6;
    if (p.hp <= 0) {
      p.hp = 0;
      this.hospitalise(source);
    }
  }

  hospitalise(source) {
    const fine = Math.round(this.player.money * 0.12);
    this.player.money -= fine;
    this.player.hp = 55;
    this.advanceTime(4 * 60);
    const hospital = this.net.landmarks.hospital || this.net.landmarks.police;
    if (hospital) {
      this.player.x = hospital.door.x + 3;
      this.player.z = hospital.door.z + 3;
      this.player.vehicle = null;
    }
    this.emit(`You were hospitalised after ${source}`, 'crime', true);
    this.ui.showModal('HOSPITAL', `You were beaten badly by <b>${source}</b>.<br><br>
      Medical costs: <b>${money(fine)}</b><br>Time lost: <b>4 hours</b>`, [
      { label: 'LEAVE', act: 'closeModal' },
    ]);
  }

  // ---------- interaction ----------
  computeFocus() {
    const p = this.player;
    if (p.vehicle) {
      return { kind: 'exit', label: `Exit the ${p.vehicle.label}` };
    }

    const vehicle = this.nearVehicle(3.6);
    if (vehicle) {
      if (vehicle.owner === 'player') {
        return { kind: 'vehicle', target: vehicle, label: `Enter your ${vehicle.label}${vehicle.stolen ? ' (stolen)' : ''}` };
      }
      return { kind: 'hotwire', target: vehicle, label: `Hotwire the ${vehicle.label} · crime` };
    }

    const npc = nearestNPC(this, p.x, p.z, 2.8);
    if (npc) return { kind: 'npc', target: npc, label: `Talk to ${npc.name}` };

    const door = nearestBuilding(this.city.buildings, p.x, p.z, 4.5, (b) => b.enterable);
    if (door) {
      if (door.shop) return { kind: 'shop', target: door, label: `Enter ${door.shop.name}` };
      return { kind: 'landmark', target: door, label: `Enter ${door.label}` };
    }
    return null;
  }

  nearVehicle(maxDist) {
    let best = null;
    let bd = maxDist;
    for (const v of this.vehicles) {
      const d = dist(this.player.x, this.player.z, v.x, v.z);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  interact() {
    const f = this.focus;
    if (!f) return;
    if (f.kind === 'exit') {
      const v = this.player.vehicle;
      v.speed = 0;
      v.parked = true;
      this.player.vehicle = null;
      this.look.yaw = v.heading;
      this.emit(`Left the ${v.label}`, 'dim');
    } else if (f.kind === 'vehicle') {
      this.enterVehicle(f.target);
    } else if (f.kind === 'hotwire') {
      this.hotwire(f.target);
    } else if (f.kind === 'npc') {
      this.talk(f.target);
    } else if (f.kind === 'shop' || f.kind === 'landmark') {
      this.ui.openInterior(f.target);
    }
  }

  enterVehicle(v) {
    this.player.vehicle = v;
    v.parked = false;
    this.player.x = v.x;
    this.player.z = v.z;
    this.look.offset = 0;
    this.look.pitch = -0.04;
    this.emit(`In the ${v.label}`, 'dim');
  }

  hotwire(v) {
    this.crime.commit('Vehicle Theft', {
      label: `Stole a ${v.label}`,
      severity: 3,
      x: v.x,
      z: v.z,
      plate: v.plate,
    });
    v.stolen = true;
    v.owner = 'player';
    v.parked = false;
    this.player.vehicle = v;
    this.look.offset = 0;
    this.emit(`Hotwired a ${v.label}`, 'crime', true);
  }

  talk(npc) {
    const lines = npc.opinion < -30
      ? ['I know what you did. Stay away from me.']
      : npc.opinion > 40
        ? ['Good to see you. People say you are alright.']
        : ['Busy day.', 'This city never slows down.', 'Careful after dark.', 'You look like you need a coffee.'];
    this.emit(`${npc.name}: "${pick(this.rng, lines)}"`, 'dim');
    npc.opinion = clamp(npc.opinion + 2, -100, 100);
  }

  attack() {
    if (this.ui.modalOpen || this.ui.panelName) return;
    attack(this);
  }

  // ---------- shops / interiors ----------
  buyItem(id, price) {
    return this.inventory.buy(id, price, null);
  }

  useItem(id) {
    this.inventory.use(id);
  }

  equipItem(id) {
    this.inventory.equip(id);
  }

  interiorActions(b) {
    const acts = [];
    const p = this.player;
    if (b.shop) {
      acts.push({ label: 'Browse the shelves', note: `${SHOP_CATEGORIES[b.shop.category].label} · ${b.shop.name}`, act: 'shop', button: 'BROWSE' });
    }
    if (b.landmark === 'police') {
      const heat = Math.round(p.heat);
      const fine = this.crime.fine;
      acts.push({
        label: heat >= 8 ? 'Settle your security file' : 'Security file is clean',
        note: heat >= 8 ? `Heat ${heat} · ${money(fine)}` : 'Nothing outstanding against you',
        act: 'settle',
        button: 'SETTLE',
        price: heat >= 8 ? fine : 0,
        disabled: heat < 8 || p.money < fine,
        tone: heat >= 40 ? 'primary' : '',
      });
      acts.push({ label: 'Hand yourself in', note: 'Six hours in holding, the fine comes out of your account', act: 'surrender', button: 'SURRENDER', tone: 'danger' });
    }
    if (b.landmark === 'garage' && p.vehicle) {
      const cost = Math.round(p.vehicle.spec.value * p.vehicle.damage * 0.35) + 120;
      acts.push({ label: `Repair the ${p.vehicle.label}`, note: `Condition ${Math.round((1 - p.vehicle.damage) * 100)}%`, act: 'repair', price: cost, button: 'REPAIR', disabled: p.vehicle.damage < 0.01 || p.money < cost });
    }
    if (b.landmark === 'dealership') {
      acts.push({ label: 'See the showroom below', note: 'Cars are delivered to the forecourt', act: 'noop', button: '—', disabled: true });
    }
    if (b === p.home) {
      acts.push({ label: 'Sleep until morning', note: 'Energy restored, clock to 07:00', act: 'sleep', button: 'SLEEP' });
      acts.push({ label: 'Shower', note: 'Hygiene restored', act: 'shower', button: 'WASH' });
    }
    const biz = this.economy.ownedBusinessAt(b);
    if (biz) {
      const cost = Math.round(biz.price * 0.25 * biz.level);
      acts.push({ label: biz.level >= 4 ? 'Fully upgraded' : `Upgrade to tier ${biz.level + 1}`, note: `${money(biz.income)}/day → ${money(Math.round(biz.income * 1.32))}/day`, act: 'upgrade', arg: b.id, price: cost, button: 'UPGRADE', disabled: biz.level >= 4 || p.money < cost });
    }
    for (const offer of this.economy.offers()) {
      if (offer.building !== b) continue;
      acts.push({ label: `Buy this ${offer.kind}`, note: money(offer.price), act: 'buyOffer', arg: b.id, price: offer.price, button: 'PURCHASE', tone: 'primary', disabled: p.money < offer.price });
    }
    acts.push({ label: 'Leave', act: 'leave', button: 'LEAVE' });
    return acts;
  }

  action(act, arg) {
    switch (act) {
      case 'shop': this.ui.openShop(this.ui.currentBuilding); return;
      case 'settle': this.crime.payFines(); break;
      case 'surrender': this.arrest(); break;
      case 'panel': this.ui.openPanel(arg); break;
      case 'repair': this.repair(); break;
      case 'sleep': this.sleep(); break;
      case 'shower': this.player.needs.hygiene = 100; this.advanceTime(20); break;
      case 'upgrade': this.upgradeBusiness(Number(arg)); break;
      case 'buyOffer': this.buyOffer(Number(arg)); break;
      case 'buyVehicle': this.buyVehicle(Number(arg)); break;
      case 'buyItem': this.buyItem(arg.split('|')[0], Number(arg.split('|')[1])); break;
      case 'useItem': this.useItem(arg); break;
      case 'equip': this.equipItem(arg); break;
      case 'acceptGig': this.startGig(arg); break;
      case 'navTo': this.setNavById(Number(arg)); break;
      case 'tech': this.unlockTech(arg); break;
      case 'buildNearest': this.buildNearest(arg); break;
      case 'build': {
        const [lotId, kind] = String(arg).split('|');
        this.startBuild(lotId, kind);
        break;
      }
      case 'clearNav': this.clearNav(); break;
      case 'save': this.saveNow(true); break;
      case 'newGame': this.confirmNewGame(); break;
      case 'newGameConfirm': this.wipeSave(); return;
      case 'leave': this.ui.closePanel(); return;
      case 'closeModal': this.ui.closeModal(); return;
      case 'closeShop': this.ui.closePanel(); return;
      case 'noop': break;
      default: break;
    }
    this.ui.refresh();
  }

  sleep() {
    const p = this.player;
    let target = Math.floor(this.clockMinutes / 1440) * 1440 + 420;
    if (target <= this.clockMinutes) target += 1440;
    this.advanceTime(target - this.clockMinutes);
    p.needs.energy = 100;
    p.needs.hunger = clamp(p.needs.hunger - 15, 0, 100);
    this.emit('Slept until 07:00', 'dim', true);
  }

  repair() {
    const p = this.player;
    if (!p.vehicle) return;
    const cost = Math.round(p.vehicle.spec.value * p.vehicle.damage * 0.35) + 120;
    if (p.money < cost) return;
    p.money -= cost;
    p.vehicle.damage = 0;
    this.advanceTime(60);
    this.emit(`Repaired for ${money(cost)}`, 'money', true);
  }

  buyOffer(buildingId) {
    const offer = this.economy.offers().find((o) => o.building.id === buildingId);
    if (offer) this.economy.buy(offer);
  }

  upgradeBusiness(buildingId) {
    const biz = this.player.businesses.find((o) => o.building.id === buildingId);
    if (biz) this.economy.upgrade(biz);
  }

  buyVehicle(index) {
    const item = this.economy.dealer[index];
    if (!item) return;
    if (this.player.money < item.price) {
      this.toast(`You need ${money(item.price)}.`);
      return;
    }
    const dealer = this.net.landmarks.dealership;
    if (!dealer) return;
    this.player.money -= item.price;
    const car = createVehicle(item.type, dealer.door.x + 6, dealer.door.z + 4, {
      owner: 'player',
      color: item.color,
    });
    this.vehicles.push(car);
    this.emit(`Bought a ${item.label}`, 'money', true);
  }

  // ---------- station growth ----------
  startBuild(lotId, kind) {
    const lot = this.city.plots.find((p) => p.id === lotId);
    if (!lot || lot.state !== 'empty') {
      this.toast('That plot is already claimed.');
      return;
    }
    this.station.startBuild(lot, kind);
    this.ui.refresh();
  }

  unlockTech(id) {
    this.station.unlock(id);
    this.ui.refresh();
  }

  buildNearest(kind) {
    const empty = this.city.plots.filter((p) => p.state === 'empty');
    if (!empty.length) {
      this.toast('No free plots left on this ring');
      return;
    }
    const reason = this.station.canBuildKind(kind);
    if (reason) {
      this.toast(reason);
      return;
    }
    empty.sort(
      (a, b) => dist(this.player.x, this.player.z, a.x, a.z) - dist(this.player.x, this.player.z, b.x, b.z),
    );
    this.startBuild(empty[0].id, kind);
  }

  onTechUnlock(node) {
    if (node.id === 'shipyard') {
      const rare = ['sports', 'sportbike', 'luxury'];
      for (const lot of this.city.parkings.slice(0, 4)) {
        const bay = lot.bays.find((x) => !x.taken);
        if (!bay) continue;
        const v = createVehicle(pick(this.rng, rare), bay.x, bay.z, { owner: 'npc', heading: bay.heading });
        v.parked = true;
        bay.taken = true;
        this.vehicles.push(v);
      }
      this.emit('Imported vehicles cleared customs', 'money');
    }
    if (node.id === 'fabricator') this.emit('Materials now produced on station', 'good');
  }

  finishConstruction(build) {
    const lot = this.city.plots.find((p) => p.id === build.lotId);
    if (!lot) return;
    const K = BUILD_KINDS[build.kind];
    lot.state = 'built';
    lot.kind = build.kind;

    if (build.kind === 'carpark' || build.kind === 'garage') {
      const parking = {
        id: `P${this.city.parkings.length + 1}`,
        kind: build.kind,
        x: lot.x,
        z: lot.z,
        w: K.w,
        d: K.d,
        rot: lot.rot,
        levels: build.kind === 'garage' ? 3 : 1,
        name: `${build.kind === 'garage' ? 'GARAGE' : 'PARK'} ${lot.id.slice(-2)}`,
        edge: null,
        node: lot.node,
        door: { ...lot.door },
        bays: makeBays({ x: lot.x, z: lot.z, w: K.w, d: K.d, rot: lot.rot, kind: build.kind }, 14, this.rng),
        enterable: false,
        shop: null,
        landmark: null,
      };
      this.city.parkings.push(parking);
      this.parkings = this.city.parkings;
      this.scene.addParking(parking);
      this.fillParking(parking);
      this.emit(`${K.label} ${lot.id} is open`, 'good', true);
      this.ui.refresh();
      return;
    }

    const b = {
      id: this.city.buildings.length + 5000,
      x: lot.x,
      z: lot.z,
      w: K.w,
      d: K.d,
      h: K.h || 10,
      rot: lot.rot,
      district: lot.district,
      kind: build.kind === 'shop' ? 'block' : build.kind,
      quality: build.quality,
      tier: QUALITY[build.quality] ? QUALITY[build.quality].tier : 1,
      label: `${K.label} ${lot.id}`,
      address: lot.id,
      shop: null,
      landmark: null,
      enterable: false,
      built: true,
      door: { ...lot.door },
      node: lot.node,
    };
    if (build.kind === 'shop') {
      const cat = pick(this.rng, Object.keys(SHOP_CATEGORIES));
      b.shop = { category: cat, name: pick(this.rng, SHOP_NAMES[cat]), markup: 0.95 + this.rng() * 0.3 };
      b.enterable = true;
      b.label = b.shop.name;
    }
    this.city.buildings.push(b);
    this.scene.addBuilding(b);
    this.player.civic = clamp(this.player.civic + 2, 0, 100);
    this.emit(`${K.label} online — ${lot.id}`, 'good', true);
    this.ui.refresh();
  }

  fillParking(lot) {
    const allowRare = this.station.hasTech('shipyard');
    for (const bay of lot.bays) {
      if (this.rng() > 0.45) continue;
      if (this.vehicles.length > 130) break;
      const type = pickVehicleType(this.rng, { allowRare });
      const v = createVehicle(type, bay.x, bay.z, { owner: 'npc', heading: bay.heading });
      v.parked = true;
      v.lotId = lot.id;
      bay.taken = true;
      this.vehicles.push(v);
    }
  }

  // ---------- contracts ----------
  startGig(kind) {
    if (this.gig) {
      this.toast('Finish your current contract first.');
      return;
    }
    if (!this.player.vehicle) {
      this.toast('You need a vehicle for contract work.');
      return;
    }
    const shops = this.city.buildings.filter((b) => b.shop);
    const depot = this.net.landmarks.depot;
    const now = this.totalMinutes();

    if (kind === 'courier' && depot) {
      const to = pick(this.rng, shops);
      this.gig = {
        kind, title: 'Courier run', stage: 0,
        from: { x: depot.door.x, z: depot.door.z, label: depot.label, action: `Collect the parcel at ${depot.label}` },
        to: { x: to.door.x, z: to.door.z, label: to.label, action: `Deliver to ${to.label}` },
        pay: 140, deadline: now + 260,
      };
    } else if (kind === 'smuggle' && depot) {
      const yard = this.net.landmarks.scrapyard;
      this.gig = {
        kind, title: 'Smuggling run', stage: 0,
        from: { x: depot.door.x, z: depot.door.z, label: depot.label, action: `Load the crate at ${depot.label}` },
        to: { x: yard.door.x, z: yard.door.z, label: yard.label, action: `Hand off at ${yard.label}` },
        pay: 1500, deadline: now + 340,
      };
    } else {
      this.toast('That contract is unavailable right now.');
      return;
    }
    this.emit(`Contract: ${this.gig.title}`, 'money', true);
    this.setNav({ x: this.gig.from.x, z: this.gig.from.z, label: this.gig.from.label, node: this.net.nearestNode(this.gig.from.x, this.gig.from.z).node.id });
    this.ui.closePanel();
  }

  advanceGig() {
    const g = this.gig;
    if (!g) return;
    if (g.stage === 0) {
      g.stage = 1;
      if (g.kind === 'smuggle') {
        this.crime.commit('Smuggling', { label: 'Loaded contraband', severity: 4, x: g.from.x, z: g.from.z });
      }
      this.setNav({ x: g.to.x, z: g.to.z, label: g.to.label, node: this.net.nearestNode(g.to.x, g.to.z).node.id });
      this.emit(g.to.action, 'money', true);
      return;
    }
    const pay = this.totalMinutes() > g.deadline ? Math.round(g.pay * 0.5) : g.pay;
    this.player.money += pay;
    this.emit(`${g.title} paid ${money(pay)}`, 'money', true);
    this.gig = null;
    this.clearNav();
  }

  // ---------- sat nav ----------
  destinations() {
    const list = navDestinations(this);
    if (!this.player.vehicle) {
      const car = this.homeCar && this.vehicles.includes(this.homeCar)
        ? this.homeCar
        : this.vehicles.find((v) => v.owner === 'player' && v.parked);
      if (car) {
        list.unshift({
          label: 'Your car',
          sub: `${car.label} · ${car.plate}`,
          x: car.x,
          z: car.z,
          node: this.net.nearestNode(car.x, car.z).node.id,
          kind: 'car',
          marker: 0x39d8ef,
        });
      }
    }
    return list;
  }

  // The one thing the station wants you to do next, in priority order.
  nextSteps() {
    const st = this.station;
    const p = this.player;
    const out = [];

    if (p.heat >= 55) {
      out.push({
        text: 'Shake the cruiser',
        sub: `Heat ${Math.round(p.heat)} · settle for ${money(this.crime.fine)} at Station Security`,
        act: 'panel',
        arg: 'help',
        hot: true,
      });
    }

    if (st.builds.length < 3) {
      const wanted = ['habitat', 'carpark', 'shop', 'tower', 'industrial', 'garage'];
      const kind = wanted.find((k) => st.availableKinds().includes(k) && !st.canBuildKind(k));
      if (kind) {
        const cost = st.costFor(kind);
        out.push({
          text: `Commission a ${BUILD_KINDS[kind].label.toLowerCase()}`,
          sub: `${cost} materials · ${Math.round(st.minutesFor(kind, st.qualityFor(kind)) / st.buildSpeed)} min · ${QUALITY[st.qualityFor(kind)].label}`,
          act: 'buildNearest',
          arg: kind,
        });
      }
    }

    if (out.length < 2) {
      const ready = TECH_NODES.find((n) => st.techState(n.id) === 'available');
      const next = ready || TECH_NODES.find((n) => st.techState(n.id) === 'unaffordable');
      if (next) {
        const haveMat = Math.round(st.materials);
        const haveCred = Math.round(st.credits);
        const shortMat = haveMat < next.cost.materials;
        const shortCred = haveCred < next.cost.credits;
        const label = ready
          ? `Unlock ${next.name}`
          : shortCred && !shortMat
            ? `Earn credits for ${next.name}`
            : `Save materials for ${next.name}`;
        out.push({
          text: label,
          sub: ready
            ? `${next.cost.materials} mat · ${money(next.cost.credits)} credits`
            : `${haveMat}/${next.cost.materials} mat · ${money(haveCred)} of ${money(next.cost.credits)} · resupply in ${Math.max(0, Math.ceil((STATION.earthShipmentMinutes - st.shipTimer) / 60))}h`,
          act: 'panel',
          arg: 'station',
        });
      }
    }

    if (out.length < 2 && !this.gig) {
      out.push({ text: 'Run a contract', sub: 'Courier pays 140 — collect at the cargo dock', act: 'panel', arg: 'jobs' });
    }
    if (!out.length) {
      out.push({ text: 'Ride the ring', sub: 'Follow the maglev and watch the station grow', act: 'panel', arg: 'station' });
    }
    return out.slice(0, 2);
  }

  setNavById(index) {
    const list = this.destinations();
    const dest = list[index];
    if (dest) this.setNav(dest);
  }

  setNav(dest) {
    const from = this.net.nearestNode(this.player.x, this.player.z).node.id;
    const path = this.net.findPath(from, dest.node);
    if (!path) {
      this.toast('No route found.');
      return;
    }
    const points = [];
    for (const step of path.steps) {
      const edge = this.net.edges[step.edge];
      const offset = this.net.laneOffsetFor(edge, step.dir);
      for (let d = 0; d < edge.length; d += 9) {
        const p = this.net.lanePoint(step.edge, step.dir, d, offset);
        points.push({ x: p.x, z: p.z });
      }
    }
    points.push({ x: dest.x, z: dest.z });
    this.nav = {
      x: dest.x,
      z: dest.z,
      label: dest.label,
      node: dest.node,
      route: points,
      distance: dist(this.player.x, this.player.z, dest.x, dest.z),
      steps: path.steps,
    };
    this.scene.showRoute(points);
    this.emit(`Route set: ${dest.label}`, 'good', true);
    this.ui.closePanel();
  }

  clearNav() {
    this.nav = null;
    this.scene.clearRoute();
  }

  navHint() {
    if (!this.nav || !this.nav.steps || !this.nav.steps.length) return null;
    const step = this.nav.steps[0];
    const edge = this.net.edges[step.edge];
    const endNode = this.net.nodes[step.to];
    const d = Math.round(dist(this.player.x, this.player.z, endNode.x, endNode.z));
    if (d < 12) return { text: 'Continue on the route', distance: this.nav.distance };
    return { text: `Follow ${edge.name}`, distance: d };
  }

  // ---------- justice ----------
  arrest() {
    if (this.jailed) return;
    this.jailed = true;
    const p = this.player;
    const heat = Math.round(p.heat);
    if (p.vehicle) {
      p.vehicle.speed = 0;
      p.vehicle.parked = true;
      p.vehicle = null;
    }
    const fine = this.crime.fine;
    const paid = Math.min(p.money, fine);
    p.money -= paid;
    p.record.push({ label: `Custody — heat ${heat}`, day: this.day });
    p.notoriety = clamp(p.notoriety + 8, 0, 100);
    p.civic = clamp(p.civic - 7, 0, 100);
    p.heat = 0;
    this.crime.clearUnits();

    const hours = 6;
    this.advanceTime(hours * 60);

    const station = this.net.station;
    if (station) {
      p.x = station.door.x + 3;
      p.z = station.door.z + 3;
    }
    this.player.groundY = 0.19;

    this.emit('Custody: fined and released', 'crime', true);
    this.ui.showModal('CUSTODY', `Station security picked you up at a heat reading of ${heat}.<br><br>
      Fine: <b>${money(paid)}</b>${paid < fine ? ' (all you had)' : ''}<br>
      Time held: <b>${hours} hours</b>`, [{ label: 'RELEASE', act: 'closeModal' }]);
    this.jailed = false;
  }

  advanceTime(minutes) {
    this.clockMinutes += minutes;
    while (this.clockMinutes >= 1440) {
      this.clockMinutes -= 1440;
      this.day++;
      this.onNewDay();
    }
    // Skipped time still counts for shipments, construction and arrivals.
    if (this.station) this.station.tickMinutes(minutes);
  }

  // ---------- persistence ----------
  saveNow(announce = false) {
    if (!this.started || this.saveDisabled) return false;
    const ok = writeSave(serialize(this));
    if (announce) this.toast(ok ? 'Game saved' : 'Could not save', ok ? 'good' : 'crime');
    return ok;
  }

  loadSave() {
    const data = readSave();
    if (!data) return false;
    return applySave(this, data);
  }

  confirmNewGame() {
    this.ui.showModal('START A NEW GAME', `This deletes your save: money, inventory, property,
      businesses, your record and every memory the city holds about you.<br><br>There is no undo.`, [
      { label: 'DELETE AND RESTART', act: 'newGameConfirm', tone: 'danger' },
      { label: 'CANCEL', act: 'closeModal' },
    ]);
  }

  wipeSave() {
    this.saveDisabled = true;
    clearSave();
    window.location.reload();
  }

  setSpeed(v) {
    this.speed = v;
    for (const btn of document.querySelectorAll('#speed-modes button')) {
      btn.classList.toggle('on', Number(btn.dataset.speed) === v);
    }
  }

  emit(text, tone = 'dim', asToast = false) {
    this.feed.unshift({ text, tone, time: clockText(this.clockMinutes) });
    if (this.feed.length > 30) this.feed.pop();
    this.feedVersion++;
    if (asToast) this.ui.toast(text, tone);
  }

  toast(text, tone = '') {
    this.ui.toast(text, tone);
  }

  // ---------- input ----------
  bindInput() {
    const canvas = this.canvas;

    canvas.addEventListener('click', () => {
      if (!this.started) return;
      if (document.pointerLockElement !== canvas && !this.ui.panelName && !this.ui.modalOpen) {
        try {
          const req = canvas.requestPointerLock();
          if (req && req.catch) req.catch(() => {});
        } catch {
          /* pointer lock needs a trusted gesture */
        }
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      const sens = 0.0022;
      if (this.player.vehicle) {
        this.look.offset = clamp(this.look.offset + e.movementX * sens, -1.1, 1.1);
      } else {
        this.look.yaw += e.movementX * sens;
        this.look.glance = clamp(this.look.glance * 0.6 + e.movementX * sens * 0.2, -0.5, 0.5);
      }
      this.look.pitch = clamp(this.look.pitch - e.movementY * sens, -0.9, 0.7);
    });

    document.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== canvas) return;
      if (e.button === 0) this.attack();
    });

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!this.started) return;
      if (this.ui.modalOpen) {
        if (k === 'escape') this.ui.closeModal();
        return;
      }
      if (this.ui.panelName) {
        if (k === 'escape') this.ui.closePanel();
        return;
      }
      this.keys.add(k);
      if (e.repeat) return;
      switch (k) {
        case 'e': this.interact(); break;
        case 'f': this.attack(); break;
        case 'i': this.ui.openPanel('inventory'); break;
        case 'n': this.ui.openPanel('nav'); break;
        case 'b': this.ui.openPanel('market'); break;
        case 'j': this.ui.openPanel('jobs'); break;
        case 't': this.ui.openPanel('station'); break;
        case 'h': this.ui.openPanel('help'); break;
        case 'escape':
          if (document.pointerLockElement) document.exitPointerLock();
          else this.setSpeed(this.speed === 0 ? 1 : 0);
          break;
        default: break;
      }
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }
}
