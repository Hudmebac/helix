// Helix Station: population, materials, tech tree, construction.

import { MIN_PER_SEC, STATION, TECH_NODES, QUALITY, LOT_TYPES } from './config.js';

export const BUILD_KINDS = {
  habitat: { label: 'Habitat Module', w: 20, d: 16, h: 12, cost: 90, quality: 'basic' },
  shop: { label: 'Retail Unit', w: 18, d: 14, h: 9, cost: 120, quality: 'standard' },
  tower: { label: 'Core Tower', w: 22, d: 22, h: 46, cost: 320, quality: 'refined' },
  industrial: { label: 'Fabrication Bay', w: 26, d: 18, h: 11, cost: 140, quality: 'industrial' },
  carpark: { label: 'Surface Car Park', w: 30, d: 22, h: 0, cost: 90, quality: 'basic' },
  garage: { label: 'Multi-Storey Garage', w: 34, d: 30, h: 9, cost: 210, quality: 'standard' },
  fabricator: { label: 'Matter Fabricator', w: 24, d: 20, h: 16, cost: 260, quality: 'industrial' },
};

export class Station {
  constructor(game) {
    this.game = game;
    this.population = STATION.startPopulation;
    this.materials = STATION.startMaterials;
    this.credits = STATION.startCredits;
    this.tech = new Set(['beacon']);
    this.builds = [];
    this.shipTimer = 0;
    this.ships = 0;
    this.log = [];
    this.completed = 0;
    this.lastArrival = 0;
    this.levy = 0;
    this.materialHistory = [];
    this.tick = 0;
  }

  // ---------- tech ----------
  hasTech(id) {
    return this.tech.has(id);
  }

  node(id) {
    return TECH_NODES.find((n) => n.id === id) || null;
  }

  techState(id) {
    const n = this.node(id);
    if (!n) return 'locked';
    if (this.tech.has(id)) return 'owned';
    const reqs = n.requires.every((r) => this.tech.has(r));
    if (!reqs) return 'locked';
    if (!this.canPay(n.cost)) return 'unaffordable';
    return 'available';
  }

  canPay(cost) {
    return this.materials >= (cost.materials || 0) && this.credits >= (cost.credits || 0);
  }

  unlock(id) {
    const n = this.node(id);
    if (!n || this.tech.has(id) || this.techState(id) === 'locked') return false;
    if (!this.canPay(n.cost)) {
      this.game.toast(`Not enough resources for ${n.name}`);
      return false;
    }
    this.materials -= n.cost.materials || 0;
    this.credits -= n.cost.credits || 0;
    this.tech.add(id);
    this.log.unshift({ text: `${n.name} commissioned`, kind: 'tech' });
    this.trimLog();
    this.game.emit(`${n.name} online`, 'good', true);
    this.game.onTechUnlock(n);
    return true;
  }

  trimLog() {
    if (this.log.length > 14) this.log.length = 14;
  }

  // ---------- effects ----------
  aggregate() {
    const e = { popCap: 0, buildSpeed: 1, fabricator: 0, quality: 'basic', rare: 0, ring: 0 };
    for (const id of this.tech) {
      const n = this.node(id);
      const f = n && n.effects;
      if (!f) continue;
      if (f.popCap) e.popCap += f.popCap;
      if (f.buildSpeed) e.buildSpeed = Math.max(e.buildSpeed, f.buildSpeed);
      if (f.fabricator) e.fabricator += f.fabricator;
      if (f.quality) e.quality = this.betterQuality(e.quality, f.quality);
      if (f.rare) e.rare = 1;
      if (f.ring) e.ring += f.ring;
    }
    return e;
  }

  betterQuality(a, b) {
    const order = ['basic', 'standard', 'industrial', 'refined', 'premium'];
    return order.indexOf(b) > order.indexOf(a) ? b : a;
  }

  get popCap() {
    // Only modules you commission add capacity; the starting ring is fixed at 400.
    const built = (this.game.city ? this.game.city.buildings : []).filter(
      (b) => b.built !== false && b.id >= 5000,
    );
    const housing = built.filter((b) => b.kind === 'habitat').length * 55;
    const core = built.filter((b) => b.kind === 'tower').length * 90;
    return 400 + this.aggregate().popCap + housing + core;
  }

  get buildSpeed() {
    return this.aggregate().buildSpeed;
  }

  get materialFlow() {
    const fab = this.aggregate().fabricator;
    return fab > 0 ? STATION.fabricatorRate * fab : 0;
  }

  // ---------- construction ----------
  costFor(kind, qualityKey) {
    const k = BUILD_KINDS[kind] || BUILD_KINDS.habitat;
    const q = QUALITY[qualityKey || k.quality] || QUALITY.basic;
    return Math.round(k.cost * (0.75 + q.tier * 0.22));
  }

  minutesFor(kind, qualityKey) {
    const k = BUILD_KINDS[kind] || BUILD_KINDS.habitat;
    const q = QUALITY[qualityKey || k.quality] || QUALITY.basic;
    return Math.round(STATION.moduleMinutes * (0.7 + k.w / 40) * (1 + q.tier * 0.14));
  }

