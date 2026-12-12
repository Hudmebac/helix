// Property, businesses, dealer stock and daily income.

import { clamp, pick } from './util.js';
import { DISTRICT } from './config.js';
import { VEHICLE_TYPES } from './vehicle.js';

const BUSINESS_VALUE = {
  weapons: [420, 900],
  clothing: [380, 700],
  electronics: [300, 640],
  food: [180, 460],
  pharmacy: [240, 520],
  hardware: [200, 480],
  general: [260, 560],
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
    const rng = this.game.rng;
    const city = this.game.city;

    const homes = city.buildings.filter((b) => (b.kind === 'house' || b.kind === 'block' || b.kind === 'habitat') && !b.shop && !b.landmark);
    for (const b of homes.slice().sort(() => rng() - 0.5).slice(0, 18)) {
      const base = b.kind === 'block' ? 82000 : b.kind === 'habitat' ? 38000 : 46000;
      const tierMul = 1 + (b.tier || 0) * 0.3;
      const price = Math.round((base * tierMul * (0.7 + rng() * 0.7)) / 500) * 500;
      b.forSale = true;
      this.properties.push({ kind: 'property', building: b, price, value: price, income: 0 });
    }

    const shops = city.buildings.filter((b) => b.shop);
    for (const b of shops.slice().sort(() => rng() - 0.5).slice(0, 14)) {
      const range = BUSINESS_VALUE[b.shop.category] || [200, 500];
      const tierMul = 1 + (b.tier || 0) * 0.28;
      const income = Math.round((range[0] + rng() * (range[1] - range[0])) * (b.district === 'downtown' ? 1.5 : 1) * tierMul);
      const price = Math.round((income * (24 + rng() * 14)) / 500) * 500;
      b.forSale = true;
      this.businesses.push({
        kind: 'business',
        building: b,
        price,
        value: price,
        income,
        staff: Math.max(1, Math.round(income / 300)),
        level: 1,
      });
    }

    for (const type of ['hatch', 'sedan', 'taxi', 'suv', 'van', 'scooter', 'motorbike', 'sports', 'sportbike', 'luxury']) {
      const spec = VEHICLE_TYPES[type];
      this.dealer.push({
        type,
        label: spec.label,
        price: Math.round(spec.value * (0.9 + rng() * 0.25)),
        color: pick(rng, spec.colors),
        spec,
      });
    }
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
    if (offer.kind === 'property') {
      g.player.properties.push(offer);
      g.player.civic = clamp(g.player.civic + 2, 0, 100);
      g.emit(`Bought ${offer.building.label}`, 'money', true);
    } else {
      g.player.businesses.push(offer);
      g.player.civic = clamp(g.player.civic + 3, 0, 100);
      g.emit(`Acquired ${offer.building.label}`, 'money', true);
    }
    return true;
  }

  upgrade(offer) {
    const g = this.game;
    if (offer.level >= 4) return false;
    const cost = Math.round(offer.price * 0.25 * offer.level);
    if (g.player.money < cost) {
      g.toast(`Upgrade needs ${g.moneyText(cost)}.`);
      return false;
    }
    g.player.money -= cost;
    offer.level += 1;
    offer.income = Math.round(offer.income * 1.32);
    g.emit(`${offer.building.label} upgraded to tier ${offer.level}`, 'money', true);
    return true;
  }

  settleDay() {
    const g = this.game;
    const gross = g.player.businesses.reduce((s, b) => s + b.income, 0);
    if (!gross) return 0;
    const staff = g.player.businesses.reduce((s, b) => s + b.staff * 110, 0);
    const net = Math.max(0, gross - staff);
    g.player.money += net;
    g.emit(`Businesses settled: ${g.moneyText(net)} net`, 'money', true);
    return net;
  }

  districtStanding(district) {
    const g = this.game;
    let sum = 0;
    let n = 0;
    for (const npc of g.npcs) {
      if (npc.home.district === district || npc.work.district === district) {
        sum += npc.opinion;
        n++;
      }
    }
    if (!n) return 50;
    return clamp(50 + (sum / n) * 0.5, 0, 100);
  }

  ownedBusinessAt(building) {
    return this.game.player.businesses.find((b) => b.building === building) || null;
  }

  districtName(key) {
    return DISTRICT[key] ? DISTRICT[key].name : String(key).toUpperCase();
  }
}
