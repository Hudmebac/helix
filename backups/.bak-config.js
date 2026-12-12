// World constants, road hierarchy, item catalogue, shops, districts.

export const SEED = 20261126;
export const MIN_PER_SEC = 2; // game minutes per real second at 1x
export const WALK_SPEED = 3.4; // m/s
export const RUN_SPEED = 6.2;

export const WORLD = {
  ring: 470,
  extent: 760,
  fogNear: 120,
  fogFar: 620,
};

export const ROAD_TYPES = {
  motorway: {
    label: 'Motorway', width: 18, lanes: 4, oneWay: false, median: true,
    pavement: 0, speed: 33, step: 46, name: 'M',
  },
  dual: {
    label: 'Dual carriageway', width: 14, lanes: 4, oneWay: false, median: true,
    pavement: 3.5, speed: 22, step: 34,
  },
  street: {
    label: 'Street', width: 9, lanes: 2, oneWay: false, median: false,
    pavement: 3, speed: 15, step: 27,
  },
  oneway: {
    label: 'One way', width: 7.5, lanes: 2, oneWay: true, median: false,
    pavement: 2.6, speed: 13, step: 25,
  },
};

export const DISTRICT = {
  downtown: { name: 'DOWNTOWN', tone: 0x2a3038, accent: 0x4fd6e8, maxH: 78 },
  commercial: { name: 'COMMERCIAL', tone: 0x33302a, accent: 0xe8b04b, maxH: 34 },
  residential: { name: 'RESIDENTIAL', tone: 0x2b2f2a, accent: 0x5fd08a, maxH: 15 },
  industrial: { name: 'INDUSTRIAL', tone: 0x2e2b27, accent: 0xd98b4a, maxH: 16 },
  outskirts: { name: 'OUTSKIRTS', tone: 0x263024, accent: 0x6f9a5a, maxH: 10 },
};

export const FIRST_NAMES = [
  'Mara', 'Dorian', 'Ines', 'Kofi', 'Lena', 'Rafael', 'Yuki', 'Tomas', 'Priya', 'Elias',
  'Nadia', 'Marcus', 'Sofia', 'Owen', 'Hana', 'Bilal', 'Clara', 'Andre', 'Mei', 'Viktor',
  'Noor', 'Caleb', 'Ada', 'Jamal', 'Iris', 'Ravi', 'Talia', 'Bruno', 'Anya', 'Felix',
];
export const LAST_NAMES = [
  'Okafor', 'Vance', 'Moreau', 'Silva', 'Kovacs', 'Nakamura', 'Bright', 'Halloran', 'Petrov', 'Duarte',
  'Ellis', 'Basri', 'Lindqvist', 'Osei', 'Vidal', 'Kaur', 'Sorensen', 'Amari', 'Ferreira', 'Novak',
];
export const STREET_PREFIX = [
  'Kestrel', 'Halcyon', 'Verity', 'Marlowe', 'Cinder', 'Aurora', 'Bishop', 'Granite',
  'Larkspur', 'Vantage', 'Orchard', 'Foundry', 'Meridian', 'Sabine', 'Quarry', 'Lantern',
];
export const STREET_SUFFIX = ['Street', 'Avenue', 'Row', 'Way', 'Boulevard', 'Lane', 'Parade', 'Rise'];
export const SHOP_PREFIX = [
  'Ironworks', 'Corner', 'Volt', 'Thread', 'Green Cross', 'BuildRight', 'QuickStop', 'Lucky',
  'Harbor', 'Northside', 'Atlas', 'Neon',
];

// ---------- Items ----------

