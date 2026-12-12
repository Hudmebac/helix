// Crime, witnesses, reports, investigation, warrants and arrest.

import { clamp, dist } from './util.js';
import { driveToward, spawnPolice } from './vehicle.js';
import { remember } from './npc.js';

const CHAIN = ['reported', 'dispatched', 'investigating', 'suspect', 'warrant'];

export const CASE_STEPS = [
  { key: 'reported', label: 'REPORTED' },
  { key: 'dispatched', label: 'DISPATCHED' },
  { key: 'investigating', label: 'CANVASSING' },
  { key: 'suspect', label: 'SUSPECT ID' },
  { key: 'warrant', label: 'WARRANT' },
];

export class CrimeSystem {
  constructor(game) {
    this.game = game;
    this.cases = [];
    this.pending = [];
    this.units = [];
    this.nextCaseId = 1041;
    this.lastCrime = null;
  }

  get activeWarrant() {
    return this.cases.find((c) => c.state === 'warrant') || null;
  }

  commit(type, opts = {}) {
    const g = this.game;
    const crime = {
      type,
      label: opts.label || type,
      severity: opts.severity ?? 2,
      x: opts.x ?? g.player.x,
      y: opts.y ?? g.player.y,
      at: g.totalMinutes(),
      plate: opts.plate || (g.player.vehicle ? g.player.vehicle.plate : null),
      vehicleLabel: opts.vehicleLabel || (g.player.vehicle ? g.player.vehicle.label : null),
    };
    this.lastCrime = crime;

    g.player.notoriety = clamp(g.player.notoriety + crime.severity * 2.4, 0, 100);
    g.emit(crime.label, 'crime', true);

    const witnesses = this.findWitnesses(crime);
    for (const npc of witnesses) {
      remember(npc, g, `Saw ${crime.label.toLowerCase()} at ${g.timeText()}`, -8 * crime.severity, 'crime');
      const delay = 1 + g.rng() * 5;
      const willReport = g.rng() < 0.3 + npc.personality.lawful * 0.68;
      this.pending.push({ dueAt: g.totalMinutes() + delay, npc, crime, willReport });
    }

    if (witnesses.length === 0) {
      g.emit('No witnesses. For now.', 'dim');
    } else {
      g.emit(`${witnesses.length} ${witnesses.length === 1 ? 'witness' : 'witnesses'} saw it`, 'dim');
    }

    return crime;
  }

  findWitnesses(crime) {
    const g = this.game;
    const out = [];
    const radius = 300;
    for (const npc of g.npcs) {
      const d = dist(npc.x, npc.y, crime.x, crime.y);
      if (d > radius) continue;
      const indoors = !!npc.building;
      if (indoors && d > 150) continue;
      let chance = (1 - d / radius) * (0.35 + npc.personality.lawful * 0.6);
      if (indoors) chance *= 0.45;
      if (npc.opinion < -20) chance *= 0.7;
      if (g.rng() < chance) out.push(npc);
      if (out.length >= 6) break;
    }
    // Patrol officers are always witnesses.
    for (const u of this.units) {
      if (dist(u.vehicle.x, u.vehicle.y, crime.x, crime.y) < 340) {
        out.push({ name: 'Patrol officer', opinion: -100 });
      }
    }
    return out;
  }

  addWitnessStatement(caseObj, name) {
    if (!caseObj.witnesses.includes(name)) caseObj.witnesses.push(name);
  }

  createCase(crime, reporter) {
    const g = this.game;
    const c = {
      id: this.nextCaseId++,
      type: crime.type,
      label: crime.label,
      severity: crime.severity,
      x: crime.x,
      y: crime.y,
      openedAt: g.totalMinutes(),
      state: 'reported',
      since: g.totalMinutes(),
      dispatchAt: g.totalMinutes() + 3 + crime.severity * 1.5,
      witnesses: [],
      evidence: [],
      identified: false,
      units: [],
      plate: crime.plate,
      vehicleLabel: crime.vehicleLabel,
      notes: [],
    };
    if (reporter && reporter.name) c.witnesses.push(reporter.name);
    c.notes.push(`${crime.label} reported near ${g.streetAt(crime.x, crime.y)}`);
    this.cases.unshift(c);
    g.player.heat = clamp(g.player.heat + crime.severity * 4, 0, 100);
    g.emit(`Case #${c.id} opened — ${crime.label}`, 'law', true);
    g.logCase(c);
    return c;
  }

  update(dt) {
    const g = this.game;
    const now = g.totalMinutes();

    // Delayed witness reports.
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      if (now < p.dueAt) continue;
      this.pending.splice(i, 1);
      if (!p.willReport) {
        g.emit(`${p.npc.name} kept quiet`, 'dim');
        continue;
      }
      const existing = this.cases.find(
        (c) => Math.abs(c.x - p.crime.x) < 40 && Math.abs(c.y - p.crime.y) < 40
          && now - c.openedAt < 60,
      );
      if (existing) {
        this.addWitnessStatement(existing, p.npc.name);
        existing.notes.push(`${p.npc.name} corroborates the report`);
        g.emit(`${p.npc.name} reported the ${p.crime.label.toLowerCase()}`, 'law');
      } else {
        this.createCase(p.crime, p.npc);
      }
    }

