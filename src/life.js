// Life beyond the roster: meals, rest and the quieter corners of the station.
// Everything here is voluntary, so it never competes with the career clock.

export const LIFE_ACTIVITIES = [
  {
    id: 'galley-meal',
    kind: 'recreation',
    title: 'Galley hot meal',
    location: 'DECK 9A · GALLEY',
    size: 'HOT LINE · 12-SEAT DINING BLOCK',
    area: 'habitat',
    site: 'galley',
    hold: 1.9,
    cost: 12,
    energy: 12,
    wellbeing: 5,
    blurb: 'Sit down for a hot meal instead of eating a ration bar at the console. The galley crew keeps a plate back for the late shift, and the meal ticket puts a fresh crate on the line.',
    reward: 'ENERGY +12 · WELLBEING +5 · STATION FOOD +10 · 12 CR',
    boost: { area: 'habitat', room: 2, system: 'food', amount: 10 },
  },
  {
    id: 'commons-social',
    kind: 'recreation',
    title: 'Commons social',
    location: 'DECK 9A · COMMONS',
    size: 'LOUNGE · TABLES · SOFT SEATING',
    area: 'habitat',
    site: 'social',
    hold: 2.2,
    cost: 0,
    energy: 4,
    wellbeing: 7,
    blurb: 'Take a table in the commons, listen to the crew complain and let the shift drop off your shoulders.',
    reward: 'ENERGY +4 · WELLBEING +7 · STATION MORALE +2',
    boost: { area: 'habitat', room: 2, system: 'morale', amount: 2 },
  },
  {
    id: 'quarters-rest',
    kind: 'recreation',
    title: 'Rack rest',
    location: 'DECK 9A · CREW QUARTERS',
    size: '4 BUNKS · LOCKERS · READING TABLE',
    area: 'habitat',
    site: 'quarters',
    hold: 3.0,
    cost: 0,
    energy: 25,
    wellbeing: 3,
    blurb: 'A clean rack and twenty minutes off your feet. The roster can survive without you for one break.',
    reward: 'ENERGY +25 · WELLBEING +3',
  },
  {
    id: 'eva-spacewalk',
    kind: 'eva',
    title: 'Port EVA spacewalk',
    location: 'DECK 7 · PORT EVA PREP',
    size: 'SUIT BAY · 60 M HULL ROUTE',
    area: 'promenade',
    site: 'eva',
    blurb: 'Sign out a pressure suit at the port hatch, tether up and work the outside of the station. Mine the asteroid face, sweep the blind side, hand off cargo or scan the hull breach.',
    reward: 'EVA TRADES · CREDITS · STATION BOOSTS',
  },
  {
    id: 'orchard-rest',
    kind: 'recreation',
    title: 'Orchard bench',
    location: 'DECK 9B · ARBORETUM',
    size: 'ORCHARD TERRACE · SHADE BENCHES',
    area: 'arboretum',
    site: 'rest',
    hold: 2.7,
    cost: 0,
    energy: 18,
    wellbeing: 8,
    blurb: 'Take a bench under the orchard canopy. The grow lamps are warm, the irrigation is quiet and nobody needs a report for twenty minutes.',
    reward: 'ENERGY +18 · WELLBEING +8 · STATION MORALE +2',
    boost: { area: 'arboretum', room: 2, system: 'morale', amount: 2 },
  },
  {
    id: 'arrivals-watch',
    kind: 'recreation',
    title: 'Watch the arrivals board',
    location: 'DECK 1 · ARRIVALS',
    size: 'RECEPTION · WELCOME ARCH',
    area: 'arrivals',
    site: 'reception',
    hold: 1.8,
    cost: 0,
    energy: 3,
    wellbeing: 5,
    blurb: 'Take a seat in arrivals and watch the station wake up around a new transport. Someone always has a story worth hearing.',
    reward: 'ENERGY +3 · WELLBEING +5 · STATION MORALE +2',
    boost: { area: 'arrivals', room: 1, system: 'morale', amount: 2 },
  },
  {
    id: 'fabrication-tinker',
    kind: 'recreation',
    title: 'Tinker at the machine shop',
    location: 'DECK 3 · FABRICATION',
    size: 'MACHINE SHOP · SERVICE BENCH',
    area: 'fabrication',
    site: 'bench',
    hold: 2.2,
    cost: 0,
    energy: 4,
    wellbeing: 6,
    blurb: 'Use the quiet bench to make something that is not on a work order. The print line can spare a few minutes of scrap stock.',
    reward: 'ENERGY +4 · WELLBEING +6 · STATION MORALE +1',
    boost: { area: 'fabrication', room: 1, system: 'morale', amount: 1 },
  },
  {
    id: 'observation-planetwatch',
    kind: 'recreation',
    title: 'Planet watch',
    location: 'DECK 12 · OBSERVATION',
    size: 'GALLERY · OPTICAL TELESCOPE',
    area: 'observation',
    site: 'scope',
    hold: 3.0,
    cost: 0,
    energy: 16,
    wellbeing: 10,
    blurb: 'Take the long view from the observation gallery. The planet turns below the window and, for a few minutes, nobody needs you on comms.',
    reward: 'ENERGY +16 · WELLBEING +10 · STATION MORALE +2',
    boost: { area: 'observation', room: 1, system: 'morale', amount: 2 },
  },
];

export const LIFE_BY_ID = Object.fromEntries(LIFE_ACTIVITIES.map((a) => [a.id, a]));

export function createLife() {
  return {
    fitness: 55,
    wellbeing: 60,
    energy: 100,
    used: {},
  };
}

export function activityReady(life, activity) {
  return !!(life && activity && !life.used[activity.id]);
}

export function activityStatus(life, activity) {
  if (!life || !activity) return 'LOCKED';
  if (life.used[activity.id]) return 'DONE TODAY';
  return 'AVAILABLE';
}
