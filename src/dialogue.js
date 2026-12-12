// HELIX · the crew reply database.
//
// One place for everything a crew member can say when the player stops them.
// `STATION_NEWS` is the station-wide rumour mill, `AREA_NEWS` is what the deck
// itself has been talking about, `SHIFT_SENSE` is advice that is true on any
// deck, and `HINT_LEADS` prefixes a hint built from the live shift. Role voices
// live in npc.js beside the crew rig, because they are the character.

export const STATION_NEWS = [
  'Tug Graceless is still holding off the port collar until the clamp test clears. Again.',
  'Arrivals has three transports stacked and one customs officer on shift.',
  'The galley found a crate of real coffee. It is not for us.',
  'Reactor core has been steady for eleven days. That is either good news or a trap.',
  'Hydroponics pulled a full lettuce harvest. Actual lettuce.',
  'Someone reprogrammed a cargo drone to follow the night watch. It is not stopping.',
  'The Deck 6 crane is running slow on the west rail. Ops says it is within spec.',
  'The observatory queue is three deep all of a sudden. Somebody saw something.',
  'Race league posted a new record on the long circuit. Nobody saw the run.',
  'Customs flagged a case of "personal atmosphere". Twelve canisters of it.',
  'Maintenance found a whole bunk module behind a panel nobody has opened since launch.',
  'The gym circuit is free all evening if you want the deck to yourself.',
  'Comms is picking up a carrier under the usual static. Probably the tug.',
  'Quartermaster is doing inventory. Hide the tools you borrowed.',
  'Water reclamation is running two recyclers instead of three. Pressure is holding.',
  'A shuttle pilot tipped the galley crew and got a second dessert. Remember that.',
  'Someone taped a "do not press" label over a button that does nothing. It is still there.',
  'The commander walked the whole promenade this morning without a word to anyone.',
  'Security swept the lockers again. Nobody has claimed the unmarked bag.',
  'The filter gallery has a fresh cassette stack from the last resupply.',
  'The tug crew is asking about shore leave. Ops is pretending not to hear.',
  'One of the vending machines on the promenade is giving double. Not telling which.',
  'Night shift swears the station hums in a different key after midnight.',
  'Two crew are arguing about the correct way to stack cargo. Both are wrong.',
  'A shipment of spare boots came in the wrong sizes. Everyone is wearing someone else\'s.',
  'The med bay is doing free suit-fit checks this week. No appointment.',
];

// What this deck has been talking about. Keeps a reply anchored to the room the
// player is standing in instead of sounding like a station-wide broadcast.
export const AREA_NEWS = {
  promenade: [
    'Someone repainted the deck line by the airlock. It is crooked and nobody will admit it.',
    'The field stores have servo motors on sale. Do not ask why they are on sale.',
    'The galley hatch has been open all shift. You can smell it from the lockers.',
  ],
  arrivals: [
    'Immigration is quoting two hours to clear a transport. It is usually twenty minutes.',
    'Quarantine has been quiet since the medical sweep. Quiet is the good result.',
    'The baggage carousel ate a customs tag again. They are running it by hand now.',
  ],
  environment: [
    'Recycler two has been running quieter since the drum service. Nobody trusts it yet.',
    'The scrubber fans got new bearings. The whine is different, not worse.',
    'Filters came out grey this morning. That is a week of arrivals in one cassette.',
  ],
  fabrication: [
    'Print bay has a three-hour queue for anything bigger than a bracket.',
    'Somebody printed a full set of dice. Ops has them now.',
    'The drone cages are short a charging dock. Third one this month.',
  ],
  engineering: [
    'Generator bay is doing a load test at the end of the shift. Expect the lights to dip.',
    'Bus tie is holding. If it ever stops holding, you will not need the gauge.',
    'The service bench has a repair queue taped to it. Do not add to it.',
  ],
  hangar: [
    'Dock two is taking a cargo tug within the hour. Mind the apron.',
    'Fuel depot is doing a transfer. No sparks, no shortcuts.',
    'The bays are cold this morning. The clamps are not.',
  ],
  cargo: [
    'Crane calibration pushed the freight schedule back by ten. It is always ten.',
    'The stacks leaned again when the tug nudged us. Check the corners.',
    'Somebody left a coolant cell on the bench. Do not move it without a tag.',
  ],
  core: [
    'Core coolant loop is being pressure-tested this afternoon.',
    'The pylon monitors are reading clean. Nobody has touched them all week.',
    'Control ring has a new chair. It is worse than the old chair.',
  ],
  habitat: [
    'Galley is doing a late service for the night shift. Stew again.',
    'The commons are loud tonight. Somebody found the good speakers.',
    'Quarters are quiet. Take a bunk before the next rotation does.',
  ],
  arboretum: [
    'Orchard rows three and four are open for picking. Mind the trays.',
    'The irrigation ring is cycling early. If you hear water, that is normal.',
    'Seed vault logged a new deposit. Nobody will say from where.',
  ],
  command: [
    'Ops is running a full station drill today. Nobody knows when.',
    'The records office found a filing error from the last resupply.',
    'Security desk has a stack of unclaimed locker keys. Bring your tags.',
  ],
  rec: [
    'Range has new targets and the same officer shouting the same advice.',
    'The training pads were re-set for a gentler course. Gentler. Not easy.',
    'Somebody beat the sprint record this morning and did not sign the board.',
  ],
  observation: [
    'The planet is in a clear patch — best viewing in weeks.',
    'The telescope queue is being run by the watch officer. Be early.',
    'Signals picked up a repeating pulse last night. Probably a beacon. Probably.',
  ],
};

// Advice that is true anywhere on the station, used when the shift has nothing
// more specific to point at.
export const SHIFT_SENSE = [
  'The field slate holds every screen on this deck. Tab opens it faster than walking to a console.',
  'Both lift banks work. Your HUD marker picks the nearest one, so follow the arrow.',
  'Field stores on Deck 7 sell parts. Buy before a repair needs one, not after.',
  'If your suit reads low, use a charger before the job, not after it.',
  'The life panel has meals, rest and the range. They all give something back.',
  'A contract is only worth taking if the walk fits the clock.',
  'The training course on the rec deck costs energy but pays fitness.',
  'The station map marks faults amber and red. Start there.',
  'The crew locker changes your kit. It will not change your luck.',
  'If a job needs a part, check supplies before you accept it.',
  'The job board refreshes through the shift. Check it after every duty.',
  'Hold the prompt for panels. Tapping is for people and doors.',
];

export const HINT_LEADS = [
  'If you want my advice,',
  'Before the review,',
  'Ops is still waiting on this:',
  'Between us,',
  'One thing before you go:',
  'If you have a minute,',
  'For what it is worth,',
];

export const NPC_FALLBACK = [
  'Nothing to report. Keep your boots moving.',
  'Ask me again when the shift is quieter.',
  'You have the slate. You tell me what is next.',
  'Same deck, same air. Get on with it.',
  'If it is not on the board, it is not my problem.',
];
