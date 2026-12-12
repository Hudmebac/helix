// Security: heat, patrols, fines. One number to watch, no case board.

import { clamp, dist } from './util.js';
import { createVehicle, driveUnit } from './vehicle.js';
import { remember } from './npc.js';

const WANTED_HEAT = 55;
const MAX_UNITS = 3;

export class CrimeSystem {
  constructor(game) {
    this.game = game;
    this.units = [];
    this.spawnTimer = 0;
  }

  get wanted() {
    return this.game.player.heat >= WANTED_HEAT;
  }

  get fine() {
    return Math.round(220 + this.game.player.heat * 8);
  }

  findWitnesses(x, z) {
    const g = this.game;
    const out = [];
    for (const npc of g.npcs) {
      if (npc.down) continue;
      const d = dist(npc.x, npc.z, x, z);
      if (d > 32) continue;
      const chance = (1 - d / 32) * (0.4 + npc.personality.lawful * 0.6);
      if (g.rng() < chance) out.push(npc);
      if (out.length >= 6) break;
    }
    for (const u of this.units) {
      if (dist(u.vehicle.x, u.vehicle.z, x, z) < 45) out.push({ name: 'Patrol officer', opinion: -100 });
    }
    return out;
  }

  commit(type, opts = {}) {
    const g = this.game;
    const x = opts.x ?? g.player.x;
    const z = opts.z ?? g.player.z;
    const severity = opts.severity ?? 2;
    const label = opts.label || type;
    const witnesses = this.findWitnesses(x, z);

    // Seen or not, the act raises your notoriety; only witnesses raise heat.
    const seen = witnesses.length ? Math.min(1, 0.45 + witnesses.length * 0.18) : 0.12;
    g.player.notoriety = clamp(g.player.notoriety + severity * 2.4, 0, 100);
    g.player.heat = clamp(g.player.heat + severity * 9 * seen, 0, 100);

    for (const npc of witnesses) {
      if (npc.id) remember(npc, g, `Saw: ${label}`, -9 * severity);
    }
    g.emit(label, 'crime', true);
    if (witnesses.length) {
      g.emit(`${witnesses.length} witness${witnesses.length > 1 ? 'es' : ''} — heat is rising`, 'law');
    } else {
      g.emit('Nobody saw that', 'dim');
    }
    if (this.wanted) this.dispatch();
    return { type, label, severity };
  }

  // Come in from a deck node well away from the player, never on top of them.
  spawnPoint() {
    const g = this.game;
    const station = g.net.station || { x: 0, z: 0 };
    let best = null;
    let bestD = 0;
    for (const n of g.net.nodes) {
      const fromPlayer = dist(n.x, n.z, g.player.x, g.player.z);
      if (fromPlayer < 130) continue;
      const fromStation = dist(n.x, n.z, station.x, station.z);
      if (!best || fromStation < bestD) {
        best = n;
        bestD = fromStation;
      }
    }
    return best ? { x: best.x, z: best.z } : { x: station.door.x, z: station.door.z };
  }

  dispatch() {
    const g = this.game;
    if (this.units.length >= MAX_UNITS) return;
    if (!g.net.station) return;
    const spot = this.spawnPoint();
    const car = createVehicle('police', spot.x, spot.z, { owner: 'police' });
    car.heading = Math.atan2(g.player.x - spot.x, g.player.z - spot.z);
    g.vehicles.push(car);
    this.units.push({ vehicle: car, state: 'pursue', timer: 0, path: null, idx: 0, dist: 0, repath: 0, age: 0 });
    g.emit('Security cruiser inbound', 'law', true);
  }

  update(dt) {
    const g = this.game;
    const p = g.player;

    if (this.wanted) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 7;
        this.dispatch();
      }
      for (const unit of this.units) {
        unit.age = (unit.age || 0) + dt;
        const d = driveUnit(unit, dt, { x: p.x, z: p.z }, g.net);
        const caught = unit.age > 5 && (p.vehicle ? d < 7 && Math.abs(p.vehicle.speed) < 6 : d < 4.5);
        if (caught) {
          g.arrest();
          return;
        }
      }
    } else {
      this.spawnTimer = 0;
      if (this.units.length) this.clearUnits();
    }

    const minutes = dt * g.speed * g.minutesPerSecond();
    p.heat = clamp(p.heat - minutes * (this.units.length ? 0.2 : 0.55), 0, 100);
    p.notoriety = clamp(p.notoriety - minutes * 0.12, 0, 100);
  }

  clearUnits() {
    const g = this.game;
    for (const unit of this.units) {
      const i = g.vehicles.indexOf(unit.vehicle);
      if (i >= 0) g.vehicles.splice(i, 1);
    }
    this.units = [];
  }

  payFines() {
    const g = this.game;
    if (g.player.heat < 8) {
      g.toast('Your security file is already clean.');
      return false;
    }
    const cost = this.fine;
    if (g.player.money < cost) {
      g.toast(`You need ${g.moneyText(cost)} to settle the file.`);
      return false;
    }
    g.player.money -= cost;
    g.player.heat = 0;
    g.player.notoriety = clamp(g.player.notoriety - 6, 0, 100);
    this.clearUnits();
    g.emit(`Security file settled for ${g.moneyText(cost)}`, 'money', true);
    return true;
  }

  resume() {
    this.units = [];
    this.spawnTimer = 0;
  }
}
