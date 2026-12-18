// shots.js — deterministic screenshot poses (?shot=title|battle|win|lose).
// Each pose is a real game state the engine renders exactly as in play:
// the cover, a mid-dive duel at crush depth, the victory, and the implosion.

export const SHOT_NAMES = ['title', 'battle', 'win', 'lose'];

export function shotFromUrl() {
  const name = new URLSearchParams(location.search).get('shot');
  return SHOT_NAMES.includes(name) ? name : null;
}

// A held breath at 1,890 m: past the Leviathan's safe depth, hull cracked,
// a FANG surge one card away, and DEVOUR 17 telegraphed. Every system the
// game has is on screen at once — that is the point of the pose.
export const BATTLE_POSE = {
  rivalIndex: 3,          // PRESSURE LEVIATHAN
  hull: 38, hullMax: 64,
  enemyHp: 41, enemyBlock: 6,
  depth: 1890,            // safe is 1720: crush warning lit
  oxygen: 2, block: 9,
  turn: 6, score: 1240, damageDealt: 96,
  hand: ['harpoon', 'pressureJet', 'vent', 'plate', 'ghostlight'],
  playedThisTurn: { fang: 2, shell: 0, glow: 1, tide: 0 },
  deckCount: 7, discardCount: 9,
  log: [
    'Ghost Light dealt 9 (pressure +4).',
    'You sank to 1,890 m. The hull is singing.',
    'FANG surge ready: one more FANG card!',
  ],
};

export const WIN_POSE = {
  hull: 23, hullMax: 64, score: 3480, turns: 31, damageDealt: 412,
  deepest: 2460, deckSize: 18,
};

export const LOSE_POSE = {
  rivalIndex: 4, hull: 0, hullMax: 64, enemyHp: 37,
  score: 2210, turns: 27, damageDealt: 318, deepest: 2380,
};
