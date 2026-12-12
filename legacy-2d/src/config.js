// World constants, district layout, building catalogue and name pools.

export const TILE = 24;
export const BLOCKS = 12; // blocks per side, outer ring is countryside
export const PITCH = 16; // tiles per block pitch (3 road + 13 interior)
export const ROAD_W = 3; // road width in tiles
export const MAP_TILES = BLOCKS * PITCH;
export const WORLD_W = MAP_TILES * TILE;
export const WORLD_H = WORLD_W;

export const MIN_PER_SEC = 2; // game minutes per real second at 1x
export const PLAYER_SPEED = 132;
export const PLAYER_SPRINT = 205;

export const SEED = 20261126;

export const DISTRICTS = {
  downtown: { name: 'DOWNTOWN', ground: '#1b2027', pad: '#232b34', accent: '#4fd6e8' },
  commercial: { name: 'COMMERCIAL', ground: '#1f1d1a', pad: '#2a2723', accent: '#e8b04b' },
  residential: { name: 'RESIDENTIAL', ground: '#1a2119', pad: '#232b21', accent: '#5fd08a' },
  wealth: { name: 'THE HEIGHTS', ground: '#1b221c', pad: '#26301f', accent: '#a98bff' },
  industrial: { name: 'INDUSTRIAL', ground: '#1e1b18', pad: '#282420', accent: '#d98b4a' },
  port: { name: 'PORT AUTHORITY', ground: '#181d22', pad: '#212930', accent: '#7aa8c8' },
  rural: { name: 'OUTSKIRTS', ground: '#141b14', pad: '#1a241a', accent: '#4f8a5a' },
};

export function districtAt(bi, bj) {
  if (bi === 0 || bj === 0 || bi === BLOCKS - 1 || bj === BLOCKS - 1) return 'rural';
  const x = bi - 1;
  const y = bj - 1; // 0..9 inner grid
  if (x >= 7 && y >= 7) return 'port';
  const cx = x < 4 ? 'w' : x > 5 ? 'e' : 'c';
  const cy = y < 4 ? 'n' : y > 5 ? 's' : 'c';
  if (cx === 'c' && cy === 'c') return 'downtown';
  if (cx === 'c' || cy === 'c') return 'commercial';
  if (cx === 'w' && cy === 'n') return 'residential';
  if (cx === 'e' && cy === 'n') return 'wealth';
  if (cx === 'w' && cy === 's') return 'industrial';
  if (cx === 'e' && cy === 's') return 'rural';
  return 'commercial';
}

// type -> look, capacity, jobs, and gameplay role
export const BUILDING_TYPES = {
  office: {
    label: 'Office Tower', roof: '#2f3a47', wall: '#232c36', h: 2,
    jobs: ['Analyst', 'Account Manager', 'Office Worker', 'Recruiter'],
  },
  apartment: {
    label: 'Apartment Block', roof: '#4a4038', wall: '#372f29', h: 2,
    homes: 6, jobs: ['Barista', 'Retail Clerk', 'Nurse', 'Courier'],
  },
  house: {
    label: 'House', roof: '#4b3d33', wall: '#382d25', h: 1,
    homes: 2, jobs: ['Mechanic', 'Teacher', 'Driver', 'Line Cook'],
  },
  mansion: {
    label: 'Mansion', roof: '#5b4c3d', wall: '#433729', h: 1,
    homes: 2, jobs: ['Groundskeeper', 'Private Chef'],
  },
  shop: {
    label: 'Convenience Store', roof: '#3d5547', wall: '#2d4036', h: 1,
    jobs: ['Retail Clerk', 'Stockist'], enter: true, food: true,
  },
  market: {
    label: 'Market Hall', roof: '#43503a', wall: '#333d2c', h: 1,
    jobs: ['Stall Keeper'], enter: true, food: true,
  },
  cafe: {
    label: 'Cafe', roof: '#4a4034', wall: '#38302a', h: 1,
    jobs: ['Barista'], enter: true, food: true,
  },
  restaurant: {
    label: 'Restaurant', roof: '#4d3a3a', wall: '#3a2c2c', h: 1,
    jobs: ['Line Cook', 'Waiter'], enter: true, food: true,
  },
  bar: {
    label: 'Bar', roof: '#3e3547', wall: '#2f2938', h: 1,
    jobs: ['Bartender'], enter: true,
  },
  club: {
    label: 'Nightclub', roof: '#453052', wall: '#342541', h: 1,
    jobs: ['Promoter', 'Bartender'], enter: true,
  },
  garage: {
    label: 'Garage', roof: '#4a4636', wall: '#383528', h: 1,
    jobs: ['Mechanic'], enter: true, service: 'repair',
  },
  dealership: {
    label: 'Dealership', roof: '#2f4152', wall: '#243240', h: 1,
    jobs: ['Salesperson'], enter: true, service: 'dealership',
  },
  warehouse: {
    label: 'Warehouse', roof: '#3b3b40', wall: '#2d2d31', h: 2,
    jobs: ['Forklift Operator', 'Dock Hand'],
  },
  factory: {
    label: 'Factory', roof: '#3f3a34', wall: '#302c27', h: 2,
    jobs: ['Assembly Worker', 'Shift Supervisor'],
  },
  scrapyard: {
    label: 'Scrapyard', roof: '#403c33', wall: '#312e27', h: 1,
    service: 'scrapyard',
  },
  police: {
    label: 'Police Precinct', roof: '#26333f', wall: '#1d2731', h: 2,
    jobs: ['Dispatcher'], enter: true, service: 'police',
  },
  school: {
    label: 'School', roof: '#3c4448', wall: '#2d3337', h: 1,
    jobs: ['Teacher'],
  },
  park: { label: 'Park', roof: '#2c4630', wall: '#243a28', open: true },
  forest: { label: 'Woodland', roof: '#22351f', wall: '#1d2d1b', open: true },
  farm: { label: 'Farmland', roof: '#33401f', wall: '#2a341a', open: true },
  dock: { label: 'Docks', roof: '#2d3740', wall: '#222a31', h: 1 },
};

