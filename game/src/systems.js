// Lentera Banner — campaign systems layered over the core engine:
// flanking and high ground, status effects (burn / root / shield), the
// Banner Surge combo meter, enemy-intent telegraphs, timed reinforcements,
// level-3 promotions, three difficulties, and the end-of-campaign rating.
// Everything here is deterministic and unit-testable without a canvas.

import { manhattan, planEnemyMove, forecast, flankBonus, highGroundBonus, bondBonus, weatherBonus } from './engine.js';
export { flankBonus, highGroundBonus, bondBonus, weatherBonus };

export const DIFFICULTIES = [
  { name: 'Story', enemyHp: 0.85, enemyAtk: -1, blurb: 'Gentler raiders, same maps.' },
  { name: 'Normal', enemyHp: 1, enemyAtk: 0, blurb: 'The intended campaign.' },
  { name: 'Ashen', enemyHp: 1.25, enemyAtk: 2, blurb: 'Tougher, harder-hitting Ash forces.' },
];

// Two-turn weather cycle. Each map starts at its own point in the cycle;
// the panel always names the current weather and the forecast prices it in,
// so a mist turn is when you close to melee and an ember turn is Laras' turn.
export const WEATHERS = [
  { id: 'clear', icon: '☀', name: 'Dawn Clear', blurb: 'Heroes +5% hit. The lanterns burn steady.' },
  { id: 'mist', icon: '🌫', name: 'Lantern Mist', blurb: 'Ranged attacks −12% hit. Close in or hold cover.' },
  { id: 'ember', icon: '🌋', name: 'Ember Rain', blurb: 'Magic +2 damage, burn ticks for 3. Laras and shamans feast.' },
  { id: 'wind', icon: '🌬', name: 'Ash Wind', blurb: 'Arrows −15% hit, lancer charges +2 damage.' },
];
export function weatherFor(map, turn) {
  const start = map && Number.isInteger(map.weatherStart) ? map.weatherStart : 0;
  return WEATHERS[(start + Math.floor((Math.max(1, turn) - 1) / 2)) % WEATHERS.length];
}
export function nextWeatherIn(map, turn) {
  return turn % 2 === 1 ? 2 : 1; // turns until the cycle advances
}

export function applyDifficulty(units, difficultyIndex) {
  const d = DIFFICULTIES[difficultyIndex] || DIFFICULTIES[1];
  for (const u of units) {
    if (u.team !== 'enemy') continue;
    u.maxHp = Math.max(1, Math.round(u.maxHp * d.enemyHp));
    u.hp = u.maxHp;
    u.atk = Math.max(1, u.atk + d.enemyAtk);
  }
  return d;
}

// Level-3 promotions: a new title, a stat package, and a visible crown.
export const PROMOTIONS = {
  knight: { title: 'Banner Paladin', hp: 6, atk: 2, def: 2, skl: 1 },
  archer: { title: 'Storm Kite', hp: 4, atk: 3, def: 1, skl: 3 },
  mage: { title: 'Ember Archmage', hp: 4, atk: 4, def: 1, skl: 2 },
  cleric: { title: 'Dawn Hierophant', hp: 5, atk: 2, def: 2, skl: 2 },
  lancer: { title: 'River Champion', hp: 5, atk: 3, def: 1, skl: 2 },
};

export function promotionFor(unit) {
  return PROMOTIONS[unit.cls] || null;
}

export function applyPromotion(unit) {
  const p = promotionFor(unit);
  if (!p || unit.promoted || unit.level < 3 || unit.team !== 'hero') return null;
  unit.promoted = true;
  unit.promotionTitle = p.title;
  unit.maxHp += p.hp; unit.hp = Math.min(unit.maxHp, unit.hp + p.hp);
  unit.atk += p.atk; unit.def += p.def; unit.skl += p.skl;
  return p;
}

// Lantern aura: heroes beside a Lantern Fort or the Knight's banner fight
// steadier (+5% hit); the panel and forecast name it when it applies.
export function lanternAura(map, units, unit, x = unit.x, y = unit.y) {
  if (unit.team !== 'hero') return false;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const row = map.terrain[y + dy];
    if (row && row[x + dx] === 'F') return true;
  }
  return units.some((u) => u.alive && u.team === 'hero' && u.cls === 'knight' && u !== unit
    && Math.abs(u.x - x) + Math.abs(u.y - y) === 1);
}

export const STATUS_INFO = {
  burn: { icon: '🔥', name: 'Burn', blurb: 'Takes 2 damage at the start of the turn.' },
  root: { icon: '🌿', name: 'Root', blurb: 'Movement halved this turn.' },
  shield: { icon: '🛡', name: 'Shield', blurb: 'Takes 4 less damage from strikes.' },
};

export function applyStatus(unit, status, turns) {
  if (!unit.status) unit.status = { burn: 0, root: 0, shield: 0 };
  unit.status[status] = Math.max(unit.status[status] || 0, turns);
  return STATUS_INFO[status];
}

export function cleanseStatuses(unit) {
  const had = unit.status && (unit.status.burn > 0 || unit.status.root > 0);
  if (unit.status) { unit.status.burn = 0; unit.status.root = 0; }
  return had;
}