    // Case progression.
    for (const c of this.cases) {
      if (c.state === 'closed' || c.state === 'cold') continue;
      if (c.state === 'reported' && now >= c.dispatchAt) {
        this.dispatch(c);
      }
      if (c.state === 'investigating') {
        c.seconds = (c.seconds || 0) + dt;
        const playerNear = dist(g.player.x, g.player.y, c.x, c.y) < 340;
        if (playerNear) {
          const identified =
            g.player.record.length > 0 ||
            g.player.notoriety > 22 ||
            g.rng() < 0.55 + c.severity * 0.06;
          if (identified && !c.identified) {
            c.identified = true;
            c.state = 'suspect';
            c.since = now;
            c.evidence.push('Witness description matches a local resident');
            if (c.plate) c.evidence.push(`Vehicle on file: ${c.plate}`);
            g.emit(`Case #${c.id}: suspect identified`, 'law', true);
          }
        }
        if (c.state === 'investigating' && c.seconds > 14) {
          c.state = 'cold';
          c.since = now;
          c.notes.push('No suspect identified. Patrols will keep an eye out.');
          g.emit(`Case #${c.id} went cold`, 'dim');
        }
      }
      if (c.state === 'suspect' && now - c.since > 8) {
        c.state = 'warrant';
        c.since = now;
        c.evidence.push('Arrest warrant signed');
        g.player.heat = clamp(g.player.heat + 16, 0, 100);
        g.emit(`ARREST WARRANT issued — you are wanted`, 'crime', true);
        g.logCase(c, true);
      }
    }

    this.updateUnits(dt);
    this.decay(dt);
  }

  dispatch(c) {
    const g = this.game;
    c.state = 'dispatched';
    c.since = g.totalMinutes();
    const station = g.world.stations[0];
    const limit = 3;
    if (!station || this.units.filter((u) => u.state !== 'idle').length >= limit) {return; }
    const car = spawnPolice(
      g,
      station.access.x + (Math.random() - 0.5) * 40,
      station.access.y + (Math.random() - 0.5) * 40,
    );
    const unit = { vehicle: car, case: c, state: 'travel', timer: 0 };
    this.units.push(unit);
    c.units.push(unit);
    g.emit(`Unit 12 dispatched · Case #${c.id}`, 'law');
  }

  updateUnits(dt) {
    const g = this.game;
    const warrant = this.activeWarrant;

    for (const unit of this.units) {
      const car = unit.vehicle;

      if (warrant) {
        // Active pursuit: units converge on the player's last known position.
        const d = driveToward(car, g.player.x, g.player.y, dt, 335);
        unit.state = 'pursue';
        if (g.player.vehicle) {
          const near = dist(car.x, car.y, g.player.x, g.player.y);
          const slow = Math.abs(g.player.vehicle.speed) < 46;
          if (near < 74 && slow) g.arrest(unit.case);
        } else if (d < 62) {
          g.arrest(warrant);
        }
        continue;
      }

      if (!unit.case) {unit.state = 'idle';continue;}
      if (unit.state === 'travel') {
        const d = driveToward(car, unit.case.x, unit.case.y, dt, 300);
        if (d < 130) {
          unit.state = 'investigate';
          unit.timer = 0;
          if (unit.case.state === 'dispatched') {
            unit.case.state = 'investigating';
            unit.case.seconds = unit.case.seconds || 0;
          }
        }
      } else if (unit.state === 'investigate') {
        unit.timer += dt;
        if (unit.timer > 16) {
          unit.state = 'idle';
          this.retireUnit(unit);
        }
      }
    }
    // Idle units are decommissioned so they stop being drawn once retired.
    this.units = this.units.filter((u) => u.state !== 'idle');
  }

  retireUnit(unit) {
    const g = this.game;
    const idx = g.vehicles.indexOf(unit.vehicle);
    if (idx >= 0) g.vehicles.splice(idx, 1);
  }

  resume() {
    // Rebuild patrol units for cases that were mid-investigation when the game was saved.
    const g = this.game;
    this.units = [];
    const station = g.world.stations[0];
    for (const c of this.cases) {
      c.units = [];
      if (!station) continue;
      if (!['dispatched', 'investigating', 'suspect', 'warrant'].includes(c.state)) continue;
      const car = spawnPolice(
        g,
        station.access.x + (Math.random() - 0.5) * 40,
        station.access.y + (Math.random() - 0.5) * 40,
      );
      const unit = { vehicle: car, case: c, state: 'travel', timer: 0 };
      this.units.push(unit);
      c.units.push(unit);
    }
  }

  decay(dt) {
    const g = this.game;
    const minutes = (dt * g.speed * g.minutesPerSecond) / 60;
    if (!this.activeWarrant) {
      g.player.heat = clamp(g.player.heat - minutes * 2.2, 0, 100);
    }
    g.player.notoriety = clamp(g.player.notoriety - minutes * 0.35, 0, 100);
  }

  payFines() {
    const g = this.game;
    const warrant = this.activeWarrant;
    if (!warrant) return false;
    const cost = 450 + warrant.severity * 320;
    if (g.player.money < cost) {
      g.toast(`You need ${g.moneyText(cost)} to settle the warrant.`);
      return false;
    }
    g.player.money -= cost;
    warrant.state = 'closed';
    warrant.notes.push('Suspect settled the matter out of court');
    g.player.heat = 4;
    g.player.civic = clamp(g.player.civic + 3, 0, 100);
    g.emit(`Warrant settled for ${g.moneyText(cost)}`, 'money', true);
    return true;
  }

  clearScene() {
    for (const c of this.cases) {
      if (c.state === 'dispatched' || c.state === 'investigating') {
        c.state = 'cold';
        c.notes.push('Patrols found nothing at the scene');
      }
    }
  }
}

export function stepIndexFor(state) {
  return CHAIN.indexOf(state);
}
