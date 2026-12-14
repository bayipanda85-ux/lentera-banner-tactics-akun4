// Lentera Banner — data: terrain, unit classes, and the five campaign maps
// (bridge, ambush, Ember Gate, Lanternfall Keep, First Lantern), each with timed
// reinforcements the player is warned about before they arrive.
// Every name, class and map here is invented for this game.

export const COLS = 12;
export const ROWS = 9;

// Terrain: move = movement points to enter (Infinity = impassable),
// def = damage soaked, avoid = hit-chance penalty for attackers shooting in,
// rangeBonus = extra attack range for a ranged unit standing here.
export const TERRAIN = {
  '.': { name: 'Meadow', move: 1, def: 0, avoid: 0, rangeBonus: 0, blurb: 'Open grass. No cover.' },
  'r': { name: 'Lantern Road', move: 1, def: 0, avoid: 0, rangeBonus: 0, blurb: 'Fast, but wide open.' },
  'f': { name: 'Pinewood', move: 2, def: 1, avoid: 20, rangeBonus: 0, blurb: '+1 DEF, attackers −20% hit.' },
  'h': { name: 'Ember Hill', move: 2, def: 2, avoid: 10, rangeBonus: 1, blurb: '+2 DEF, +1 range for ranged units.' },
  'w': { name: 'River', move: Infinity, def: 0, avoid: 0, rangeBonus: 0, blurb: 'Impassable. Cross at the bridge.' },
  'b': { name: 'Stone Bridge', move: 1, def: 0, avoid: 0, rangeBonus: 0, blurb: 'The only way across.' },
  'F': { name: 'Lantern Fort', move: 1, def: 3, avoid: 15, rangeBonus: 0, heal: 4, blurb: '+3 DEF, heals 4 HP each turn.' },
  's': { name: 'Ash Sand', move: 2, def: 0, avoid: 5, rangeBonus: 0, blurb: 'Slow going, slight cover.' },
  'x': { name: 'Ember Vent', move: 2, def: 0, avoid: 0, rangeBonus: 0, hazard: 3, blurb: '⚠ Erupts for 3 damage at turn start. Cross fast, never camp.' },
};

