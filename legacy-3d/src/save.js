// Persistence for the 3D build.

import { SEED, ITEMS } from './config.js';
import { createVehicle } from './vehicle.js';

const KEY = 'helix.save.v4';
const VERSION = 4;

export function readSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.version !== VERSION || data.seed !== SEED) return null;
    if (!data.station) return null;
    if (!data.player) return null;
    return data;
  } catch {
    return null;
  }
}

export function writeSave(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
}

export function serialize(game) {
  const p = game.player;
  return {
    version: VERSION,
    seed: SEED,
    savedAt: Date.now(),
    day: game.day,
    clockMinutes: Math.round(game.clockMinutes),
    player: {
      name: p.name,
      x: p.x,
      z: p.z,
      heading: p.heading,
      money: Math.round(p.money),
      civic: p.civic,
      notoriety: p.notoriety,
      heat: p.heat,
      hp: p.hp,
      armor: p.armor,
      needs: { ...p.needs },
      record: p.record.map((r) => ({ ...r })),
      homeId: p.home ? p.home.id : null,
      vehicleId: p.vehicle ? p.vehicle.id : null,
    },
    inventory: {
      slots: [...game.inventory.slots.entries()],
      rounds: { ...game.inventory.rounds },
      equipped: game.inventory.equipped,
    },
    holdings: {
      properties: p.properties.map((o) => ({ buildingId: o.building.id, price: o.price, value: o.value })),
      businesses: p.businesses.map((o) => ({
        buildingId: o.building.id, price: o.price, value: o.value,
        income: o.income, staff: o.staff, level: o.level,
      })),
    },
    owned: game.city.buildings.filter((b) => b.owned).map((b) => ({ id: b.id, label: b.label, ownerName: b.ownerName })),
    vehicles: game.vehicles
      .filter((v) => v.owner !== 'police')
      .map((v) => ({
        id: v.id, type: v.type, x: v.x, z: v.z, heading: v.heading,
        damage: v.damage, stolen: v.stolen, owner: v.owner, color: v.color,
        plate: v.plate, parked: v.parked,
      })),
    npcs: game.npcs.map((n) => ({
      id: n.id, opinion: n.opinion, memories: n.memories.map((m) => ({ ...m })),
      buildingId: n.building ? n.building.id : null,
      destId: n.dest ? n.dest.id : null,
      segKey: n.segKey, x: n.x, z: n.z, hp: n.hp, down: n.down,
    })),
    station: game.station ? game.station.serialize() : null,
    plots: (game.city.plots || []).map((p) => ({ id: p.id, state: p.state, kind: p.kind, quality: p.quality })),
    extraBuildings: (game.city.buildings || [])
      .filter((b) => b.id >= 5000)
      .map((b) => ({
        id: b.id, x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, rot: b.rot,
        district: b.district, kind: b.kind, quality: b.quality, tier: b.tier,
        label: b.label, address: b.address, shop: b.shop, landmark: b.landmark,
        enterable: b.enterable, door: b.door, node: b.node,
      })),
    extraParkings: (game.city.parkings || [])
      .filter((l) => !l.edge)
      .map((l) => ({
        id: l.id, kind: l.kind, x: l.x, z: l.z, w: l.w, d: l.d, rot: l.rot,
        levels: l.levels, name: l.name, node: l.node, door: l.door,
        bays: l.bays.map((b2) => ({ ...b2 })), shop: l.shop, landmark: l.landmark,
      })),
    gig: game.gig ? JSON.parse(JSON.stringify(game.gig)) : null,
    nav: game.nav ? { x: game.nav.x, z: game.nav.z, label: game.nav.label, node: game.nav.node } : null,
  };
}

