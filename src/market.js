// Field-stores economy. Stock is finite, prices drift with demand, freight
// restocks the shelves and quiet crew sales take stock back off them. The
// supply screen reads this, so the store behaves like a market rather than a
// vending machine. Everything is simulated locally; no new network or files.

import { PARTS, SUPPLY_ORDER } from './jobs.js';

const PRICE_MIN = 0.82;
const PRICE_MAX = 1.28;
export const MARKET_STOCK_MAX = 5;

function rngFrom(seed) {
  let s = (seed | 0) || 7;
  return () => {
    s = (s * 1664525 + 1013904223) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

export function createMarket(seed) {
  const rnd = rngFrom((seed | 0) ^ 0x51f7a3);
  const stock = {};
  const price = {};
  for (const id of SUPPLY_ORDER) {
    stock[id] = 2 + Math.floor(rnd() * 3);
    price[id] = Math.max(4, Math.round(PARTS[id].cost * (0.9 + rnd() * 0.2)));
  }
  return {
    stock,
    price,
    caps: {},
    demand: {},
    log: [{ text: 'Morning stock counted · shelves open', tone: 'good' }],
    freightIn: 34 + rnd() * 18,
    saleIn: 26 + rnd() * 20,
    driftIn: 30,
    rnd,
  };
}

// A part is never priced above the pay of any open contract that needs it, so
// buying the part for a job can at worst break even. `caps` is filled from the
// job board on every tick; without a cap the listed price applies.
export function marketPrice(market, id) {
  const listed = (market && market.price && market.price[id]) || PARTS[id].cost;
  const cap = market && market.caps ? market.caps[id] : undefined;
  return Number.isFinite(cap) ? Math.min(listed, cap) : listed;
}

export function pushMarketLog(market, text, tone = 'dim') {
  if (!market) return;
  market.log.push({ text, tone });
  if (market.log.length > 5) market.log.shift();
}

// `demand` is the list of parts the open work needs; those carry a premium.
export function marketTick(market, dt, { demand = [], caps = {}, onEvent = () => {} } = {}) {
  if (!market) return;
  market.caps = caps;
  const wanted = new Set(demand.filter(Boolean));
  market.demand = Object.fromEntries([...wanted].map((id) => [id, true]));

  market.driftIn -= dt;
  if (market.driftIn <= 0) {
    market.driftIn = 24 + market.rnd() * 18;
    for (const id of SUPPLY_ORDER) {
      const base = PARTS[id].cost;
      const cap = market.caps[id];
      const ceiling = Math.min(base * PRICE_MAX, Number.isFinite(cap) ? cap : Infinity);
      const floor = Math.min(base * PRICE_MIN, ceiling);
      const target = base * (wanted.has(id) ? 1.14 + market.rnd() * 0.06 : 0.94 + market.rnd() * 0.1);
      const next = market.price[id] * 0.6 + target * 0.4;
      market.price[id] = Math.max(Math.round(floor), Math.min(Math.round(ceiling), Math.round(next)));
    }
  }
  // A cap that lands after the last drift still holds the shelf price down.
  for (const id of SUPPLY_ORDER) {
    const cap = market.caps[id];
    if (Number.isFinite(cap)) market.price[id] = Math.min(market.price[id], cap);
  }

  market.freightIn -= dt;
  if (market.freightIn <= 0) {
    market.freightIn = 40 + market.rnd() * 25;
    const low = SUPPLY_ORDER.filter((id) => market.stock[id] <= 2);
    const pool = low.length ? low : SUPPLY_ORDER;
    const id = pool[Math.floor(market.rnd() * pool.length)];
    const add = Math.min(MARKET_STOCK_MAX - market.stock[id], 2);
    if (add > 0) {
      market.stock[id] += add;
      onEvent(`Freight · +${add} ${PARTS[id].label.toLowerCase()}`, true);
    }
  }

  market.saleIn -= dt;
  if (market.saleIn <= 0) {
    market.saleIn = 30 + market.rnd() * 30;
    const shelf = SUPPLY_ORDER.filter((id) => market.stock[id] > 0);
    if (shelf.length) {
      const id = shelf[Math.floor(market.rnd() * shelf.length)];
      const who = ['a deck hand', 'cargo crew', 'an off-shift tech', 'a shuttle pilot'][Math.floor(market.rnd() * 4)];
      market.stock[id] -= 1;
      onEvent(`${PARTS[id].label} sold to ${who}`, false);
    }
  }
}