export function statusLabel(unit) {
  if (!unit.status) return '';
  return Object.keys(STATUS_INFO)
    .filter((k) => unit.status[k] > 0)
    .map((k) => `${STATUS_INFO[k].icon}${STATUS_INFO[k].name} ${unit.status[k]}`)
    .join(' · ');
}

// Tick burn/root/shield at phase start; returns narration events.
export function tickStatuses(units, burnDamage = 2) {
  const events = [];
  for (const u of units) {
    if (!u.alive || !u.status) continue;
    if (u.status.burn > 0) {
      u.hp -= burnDamage; u.flash = 1;
      events.push({ type: 'burn', unit: u, damage: burnDamage, killed: u.hp <= 0 });
      if (u.hp <= 0) { u.hp = 0; u.alive = false; }
      u.status.burn--;
    }
    if (u.status.root > 0) u.status.root--;
    if (u.status.shield > 0) u.status.shield--;
  }
  return events;
}

export function effectiveMove(unit) {
  return unit.status && unit.status.root > 0 ? Math.max(1, Math.ceil(unit.move / 2)) : unit.move;
}

// Enemy intent: exactly what each raider plans to do next phase, computed
// with the same AI that will move them — telegraphed with arrows on the board
// and listed in the panel, so positioning is a readable puzzle.
export function enemyIntents(map, units, weather = null) {
  const intents = [];
  for (const enemy of units) {
    if (!enemy.alive || enemy.team !== 'enemy') continue;
    const plan = planEnemyMove(map, units, enemy, weather);
    if (plan.target && plan.target.alive) {
      const f = forecast(map, units, enemy, plan.target, plan.dest.x, plan.dest.y, weather);
      intents.push({
        enemy, target: plan.target, dest: plan.dest,
        damage: f.damage, hit: f.hit, lethal: f.kills,
      });
    } else if (plan.holding) {
      intents.push({ enemy, target: null, dest: plan.dest, holding: true, damage: 0, hit: 0 });
    } else {
      intents.push({ enemy, target: null, dest: plan.dest, advancing: true, damage: 0, hit: 0 });
    }
  }
  return intents.sort((a, b) => (b.lethal ? 1 : 0) - (a.lethal ? 1 : 0) || b.damage - a.damage);
}

export function intentSummary(intents, limit = 3) {
  const threats = intents.filter((i) => i.target);
  if (!threats.length) return 'No raider can reach a hero next phase — advance freely.';
  const shown = threats.slice(0, limit)
    .map((i) => `${i.enemy.name} → ${i.target.name} ${i.damage}dmg/${i.hit}%${i.lethal ? ' ☠' : ''}`)
    .join(' · ');
  return threats.length > limit ? `${shown} (+${threats.length - limit} more)` : shown;
}

// Timed reinforcements declared per map in data.js.
export function reinforcementPlan(map, turn) {
  return (map.reinforcements || []).filter((r) => r.turn === turn);
}

export function nextReinforcement(map, turn) {
  const future = (map.reinforcements || []).filter((r) => r.turn > turn);
  return future.length ? future[0] : null;
}

// Banner Surge combo: hits, crits, kills and heals charge the meter;
// at 100 the player can unleash a surge (heal + shield + refresh cooldowns).
export function comboGain(kind) {
  return { hit: 8, crit: 16, kill: 22, ability: 12, heal: 10, levelup: 14 }[kind] || 0;
}

export function chargeCombo(state, kind) {
  const before = state.combo;
  state.combo = Math.min(100, state.combo + comboGain(kind));
  return before < 100 && state.combo >= 100;
}

export function unleashSurge(state, units) {
  if (state.combo < 100) return null;
  state.combo = 0;
  const healed = [];
  for (const u of units) {
    if (!u.alive || u.team !== 'hero') continue;
    const amount = Math.min(6, u.maxHp - u.hp);
    u.hp += amount;
    u.cd = 0;
    applyStatus(u, 'shield', 2);
    cleanseStatuses(u);
    healed.push({ unit: u, amount });
  }
  return healed;
}

export function objectiveProgress(map, units, turn) {
  const enemiesAlive = units.filter((u) => u.alive && u.team === 'enemy').length;
  const boss = units.find((u) => u.alive && ['warden', 'keeper', 'sovereign'].includes(u.cls));
  const next = nextReinforcement(map, turn);
  return {
    enemiesAlive,
    bossName: boss ? boss.name : null,
    bossHp: boss ? `${boss.hp}/${boss.maxHp}` : null,
    reinforcementTurn: next ? next.turn : null,
    label: boss
      ? `${map.objective} · ${boss.name} ${boss.hp}/${boss.maxHp} HP`
      : `${map.objective} · ${enemiesAlive} left`,
  };
}

export function battleRating({ heroesAlive, turns, kills, difficultyIndex }) {
  let score = heroesAlive * 20 + kills * 2 - Math.max(0, turns - 18) * 2 + difficultyIndex * 15;
  const stars = score >= 110 ? 3 : score >= 80 ? 2 : 1;
  const title = stars === 3 ? 'Lantern Legend' : stars === 2 ? 'Banner Captain' : 'Road Warden';
  return { score, stars, title };
}

export function nearestHeroDistance(units, unit) {
  const heroes = units.filter((u) => u.alive && u.team === 'hero');
  return heroes.length ? Math.min(...heroes.map((h) => manhattan(unit, h))) : Infinity;
}