export const VEHICLE_TYPES = {
  hatch: {
    label: 'Hatchback', accel: 230, max: 275, turn: 2.6, drag: 0.9, value: 6800,
    len: 38, wid: 19, colors: ['#b8bec6', '#7d3b3b', '#3a5566', '#5c6a4a'],
  },
  sedan: {
    label: 'Sedan', accel: 250, max: 300, turn: 2.35, drag: 0.9, value: 12400,
    len: 44, wid: 21, colors: ['#c9cfd6', '#2c3a48', '#6f2f34', '#33473c', '#8d8878'],
  },
  taxi: {
    label: 'Taxi', accel: 245, max: 292, turn: 2.3, drag: 0.9, value: 15900,
    len: 45, wid: 21, colors: ['#e8c34a'],
  },
  suv: {
    label: 'SUV', accel: 215, max: 262, turn: 2.0, drag: 0.95, value: 31800,
    len: 50, wid: 24, colors: ['#2f3438', '#5a4a3a', '#3b4a58', '#6b6b66'],
  },
  van: {
    label: 'Delivery Van', accel: 180, max: 232, turn: 1.85, drag: 0.95, value: 24700,
    len: 56, wid: 25, colors: ['#c2c6c9', '#3f4a52', '#7a6a4a'],
  },
  sports: {
    label: 'Sports Coupe', accel: 400, max: 392, turn: 2.75, drag: 0.86, value: 74000,
    len: 45, wid: 21, colors: ['#c8323c', '#1f4f8a', '#d8a12a', '#2a2a2e'],
  },
  luxury: {
    label: 'Luxury Sedan', accel: 320, max: 340, turn: 2.25, drag: 0.88, value: 138000,
    len: 49, wid: 23, colors: ['#0f1216', '#3a3f47', '#5a5147'],
  },
  moto: {
    label: 'Motorcycle', accel: 430, max: 372, turn: 3.1, drag: 0.82, value: 26500,
    len: 30, wid: 11, colors: ['#b8402f', '#232629', '#c9c2b2'],
  },
  police: {
    label: 'Patrol Cruiser', accel: 330, max: 330, turn: 2.5, drag: 0.88, value: 0,
    len: 46, wid: 22, colors: ['#1a2733'],
  },
};

export const FIRST_NAMES = [
  'Mara', 'Dorian', 'Ines', 'Kofi', 'Lena', 'Rafael', 'Yuki', 'Tomas', 'Priya', 'Elias',
  'Nadia', 'Marcus', 'Sofia', 'Owen', 'Hana', 'Bilal', 'Clara', 'Andre', 'Mei', 'Viktor',
  'Noor', 'Caleb', 'Ada', 'Jamal', 'Iris', 'Ravi', 'Talia', 'Bruno', 'Anya', 'Felix',
  'Zara', 'Hugo', 'Leila', 'Ezra', 'Mina', 'Otto', 'Selma', 'Dante', 'Ruth', 'Pavel',
];

export const LAST_NAMES = [
  'Okafor', 'Vance', 'Moreau', 'Silva', 'Kovacs', 'Nakamura', 'Bright', 'Halloran', 'Petrov', 'Duarte',
  'Ellis', 'Basri', 'Lindqvist', 'Osei', 'Vidal', 'Kaur', 'Sorensen', 'Amari', 'Ferreira', 'Novak',
  'Whitlock', 'Ibarra', 'Tan', 'Brenner', 'Adeyemi', 'Rossi', 'Kimura', 'Becker', 'Mercer', 'Ortiz',
];

export const BUSINESS_PREFIX = [
  'Blue Line', 'Golden', 'Iron', 'Corner', 'Harbor', 'Northside', 'Lucky', 'Sunset',
  'Atlas', 'Neon', 'Old Town', 'Riverside', 'Copper', 'Mirage', 'Union', 'Dockside',
];

export const BUSINESS_SUFFIX = {
  shop: ['Grocers', 'Mart', 'Corner Store', 'Provisions'],
  market: ['Market Hall', 'Bazaar', 'Traders'],
  cafe: ['Cafe', 'Coffee', 'Espresso Bar'],
  restaurant: ['Diner', 'Kitchen', 'Grill', 'Bistro'],
  bar: ['Bar', 'Tavern', 'Public House'],
  club: ['Club', 'Lounge', 'Room'],
  garage: ['Auto', 'Garage', 'Motors'],
  dealership: ['Motors', 'Auto Group', 'Motorworks'],
  warehouse: ['Logistics', 'Storage', 'Freight'],
  factory: ['Works', 'Industries', 'Manufacturing'],
  scrapyard: ['Scrap', 'Salvage', 'Reclaim'],
  office: ['Group', 'Partners', 'Holdings'],
};

export const STREET_PREFIX = [
  'Kestrel', 'Halcyon', 'Verity', 'Marlowe', 'Cinder', 'Aurora', 'Bishop', 'Granite',
  'Larkspur', 'Vantage', 'Orchard', 'Foundry', 'Meridian', 'Sabine', 'Quarry', 'Lantern',
];
export const STREET_SUFFIX = ['Street', 'Avenue', 'Row', 'Way', 'Boulevard', 'Lane'];
