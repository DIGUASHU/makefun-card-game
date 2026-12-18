// cards.js — the card pool, the five trench rivals, and the pressure rules
// that make Abyssal Pressure tick.
//
// The one idea: EVERY card you play sinks you 40 m deeper. Depth is power —
// each full 300 m of pressure adds +1 to every point of damage you deal —
// but your bathyscaphe is only rated to a safe depth. End your turn below
// it and the trench itself bites your hull. So the whole game is a breath
// held on purpose: dive for the kill, then vent back up before you crush.
//
// Suits are the four things that live down here:
//   FANG  — bite first (damage)
//   SHELL — armour and patience (block)
//   GLOW  — bioluminescent tricks (draw, oxygen, weaken)
//   TIDE  — currents that move the water itself (depth control)
// Play three cards of one suit in a single turn and the suit SURGES.

export const SUITS = {
  fang:  { name: 'FANG',  glyph: '▲', color: '#ff7a59', deep: '#7a2413', surge: 'FANG SURGE: +8 damage' },
  shell: { name: 'SHELL', glyph: '⬢', color: '#ffd166', deep: '#7a5410', surge: 'SHELL SURGE: +10 block' },
  glow:  { name: 'GLOW',  glyph: '✦', color: '#7bf1d3', deep: '#0f5f4c', surge: 'GLOW SURGE: draw 2, +1 oxygen' },
  tide:  { name: 'TIDE',  glyph: '≈', color: '#6ecbff', deep: '#144a73', surge: 'TIDE SURGE: rise 240 m, heal 4' },
};

// Card fields: cost = oxygen bubbles. dmg/block/draw/heal/vent (rise, metres)/
// sink (extra metres down)/weak (enemy deals less)/vuln (enemy takes more)/
// oxygen (gain now)/all = hits every... there is only ever one rival, so
// "all" instead means the hit ignores block (a harpoon through the shell).
export const CARDS = {
  harpoon:    { name: 'Harpoon',      suit: 'fang',  cost: 1, dmg: 7,  text: 'Deal 7 damage.' },
  bite:       { name: 'Glass Bite',   suit: 'fang',  cost: 0, dmg: 4,  text: 'Deal 4 damage.' },
  torpedo:    { name: 'Torpedo',      suit: 'fang',  cost: 2, dmg: 13, sink: 80, text: 'Deal 13. Sink 80 m more.' },
  trident:    { name: 'Trench Trident', suit: 'fang', cost: 2, dmg: 9, vuln: 2, text: 'Deal 9. Rival takes +2 per hit (2 turns).' },
  pressureJet:{ name: 'Pressure Jet', suit: 'fang',  cost: 1, dmg: 3, perTier: 3, text: 'Deal 3 + 3 per pressure tier.' },
  maul:       { name: 'Leviathan Maul', suit: 'fang', cost: 3, dmg: 20, text: 'Deal 20 damage.' },
  pierce:     { name: 'Hull Piercer', suit: 'fang',  cost: 1, dmg: 6, pierce: true, text: 'Deal 6, ignoring block.' },
  plate:      { name: 'Hull Plate',   suit: 'shell', cost: 1, block: 8, text: 'Gain 8 block.' },
  brace:      { name: 'Brace!',       suit: 'shell', cost: 0, block: 4, text: 'Gain 4 block.' },
  bulkhead:   { name: 'Bulkhead',     suit: 'shell', cost: 2, block: 15, text: 'Gain 15 block.' },
  counter:    { name: 'Counter-Shell', suit: 'shell', cost: 1, block: 5, dmg: 4, text: 'Gain 5 block. Deal 4.' },
  rivet:      { name: 'Rivet Patch',  suit: 'shell', cost: 1, block: 4, heal: 4, text: 'Gain 4 block. Repair 4 hull.' },
  sonar:      { name: 'Sonar Ping',   suit: 'glow',  cost: 0, draw: 2, text: 'Draw 2 cards.' },
  lure:       { name: 'Angler Lure',  suit: 'glow',  cost: 1, weak: 3, draw: 1, text: 'Rival deals 3 less (2 turns). Draw 1.' },
  plankton:   { name: 'Plankton Bloom', suit: 'glow', cost: 1, oxygen: 2, text: 'Gain 2 oxygen.' },
  ghostlight: { name: 'Ghost Light',  suit: 'glow',  cost: 1, dmg: 5, draw: 1, text: 'Deal 5. Draw 1.' },
  vent:       { name: 'Vent Ballast', suit: 'tide',  cost: 0, vent: 220, text: 'Rise 220 m toward safety.' },
  updraft:    { name: 'Updraft',      suit: 'tide',  cost: 1, vent: 160, block: 6, text: 'Rise 160 m. Gain 6 block.' },
  riptide:    { name: 'Riptide',      suit: 'tide',  cost: 1, dmg: 6, vent: 120, text: 'Deal 6. Rise 120 m.' },
  freefall:   { name: 'Freefall',     suit: 'tide',  cost: 0, sink: 300, draw: 2, text: 'Sink 300 m. Draw 2. Feel the pressure.' },
  blacksmoker:{ name: 'Black Smoker', suit: 'tide',  cost: 2, dmg: 10, heal: 5, text: 'Deal 10. Repair 5 hull.' },
};