export const ITEMS = {
  // melee
  pipe: {
    name: 'Steel Pipe', kind: 'weapon', melee: true, damage: 16, reach: 2.2, cooldown: 0.45,
    price: 35, weight: 1.4, desc: 'Scaffolding with an attitude.',
  },
  stick: {
    name: 'Wooden Baton', kind: 'weapon', melee: true, damage: 18, reach: 2.3, cooldown: 0.5,
    price: 60, weight: 1, desc: 'A length of hardwood. Better than nothing.',
  },
  knife: {
    name: 'Combat Knife', kind: 'weapon', melee: true, damage: 22, reach: 1.9, cooldown: 0.34,
    price: 120, weight: 0.4, desc: 'Fast, quiet, and very hard to explain.',
  },
  chain: {
    name: 'Steel Chain', kind: 'weapon', melee: true, damage: 24, reach: 2.5, cooldown: 0.55,
    price: 150, weight: 2, desc: 'Heavy, loud, and it leaves a mark.',
  },
  machete: {
    name: 'Machete', kind: 'weapon', melee: true, damage: 30, reach: 2.4, cooldown: 0.7,
    price: 260, weight: 1.6, desc: 'A farm tool from a farm that never existed.',
  },
  axe: {
    name: 'Fire Axe', kind: 'weapon', melee: true, damage: 42, reach: 2.2, cooldown: 0.95,
    price: 340, weight: 4, desc: 'Slow. Devastating. Impossible to explain to a jury.',
  },
  sledge: {
    name: 'Sledgehammer', kind: 'weapon', melee: true, damage: 55, reach: 2.4, cooldown: 1.2,
    price: 420, weight: 7, desc: 'Every problem looks like a wall.',
  },
  katana: {
    name: 'Katana', kind: 'weapon', melee: true, damage: 36, reach: 2.8, cooldown: 0.6,
    price: 1900, weight: 2, desc: 'A display piece that turns out to be very sharp.',
  },
  // ranged
  pistol: {
    name: '9mm Pistol', kind: 'weapon', ranged: true, damage: 34, range: 70, cooldown: 0.42,
    spread: 0.012, ammo: 'ammo9', price: 1600, weight: 2, desc: 'Reliable, concealable, worth a warrant.',
  },
  revolver: {
    name: '.357 Revolver', kind: 'weapon', ranged: true, damage: 55, range: 62, cooldown: 0.78,
    spread: 0.008, ammo: 'ammo357', price: 2600, weight: 2.2, desc: 'Six chances to make a point.',
  },
  smg: {
    name: 'Machine Pistol', kind: 'weapon', ranged: true, damage: 16, range: 55, cooldown: 0.1,
    spread: 0.05, ammo: 'ammosmg', price: 4400, weight: 3, desc: 'Turns a disagreement into a news report.',
  },
  shotgun: {
    name: 'Pump Shotgun', kind: 'weapon', ranged: true, damage: 70, range: 32, cooldown: 1.1,
    spread: 0.07, ammo: 'ammoshell', price: 3800, weight: 4.5, desc: 'The sound alone ends most arguments.',
  },
  rifle: {
    name: 'Hunting Rifle', kind: 'weapon', ranged: true, damage: 85, range: 150, cooldown: 1.5,
    spread: 0.004, ammo: 'ammorio', price: 6200, weight: 5, desc: 'Ends things across a street. Extremely loud.',
  },
  // ammunition
  ammo9: { name: '9mm Rounds', kind: 'ammo', stack: 12, price: 45, weight: 0.2 },
  ammosmg: { name: 'SMG Rounds', kind: 'ammo', stack: 30, price: 80, weight: 0.2 },
  ammo357: { name: '.357 Rounds', kind: 'ammo', stack: 6, price: 60, weight: 0.2 },
  ammoshell: { name: 'Shotgun Shells', kind: 'ammo', stack: 8, price: 90, weight: 0.3 },
  ammorio: { name: 'Rifle Rounds', kind: 'ammo', stack: 5, price: 110, weight: 0.2 },
  // food and drink
  water: { name: 'Bottled Water', kind: 'food', hunger: 8, energy: 6, price: 3, weight: 0.4 },
  coffee: { name: 'Coffee', kind: 'food', energy: 22, price: 5, weight: 0.3 },
  energy: { name: 'Energy Drink', kind: 'food', energy: 38, price: 7, weight: 0.3 },
  sandwich: { name: 'Sandwich', kind: 'food', hunger: 45, price: 9, weight: 0.3 },
  noodles: { name: 'Noodle Pot', kind: 'food', hunger: 62, price: 12, weight: 0.3 },
  burger: { name: 'Double Burger', kind: 'food', hunger: 78, price: 18, weight: 0.4 },
  hotmeal: { name: 'Hot Meal', kind: 'food', hunger: 100, price: 24, weight: 0.5 },
  pizza: { name: 'Whole Pizza', kind: 'food', hunger: 95, price: 32, weight: 1.2 },
  // medical
  painkillers: { name: 'Painkillers', kind: 'medical', heal: 15, price: 12, weight: 0.1 },
  bandage: { name: 'Bandage', kind: 'medical', heal: 35, price: 32, weight: 0.2 },
  vitamins: { name: 'Vitamins', kind: 'medical', heal: 10, energy: 30, price: 40, weight: 0.1 },
  antibiotics: { name: 'Antibiotics', kind: 'medical', heal: 55, price: 85, weight: 0.1 },
  medkit: { name: 'Medkit', kind: 'medical', heal: 100, price: 140, weight: 1 },
  // clothing
  cap: { name: 'Ball Cap', kind: 'clothing', armor: 0.01, style: 3, price: 25, weight: 0.2 },
  shirt: { name: 'Clean Shirt', kind: 'clothing', armor: 0.02, style: 5, price: 45, weight: 0.4 },
  mask: { name: 'Face Mask', kind: 'clothing', armor: 0.03, style: 4, price: 70, weight: 0.1 },
  hoodie: { name: 'Hooded Jacket', kind: 'clothing', armor: 0.08, price: 90, weight: 1 },
  boots: { name: 'Work Boots', kind: 'clothing', armor: 0.1, price: 130, weight: 1 },
  jacket: { name: 'Leather Jacket', kind: 'clothing', armor: 0.14, style: 9, price: 420, weight: 1.6 },
  suit: { name: 'Tailored Suit', kind: 'clothing', armor: 0.05, style: 12, price: 950, weight: 2 },
  watch: { name: 'Dress Watch', kind: 'clothing', style: 18, price: 1200, weight: 0.2 },
  // electronics
  charger: { name: 'Phone Charger', kind: 'electronics', price: 18, weight: 0.1 },
  radio: { name: 'Radio Set', kind: 'electronics', price: 95, weight: 1 },
  gps: { name: 'Handheld GPS', kind: 'electronics', price: 220, weight: 0.3 },
  phone: { name: 'Smartphone', kind: 'electronics', price: 320, weight: 0.3 },
  camera: { name: 'Camera', kind: 'electronics', price: 540, weight: 0.6 },
  tv: { name: 'Flatscreen TV', kind: 'electronics', price: 900, weight: 8 },
  laptop: { name: 'Laptop', kind: 'electronics', price: 1250, weight: 2 },
  // hardware and tools
  tape: { name: 'Duct Tape', kind: 'tool', price: 9, weight: 0.2 },
  rope: { name: 'Coil of Rope', kind: 'tool', price: 25, weight: 1.2 },
  jerrycan: { name: 'Jerrycan', kind: 'tool', price: 90, weight: 4, desc: 'Twenty litres of bad ideas.' },
  crowbar: { name: 'Crowbar', kind: 'tool', price: 130, weight: 2, desc: 'Opens doors and conversations.' },
  lockpick: { name: 'Lockpick Set', kind: 'tool', price: 260, weight: 0.3 },
  drill: { name: 'Power Drill', kind: 'tool', price: 280, weight: 3 },
  boltcutters: { name: 'Bolt Cutters', kind: 'tool', price: 320, weight: 4 },
  toolkit: { name: 'Toolkit', kind: 'tool', price: 420, weight: 5 },
  // gifts
  chocolate: { name: 'Chocolates', kind: 'gift', opinion: 8, price: 12, weight: 0.3 },
  flowers: { name: 'Bouquet', kind: 'gift', opinion: 14, price: 45, weight: 0.5 },
  whisky: { name: 'Single Malt', kind: 'gift', opinion: 20, price: 75, weight: 1 },
};

