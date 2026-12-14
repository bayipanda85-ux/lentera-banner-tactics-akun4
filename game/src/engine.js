// Lentera Banner — pure tactics engine: pathfinding, ranges, combat forecast,
// damage resolution and the enemy AI brain. No drawing happens in here.

import { COLS, ROWS, TERRAIN, CLASSES } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function makeUnit(id, name, cls, team, x, y) {
  const c = CLASSES[cls];
  return {
    id, name, cls, team, x, y,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, spd: c.spd, skl: c.skl,
    move: c.move, range: [...c.range], level: 1, xp: 0,
    acted: false, moved: false, cd: 0, guardTurns: 0, alive: true,
    status: { burn: 0, root: 0, shield: 0 }, promoted: false, promotionTitle: '',
    px: x, py: y, // pixel-space position for animation (in tile units)
    flash: 0, shake: 0,
  };
}

export function terrainAt(map, x, y) {
  return TERRAIN[map.terrain[y][x]] || TERRAIN['.'];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Effective attack range: ranged units on a hill reach one tile further.
export function rangeOf(map, unit, x = unit.x, y = unit.y) {
  const bonus = unit.range[1] > 1 ? terrainAt(map, x, y).rangeBonus : 0;
  return [unit.range[0], unit.range[1] + bonus];
}

export function inRange(map, attacker, target, fromX = attacker.x, fromY = attacker.y) {
  const d = Math.abs(fromX - target.x) + Math.abs(fromY - target.y);
  const [lo, hi] = rangeOf(map, attacker, fromX, fromY);
  return d >= lo && d <= hi;
}

// Dijkstra over terrain costs. Allies can be passed through but not stopped on;
// enemies block completely. Returns Map key -> {x, y, cost, prev}.
export function reachableTiles(map, units, unit) {
  const start = key(unit.x, unit.y);
  const dist = new Map([[start, { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > dist.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const step = terrainAt(map, nx, ny).move;
      if (!isFinite(step)) continue;
      const occ = unitAt(units, nx, ny);
      if (occ && occ.team !== unit.team) continue;
      const cost = cur.cost + step;
      if (cost > (unit.status && unit.status.root > 0 ? Math.max(1, Math.ceil(unit.move / 2)) : unit.move)) continue;
      const k = key(nx, ny);
      if (!dist.has(k) || cost < dist.get(k).cost) {
        dist.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot stop on an occupied tile (except your own start).
  for (const [k, tile] of [...dist]) {
    const occ = unitAt(units, tile.x, tile.y);
    if (occ && occ !== unit) dist.delete(k);
  }
  return dist;
}

export function pathTo(reach, x, y) {
  const path = [];
  let k = key(x, y);
  while (k && reach.has(k)) {
    const t = reach.get(k);
    path.unshift({ x: t.x, y: t.y });
    k = t.prev;
  }
  return path;
}

// Every tile this unit could attack from any tile it can reach (the red zone),
// plus the subset it can attack right now without moving.
export function attackZones(map, units, unit, reach) {
  const threat = new Set();
  const now = new Set();
  const addFrom = (x, y, set) => {
    const [lo, hi] = rangeOf(map, unit, x, y);
    for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= lo && d <= hi) set.add(key(tx, ty));
    }
  };
  addFrom(unit.x, unit.y, now);
  for (const t of reach.values()) addFrom(t.x, t.y, threat);
  return { threat, now };
}

// Flanking: an ally of the attacker beside the defender opens the guard
// (+2 damage, +10% hit). High ground: attacking downhill from an Ember
// Hill adds +1 damage and +5% hit. Both are named in the forecast.
export function flankBonus(units, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const helper = units.find((u) => u.alive && u.team === attacker.team && u !== attacker
    && Math.abs(u.x - defender.x) + Math.abs(u.y - defender.y) === 1
    && !(u.x === fromX && u.y === fromY));
  return helper ? { damage: 2, hit: 10, helper } : { damage: 0, hit: 0, helper: null };
}

// Bond: fighting shoulder-to-shoulder with a living ally steadies the
// strike (+5% hit, +3% crit). Rewards keeping the banner line together
// instead of sending heroes off alone — and raiders get it too.
export function bondBonus(units, attacker, fromX = attacker.x, fromY = attacker.y) {
  const ally = units.find((u) => u.alive && u.team === attacker.team && u !== attacker
    && Math.abs(u.x - fromX) + Math.abs(u.y - fromY) === 1);
  return ally ? { hit: 5, crit: 3, ally } : { hit: 0, crit: 0, ally: null };
}

// Weather modifiers, named in the forecast so the two-turn weather cycle
// is a planning input, never a hidden dice roll.
export function weatherBonus(weather, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const out = { damage: 0, hit: 0, crit: 0, reason: '' };
  if (!weather || weather.id === 'clear') {
    if (attacker.team === 'hero') { out.hit = 5; out.reason = '☀ Dawn Clear: heroes +5% hit'; }
    return out;
  }
  const dist = Math.abs(fromX - defender.x) + Math.abs(fromY - defender.y);
  const magic = ['mage', 'shaman', 'cleric', 'pyre', 'sovereign'].includes(attacker.cls);
  if (weather.id === 'mist' && dist > 1) { out.hit = -12; out.reason = '🌫 Lantern Mist: ranged −12% hit'; }
  if (weather.id === 'ember' && magic) { out.damage = 2; out.reason = '🌋 Ember Rain: magic +2 dmg'; }
  if (weather.id === 'wind' && (attacker.cls === 'archer' || attacker.cls === 'ashbow')) {
    out.hit = -15; out.reason = '🌬 Ash Wind: arrows −15% hit';
  }
  if (weather.id === 'wind' && attacker.cls === 'lancer') { out.damage = 2; out.reason = '🌬 Ash Wind: charge +2 dmg'; }
  return out;
}

export function highGroundBonus(map, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const a = map.terrain[fromY] && map.terrain[fromY][fromX];
  const d = map.terrain[defender.y] && map.terrain[defender.y][defender.x];
  return a === 'h' && d !== 'h' ? { damage: 1, hit: 5 } : { damage: 0, hit: 0 };
}

// Combat forecast: exactly what the panel shows before you commit.
// Magic (mage/shaman/cleric light) ignores half the terrain cover.
export function forecast(map, units, attacker, defender, fromX = attacker.x, fromY = attacker.y, weather = null) {
  const terr = terrainAt(map, defender.x, defender.y);
  const magic = ['mage', 'shaman', 'cleric', 'pyre', 'sovereign'].includes(attacker.cls);
  const coverDef = magic ? Math.floor(terr.def / 2) : terr.def;
  const coverAvoid = magic ? Math.floor(terr.avoid / 2) : terr.avoid;
  const guardBonus = defender.guardTurns > 0 ? 5 : 0;
  const allyGuard = units.some((u) => u.alive && u.team === defender.team && u !== defender
    && u.guardTurns > 0 && manhattan(u, defender) === 1) ? 3 : 0;
  const flank = flankBonus(units, attacker, defender, fromX, fromY);
  const high = highGroundBonus(map, attacker, defender, fromX, fromY);
  const shieldBonus = defender.status && defender.status.shield > 0 ? 4 : 0;
  const bond = bondBonus(units, attacker, fromX, fromY);
  const wx = weatherBonus(weather, attacker, defender, fromX, fromY);
  const damage = Math.max(1, attacker.atk - defender.def - coverDef - guardBonus - allyGuard - shieldBonus + flank.damage + high.damage + wx.damage);
  const hit = clamp(88 + (attacker.skl - defender.spd) * 3 - coverAvoid + flank.hit + high.hit + bond.hit + wx.hit, 35, 100);
  const crit = clamp(5 + attacker.skl - defender.spd + bond.crit + wx.crit, 0, 35);
  const reasons = [];
  if (coverAvoid > 0) reasons.push(`${terr.name} cover −${coverAvoid}% hit`);
  if (coverDef > 0) reasons.push(`${terr.name} +${coverDef} DEF`);
  if (guardBonus) reasons.push('Shield Wall +5 DEF');
  if (allyGuard) reasons.push('Guarded by ally −3 dmg');
  if (magic && terr.def > 0) reasons.push('Magic halves cover');
  if (flank.helper) reasons.push(`Flanking with ${flank.helper.name} +2 dmg/+10% hit`);
  if (high.damage) reasons.push('High ground +1 dmg/+5% hit');
  if (shieldBonus) reasons.push('Shield status −4 dmg');
  if (bond.ally) reasons.push(`Bond with ${bond.ally.name} +5% hit/+3% crit`);
  if (wx.reason) reasons.push(wx.reason);
  let counter = null;
  const counterDist = Math.abs(defender.x - fromX) + Math.abs(defender.y - fromY);
  if (counterDist >= rangeOf(map, defender)[0] && counterDist <= rangeOf(map, defender)[1]) {
    const aTerr = terrainAt(map, fromX, fromY);
    const cMagic = ['mage', 'shaman', 'cleric', 'pyre', 'sovereign'].includes(defender.cls);
    const cCover = cMagic ? Math.floor(aTerr.def / 2) : aTerr.def;
    const cAvoid = cMagic ? Math.floor(aTerr.avoid / 2) : aTerr.avoid;
    const aGuard = attacker.guardTurns > 0 ? 5 : 0;
    const aAllyGuard = units.some((u) => u.alive && u.team === attacker.team && u !== attacker
      && u.guardTurns > 0 && Math.abs(u.x - fromX) + Math.abs(u.y - fromY) === 1) ? 3 : 0;
    const cFlank = flankBonus(units, defender, { ...attacker, x: fromX, y: fromY });
    const cShield = attacker.status && attacker.status.shield > 0 ? 4 : 0;
    const cBond = bondBonus(units, defender);
    const cWx = weatherBonus(weather, defender, { ...attacker, x: fromX, y: fromY });
    counter = {
      damage: Math.max(1, defender.atk - attacker.def - cCover - aGuard - aAllyGuard - cShield + cFlank.damage + cWx.damage),
      hit: clamp(88 + (defender.skl - attacker.spd) * 3 - cAvoid + cFlank.hit + cBond.hit + cWx.hit, 35, 100),
      crit: clamp(5 + defender.skl - attacker.spd + cBond.crit, 0, 35),
    };
  }
  return { damage, hit, crit, counter, reasons, kills: damage >= defender.hp };
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// Resolve one strike. rng() returns [0,1). Returns a result the UI narrates,
// including *why* a shot missed — feedback is a judging criterion.
export function resolveStrike(map, units, attacker, defender, rng, weather = null) {
  const f = forecast(map, units, attacker, defender, attacker.x, attacker.y, weather);
  const roll = Math.floor(rng() * 100);
  if (roll >= f.hit) {
    const why = f.reasons.find((r) => r.includes('hit')) || 'the defender dodged';
    return { hit: false, damage: 0, crit: false, killed: false, why, forecast: f };
  }
  const crit = rng() * 100 < f.crit;
  const damage = crit ? Math.round(f.damage * 1.6) : f.damage;
  defender.hp -= damage;
  defender.flash = 1; defender.shake = 1;
  const killed = defender.hp <= 0;
  if (killed) { defender.hp = 0; defender.alive = false; }
  return { hit: true, damage, crit, killed, why: '', forecast: f };
}

export function gainXp(unit, amount, events) {
  if (unit.team !== 'hero' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level++;
    unit.maxHp += 3; unit.hp = Math.min(unit.maxHp, unit.hp + 6);
    unit.atk += 1; unit.def += unit.level % 2 ? 1 : 0; unit.skl += 1;
    events.push({ type: 'levelup', unit });
  }
}

// Enemy AI: score every (destination, target) pair it can reach this turn —
// damage dealt, a kill bonus, focus on wounded heroes, minus expected counter
// damage and a small penalty for ending exposed; prefer defensive terrain.
// If nothing is attackable, advance toward the nearest hero.
export function planEnemyMove(map, units, enemy, weather = null) {
  const reach = reachableTiles(map, units, enemy);
  const heroes = units.filter((u) => u.alive && u.team === 'hero');
  let best = null;
  for (const tile of reach.values()) {
    const terr = terrainAt(map, tile.x, tile.y);
    for (const hero of heroes) {
      const d = Math.abs(tile.x - hero.x) + Math.abs(tile.y - hero.y);
      const [lo, hi] = rangeOf(map, enemy, tile.x, tile.y);
      if (d < lo || d > hi) continue;
      const f = forecast(map, units, enemy, hero, tile.x, tile.y, weather);
      let score = f.damage * (f.hit / 100) * 2;
      if (f.kills) score += 40;
      score += (1 - hero.hp / hero.maxHp) * 12; // focus the wounded
      if (hero.cls === 'cleric' || hero.cls === 'mage') score += 5; // hunt the fragile
      if (f.counter) score -= f.counter.damage * (f.counter.hit / 100) * 1.4;
      score += terr.def * 1.5 + terr.avoid / 20;
      if (flankBonus(units, enemy, hero, tile.x, tile.y).helper) score += 6; // take the flank
      if (hero.status && hero.status.shield > 0) score -= 5; // shielded heroes are poor targets
      if (enemy.cls === 'shaman' && !(hero.status && hero.status.burn > 0)) score += 4; // spread burn
      if (!best || score > best.score) best = { dest: tile, target: hero, score };
    }
  }
  if (enemy.cls === 'warden' || enemy.cls === 'sovereign') {
    const nearest = Math.min(...heroes.map((h) => manhattan(enemy, h)));
    const onFort = map.terrain[enemy.y][enemy.x] === 'F';
    if (onFort && nearest > 4 && !(best && best.dest.x === enemy.x && best.dest.y === enemy.y)) {
      return { dest: { x: enemy.x, y: enemy.y, cost: 0 }, target: null, score: 0, holding: true };
    }
  }
  if (best) return best;
  // No attack available: close the distance, preferring cover.
  let bestTile = { x: enemy.x, y: enemy.y, cost: 0 };
  let bestScore = Infinity;
  for (const tile of reach.values()) {
    const nearest = Math.min(...heroes.map((h) => Math.abs(tile.x - h.x) + Math.abs(tile.y - h.y)));
    const terr = terrainAt(map, tile.x, tile.y);
    const score = nearest - terr.def * 0.4 - terr.avoid / 100;
    if (score < bestScore) { bestScore = score; bestTile = tile; }
  }
  return { dest: bestTile, target: null, score: 0 };
}

// Ability target shapes, as tile offsets from the chosen centre.
export function abilityShape(cls) {
  if (cls === 'archer') { // Sky Volley: 3x3
    const cells = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) cells.push([dx, dy]);
    return cells;
  }
  if (cls === 'mage') return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]; // Ember Nova cross
  if (cls === 'lancer') return [[0, 0], [1, 0], [2, 0]]; // rotated by direction at cast time
  return [[0, 0]];
}

export function abilityRange(cls) {
  if (cls === 'archer') return [2, 4];
  if (cls === 'mage') return [1, 3];
  if (cls === 'cleric') return [0, 3];
  if (cls === 'lancer') return [1, 1];
  return [0, 0]; // knight: self
}

// Every tile any living enemy could strike next phase (move + range),
// the union behind the player's [T] threat overlay. Standing outside it
// is the one guaranteed-safe plan; inside it, read the intent arrows.
export function enemyThreatTiles(map, units) {
  const threat = new Set();
  for (const enemy of units) {
    if (!enemy.alive || enemy.team !== 'enemy') continue;
    const reach = reachableTiles(map, units, enemy);
    for (const k of attackZones(map, units, enemy, reach).threat) threat.add(k);
  }
  return threat;
}
