// Inventory, purchasing and the sat-nav datastore.

import { ITEMS, SHOP_CATEGORIES, SHOP_NAMES, WEAPON_ORDER } from './config.js';
import { shopStock } from './world3d.js';

export class Inventory {
  constructor(game) {
    this.game = game;
    this.slots = new Map(); // id -> qty
    this.rounds = { ammo9: 0, ammosmg: 0 };
    this.capacity = 45;
    this.equipped = null;
  }

  count(id) {
    return this.slots.get(id) || 0;
  }

  weight() {
    let total = 0;
    for (const [id, qty] of this.slots) {
      const item = ITEMS[id];
      if (item) total += (item.weight || 1) * qty;
    }
    return total;
  }

  add(id, qty = 1) {
    const item = ITEMS[id];
    if (!item) return false;
    if (item.kind === 'ammo') {
      this.rounds[id] = (this.rounds[id] || 0) + (item.stack || 1) * qty;
      return true;
    }
    const next = this.count(id) + qty;
    if (this.weight() + (item.weight || 1) * qty > this.capacity) return false;
    this.slots.set(id, next);
    return true;
  }

  remove(id, qty = 1) {
    const have = this.count(id);
    if (have < qty) return false;
    if (have === qty) this.slots.delete(id);
    else this.slots.set(id, have - qty);
    return true;
  }

  buy(id, price, vendor) {
    const g = this.game;
    if (g.player.money < price) {
      g.toast(`You cannot afford that — ${g.moneyText(price)}.`);
      return false;
    }
    const item = ITEMS[id];
    if (!item) return false;

    if (item.kind === 'weapon' && this.slots.has(id)) {
      g.toast('You already carry one of those.');
      return false;
    }
    if (!this.add(id, 1)) {
      g.toast('Not enough room in your bag.');
      return false;
    }
    g.player.money -= price;
    g.emit(`Bought ${item.name} for ${g.moneyText(price)}`, 'money', true);
    if (item.kind === 'weapon' && !this.equipped) this.equip(id);
    return true;
  }

  equip(id) {
    if (!ITEMS[id] || ITEMS[id].kind !== 'weapon') return;
    this.equipped = this.equipped === id ? null : id;
    this.game.equipped = this.equipped;
    this.game.emit(this.equipped ? `Equipped ${ITEMS[id].name}` : 'Holstered weapon', 'dim');
  }

  use(id) {
    const g = this.game;
    const item = ITEMS[id];
    if (!item) return;
    if (item.kind === 'food') {
      if (!this.remove(id, 1)) return;
      if (item.hunger) g.player.needs.hunger = Math.min(100, g.player.needs.hunger + item.hunger);
      if (item.energy) g.player.needs.energy = Math.min(100, g.player.needs.energy + item.energy);
      g.emit(`Ate ${item.name}`, 'good');
    } else if (item.kind === 'medical') {
      if (!this.remove(id, 1)) return;
      g.player.hp = Math.min(100, g.player.hp + (item.heal || 0));
      g.emit(`Used ${item.name}`, 'good');
    } else if (item.kind === 'clothing') {
      if (!this.remove(id, 1)) return;
      g.player.armor = Math.min(0.4, g.player.armor + (item.armor || 0));
      g.emit(`Put on ${item.name}`, 'good');
    } else if (item.kind === 'weapon') {
      this.equip(id);
    } else {
      g.emit(`${item.name}: nothing happens`, 'dim');
    }
  }

  list() {
    const out = [];
    for (const [id, qty] of this.slots) {
      const item = ITEMS[id];
      if (item) out.push({ id, item, qty });
    }
    for (const [id, rounds] of Object.entries(this.rounds)) {
      if (rounds > 0) out.push({ id, item: ITEMS[id], qty: rounds, isRounds: true });
    }
    out.sort((a, b) => WEAPON_ORDER.indexOf(b.id) - WEAPON_ORDER.indexOf(a.id));
    return out;
  }
}

export function shopItems(building) {
  return shopStock(building);
}

export function navDestinations(game) {
  const out = [];
  const seen = new Set();
  for (const b of game.city.buildings) {
    if (b.shop) {
      const cat = SHOP_CATEGORIES[b.shop.category];
      if (seen.has(`shop:${b.shop.category}`)) continue;
      seen.add(`shop:${b.shop.category}`);
      out.push({ label: `${cat.label} — ${b.shop.name}`, sub: 'Nearest shop of its kind', x: b.door.x, z: b.door.z, node: b.node, kind: 'shop', marker: cat.marker });
    }
  }
  for (const lot of game.city.parkings || []) {
    out.push({
      label: `${lot.name} — ${lot.kind === 'garage' ? 'Garage' : 'Car park'}`,
      sub: 'Vehicle parking deck',
      x: lot.door.x, z: lot.door.z, node: lot.node, kind: 'parking', marker: 0x9fd8ff,
    });
  }
  const lm = game.net.landmarks || {};
  const names = { police: 'Station Security', dealership: 'Vehicle showroom', scrapyard: 'Salvage bay', depot: 'Cargo dock', garage: 'Deck Auto', hospital: 'Med bay' };
  for (const key of Object.keys(names)) {
    const b = lm[key];
    if (!b) continue;
    out.push({ label: names[key], sub: b.label, x: b.door.x, z: b.door.z, node: b.node, kind: key, marker: 0xffffff });
  }
  if (game.player.home) {
    out.push({ label: 'Home', sub: game.player.home.label, x: game.player.home.door.x, z: game.player.home.door.z, node: game.player.home.node, kind: 'home', marker: 0x5fd08a });
  }
  for (const biz of game.player.businesses) {
    out.push({ label: biz.building.label, sub: 'Your business', x: biz.building.door.x, z: biz.building.door.z, node: biz.building.node, kind: 'business', marker: 0xe8b04b });
  }
  return out;
}