export const SHOP_CATEGORIES = {
  weapons: {
    label: 'Weapons',
    stock: ['pipe', 'stick', 'knife', 'chain', 'machete', 'axe', 'sledge', 'katana',
      'pistol', 'revolver', 'smg', 'shotgun', 'rifle',
      'ammo9', 'ammo357', 'ammosmg', 'ammoshell', 'ammorio'],
    marker: 0xe2543f,
  },
  food: {
    label: 'Food',
    stock: ['water', 'coffee', 'energy', 'sandwich', 'noodles', 'burger', 'pizza', 'hotmeal'],
    marker: 0x5fd08a,
  },
  clothing: {
    label: 'Clothing',
    stock: ['cap', 'shirt', 'mask', 'hoodie', 'boots', 'jacket', 'suit', 'watch'],
    marker: 0xa98bff,
  },
  electronics: {
    label: 'Electrics',
    stock: ['charger', 'radio', 'gps', 'phone', 'camera', 'tv', 'laptop'],
    marker: 0x4fd6e8,
  },
  hardware: {
    label: 'Hardware',
    stock: ['tape', 'rope', 'jerrycan', 'crowbar', 'lockpick', 'drill', 'boltcutters', 'toolkit'],
    marker: 0xd9a04a,
  },
  pharmacy: {
    label: 'Pharmacy',
    stock: ['painkillers', 'bandage', 'vitamins', 'antibiotics', 'medkit'],
    marker: 0x7ad0d6,
  },
  general: {
    label: 'General',
    stock: ['water', 'coffee', 'sandwich', 'chocolate', 'painkillers', 'cap', 'tape', 'flowers', 'charger'],
    marker: 0xe8b04b,
  },
};

export const SHOP_NAMES = {
  weapons: ['Ironworks Arms', 'The Armoury', 'Kessler & Sons'],
  food: ['Corner Grocers', 'Daily Fresh', 'The Larder'],
  clothing: ['Thread & Hide', 'Northside Outfitters', 'Mercer Tailoring'],
  electronics: ['Volt Electronics', 'Signal & Co', 'Circuit City Hall'],
  hardware: ['BuildRight Hardware', 'The Tool Crib', 'Fenwick Supplies'],
  pharmacy: ['Green Cross Pharmacy', 'Wellspring Chemist'],
  general: ['QuickStop', 'Lucky Seven', 'Atlas Sundries'],
};

export const WEAPON_ORDER = ['pipe', 'stick', 'knife', 'chain', 'machete', 'axe', 'sledge',
  'katana', 'pistol', 'revolver', 'smg', 'shotgun', 'rifle'];

export function itemPrice(id) {
  const item = ITEMS[id];
  return item ? item.price : 0;
}