  qualityFor(kind) {
    const k = BUILD_KINDS[kind] || BUILD_KINDS.habitat;
    if (k.quality === 'industrial') return 'industrial';
    const best = this.aggregate().quality;
    const order = ['basic', 'standard', 'refined', 'premium'];
    const want = k.quality || 'basic';
    return order.indexOf(best) > order.indexOf(want) ? best : want;
  }

  availableKinds() {
    const kinds = ['habitat', 'carpark'];
    if (this.hasTech('market')) kinds.push('shop');
    if (this.hasTech('habitat')) kinds.push('tower');
    if (this.hasTech('fabricator')) kinds.push('industrial');
    if (this.hasTech('shipyard')) kinds.push('garage');
    return kinds;
  }

  canBuildKind(kind) {
    const k = BUILD_KINDS[kind];
    if (!k) return 'Unknown module';
    if (!this.availableKinds().includes(kind)) return 'Requires a tech unlock';
    if (this.materials < this.costFor(kind)) return `Needs ${this.costFor(kind)} materials`;
    if (this.builds.length >= 3) return 'Construction yard is full (3 max)';
    return null;
  }

  startBuild(lot, kind) {
    const reason = this.canBuildKind(kind);
    if (reason) {
      this.game.toast(reason);
      return false;
    }
    const quality = this.qualityFor(kind);
    const cost = this.costFor(kind, quality);
    const minutes = this.minutesFor(kind, quality);
    this.materials -= cost;
    lot.state = 'building';
    lot.kind = kind;
    lot.quality = quality;
    this.builds.push({
      lotId: lot.id,
      kind,
      quality,
      minutes,
      progress: 0,
      cost,
    });
    this.log.unshift({ text: `${BUILD_KINDS[kind].label} laid down`, kind: 'build' });
    this.trimLog();
    this.game.emit(`Construction started: ${BUILD_KINDS[kind].label}`, 'money', true);
    return true;
  }

  update(dt) {
    this.tick += dt;
    this.tickMinutes(dt * (this.game.speed || 1) * MIN_PER_SEC);
  }

  tickMinutes(minutes) {
    const g = this.game;

    // ---- Earth resupply ----
    this.shipTimer += minutes;
    if (this.shipTimer >= STATION.earthShipmentMinutes) {
      this.shipTimer -= STATION.earthShipmentMinutes;
      this.ships++;
      const fab = this.aggregate().fabricator;
      const load = Math.round(STATION.earthShipmentMaterials * (fab ? 0.45 : 1));
      this.materials += load;
      const arrivals = fab ? Math.round(STATION.earthShipmentArrivals * 1.4) : STATION.earthShipmentArrivals;
      this.population = Math.min(this.popCap, this.population + arrivals);
      this.log.unshift({
        text: fab ? `Belt ore barge docked · +${load} mat` : `Earth resupply docked · +${load} mat · +${arrivals} colonists`,
        kind: 'ship',
      });
      this.trimLog();
      g.emit(fab ? 'Ore barge docked at the fabricator' : 'Earth resupply ship docked', 'money');
      if (!fab) g.toast(`Resupply: +${load} materials, +${arrivals} colonists`, 'money');
    }

    // ---- Fabricator ----
    const flow = this.materialFlow;
    if (flow > 0) this.materials += flow * minutes;

    // ---- Population drift ----
    const cap = this.popCap;
    if (this.population < cap) {
      this.population += minutes * 0.055 * (1 - this.population / cap);
    }

    // ---- Station levy ----
    this.levy += minutes * this.population * STATION.levyPerPop;
    if (this.levy >= 1) {
      const whole = Math.floor(this.levy);
      this.credits += whole;
      this.levy -= whole;
    }

    // ---- Construction ----
    for (let i = this.builds.length - 1; i >= 0; i--) {
      const b = this.builds[i];
      b.progress += (minutes / b.minutes) * this.buildSpeed;
      if (b.progress >= 1) {
        this.builds.splice(i, 1);
        this.completed++;
        this.log.unshift({ text: `${BUILD_KINDS[b.kind].label} completed`, kind: 'done' });
        this.trimLog();
        g.finishConstruction(b);
      }
    }
  }

  serialize() {
    return {
      population: Math.round(this.population),
      materials: Math.round(this.materials),
      credits: Math.round(this.credits),
      levy: this.levy,
      tech: [...this.tech],
      builds: this.builds.map((b) => ({ ...b })),
      shipTimer: this.shipTimer,
      ships: this.ships,
      completed: this.completed,
      log: this.log.slice(0, 8),
    };
  }

  apply(data) {
    if (!data) return;
    this.population = data.population ?? this.population;
    this.materials = data.materials ?? this.materials;
    this.credits = data.credits ?? this.credits;
    this.levy = data.levy || 0;
    this.tech = new Set(data.tech && data.tech.length ? data.tech : ['beacon']);
    this.builds = (data.builds || []).map((b) => ({ ...b }));
    this.shipTimer = data.shipTimer || 0;
    this.ships = data.ships || 0;
    this.completed = data.completed || 0;
    this.log = data.log || [];
  }
}
