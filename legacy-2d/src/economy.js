// Property, business ownership, dealer stock and passive income.

import { VEHICLE_TYPES, DISTRICTS } from './config.js';
import { clamp, pick, randInt } from './util.js';

const BUSINESS_TYPES = ['shop', 'cafe', 'restaurant', 'bar', 'club', 'garage', 'warehouse', 'factory'];

const INCOME = {
  shop: [180, 480],
  cafe: [140, 420],
  restaurant: [280, 760],
  bar: [320, 880],
  club: [520, 1450],
  garage: [260, 690],
  warehouse: [300, 820],
  factory: [420, 1180],
};

const DISTRICT_MULT = {
  downtown: 1.9, commercial: 1.4, wealth: 2.3, residential: 1.05,
  industrial: 1.0, port: 1.15, rural: 0.55,
};

export class Economy {
  constructor(game) {
    this.game = game;
    this.properties = [];
    this.businesses = [];
    this.dealer = [];
    this.build();
  }

  build() {
    const g = this.game;
    const rng = g.rng;
    const homes = g.world.buildings.filter((b) => ['house', 'apartment', 'mansion'].includes(b.type));
    const shops = g.world.buildings.filter((b) => BUSINESS_TYPES.includes(b.type));

    // Properties for sale: spread across districts, scaled by prestige.
    const shuffledHomes = homes.slice().sort(() => rng() - 0.5).slice(0, 16);
    for (const b of shuffledHomes) {
      const mult = DISTRICT_MULT[b.district] || 1;
      const base = b.type === 'mansion' ? 240000 : b.type === 'apartment' ? 62000 : 38000;
      const price = Math.round((base * mult * (0.75 + rng() * 0.6)) / 500) * 500;
      const item = {
        kind: 'property',
        building: b,
        price,
        value: price,
        tier: b.type,
        income: 0,
      };
      b.forSale = true;
      this.properties.push(item);
    }

    // Businesses for sale.
    const shuffledBiz = shops.slice().sort(() => rng() - 0.5).slice(0, 12);
    for (const b of shuffledBiz) {
      const range = INCOME[b.type] || [200, 600];
      const income = Math.round(randInt(rng, range[0], range[1]) * (DISTRICT_MULT[b.district] || 1));
      const price = Math.round((income * (26 + rng() * 16)) / 500) * 500;
      const item = {
        kind: 'business',
        building: b,
        price,
        value: price,
        tier: b.type,
        income,
        staff: Math.max(1, Math.round(income / 260)),
        level: 1,
      };
      b.forSale = true;
      this.businesses.push(item);
    }

    // Dealer stock.
    const stock = ['hatch', 'sedan', 'taxi', 'suv', 'van', 'sports', 'luxury', 'moto'];
    this.dealer = stock.map((type) => {
      const spec = VEHICLE_TYPES[type];
      return {
        type,
        label: spec.label,
        price: Math.round(spec.value * (0.9 + rng() * 0.25)),
        color: pick(rng, spec.colors),
        spec,
      };
    });
  }

  offers() {
    return [...this.properties, ...this.businesses]
      .filter((o) => !o.building.owned)
      .sort((a, b) => a.price - b.price);
  }

  buy(offer) {
    const g = this.game;
    if (offer.building.owned) return false;
    if (g.player.money < offer.price) {
      g.toast(`Not enough cash — you need ${g.moneyText(offer.price)}.`);
      return false;
    }
    g.player.money -= offer.price;
    offer.building.owned = true;
    offer.building.ownerName = g.player.name;
    offer.ownerSince = g.day;

    if (offer.kind === 'property') {
      g.player.properties.push(offer);
      g.player.civic = clamp(g.player.civic + 2, 0, 100);
      g.emit(`Bought ${offer.building.label}`, 'money', true);
      g.toast(`You now own ${offer.building.label}. Press E at the door to move in.`);
    } else {
      g.player.businesses.push(offer);
      g.player.civic = clamp(g.player.civic + 3, 0, 100);
      g.emit(`Acquired ${offer.building.label}`, 'money', true);
      g.toast(`${offer.building.label} is yours — ${g.moneyText(offer.income)}/day gross.`);
    }
    return true;
  }

  upgrade(offer) {
    const g = this.game;
    if (offer.level >= 4) return false;
    const cost = Math.round(offer.price * 0.28 * offer.level);
    if (g.player.money < cost) {
      g.toast(`Upgrade needs ${g.moneyText(cost)}.`);
      return false;
    }
    g.player.money -= cost;
    offer.level += 1;
    offer.income = Math.round(offer.income * 1.34);
    g.emit(`${offer.building.label} upgraded to tier ${offer.level}`, 'money', true);
    return true;
  }

  dailyIncome() {
    return this.game.player.businesses.reduce((sum, b) => sum + b.income, 0);
  }

  settleDay() {
    const g = this.game;
    const gross = this.dailyIncome();
    if (gross <= 0) return 0;
    const staff = g.player.businesses.reduce((s, b) => s + b.staff * 95, 0);
    const net = Math.max(0, gross - staff);
    g.player.money += net;
    g.player.civic = clamp(g.player.civic + 0.5, 0, 100);
    g.emit(`Businesses settled: ${g.moneyText(net)} net`, 'money', true);
    return net;
  }

  propertyValue() {
    return this.game.player.properties.reduce((s, p) => s + p.building.w * p.building.h * 0.6 + p.price * 0.8, 0);
  }

  districtStanding(district) {
    const g = this.game;
    let sum = 0;
    let n = 0;
    for (const npc of g.npcs) {
      if (npc.home.district === district || (npc.work && npc.work.district === district)) {
        sum += npc.opinion;
        n++;
      }
    }
    if (!n) return 50;
    return clamp(50 + (sum / n) * 0.5, 0, 100);
  }

  nearestOfferAt(building) {
    return [...this.properties, ...this.businesses].find((o) => o.building === building) || null;
  }

  ownedBusinessAt(building) {
    return this.game.player.businesses.find((b) => b.building === building) || null;
  }

  districtName(key) {
    return DISTRICTS[key] ? DISTRICTS[key].name : key.toUpperCase();
  }
}
