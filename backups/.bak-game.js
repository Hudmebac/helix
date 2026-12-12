// Game orchestrator for the 3D build.

import {
  SEED, MIN_PER_SEC, WALK_SPEED, RUN_SPEED, ITEMS, SHOP_CATEGORIES,
} from './config.js';
import { RoadNetwork } from './roadnet.js';
import { generateCity, nearestBuilding, districtAt } from './world3d.js';
import { createNPCs, updateNPC, nearestNPC } from './npc.js';
import { createVehicle, updateVehiclePhysics, createTraffic, updateTraffic, VEHICLE_TYPES } from './vehicle.js';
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
    this.vehicles = [];
    this.spawnParkedVehicles();
    this.traffic = createTraffic(this.net, this.rng, 24);

    this.player = {
      name: 'Alex Reyes',
      x: 0, z: 0, heading: 0,
      money: 9500, civic: 42, notoriety: 0, heat: 0,
      hp: 100, armor: 0,
      needs: { energy: 88, hunger: 78, hygiene: 82 },
      vehicle: null, home: null,
      properties: [], businesses: [], record: [],
      moving: false,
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
    this.look = { yaw: 0, pitch: -0.05, offset: 0 };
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
    const types = ['hatch', 'sedan', 'sedan', 'suv', 'taxi', 'van', 'sports', 'luxury'];
    for (const edge of this.net.edges) {
      if (edge.type === 'motorway') continue;
      const step = 58;
      for (let d = 26; d < edge.length - 20; d += step + this.rng() * 30) {
        if (this.rng() > 0.72) continue;
        const side = this.rng() < 0.5 ? 1 : -1;
        const p = this.net.lanePoint(edge.id, 0, d, side * (edge.width / 2 - 1.1));
        const type = pick(this.rng, types);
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
    const homes = this.city.buildings.filter((b) => b.kind === 'block' || b.kind === 'house');
    const home = homes.find((b) => b.district === 'residential') || homes[0] || this.city.buildings[0];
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
    this.updateNeeds(dt);
    this.updateNav();
    this.updateGig();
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
    if (!this.blockedAt(nx, p.z, 0.35)) p.x = nx;
    if (!this.blockedAt(p.x, nz, 0.35)) p.z = nz;
    p.heading = Math.atan2(mx, mz);
    p.steerVisual = 0;
  }

  updateNeeds(dt) {
    const p = this.player;
    const hours = (dt * this.speed * MIN_PER_SEC) / 60;
    p.needs.energy = clamp(p.needs.energy - hours * 4.2, 0, 100);
    p.needs.hunger = clamp(p.needs.hunger - hours * 5.0, 0, 100);
    p.needs.hygiene = clamp(p.needs.hygiene - hours * 2.6, 0, 100);
    if (p.hp < 100 && this.damageCooldown <= 0) p.hp = Math.min(100, p.hp + dt * 1.4);
    if (this.damageCooldown > 0) this.damageCooldown -= dt;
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
      const w = this.crime.activeWarrant;
      acts.push({ label: w ? `Settle warrant #${w.id}` : 'Ask about open cases', note: w ? 'Clears the warrant' : 'No warrant against you', act: 'settle', button: 'SETTLE', disabled: !w });
      acts.push({ label: 'Surrender yourself', note: 'Serve the time, take the charge', act: 'surrender', button: 'SURRENDER', tone: 'danger' });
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
      case 'surrender': this.arrest(this.crime.activeWarrant || { id: 0, label: 'Outstanding offences', severity: 2, state: 'suspect', notes: [] }); break;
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
    return navDestinations(this);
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
  arrest(caseObj) {
    if (this.jailed) return;
    this.jailed = true;
    const p = this.player;
    if (p.vehicle) {
      p.vehicle.speed = 0;
      p.vehicle = null;
    }
    const fine = 300 + caseObj.severity * 420;
    const paid = Math.min(p.money, fine);
    p.money -= paid;
    p.record.push({ label: caseObj.label, day: this.day, caseId: caseObj.id });
    p.notoriety = clamp(p.notoriety + 8, 0, 100);
    p.civic = clamp(p.civic - 7, 0, 100);
    p.heat = 0;
    if (caseObj.state && caseObj.state !== 'closed') caseObj.state = 'closed';
    caseObj.notes = caseObj.notes || [];
    caseObj.notes.push('Suspect arrested and charged');

    for (const unit of this.crime.units) unit.state = 'idle';
    this.crime.units.length = 0;

    const hours = 6 + caseObj.severity * 2;
    this.advanceTime(hours * 60);

    const station = this.net.station;
    if (station) {
      p.x = station.door.x + 3;
      p.z = station.door.z + 3;
    }

    this.emit('Arrested and charged', 'crime', true);
    this.ui.showModal('ARRESTED', `Picked up for <b>${caseObj.label}</b>.<br><br>
      Fine paid: <b>${money(paid)}</b>${paid < fine ? ' (all you had)' : ''}<br>
      Time served: <b>${hours} hours</b>`, [{ label: 'RELEASE', act: 'closeModal' }]);
    this.jailed = false;
  }

  advanceTime(minutes) {
    this.clockMinutes += minutes;
    while (this.clockMinutes >= 1440) {
      this.clockMinutes -= 1440;
      this.day++;
      this.onNewDay();
    }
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
        this.look.offset = clamp(this.look.offset + e.movementX * sens, -2.5, 2.5);
      } else {
        this.look.yaw += e.movementX * sens;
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
        case 'c': this.ui.openPanel('cases'); break;
        case 'b': this.ui.openPanel('market'); break;
        case 'j': this.ui.openPanel('jobs'); break;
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