// Unit classes. range is [min, max] Manhattan distance.
// ability: the unit's signature move, on a cooldown.
export const CLASSES = {
  knight: {
    title: 'Lantern Knight', icon: '⚔', hp: 30, atk: 11, def: 6, spd: 5, skl: 7, move: 4, range: [1, 1],
    color: '#2f6fd0', accent: '#ffd166',
    ability: { name: 'Shield Wall', cd: 3, desc: 'Gain +5 DEF and guard adjacent allies (−3 dmg) through the next enemy phase.' },
    blurb: 'Armoured wall. Holds the bridge alone.',
  },
  archer: {
    title: 'Kite Archer', icon: '➶', hp: 20, atk: 10, def: 3, spd: 8, skl: 10, move: 5, range: [2, 3],
    color: '#2e9e5b', accent: '#ffe9a8',
    ability: { name: 'Sky Volley', cd: 3, desc: 'Rain arrows on a 3×3 area at range 2–4 for 6 damage.' },
    blurb: 'Deadly from a hill. Cannot counter up close.',
  },
  mage: {
    title: 'Ember Mage', icon: '✦', hp: 18, atk: 13, def: 2, spd: 6, skl: 9, move: 4, range: [1, 2],
    color: '#8b3fd9', accent: '#ff9f43',
    ability: { name: 'Ember Nova', cd: 4, desc: 'Blast a cross-shaped area at range 1–3 for 9 damage.' },
    blurb: 'Fragile, devastating. Fire halves forest cover.',
  },
  cleric: {
    title: 'Dawn Cleric', icon: '✚', hp: 21, atk: 7, def: 3, spd: 7, skl: 8, move: 5, range: [1, 2],
    color: '#e8a13a', accent: '#fff3d6',
    ability: { name: 'Mend', cd: 2, desc: 'Heal an ally within 3 tiles for 14 HP.' },
    blurb: 'Keeps the banner flying. Light smites too.',
  },
  lancer: {
    title: 'River Lancer', icon: '♞', hp: 25, atk: 10, def: 4, spd: 9, skl: 8, move: 7, range: [1, 1],
    color: '#0e8fa8', accent: '#b8f1ff',
    ability: { name: 'Piercing Charge', cd: 3, desc: 'Strike through a line of 3 tiles for 8 damage each.' },
    blurb: 'Fastest hooves on the river. Hits and runs.',
  },
  brute: {
    title: 'Ash Brute', icon: '🪓', hp: 32, atk: 12, def: 4, spd: 4, skl: 5, move: 4, range: [1, 1],
    color: '#c0392b', accent: '#ffb3a7',
    ability: { name: 'Crush', cd: 3, desc: 'A huge overhead swing.' },
    blurb: 'Slow, huge, hits like a falling gate.',
  },
  cutthroat: {
    title: 'Ash Cutthroat', icon: '🗡', hp: 19, atk: 9, def: 2, spd: 10, skl: 9, move: 6, range: [1, 1],
    color: '#7a2e35', accent: '#ffd0d0',
    ability: { name: 'Backstab', cd: 3, desc: 'Extra damage from the flank.' },
    blurb: 'Fast and cruel. Hunts your wounded.',
  },
  ashbow: {
    title: 'Ash Bowman', icon: '➶', hp: 19, atk: 9, def: 2, spd: 7, skl: 8, move: 5, range: [2, 3],
    color: '#93502e', accent: '#ffe0b8',
    ability: { name: 'Volley', cd: 3, desc: 'Arrows from the treeline.' },
    blurb: 'Shoots from cover, folds in melee.',
  },
  shaman: {
    title: 'Cinder Shaman', icon: '☾', hp: 20, atk: 12, def: 2, spd: 6, skl: 8, move: 4, range: [1, 2],
    color: '#5b2a86', accent: '#d9b8ff',
    ability: { name: 'Cinder Hex', cd: 3, desc: 'Burning magic that ignores cover.' },
    blurb: 'Cinder magic. Armour barely helps.',
  },
  warden: {
    title: 'The Ash Warden', icon: '♜', hp: 46, atk: 14, def: 7, spd: 6, skl: 9, move: 4, range: [1, 2],
    color: '#3a3f4a', accent: '#ff7847',
    ability: { name: 'Gate Slam', cd: 3, desc: 'Shakes the whole fort.' },
    blurb: 'Boss of the Ember Gate. Defeat him to win.',
  },
  keeper: {
    title: 'The Ash Keeper', icon: '♜', hp: 58, atk: 15, def: 8, spd: 7, skl: 10, move: 5, range: [1, 2],
    color: '#241f2e', accent: '#ffb703',
    ability: { name: 'Lanternfall', cd: 3, desc: 'Calls burning ash down on the whole keep yard.' },
    blurb: 'Boss of Lanternfall Keep. Burns heroes, summons raiders.',
  },
  sovereign: {
    title: 'The Cinder Sovereign', icon: '♛', hp: 72, atk: 16, def: 9, spd: 8, skl: 11, move: 5, range: [1, 2],
    color: '#160f24', accent: '#ffd60a',
    ability: { name: 'First Lantern Eclipse', cd: 3, desc: 'Darkens every lantern on the field at once.' },
    blurb: 'True final boss. She stole the First Lantern itself — take it back.',
  },
  pyre: {
    title: 'Pyre Acolyte', icon: '♨', hp: 21, atk: 11, def: 3, spd: 7, skl: 9, move: 5, range: [1, 2],
    color: '#a8321f', accent: '#ffc46b',
    ability: { name: 'Vent Prayer', cd: 3, desc: 'Channels ember vents into burning magic.' },
    blurb: 'Fights from the vents. Kill before the weather turns to Ember Rain.',
  },
};

export const HEROES = [
  { id: 'bram', name: 'Bram', cls: 'knight' },
  { id: 'sinta', name: 'Sinta', cls: 'archer' },
  { id: 'laras', name: 'Laras', cls: 'mage' },
  { id: 'tio', name: 'Tio', cls: 'cleric' },
  { id: 'dimas', name: 'Dimas', cls: 'lancer' },
];

