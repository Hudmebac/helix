// Cosmetics are station property, not just menu paint. Each slot changes
// materials on the live player rig; the locker is where the player spends
// contract credits on a better-looking field kit.

export const WARDROBE_SLOTS = [
  {
    id: 'helmet',
    label: 'HELMET',
    items: [
      { id: 'helmet-standard', name: 'Standard Helmet', cost: 0, color: '#2b3a4a', accent: '#62e6ff', story: 'Issued with the first shift. Scuffed, but the seal is sound.' },
      { id: 'helmet-survey', name: 'Survey Visor', cost: 90, color: '#264653', accent: '#55e0d0', variant: 'survey', story: 'A wide-band visor for reading coolant traces and dark service runs.' },
      { id: 'helmet-command', name: 'Command Crest', cost: 180, color: '#e9edf2', accent: '#e0b85a', variant: 'command', story: 'White shell, gold crest. The deck notices when this one walks through.' },
    ],
  },
  {
    id: 'jacket',
    label: 'JACKET',
    items: [
      { id: 'jacket-utility', name: 'Utility Jacket', cost: 0, color: '#2b3a4a', accent: '#d97a2b', story: 'The standard blue shell. Pockets in all the places a shift needs them.' },
      { id: 'jacket-hazard', name: 'Hazard Shell', cost: 120, color: '#b85a2b', accent: '#ffcf8a', story: 'High-visibility outer layer cut for fire response and cargo spills.' },
      { id: 'jacket-executive', name: 'Executive Coat', cost: 220, color: '#1b2c44', accent: '#e0b85a', story: 'Command-cut coat with a gold collar. Authority, tailored.' },
    ],
  },
  {
    id: 'trousers',
    label: 'TROUSERS',
    items: [
      { id: 'trousers-utility', name: 'Utility Trousers', cost: 0, color: '#1e2833', accent: '#d97a2b', story: 'Reinforced knees and a dozen tool loops. Standard field issue.' },
      { id: 'trousers-cargo', name: 'Cargo Greys', cost: 70, color: '#4a4f57', accent: '#9fb2bf', story: 'Soft-worn cargo cloth for long shifts and longer walks.' },
      { id: 'trousers-reinforced', name: 'Reinforced Leggings', cost: 140, color: '#2c3a33', accent: '#63d18f', story: 'Layered weave rated for hot decks and sharp cargo edges.' },
    ],
  },
  {
    id: 'gloves',
    label: 'GLOVES',
    items: [
      { id: 'gloves-standard', name: 'Work Gloves', cost: 0, color: '#14181c', accent: '#6d7a86', story: 'Thin grip gloves. Enough for a wrench, not for a live bus.' },
      { id: 'gloves-grip', name: 'Grip Gloves', cost: 45, color: '#3b4650', accent: '#62e6ff', story: 'Textured palms for wet ladders and stubborn locking rings.' },
      { id: 'gloves-medical', name: 'Medical Whites', cost: 80, color: '#e8eef2', accent: '#63d18f', story: 'Sterile-field gloves with a green cuff. Quietly reassuring.' },
    ],
  },
  {
    id: 'boots',
    label: 'BOOTS',
    items: [
      { id: 'boots-standard', name: 'Deck Boots', cost: 0, color: '#14181c', accent: '#2b3a4a', story: 'Heavy soles, steel toes, and a scuff on the left heel.' },
      { id: 'boots-magnetic', name: 'Mag Boots', cost: 100, color: '#2f3d4a', accent: '#62e6ff', story: 'A magnetic field keeps the sole planted when the deck loses gravity.' },
      { id: 'boots-dress', name: 'Dress Boots', cost: 160, color: '#1a1a1f', accent: '#e0b85a', story: 'Polished black with a quiet gold stripe. For the shift after the shift.' },
    ],
  },
  {
    id: 'vest',
    label: 'VEST',
    items: [
      { id: 'vest-hivis', name: 'Hi-Vis Vest', cost: 0, color: '#d97a2b', accent: '#ffb45a', story: 'Standard orange over-vest. The deck can see you coming.' },
      { id: 'vest-armored', name: 'Armored Vest', cost: 150, color: '#3a4148', accent: '#ff6a52', variant: 'armored', story: 'Ceramic plates under canvas. Cargo-dock insurance, worn close.' },
      { id: 'vest-quartermaster', name: 'Quartermaster Vest', cost: 200, color: '#2b3646', accent: '#e0b85a', story: 'A logistics-cut vest with brass fasteners and a dozen sealed pockets.' },
    ],
  },
];

export const WARDROBE_ITEMS = Object.fromEntries(
  WARDROBE_SLOTS.flatMap((slot) => slot.items.map((item) => [item.id, { ...item, slot: slot.id }])),
);

export function defaultWardrobe() {
  return {
    owned: Object.fromEntries(WARDROBE_SLOTS.map((slot) => [slot.id, [slot.items[0].id]])),
    equipped: Object.fromEntries(WARDROBE_SLOTS.map((slot) => [slot.id, slot.items[0].id])),
  };
}