export function applySave(game, data) {
  if (!data) return false;
  const byId = new Map(game.city.buildings.map((b) => [b.id, b]));
  const p = game.player;

  game.day = data.day;
  game.clockMinutes = data.clockMinutes;

  for (const b of game.city.buildings) {
    b.owned = false;
    b.ownerName = null;
  }
  for (const o of data.owned || []) {
    const b = byId.get(o.id);
    if (!b) continue;
    b.owned = true;
    b.ownerName = o.ownerName;
    if (o.label) b.label = o.label;
  }

  const d = data.player;
  p.name = d.name || p.name;
  p.x = d.x;
  p.z = d.z;
  p.heading = d.heading || 0;
  p.money = d.money;
  p.civic = d.civic;
  p.notoriety = d.notoriety;
  p.heat = d.heat;
  p.hp = d.hp ?? 100;
  p.armor = d.armor ?? 0;
  p.needs = { energy: 75, hunger: 75, hygiene: 75, ...(d.needs || {}) };
  p.record = d.record || [];
  p.home = byId.get(d.homeId) || p.home;

  p.properties = [];
  p.businesses = [];
  const holdings = data.holdings || {};
  for (const o of holdings.properties || []) {
    const b = byId.get(o.buildingId);
    if (!b) continue;
    const offer = game.economy.properties.find((x) => x.building === b);
    if (offer) {
      Object.assign(offer, { price: o.price, value: o.value });
      p.properties.push(offer);
    }
  }
  for (const o of holdings.businesses || []) {
    const b = byId.get(o.buildingId);
    if (!b) continue;
    const offer = game.economy.businesses.find((x) => x.building === b);
    if (offer) {
      Object.assign(offer, { price: o.price, value: o.value, income: o.income, staff: o.staff, level: o.level });
      p.businesses.push(offer);
    }
  }

  game.inventory.slots = new Map(data.inventory?.slots || []);
  game.inventory.rounds = { ammo9: 0, ammosmg: 0, ...(data.inventory?.rounds || {}) };
  game.inventory.equipped = data.inventory?.equipped || null;
  game.equipped = game.inventory.equipped;

  game.vehicles = (data.vehicles || [])
    .filter((v) => true)
    .map((v) => {
      const car = createVehicle(v.type, v.x, v.z, {
        id: v.id, owner: v.owner, color: v.color, plate: v.plate, heading: v.heading,
      });
      car.damage = v.damage || 0;
      car.stolen = !!v.stolen;
      car.parked = v.parked !== false;
      return car;
    });
  p.vehicle = d.vehicleId != null ? game.vehicles.find((v) => v.id === d.vehicleId) || null : null;

  const npcById = new Map(game.npcs.map((n) => [n.id, n]));
  for (const s of data.npcs || []) {
    const n = npcById.get(s.id);
    if (!n) continue;
    n.opinion = s.opinion;
    n.memories = s.memories || [];
    n.hp = s.hp ?? 100;
    n.down = !!s.down;
    n.trip = null;
    n.building = s.buildingId != null ? byId.get(s.buildingId) || null : null;
    n.dest = s.destId != null ? byId.get(s.destId) || n.building : n.building;
    n.segKey = s.segKey || 'home';
    n.x = s.x;
    n.z = s.z;
  }

  game.crime.resume();

  game.gig = data.gig || null;
  if (data.station && game.station) game.station.apply(data.station);
  for (const s of data.plots || []) {
    const p = (game.city.plots || []).find((x) => x.id === s.id);
    if (!p) continue;
    p.state = s.state;
    p.kind = s.kind;
    p.quality = s.quality;
  }
  for (const b of data.extraBuildings || []) {
    if (game.city.buildings.some((x) => x.id === b.id)) continue;
    game.city.buildings.push(b);
    game.scene.addBuilding(b);
  }
  for (const l of data.extraParkings || []) {
    if (game.city.parkings.some((x) => x.id === l.id)) continue;
    game.city.parkings.push(l);
    game.scene.addParking(l);
  }

  game.nav = null;
  if (data.nav) game.setNav(data.nav);
  game.autosaveTimer = 0;
  game.look.yaw = p.heading;
  return true;
}
