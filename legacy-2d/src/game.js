// Game orchestrator: state, input, actions, simulation loop.

import {
  SEED, MIN_PER_SEC, PLAYER_SPEED, PLAYER_SPRINT, TILE, PITCH, BLOCKS, DISTRICTS,
} from './config.js';
import {
  generateWorld, scatterVehicles, isBlocked, nearestBuilding, districtAtPoint,
} from './world.js';
import { createNPCs, updateNPC, remember, npcAt } from './npc.js';
import {
  createVehicle, updateVehiclePhysics, createTraffic, updateTraffic,
  vehicleNear, damageText,
} from './vehicle.js';
import { CrimeSystem } from './crime.js';
import { Economy } from './economy.js';
import { render, resizeCanvas } from './render.js';
import { UI } from './ui.js';
import { readSave, writeSave, serialize, applySave, clearSave } from './save.js';
import { clamp, dist, mulberry32, money, clockText, pick } from './util.js';

function lightFor(minutes) {
  const m = ((minutes % 1440) + 1440) % 1440;
  if (m < 300) return 0.94;
  if (m < 420) return 0.94 * (1 - (m - 300) / 120);
  if (m < 1080) return 0;
  if (m < 1260) return 0.94 * ((m - 1080) / 180);
  return 0.94;
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = resizeCanvas(canvas, this.ctx);
    window.addEventListener('resize', () => {
      this.dpr = resizeCanvas(this.canvas, this.ctx);
    });

    this.rng = mulberry32(SEED);
    this.world = generateWorld(SEED);
    this.npcs = createNPCs(this.world, this.rng, 170);
    this.vehicles = scatterVehicles(this.world, this.rng, 130);
    this.traffic = createTraffic(this.world, this.rng, 26);
    this.rng = mulberry32(SEED ^ 0x9e3779b9);

    this.player = {
      name: 'Alex Reyes',
      x: 0,
      y: 0,
      heading: 0,
      money: 9500,
      civic: 42,
      notoriety: 0,
      heat: 0,
      needs: { energy: 88, hunger: 76, hygiene: 82 },
      vehicle: null,
      home: null,
      properties: [],
      businesses: [],
      record: [],
    };

    this.day = 1;
    this.clockMinutes = 8 * 60;
    this.speed = 1;
    this.started = false;
    this.jailed = false;
    this.elapsed = 0;
    this.zoom = 1;
    this.lightLevel = 0;
    this.camera = { x: 0, y: 0 };
    this.keys = new Set();
    this.feed = [];
    this.feedVersion = 0;
    this.focus = null;
    this.gig = null;

    this.crime = new CrimeSystem(this);
    this.economy = new Economy(this);
    this.ui = new UI(this);

    this.markLandmarks();
    this.spawnPlayer();
    this.bindInput();
    this.lightLevel = lightFor(this.clockMinutes);

    this.autosaveTimer = 0;
    this.saveDisabled = false;
    window.addEventListener('pagehide', () => this.saveNow(false));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.saveNow(false);
    });

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- accessors ----------
  get minuteOfDay() { return this.clockMinutes; }
  get minutesPerSecond() { return MIN_PER_SEC; }
  totalMinutes() { return (this.day - 1) * 1440 + this.clockMinutes; }
  moneyText(n) { return money(n); }
  timeText() { return clockText(this.clockMinutes); }
  districtName() {
    const key = districtAtPoint(this.player.x, this.player.y);
    return DISTRICTS[key] ? DISTRICTS[key].name : 'THE CITY';
  }

  streetAt(x, y) {
    const P = PITCH * TILE;
    const i = clamp(Math.round(x / P), 0, BLOCKS);
    const j = clamp(Math.round(y / P), 0, BLOCKS);
    const dv = Math.abs(x - i * P);
    const dh = Math.abs(y - j * P);
    const vertical = this.world.streets.find((s) => s.axis === 'v' && s.index === i);
    const horizontal = this.world.streets.find((s) => s.axis === 'h' && s.index === j);
    const street = dv <= dh ? vertical : horizontal;
    return street ? street.name : 'an unnamed road';
  }

  // ---------- setup ----------
  markLandmarks() {
    const w = this.world;
    if (w.jail) w.jail.landmark = 'jail';
    if (w.dealership) w.dealership.landmark = 'dealership';
    if (w.scrapyard) w.scrapyard.landmark = 'scrapyard';
    if (w.depot) w.depot.landmark = 'depot';
    if (w.garage) w.garage.landmark = 'garage';
    if (w.jail) {
      w.jail.enterable = true;
      w.jail.spec = w.jail.spec || {};
      w.jail.spec.service = 'police';
    }
  }

  spawnPlayer() {
    const apartments = this.world.buildings.filter((b) => b.type === 'apartment');
    const home = apartments.find((b) => b.district === 'residential') || apartments[0] || this.world.buildings[0];
    this.player.home = home;
    home.owned = true;
    home.ownerName = this.player.name;
    home.label = 'Your Apartment';

    let px = home.access.x + 26;
    let py = home.access.y + 26;
    let guard = 0;
    while (isBlocked(this.world, px, py, 8) && guard++ < 40) {
      px += 10;
      py += 10;
    }
    this.player.x = px;
    this.player.y = py;
    this.camera.x = px;
    this.camera.y = py;

    const spot = this.roadSpot(home.access, 88);
    const car = createVehicle('sedan', spot.x, spot.y, {
      owner: 'player',
      color: '#8d8878',
      heading: spot.heading,
    });
    car.plate = 'ALX-0417';
    this.vehicles.push(car);
    this.homeCar = car;
  }

  // A free parking spot on the road nearest a building entrance, facing along it.
  roadSpot(access, along = 80) {
    const P = PITCH * TILE;
    const onVerticalRoad = Math.abs(access.x - Math.round(access.x / P) * P) < 1;
    if (onVerticalRoad) {
      return { x: access.x + 22, y: access.y + along, heading: Math.PI / 2 };
    }
    return { x: access.x + along, y: access.y + 22, heading: 0 };
  }

  start(restored = false) {
    this.started = true;
    this.speed = 1;
    this.autosaveTimer = 0;
    if (restored) {
      this.emit('Session restored from your last save.', 'good', true);
      return;
    }
    this.emit('You moved into a rented apartment on the edge of downtown.', 'dim');
    this.emit(`You have ${money(this.player.money)} and a sedan that has seen better days.`, 'money');
    this.emit('Press E to interact. C opens the case board.', 'dim');
  }

  // ---------- persistence ----------
  saveNow(announce = false) {
    if (!this.started || this.saveDisabled) return false;
    const ok = writeSave(serialize(this));
    if (announce) {
      this.toast(ok ? 'Game saved' : 'Could not save — storage unavailable', ok ? 'good' : 'crime');
    }
    return ok;
  }

  loadSave() {
    const data = readSave();
    if (!data) return false;
    return applySave(this, data);
  }

  confirmNewGame() {
    this.ui.showModal('START A NEW GAME', `This deletes your save: money, property, businesses,
      your record and every memory the city holds about you.<br><br>There is no undo.`, [
      { label: 'DELETE AND RESTART', act: 'newGameConfirm', tone: 'danger' },
      { label: 'CANCEL', act: 'closeModal' },
    ]);
  }

  setSpeed(v) {
    this.speed = v;
    for (const btn of document.querySelectorAll('#speed-modes button')) {
      btn.classList.toggle('on', Number(btn.dataset.speed) === v);
    }
  }

  // ---------- loop ----------
  frame(now) {
    const dt = Math.min(0.06, (now - this.lastFrame) / 1000 || 0);
    this.lastFrame = now;
    this.elapsed += dt;
    if (this.started) {
      this.update(dt);
      this.autosaveTimer += dt;
      if (this.autosaveTimer >= 12) {
        this.autosaveTimer = 0;
        this.saveNow(false);
      }
    }
    render(this.ctx, this);
    this.ui.update();
    requestAnimationFrame((t) => this.frame(t));
  }

  update(dt) {
    if (this.speed === 0) {
      this.focus = this.computeFocus();
      return;
    }

    const rate = MIN_PER_SEC * this.speed;
    this.clockMinutes += dt * rate;
    let guard = 0;
    while (this.clockMinutes >= 1440 && guard++ < 12) {
      this.clockMinutes -= 1440;
      this.day++;
      this.onNewDay();
    }

    this.updatePlayer(dt);
    for (const npc of this.npcs) updateNPC(npc, dt, this);
    for (const car of this.traffic) updateTraffic(car, dt, this.world, this.rng);
    this.crime.update(dt);
    this.updateGig();
    this.updateNeeds(dt);
    this.updateCamera(dt);
    this.focus = this.computeFocus();
    this.lightLevel = lightFor(this.clockMinutes);
  }

  updatePlayer(dt) {
    const p = this.player;
    const k = this.keys;
    const forward = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const steer = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);

    if (p.vehicle) {
      updateVehiclePhysics(p.vehicle, dt, {
        throttle: forward,
        steer,
        brake: k.has(' '),
      }, this);
      p.x = p.vehicle.x;
      p.y = p.vehicle.y;
      p.heading = p.vehicle.heading;
      return;
    }

    let mx = steer;
    let my = forward;
    if (mx || my) {
      const len = Math.hypot(mx, my) || 1;
      mx /= len;
      my /= len;
      const tired = p.needs.energy < 22 ? 0.78 : 1;
      const speed = (k.has('shift') ? PLAYER_SPRINT : PLAYER_SPEED) * tired;
      const nx = p.x + mx * speed * dt;
      const ny = p.y + my * speed * dt;
      if (!isBlocked(this.world, nx, p.y, 7)) p.x = nx;
      if (!isBlocked(this.world, p.x, ny, 7)) p.y = ny;
      p.heading = Math.atan2(my, mx);
    }
  }

  updateNeeds(dt) {
    const p = this.player;
    const hours = (dt * this.speed * MIN_PER_SEC) / 60;
    const n = p.needs;
    n.energy = clamp(n.energy - hours * 4.4 - (p.vehicle ? hours * 0.5 : 0), 0, 100);
    n.hunger = clamp(n.hunger - hours * 5.2, 0, 100);
    n.hygiene = clamp(n.hygiene - hours * 3.0, 0, 100);
  }

  updateCamera(dt) {
    const p = this.player;
    const zoomTarget = p.vehicle ? 0.84 : 1;
    this.zoom += (zoomTarget - this.zoom) * Math.min(1, dt * 2.4);
    this.camera.x += (p.x - this.camera.x) * Math.min(1, dt * 7);
    this.camera.y += (p.y - this.camera.y) * Math.min(1, dt * 7);
  }

  updateGig() {
    const g = this.gig;
    if (!g) return;
    if (this.totalMinutes() > g.deadline + 150) {
      this.gig = null;
      this.emit('Contract abandoned — the client moved on', 'dim', true);
    }
  }

  onNewDay() {
    this.economy.settleDay();
    this.player.heat = Math.max(0, this.player.heat - 10);
    this.emit(`Day ${this.day} — the city wakes up`, 'dim');
  }

  // ---------- focus / prompt ----------
  computeFocus() {
    const p = this.player;

    if (p.vehicle) {
      const sc = this.world.scrapyard;
      if (sc && p.vehicle.stolen && dist(p.x, p.y, sc.door.x, sc.door.y) < 160) {
        return {
          kind: 'sell',
          target: sc,
          label: `Sell the stolen ${p.vehicle.label} — ${money(Math.round(p.vehicle.spec.value * 0.35))}`,
        };
      }
      return { kind: 'exit', label: `Exit the ${p.vehicle.label}` };
    }

    if (this.gig) {
      const point = this.gig.stage === 0 ? this.gig.from : this.gig.to;
      if (dist(p.x, p.y, point.x, point.y) < 110) {
        return { kind: 'gig', target: point, label: point.action };
      }
    }

    const npc = npcAt(p.x, p.y, this, 78);
    if (npc) {
      return { kind: 'npc', target: npc, label: `Talk to ${npc.name} · ${npc.occupation}` };
    }

    const v = vehicleNear(this, p.x, p.y, 84);
    if (v) {
      if (v.owner === 'player') {
        return { kind: 'vehicle', target: v, label: `Enter your ${v.label}${v.stolen ? ' (stolen)' : ''}` };
      }
      return { kind: 'hotwire', target: v, label: `Hotwire the ${v.label} · crime` };
    }

    const b = nearestBuilding(this.world, p.x, p.y, 98, (x) => !x.spec.open);
    if (b) {
      const mine = b.owned && b.ownerName === this.player.name;
      if (b === p.home) return { kind: 'building', target: b, label: 'Enter your apartment' };
      if (b.enterable) return { kind: 'building', target: b, label: `Enter ${b.label}${mine ? ' · yours' : ''}` };
      if (b.forSale) return { kind: 'building', target: b, label: `View ${b.label} listing` };
      if (b.type === 'house' || b.type === 'mansion') {
        const night = this.clockMinutes < 360 || this.clockMinutes > 1290;
        if (night) return { kind: 'breakin', target: b, label: `Break into ${b.label} · crime` };
        return { kind: 'look', target: b, label: `${b.label} · nobody home` };
      }
      return { kind: 'look', target: b, label: b.label };
    }
    return null;
  }

  // ---------- interaction ----------
  interact() {
    const f = this.focus;
    if (!f) return;
    switch (f.kind) {
      case 'exit': this.exitVehicle(); break;
      case 'vehicle': this.enterVehicle(f.target); break;
      case 'hotwire': this.hotwire(f.target); break;
      case 'npc': this.talkTo(f.target); break;
      case 'building': this.ui.openInterior(f.target); break;
      case 'gig': this.advanceGig(); break;
      case 'sell': this.sellStolen(); break;
      case 'breakin': this.breakIn(f.target); break;
      default: break;
    }
  }

  exitVehicle() {
    const v = this.player.vehicle;
    if (!v) return;
    v.speed = 0;
    v.parked = true;
    this.player.vehicle = null;
    this.emit(`Left the ${v.label}`, 'dim');
  }

  enterVehicle(v) {
    this.player.vehicle = v;
    v.parked = false;
    this.player.x = v.x;
    this.player.y = v.y;
    this.emit(`Got into the ${v.label}`, 'dim');
  }

  hotwire(v) {
    this.crime.commit('Vehicle Theft', {
      label: `Stole a ${v.label}`,
      severity: 3,
      x: v.x,
      y: v.y,
      plate: v.plate,
      vehicleLabel: v.label,
    });
    v.stolen = true;
    v.owner = 'player';
    v.parked = false;
    this.player.vehicle = v;
    this.player.notoriety = clamp(this.player.notoriety + 4, 0, 100);
    this.emit(`Hotwired a ${v.label} · ${v.plate}`, 'crime', true);
  }

  breakIn(b) {
    this.crime.commit('Burglary', {
      label: `Broke into ${b.label}`,
      severity: 3,
      x: b.door.x,
      y: b.door.y,
    });
    const loot = 120 + Math.floor(this.rng() * 480);
    this.player.money += loot;
    this.emit(`Burgled ${b.label}: ${money(loot)}`, 'money', true);
  }

  talkTo(npc) {
    let line;
    if (npc.opinion > 45) line = 'Good to see you around. People say you are alright.';
    else if (npc.opinion < -45) line = 'I know what you did. Do not talk to me.';
    else if (this.player.notoriety > 45 || this.player.record.length) line = 'You are that one from the news, are you not?';
    else line = pick(this.rng, [
      'Busy day. This city never slows down.',
      'Careful out there after dark.',
      'You look like you need a coffee.',
      'Rent goes up every year. Every single year.',
    ]);
    remember(npc, this, 'You stopped to talk', 2.5, 'good');
    this.emit(`${npc.name} (${npc.occupation}): "${line}"`, 'dim');
  }

  vandalize() {
    const p = this.player;
    const b = nearestBuilding(this.world, p.x, p.y, 120, (x) => !x.spec.open);
    if (!b) {
      this.toast('Nothing close enough to damage.');
      return;
    }
    this.crime.commit('Vandalism', {
      label: `Vandalised ${b.label}`,
      severity: 1,
      x: b.door.x,
      y: b.door.y,
    });
    this.player.civic = clamp(this.player.civic - 1.5, 0, 100);
  }

  // ---------- interiors ----------
  openInterior(b) {
    this.ui.openInterior(b);
  }

  interiorActions(b) {
    const p = this.player;
    const acts = [];

    if (b.forSale && !b.owned) {
      const offer = this.economy.offers().find((o) => o.building === b);
      if (offer) {
        acts.push({
          label: `Buy this ${offer.kind}`,
          note: `${money(offer.price)}${offer.kind === 'business' ? ` · ${money(offer.income)}/day gross` : ''}`,
          act: 'buyOffer',
          arg: b.id,
          price: offer.price,
          button: 'PURCHASE',
          tone: 'primary',
          disabled: p.money < offer.price,
        });
      }
    }

    if (b === p.home) {
      acts.push({ label: 'Sleep until morning', note: 'Restores energy · clock jumps to 07:00', act: 'sleep', button: 'SLEEP' });
      acts.push({ label: 'Take a shower', note: 'Restores hygiene', act: 'shower', button: 'WASH' });
      acts.push({ label: 'Eat from the fridge', note: 'Restores food', act: 'eat', arg: '8', price: 8, button: 'EAT' });
    } else if (b.spec.food) {
      acts.push({ label: 'Order a meal', note: 'Restores food', act: 'eat', arg: '18', price: 18, button: 'EAT' });
    }

    if (b.spec.service === 'police') {
      const w = this.crime.activeWarrant;
      acts.push({
        label: w ? `Settle warrant #${w.id}` : 'Ask about open cases',
        note: w ? 'Clears the warrant before it turns into an arrest' : 'No warrant against you',
        act: 'settle',
        button: 'SETTLE',
        disabled: !w,
      });
      acts.push({
        label: 'Surrender yourself',
        note: 'Serve the time and take the charge on your record',
        act: 'surrender',
        button: 'SURRENDER',
        tone: 'danger',
      });
    }

    if (b.spec.service === 'repair' && p.vehicle) {
      const cost = Math.round(p.vehicle.spec.value * p.vehicle.damage * 0.35) + 120;
      acts.push({
        label: `Repair the ${p.vehicle.label}`,
        note: `Condition: ${damageText(p.vehicle)}`,
        act: 'repair',
        price: cost,
        button: 'REPAIR',
        disabled: p.vehicle.damage <= 0.01 || p.money < cost,
      });
    }

    if (b.spec.service === 'scrapyard' && p.vehicle && p.vehicle.stolen) {
      acts.push({
        label: 'Strip the stolen car',
        note: 'No questions asked, no paperwork',
        act: 'scrap',
        button: 'SCAVENGE',
        tone: 'danger',
      });
    }

    const biz = p.businesses.find((o) => o.building === b);
    if (biz) {
      const cost = Math.round(biz.price * 0.28 * biz.level);
      acts.push({
        label: biz.level >= 4 ? 'Business fully upgraded' : `Upgrade to tier ${biz.level + 1}`,
        note: `${money(biz.income)}/day → ${money(Math.round(biz.income * 1.34))}/day`,
        act: 'upgrade',
        arg: b.id,
        price: cost,
        button: 'UPGRADE',
        disabled: biz.level >= 4 || p.money < cost,
      });
    }

    if (p.properties.some((o) => o.building === b) && b !== p.home) {
      acts.push({ label: 'Move in here', note: 'Sets this property as your home', act: 'moveIn', arg: b.id, button: 'MOVE IN' });
    }

    acts.push({ label: 'Leave', note: '', act: 'leave', button: 'LEAVE' });
    return acts;
  }

  action(act, arg) {
    switch (act) {
      case 'sleep': this.sleep(); break;
      case 'shower': this.shower(); break;
      case 'eat': this.eat(Number(arg) || 18); break;
      case 'settle': this.crime.payFines(); break;
      case 'surrender': this.surrender(); break;
      case 'repair': this.repair(); break;
      case 'scrap': this.sellStolen(); break;
      case 'buyOffer': this.buyOffer(Number(arg)); break;
      case 'upgrade': this.upgradeBusiness(Number(arg)); break;
      case 'buyVehicle': this.buyVehicle(Number(arg)); break;
      case 'acceptGig': this.startGig(arg); break;
      case 'moveIn': this.moveIn(Number(arg)); break;
      case 'save': this.saveNow(true); break;
      case 'newGame': this.confirmNewGame(); break;
      case 'newGameConfirm':
        // Lock saving first, otherwise pagehide would immediately re-write the old session.
        this.saveDisabled = true;
        clearSave();
        window.location.reload();
        return;
      case 'leave': this.ui.closePanel(); return;
      case 'closeModal': this.ui.closeModal(); return;
      default: return;
    }
    this.ui.refresh();
  }

  sleep() {
    const p = this.player;
    let target = Math.floor(this.clockMinutes / 1440) * 1440 + 420;
    if (target <= this.clockMinutes) target += 1440;
    this.advanceTime(target - this.clockMinutes);
    p.needs.energy = 100;
    p.needs.hunger = clamp(p.needs.hunger - 14, 0, 100);
    p.needs.hygiene = clamp(p.needs.hygiene - 6, 0, 100);
    this.emit('Slept until 07:00', 'dim', true);
  }

  shower() {
    this.player.needs.hygiene = 100;
    this.advanceTime(25);
    this.emit('Showered', 'dim');
  }

  eat(cost) {
    const p = this.player;
    if (p.money < cost) {
      this.toast('You cannot afford that.');
      return;
    }
    p.money -= cost;
    p.needs.hunger = 100;
    this.advanceTime(30);
    this.emit('Ate a meal', 'dim');
  }

  repair() {
    const p = this.player;
    if (!p.vehicle) return;
    const cost = Math.round(p.vehicle.spec.value * p.vehicle.damage * 0.35) + 120;
    if (p.money < cost) return;
    p.money -= cost;
    p.vehicle.damage = 0;
    this.advanceTime(90);
    this.emit(`Repaired the ${p.vehicle.label} for ${money(cost)}`, 'money', true);
  }

  buyOffer(buildingId) {
    const offer = this.economy.offers().find((o) => o.building.id === buildingId);
    if (!offer) return;
    this.economy.buy(offer);
  }

  upgradeBusiness(buildingId) {
    const biz = this.player.businesses.find((o) => o.building.id === buildingId);
    if (!biz) return;
    this.economy.upgrade(biz);
  }

  buyVehicle(index) {
    const item = this.economy.dealer[index];
    if (!item) return;
    if (this.player.money < item.price) {
      this.toast(`You need ${money(item.price)} for the ${item.label}.`);
      return;
    }
    const dealer = this.world.dealership;
    if (!dealer) return;
    this.player.money -= item.price;
    const spot = this.roadSpot(dealer.access, 70);
    const car = createVehicle(item.type, spot.x, spot.y, {
      owner: 'player',
      color: item.color,
      heading: spot.heading,
    });
    this.vehicles.push(car);
    this.player.civic = clamp(this.player.civic + 0.6, 0, 100);
    this.emit(`Bought a ${item.label} for ${money(item.price)}`, 'money', true);
  }

  moveIn(buildingId) {
    const prop = this.player.properties.find((o) => o.building.id === buildingId);
    if (!prop) return;
    const old = this.player.home;
    if (old) old.label = old.spec.label;
    this.player.home = prop.building;
    prop.building.label = 'Your Residence';
    this.emit('You moved into a new home', 'good', true);
  }

  sellStolen() {
    const p = this.player;
    const v = p.vehicle;
    if (!v || !v.stolen) return;
    const payout = Math.round(v.spec.value * 0.35 * (1 - v.damage * 0.4));
    p.money += payout;
    p.vehicle = null;
    const idx = this.vehicles.indexOf(v);
    if (idx >= 0) this.vehicles.splice(idx, 1);
    this.crime.commit('Illegal Trading', {
      label: 'Sold a stolen vehicle to a salvage yard',
      severity: 2,
      x: this.world.scrapyard ? this.world.scrapyard.door.x : p.x,
      y: this.world.scrapyard ? this.world.scrapyard.door.y : p.y,
    });
    this.emit(`Salvage yard paid ${money(payout)}`, 'money', true);
  }

  // ---------- contracts ----------
  startGig(kind) {
    if (this.gig) {
      this.toast('Finish your current contract first.');
      return;
    }
    const p = this.player;
    if (!p.vehicle) {
      this.toast('You need a vehicle for contract work.');
      return;
    }
    const now = this.totalMinutes();
    const shops = this.world.buildings.filter((b) =>
      ['shop', 'market', 'cafe', 'restaurant', 'bar', 'club', 'office'].includes(b.type));
    const pickShop = () => pick(this.rng, shops);

    if (kind === 'courier') {
      const from = this.world.depot || pickShop();
      const to = pickShop();
      const d = dist(from.door.x, from.door.y, to.door.x, to.door.y);
      this.gig = {
        kind,
        title: 'Courier run',
        stage: 0,
        from: { x: from.door.x, y: from.door.y, label: from.label, action: `Collect the parcel at ${from.label}` },
        to: { x: to.door.x, y: to.door.y, label: to.label, action: `Deliver the parcel to ${to.label}` },
        pay: Math.round(90 + d * 0.08),
        deadline: now + 120 + d / 14,
      };
    } else if (kind === 'taxi') {
      const from = pickShop();
      let to = pickShop();
      let guard = 0;
      while (to === from && guard++ < 20) to = pickShop();
      const d = dist(from.door.x, from.door.y, to.door.x, to.door.y);
      this.gig = {
        kind,
        title: 'Ride service',
        stage: 0,
        from: { x: from.door.x, y: from.door.y, label: from.label, action: `Pick up the fare outside ${from.label}` },
        to: { x: to.door.x, y: to.door.y, label: to.label, action: `Drop the fare at ${to.label}` },
        pay: Math.round(70 + d * 0.07),
        deadline: now + 90 + d / 12,
      };
    } else if (kind === 'smuggle') {
      const industrial = this.world.buildings.filter((b) => b.type === 'warehouse' && b.district === 'industrial');
      const port = this.world.buildings.filter((b) => b.type === 'warehouse' && b.district === 'port');
      const from = industrial[0] || this.world.depot || pickShop();
      const to = port[0] || pickShop();
      const d = dist(from.door.x, from.door.y, to.door.x, to.door.y);
      this.gig = {
        kind,
        title: 'Smuggling run',
        stage: 0,
        from: { x: from.door.x, y: from.door.y, label: from.label, action: `Load the crate at ${from.label}` },
        to: { x: to.door.x, y: to.door.y, label: to.label, action: `Hand off the crate at ${to.label}` },
        pay: 900 + Math.round(d * 0.12),
        deadline: now + 240 + d / 12,
      };
    } else {
      return;
    }

    this.emit(`Contract accepted: ${this.gig.title}`, 'money', true);
    this.ui.closePanel();
  }

  advanceGig() {
    const g = this.gig;
    if (!g) return;
    if (g.stage === 0) {
      g.stage = 1;
      if (g.kind === 'smuggle') {
        this.crime.commit('Smuggling', {
          label: 'Loaded a crate of contraband',
          severity: 4,
          x: g.from.x,
          y: g.from.y,
        });
      }
      this.emit(`${g.title}: ${g.to.action}`, 'money', true);
      return;
    }
    const late = this.totalMinutes() > g.deadline;
    const pay = late ? Math.round(g.pay * 0.5) : g.pay;
    this.player.money += pay;
    this.player.civic = clamp(this.player.civic + (g.kind === 'smuggle' ? 0 : 1.2), 0, 100);
    this.emit(`${g.title} complete: ${money(pay)}${late ? ' (late)' : ''}`, 'money', true);
    this.gig = null;
  }

  // ---------- justice ----------
  surrender() {
    const w = this.crime.activeWarrant;
    this.arrest(w || {
      id: 0,
      label: 'Outstanding offences',
      severity: 2,
      state: 'suspect',
      notes: [],
    });
  }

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

    const jail = this.world.jail;
    if (jail) {
      p.x = jail.access.x + 24;
      p.y = jail.access.y + 40;
      this.camera.x = p.x;
      this.camera.y = p.y;
    }

    this.emit('Arrested and charged', 'crime', true);
    this.ui.showModal('ARRESTED', `You were picked up for <b>${caseObj.label}</b>.<br><br>
      Fine paid: <b>${money(paid)}</b>${paid < fine ? ' (all you had)' : ''}<br>
      Time served: <b>${hours} hours</b><br>
      The charge is on your record.`, [{ label: 'RELEASE', act: 'closeModal' }]);
    this.jailed = false;
  }

  // ---------- plumbing ----------
  advanceTime(minutes) {
    this.clockMinutes += minutes;
    let guard = 0;
    while (this.clockMinutes >= 1440 && guard++ < 40) {
      this.clockMinutes -= 1440;
      this.day++;
      this.onNewDay();
    }
  }

  emit(text, tone = 'dim', asToast = false) {
    this.feed.unshift({ text, tone, time: clockText(this.clockMinutes) });
    if (this.feed.length > 40) this.feed.pop();
    this.feedVersion++;
    if (asToast) this.ui.toast(text, tone);
  }

  toast(text, tone = '') {
    this.ui.toast(text, tone);
  }

  noise(x, y, radius, intensity) {
    for (const unit of this.crime.units) {
      if (dist(x, y, unit.vehicle.x, unit.vehicle.y) < radius) {
        this.player.heat = clamp(this.player.heat + 7 * intensity, 0, 100);
        this.emit('A patrol noticed the noise', 'law');
        return;
      }
    }
  }

  logCase(c) {
    const where = this.streetAt(c.x, c.y);
    this.emit(`Case #${c.id}: ${c.label} · ${where}`, 'law');
  }

  bindInput() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!this.started) return;

      if (this.ui.modalOpen) {
        if (k === 'escape') this.ui.closeModal();
        return;
      }
      if (this.ui.panelName) {
        if (k === 'escape' || k === 'e') this.ui.closePanel();
        return;
      }

      this.keys.add(k);
      if (e.repeat) return;

      switch (k) {
        case 'e': this.interact(); break;
        case 'v': this.vandalize(); break;
        case 'm': this.ui.openPanel('map'); break;
        case 'b': this.ui.openPanel('market'); break;
        case 'c': this.ui.openPanel('cases'); break;
        case 'j': this.ui.openPanel('jobs'); break;
        case 'h': this.ui.openPanel('help'); break;
        case 'escape': this.setSpeed(this.speed === 0 ? 1 : 0); break;
        default: break;
      }
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }
}