// Five hand-built maps. Terrain rows are 12 wide, 9 tall. weatherStart
// seeds the two-turn weather cycle (see systems.js WEATHERS).
// heroes/enemies: [classOrHeroIndex, x, y] spawn points.
export const MAPS = [
  {
    name: 'Map 1 · Bridge of Lanterns', weatherStart: 0,
    objective: 'Defeat every Ash raider',
    intro: 'Raiders hold the far bank. Take the bridge — forest and hill are your friends.',
    terrain: [
      '..f...ww..f.',
      '.f....ww.h..',
      '....h.ww..f.',
      '..f...bb....',
      '.rr...bb.f..',
      '....f.ww....',
      '.h....ww..h.',
      '..f...ww.f..',
      '....f.ww....',
    ],
    heroes: [[0, 1, 4], [1, 0, 3], [2, 0, 5], [3, 1, 6], [4, 1, 2]],
    enemies: [
      ['brute', 8, 4], ['cutthroat', 9, 3], ['ashbow', 10, 5],
      ['brute', 9, 6], ['cutthroat', 8, 2], ['shaman', 11, 4],
    ],
  },
  {
    name: 'Map 2 · Pinewood Ambush', weatherStart: 1,
    objective: 'Defeat every ambusher',
    intro: 'The pines hide bowmen. Forest gives +1 DEF and −20% to be hit — use it, or burn it with Laras.',
    terrain: [
      'f.f..h..f.f.',
      '.f.f....f.h.',
      'f...ff...f..',
      '..h.ff.f...f',
      '.f..F...ff..',
      'f...ff..h.f.',
      '..f....f...f',
      '.h.f..f..f..',
      'f...f....h.f',
    ],
    heroes: [[0, 5, 7], [1, 4, 8], [2, 6, 8], [3, 5, 8], [4, 7, 7]],
    enemies: [
      ['ashbow', 2, 1], ['ashbow', 9, 1], ['cutthroat', 1, 4], ['cutthroat', 10, 4],
      ['brute', 5, 2], ['shaman', 6, 1], ['brute', 3, 3], ['cutthroat', 8, 3],
    ],
    reinforcements: [
      { turn: 3, units: [['cutthroat', 0, 0], ['ashbow', 11, 0]], warn: 'Horns in the pines — reinforcements arrive turn 3!' },
    ],
  },
  {
    name: 'Map 3 · The Ember Gate', weatherStart: 2,
    objective: 'Defeat the Ash Warden',
    intro: 'The Warden waits in his fort (+3 DEF, heals). Lure him out, combo abilities, finish him together.',
    terrain: [
      '..f...ss..f.',
      '.h....ss....',
      '....f.FF.h..',
      '..f...FF....',
      '.rr...ss.f..',
      '....h.ss....',
      '.f....ss..h.',
      '..h...ss.f..',
      '....f.ss....',
    ],
    heroes: [[0, 1, 4], [1, 0, 3], [2, 0, 5], [3, 1, 6], [4, 1, 2]],
    enemies: [
      ['warden', 6, 3], ['brute', 5, 4], ['brute', 7, 5], ['ashbow', 8, 2],
      ['shaman', 8, 6], ['cutthroat', 5, 1], ['cutthroat', 9, 4],
    ],
    reinforcements: [
      { turn: 4, units: [['brute', 11, 8], ['shaman', 11, 0]], warn: 'Ash drums — gate reinforcements arrive turn 4!' },
    ],
  },
  {
    name: 'Map 4 · Lanternfall Keep', weatherStart: 3,
    objective: 'Defeat the Ash Keeper',
    intro: 'The Keeper hoards every stolen lantern in his keep. Watch the intent arrows, flank him, and spend your Banner Surge when the yard fills.',
    terrain: [
      '..f..FF...f.',
      '.h...FF..h..',
      '....f....f..',
      '..s...bb..s.',
      '.rr..wbbw...',
      '....h.ww..f.',
      '.f....ww....',
      '..h...bb..h.',
      '....f.bb....',
    ],
    heroes: [[0, 1, 4], [1, 0, 3], [2, 0, 5], [3, 1, 6], [4, 1, 2]],
    enemies: [
      ['keeper', 6, 1], ['brute', 5, 3], ['brute', 8, 3], ['ashbow', 9, 1],
      ['shaman', 8, 5], ['cutthroat', 9, 6], ['cutthroat', 5, 6], ['ashbow', 10, 4],
    ],
    reinforcements: [
      { turn: 3, units: [['cutthroat', 11, 8], ['brute', 11, 2]], warn: 'Keep bells — reinforcements arrive turn 3!' },
      { turn: 5, units: [['shaman', 0, 0], ['ashbow', 11, 0]], warn: 'Ash on the wind — more raiders turn 5!' },
    ],
  },

  {
    name: 'Map 5 · Dawn of the First Lantern', weatherStart: 2,
    objective: 'Defeat the Cinder Sovereign',
    intro: 'Beyond the keep, the First Lantern burns in a vent-field shrine. Weather turns every two turns — press T to see every threatened tile, keep allies bonded, and never end a turn on an Ember Vent.',
    terrain: [
      '..f..FF..x.f',
      '.h...xx..h..',
      '....f..f..x.',
      '..s...bb..s.',
      '.rr..wbbw.F.',
      '....h.ww..f.',
      '.f.x..ww.x..',
      '..h...bb..h.',
      '....f.bb..x.',
    ],
    heroes: [[0, 1, 4], [1, 0, 3], [2, 0, 5], [3, 1, 6], [4, 1, 2]],
    enemies: [
      ['sovereign', 9, 4], ['pyre', 8, 2], ['pyre', 8, 6], ['brute', 7, 4],
      ['ashbow', 10, 1], ['shaman', 10, 7], ['cutthroat', 7, 7], ['cutthroat', 6, 1],
    ],
    reinforcements: [
      { turn: 3, units: [['pyre', 11, 8], ['cutthroat', 11, 0]], warn: 'Vent bells — acolytes arrive turn 3!' },
      { turn: 6, units: [['brute', 11, 4], ['ashbow', 0, 0]], warn: 'Last ash drums — reinforcements turn 6!' },
    ],
  },
];
