// Save / load. Serialises the simulated state that is not reproducible from the seed.

import { SEED } from './config.js';
import { createVehicle } from './vehicle.js';

const KEY = 'reputation.save.v1';
const VERSION = 1;

export function readSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.version !== VERSION) return null;
    if (data.seed !== SEED) return null;
    if (!data.player || typeof data.day !== 'number') return null;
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
    /* storage unavailable */
  }
}

export function hasSave() {
  return !!readSave();
}

export function serialize(game) {
  const p = game.player;

  const owned = [];
  for (const b of game.world.buildings) {
    if (!b.owned) continue;
    owned.push({ id: b.id, label: b.label, ownerName: b.ownerName });
  }

  return {
    version: VERSION,
    seed: game.world.seed,
    savedAt: Date.now(),
    day: game.day,
    clockMinutes: Math.round(game.clockMinutes),

    player: {
      name: p.name,
      x: Math.round(p.x),
      y: Math.round(p.y),
      heading: p.heading,
      money: Math.round(p.money),
      civic: p.civic,
      notoriety: p.notoriety,
      heat: p.heat,
      needs: { ...p.needs },
      record: p.record.map((r) => ({ ...r })),
      homeId: p.home ? p.home.id : null,
      vehicleId: p.vehicle ? p.vehicle.id : null,
    },

    holdings: {
      properties: p.properties.map((o) => ({
        buildingId: o.building.id,
        price: o.price,
        value: o.value,
        tier: o.tier,
        kind: o.kind,
      })),
      businesses: p.businesses.map((o) => ({
        buildingId: o.building.id,
        price: o.price,
        value: o.value,
        tier: o.tier,
        kind: o.kind,
        income: o.income,
        staff: o.staff,
        level: o.level,
      })),
    },

    owned,

    vehicles: game.vehicles
      .filter((v) => v.owner !== 'police')
      .map((v) => ({
        id: v.id,
        type: v.type,
        x: Math.round(v.x),
        y: Math.round(v.y),
        heading: v.heading,
        damage: v.damage,
        stolen: !!v.stolen,
        owner: v.owner,
        color: v.color,
        plate: v.plate,
        parked: v.parked !== false,
      })),

    npcs: game.npcs.map((n) => ({
      id: n.id,
      opinion: n.opinion,
      memories: n.memories.map((m) => ({ ...m })),
      buildingId: n.building ? n.building.id : null,
      destId: n.dest ? n.dest.id : null,
      segKey: n.segKey,
      x: Math.round(n.x),
      y: Math.round(n.y),
    })),

    cases: game.crime.cases.map((c) => ({
      id: c.id,
      type: c.type,
      label: c.label,
      severity: c.severity,
      x: c.x,
      y: c.y,
      openedAt: c.openedAt,
      state: c.state,
      since: c.since,
      dispatchAt: c.dispatchAt,
      witnesses: [...c.witnesses],
      evidence: [...c.evidence],
      identified: !!c.identified,
      plate: c.plate || null,
      vehicleLabel: c.vehicleLabel || null,
      notes: [...c.notes],
      seconds: c.seconds || 0,
    })),

    pending: game.crime.pending.map((r) => ({
      dueAt: r.dueAt,
      npcId: r.npc.id ?? null,
      npcName: r.npc.name,
      willReport: r.willReport,
      crime: { ...r.crime },
    })),

    nextCaseId: game.crime.nextCaseId,
    gig: game.gig ? JSON.parse(JSON.stringify(game.gig)) : null,
  };
}

export function applySave(game, data) {
  if (!data) return false;

  const byId = new Map(game.world.buildings.map((b) => [b.id, b]));
  const p = game.player;

  game.day = data.day;
  game.clockMinutes = data.clockMinutes;

  // Undo whatever the fresh spawn applied, then restore ownership from the save.
  for (const b of game.world.buildings) {
    b.owned = false;
    b.ownerName = null;
    if (b.label === 'Your Apartment' || b.label === 'Your Residence') b.label = b.spec.label;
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
  p.y = d.y;
  p.heading = d.heading || 0;
  p.money = d.money;
  p.civic = d.civic;
  p.notoriety = d.notoriety;
  p.heat = d.heat;
  p.needs = { energy: 70, hunger: 70, hygiene: 70, ...(d.needs || {}) };
  p.record = d.record || [];
  p.home = byId.get(d.homeId) || p.home;

  p.properties = [];
  p.businesses = [];

  const allOffers = () => [...game.economy.properties, ...game.economy.businesses];
  const holdings = data.holdings || {};

  for (const o of holdings.properties || []) {
    const b = byId.get(o.buildingId);
    if (!b) continue;
    let offer = allOffers().find((x) => x.building === b);
    if (!offer) {
      offer = { kind: 'property', building: b, price: o.price, value: o.value, tier: o.tier, income: 0 };
      game.economy.properties.push(offer);
    }
    Object.assign(offer, { price: o.price, value: o.value, tier: o.tier });
    p.properties.push(offer);
  }

  for (const o of holdings.businesses || []) {
    const b = byId.get(o.buildingId);
    if (!b) continue;
    let offer = allOffers().find((x) => x.building === b);
    if (!offer) {
      offer = {
        kind: 'business', building: b, price: o.price, value: o.value,
        tier: o.tier, income: o.income, staff: o.staff, level: o.level,
      };
      game.economy.businesses.push(offer);
    }
    Object.assign(offer, {
      price: o.price, value: o.value, tier: o.tier,
      income: o.income, staff: o.staff, level: o.level,
    });
    p.businesses.push(offer);
  }

  game.vehicles = (data.vehicles || []).map((v) => {
    const car = createVehicle(v.type, v.x, v.y, {
      id: v.id,
      owner: v.owner,
      color: v.color,
      plate: v.plate,
      heading: v.heading,
    });
    car.damage = v.damage || 0;
    car.stolen = !!v.stolen;
    car.parked = v.parked;
    return car;
  });

  p.vehicle = d.vehicleId != null
    ? game.vehicles.find((v) => v.id === d.vehicleId) || null
    : null;
  game.homeCar = game.vehicles.find((v) => v.owner === 'player') || null;

  const npcById = new Map(game.npcs.map((n) => [n.id, n]));
  for (const s of data.npcs || []) {
    const n = npcById.get(s.id);
    if (!n) continue;
    n.opinion = s.opinion;
    n.memories = s.memories || [];
    n.trip = null;
    n.building = s.buildingId != null ? byId.get(s.buildingId) || null : null;
    n.dest = s.destId != null ? byId.get(s.destId) || n.building : n.building;
    n.segKey = s.segKey || 'home';
    n.x = s.x;
    n.y = s.y;
  }

  game.crime.cases = (data.cases || []).map((c) => ({
    ...c,
    witnesses: c.witnesses || [],
    evidence: c.evidence || [],
    notes: c.notes || [],
    units: [],
  }));
  game.crime.nextCaseId = data.nextCaseId || 1041;
  game.crime.pending = (data.pending || []).map((r) => {
    const npc = r.npcId != null ? npcById.get(r.npcId) : null;
    return {
      dueAt: r.dueAt,
      npc: npc || { name: r.npcName || 'Witness', opinion: -50 },
      willReport: r.willReport,
      crime: r.crime,
    };
  });
  game.crime.resume();

  game.gig = data.gig || null;
  game.camera.x = p.x;
  game.camera.y = p.y;
  game.zoom = p.vehicle ? 0.84 : 1;
  game.focus = null;
  game.autosaveTimer = 0;

  return true;
}