// The deck you launch with: honest tools, no miracles. Miracles are drafted.
export const STARTER_DECK = [
  'harpoon', 'harpoon', 'harpoon', 'bite', 'bite',
  'plate', 'plate', 'plate', 'brace', 'brace',
  'sonar', 'vent', 'riptide', 'ghostlight',
];

// Cards offered between rivals (never in the starter deck, so a draft
// always feels like the trench handing you a sharper tooth).
export const DRAFT_POOL = [
  'torpedo', 'trident', 'pressureJet', 'maul', 'pierce',
  'bulkhead', 'counter', 'rivet',
  'lure', 'plankton', 'updraft', 'freefall', 'blacksmoker',
];

// Five rivals, five depths. `intents` is the rival's hand: it cycles, and
// the next card is always face-up — you lose to your own greed, never to a
// surprise. intent kinds: hit (damage), guard (block), charge (next hit
// grows), drag (pulls you deeper), ink (you discard a random card), mend.
export const RIVALS = [
  {
    name: 'THE GLASS EEL', kind: 'eel', hp: 42, depth: 420, safe: 700,
    line: 'It is transparent. So is its opinion of you.',
    intents: [
      { kind: 'hit', n: 7, label: 'SNAP 7' },
      { kind: 'hit', n: 5, label: 'NIP 5' },
      { kind: 'guard', n: 8, label: 'COIL +8' },
      { kind: 'hit', n: 10, label: 'LUNGE 10' },
    ],
  },
  {
    name: 'IRONCLAD ISOPOD', kind: 'isopod', hp: 58, depth: 780, safe: 980,
    line: 'A tank that learned to swim, badly, forever.',
    intents: [
      { kind: 'guard', n: 12, label: 'SHELL +12' },
      { kind: 'hit', n: 9, label: 'RAM 9' },
      { kind: 'charge', n: 6, label: 'BRACE +6' },
      { kind: 'hit', n: 12, label: 'CRUSH 12' },
    ],
  },
  {
    name: 'THE CHOIR JELLY', kind: 'jelly', hp: 66, depth: 1150, safe: 1320,
    line: 'Four hundred mouths, one hymn, no mercy.',
    intents: [
      { kind: 'ink', n: 1, label: 'STING: DISCARD' },
      { kind: 'hit', n: 11, label: 'TENTACLES 11' },
      { kind: 'drag', n: 160, label: 'DRAG −160 m' },
      { kind: 'hit', n: 8, label: 'PULSE 8' },
      { kind: 'mend', n: 8, label: 'REGROW +8' },
    ],
  },
  {
    name: 'PRESSURE LEVIATHAN', kind: 'leviathan', hp: 88, depth: 1580, safe: 1720,
    line: 'It does not chase you down. It waits for the water to.',
    intents: [
      { kind: 'hit', n: 14, label: 'MAW 14' },
      { kind: 'drag', n: 200, label: 'UNDERTOW −200 m' },
      { kind: 'charge', n: 8, label: 'INHALE +8' },
      { kind: 'hit', n: 17, label: 'DEVOUR 17' },
      { kind: 'guard', n: 14, label: 'SCALES +14' },
    ],
  },
  {
    name: 'THE TRENCH HEART', kind: 'heart', hp: 112, depth: 2050, safe: 2180,
    line: 'The bottom of the world, beating. It beats for you now.',
    intents: [
      { kind: 'hit', n: 15, label: 'SYSTOLE 15' },
      { kind: 'ink', n: 1, label: 'ARRHYTHMIA: DISCARD' },
      { kind: 'drag', n: 240, label: 'GRAVITY −240 m' },
      { kind: 'charge', n: 10, label: 'DIASTOLE +10' },
      { kind: 'hit', n: 20, label: 'FLATLINE 20' },
    ],
  },
];

export const RULES = {
  hull: 64,          // your life total; the trench is patient
  oxygen: 3,         // energy per turn, in bubbles
  handSize: 5,
  sinkPerCard: 40,   // metres every played card costs you
  tierMetres: 300,   // pressure tier: +1 damage per hit, per tier
  crushPer: 120,     // metres past safe depth per point of crush damage
  surgeAt: 3,        // cards of one suit in a turn that trigger a surge
};

export function pressureTier(depth) {
  return Math.floor(depth / RULES.tierMetres);
}

export function crushDamage(depth, safe) {
  if (depth <= safe) return 0;
  return 1 + Math.floor((depth - safe) / RULES.crushPer);
}
