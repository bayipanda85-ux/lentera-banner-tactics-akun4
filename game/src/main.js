// Lentera Banner — Emberfall Tactics.
// A complete turn-based tactics game: 5 heroes, 5 hand-built maps, terrain
// that changes the plan, damage forecasts before you commit, flanking, bonds
// and high ground, a two-turn weather cycle, an enemy-threat overlay [T],
// burn/root/shield status effects, telegraphed enemy intent, timed
// reinforcements, ember-vent hazards, a Banner Surge combo meter, level-3
// promotions, three difficulties, save/load, and three bosses.
// Mouse + keyboard, no network, no assets.

import { COLS, ROWS, TERRAIN, CLASSES, HEROES, MAPS } from './data.js';
import {
  key, inBoard, manhattan, makeUnit, terrainAt, unitAt, rangeOf, inRange,
  reachableTiles, pathTo, attackZones, forecast, resolveStrike, gainXp,
  planEnemyMove, abilityShape, abilityRange, clamp, enemyThreatTiles,
} from './engine.js';
import { drawTerrain, drawUnit, drawLantern, drawIntentArrow, roundRect } from './art.js';
import {
  DIFFICULTIES, applyDifficulty, applyPromotion, applyStatus, cleanseStatuses,
  statusLabel, tickStatuses, enemyIntents, intentSummary, reinforcementPlan,
  chargeCombo, unleashSurge, objectiveProgress, battleRating,
  weatherFor, nextWeatherIn,
} from './systems.js';
import { sfx, startMusic, toggleMute, isMuted } from './audio.js';

const W = 1280, H = 720;
const OX = 20, OY = 72, TILE = 64;
const PANEL_X = 804, PANEL_W = 456;

const canvas = document.getElementById('game');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
let seed = parseInt(params.get('seed') || '7', 10) || 7;
function rng() { // mulberry32 — deterministic when ?seed= is given
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const S = {
  mapIndex: 0, units: [], turn: 1, phase: 'player',
  selectedId: null, hover: null, cursor: { x: 1, y: 4 },
  mode: 'select', // 'select' | 'ability'
  reach: null, zones: null, preMove: null,
  floaters: [], particles: [], log: [],
  banner: '', bannerUntil: 0, help: false, busy: false,
  kills: 0, heroesLost: 0, startedAt: performance.now(),
  combo: 0, difficulty: 1, intents: [], totalTurns: 0,
  buttons: [], // {x,y,w,h,label,action,disabled,primary}
  weather: null, showThreat: false,
};
const map = () => MAPS[S.mapIndex];
const selected = () => S.units.find((u) => u.id === S.selectedId && u.alive) || null;
const heroes = () => S.units.filter((u) => u.team === 'hero');
const enemies = () => S.units.filter((u) => u.team === 'enemy');

function log(msg) {
  S.log.push(msg);
  if (S.log.length > 30) S.log.shift();
  if (statusEl) statusEl.textContent = msg;
}
function banner(text, ms = 1600) { S.banner = text; S.bannerUntil = performance.now() + ms; }
function floater(x, y, text, color = '#ffffff', big = false) {
  S.floaters.push({ x, y, text, color, big, born: performance.now() });
}
function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = speed * (0.35 + rng() * 0.85);
    S.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      life: 1, decay: 1.6 + rng(), color, size: 2.5 + rng() * 3.5,
    });
  }
}
const tileCenter = (x, y) => ({ x: OX + x * TILE + TILE / 2, y: OY + y * TILE + TILE / 2 });

function loadMap(index, keepHeroes = null) {
  S.mapIndex = index;
  S.turn = 1; S.phase = 'player'; S.selectedId = null; S.mode = 'select';
  S.reach = null; S.zones = null; S.preMove = null; S.busy = false;
  S.floaters = []; S.particles = [];
  const m = map();
  S.weather = weatherFor(m, S.turn);
  S.units = [];
  for (const [heroIdx, x, y] of m.heroes) {
    const h = HEROES[heroIdx];
    const u = makeUnit(h.id, h.name, h.cls, 'hero', x, y);
    const kept = keepHeroes && keepHeroes.find((k) => k.id === h.id);
    if (kept) { // carry level/XP between maps, heal 60% of missing HP
      u.level = kept.level; u.xp = kept.xp; u.maxHp = kept.maxHp;
      u.atk = kept.atk; u.def = kept.def; u.skl = kept.skl;
      u.promoted = kept.promoted; u.promotionTitle = kept.promotionTitle;
      u.hp = kept.alive ? Math.min(u.maxHp, kept.hp + Math.ceil((u.maxHp - kept.hp) * 0.6)) : Math.ceil(u.maxHp / 2);
    }
    S.units.push(u);
  }
  const nameCount = {};
  m.enemies.forEach(([cls, x, y], i) => {
    const names = { brute: 'Ghor', cutthroat: 'Vex', ashbow: 'Rook', shaman: 'Mora', warden: 'Ash Warden', keeper: 'Ash Keeper', sovereign: 'Cinder Sovereign', pyre: 'Pyre Acolyte' };
    nameCount[cls] = (nameCount[cls] || 0) + 1;
    const suffix = nameCount[cls] > 1 ? ' ' + ['II', 'III', 'IV'][nameCount[cls] - 2] : '';
    S.units.push(makeUnit(`e${index}-${i}`, (names[cls] || 'Raider') + suffix, cls, 'enemy', x, y));
  });
  applyDifficulty(S.units, S.difficulty);
  refreshIntents();
  log(`${m.name} — ${m.objective}. (${DIFFICULTIES[S.difficulty].name})`);
  log(m.intro);
  for (const r of m.reinforcements || []) log(`⚠ ${r.warn}`);
  banner(m.name.toUpperCase(), 1900);
}

function refreshZones() {
  const u = selected();
  if (!u) { S.reach = null; S.zones = null; return; }
  S.reach = u.moved
    ? new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null }]])
    : reachableTiles(map(), S.units, u);
  S.zones = attackZones(map(), S.units, u, S.reach);
}

function refreshIntents() {
  S.intents = S.phase === 'player' ? enemyIntents(map(), S.units, S.weather) : [];
}

function selectUnit(u) {
  S.selectedId = u ? u.id : null;
  S.mode = 'select'; S.preMove = null;
  refreshZones();
  if (u) { sfx.select(); S.cursor = { x: u.x, y: u.y }; }
}

function finishAction(u) {
  u.acted = true; u.moved = false;
  refreshIntents();
  S.selectedId = null; S.mode = 'select'; S.reach = null; S.zones = null; S.preMove = null;
  checkEnd();
  if (S.phase === 'player' && heroes().every((h) => !h.alive || h.acted)) {
    log('All heroes have acted — enemy phase.');
    setTimeout(() => { if (S.phase === 'player') endPlayerPhase(); }, 650);
  }
}

function checkEnd() {
  if (S.phase === 'victory' || S.phase === 'defeat') return true;
  const boss = enemies().find((e) => ['warden', 'keeper', 'sovereign'].includes(e.cls));
  const won = boss ? !boss.alive : enemies().every((e) => !e.alive);
  if (won) {
    S.phase = S.mapIndex >= MAPS.length - 1 ? 'victory' : 'mapclear';
    banner(S.phase === 'victory' ? '✦ THE BANNER FLIES AGAIN!' : '✦ MAP CLEAR!', 3200);
    sfx.victory();
    for (const h of heroes()) if (h.alive) burst(...Object.values(tileCenter(h.x, h.y)), '#ffd60a', 22, 170);
    log(S.phase === 'victory' ? 'The Cinder Sovereign falls and the First Lantern is relit — campaign complete!' : 'Map clear! Heroes heal and march on.');
    return true;
  }
  if (heroes().every((h) => !h.alive)) {
    S.phase = 'defeat';
    banner('THE LANTERNS GO DARK…', 3200);
    sfx.defeat();
    log('All heroes have fallen. Retry the map — terrain is your friend.');
    return true;
  }
  return false;
}

function strike(attacker, defender, { counter = false } = {}) {
  const res = resolveStrike(map(), S.units, attacker, defender, rng, S.weather);
  const c = tileCenter(defender.x, defender.y);
  const a = tileCenter(attacker.x, attacker.y);
  burst(c.x, c.y - 14, res.hit ? (res.crit ? '#ffd60a' : '#ff7847') : '#cfe8ff', res.hit ? 18 : 8);
  if (res.hit) {
    floater(c.x, c.y - 44, `${res.crit ? 'CRIT ' : ''}−${res.damage}`, res.crit ? '#ffd60a' : '#ffffff', res.crit);
    log(`${attacker.name} ${counter ? 'counters' : 'hits'} ${defender.name} for ${res.damage}${res.crit ? ' — CRITICAL!' : ''} (${defender.hp}/${defender.maxHp} HP)`);
    if (attacker.cls === 'mage' || attacker.cls === 'shaman') sfx.fire();
    else if (attacker.range[1] > 1) sfx.bow();
    else sfx.sword();
    if (!res.killed && ['mage', 'shaman', 'pyre', 'sovereign'].includes(attacker.cls)) {
      applyStatus(defender, 'burn', 2);
      floater(c.x, c.y - 66, '🔥 BURN', '#ff9f43', true);
      log(`${defender.name} is burning (2 dmg/turn).`);
    }
    if (attacker.team === 'hero') {
      if (chargeCombo(S, res.killed ? 'kill' : res.crit ? 'crit' : 'hit')) {
        banner('✦ BANNER SURGE READY — press B!', 1800);
        log('Banner Surge charged! Press B: heal + shield + refresh all abilities.');
      }
    }
    if (res.killed) {
      floater(c.x, c.y - 70, 'DEFEATED!', '#ff5964', true);
      burst(c.x, c.y - 10, '#ff5964', 30, 190);
      sfx.death();
      log(`${defender.name} is defeated!`);
      if (defender.team === 'enemy') S.kills++; else S.heroesLost++;
    }
  } else {
    floater(c.x, c.y - 44, 'MISS', '#bfe3ff', true);
    floater(c.x, c.y - 24, res.why, '#dff2ff');
    log(`${attacker.name} misses ${defender.name} — ${res.why}. (${res.forecast.hit}% to hit)`);
    sfx.miss();
  }
  const events = [];
  gainXp(attacker, res.killed ? 40 : res.hit ? 20 : 8, events);
  gainXp(defender, 5, events);
  for (const ev of events) {
    const promo = applyPromotion(ev.unit);
    const lc = tileCenter(ev.unit.x, ev.unit.y);
    if (promo) {
      floater(lc.x, lc.y - 100, `👑 ${promo.title}!`, '#ffd60a', true);
      log(`${ev.unit.name} is promoted to ${promo.title}! +${promo.hp} HP, +${promo.atk} ATK.`);
      chargeCombo(S, 'levelup');
    }
    floater(lc.x, lc.y - 78, `★ LEVEL ${ev.unit.level}!`, '#ffd60a', true);
    burst(lc.x, lc.y - 16, '#ffd60a', 26, 160);
    sfx.levelup();
    log(`${ev.unit.name} reaches level ${ev.unit.level}! +HP, +ATK, +SKL.`);
  }
  return res;
}

function attack(attacker, defender) {
  const f = forecast(map(), S.units, attacker, defender, attacker.x, attacker.y, S.weather);
  const res = strike(attacker, defender);
  if (defender.alive && f.counter && attacker.alive) {
    strike(defender, attacker, { counter: true });
    checkEnd();
  }
  return res;
}

function moveUnit(u, x, y) {
  S.preMove = { x: u.x, y: u.y };
  if (S.reach) u.path = pathTo(S.reach, x, y).slice(1);
  u.x = x; u.y = y; u.moved = true;
  sfx.move();
  const terr = terrainAt(map(), x, y);
  log(`${u.name} moves to ${terr.name}${terr.def ? ` (+${terr.def} DEF${terr.avoid ? `, −${terr.avoid}% to be hit` : ''})` : ''}.`);
  refreshZones();
}

// --- Abilities -------------------------------------------------------------
function abilityTiles(u, cx, cy) {
  // Returns the affected tiles for a cast centred / aimed at (cx, cy).
  if (u.cls === 'lancer') {
    const dx = Math.sign(cx - u.x), dy = Math.sign(cy - u.y);
    return [1, 2, 3].map((i) => ({ x: u.x + dx * i, y: u.y + dy * i })).filter((t) => inBoard(t.x, t.y));
  }
  return abilityShape(u.cls)
    .map(([dx, dy]) => ({ x: cx + dx, y: cy + dy }))
    .filter((t) => inBoard(t.x, t.y));
}

function castAbility(u, cx, cy) {
  const ability = CLASSES[u.cls].ability;
  u.cd = ability.cd; // ticks down at the start of each player phase
  if (u.cls === 'knight') {
    u.guardTurns = 2;
    for (const ally of heroes()) {
      if (ally.alive && ally !== u && manhattan(ally, u) === 1) applyStatus(ally, 'shield', 2);
    }
    chargeCombo(S, 'ability');
    const c = tileCenter(u.x, u.y);
    floater(c.x, c.y - 56, '🛡 SHIELD WALL +5 DEF', '#8ecbff', true);
    burst(c.x, c.y - 12, '#8ecbff', 20, 120);
    sfx.heal();
    log(`${u.name} raises Shield Wall: +5 DEF, adjacent allies take −3 damage.`);
    finishAction(u);
    return;
  }
  if (u.cls === 'cleric') {
    const target = unitAt(S.units, cx, cy);
    if (!target || target.team !== 'hero') { sfx.error(); return; }
    const healed = Math.min(14, target.maxHp - target.hp);
    target.hp += healed;
    const cleansed = cleanseStatuses(target);
    applyStatus(target, 'shield', 2);
    chargeCombo(S, 'heal');
    if (cleansed) log(`${target.name} is cleansed of burn/root and shielded. 🛡`);
    const c = tileCenter(target.x, target.y);
    floater(c.x, c.y - 52, `✚ +${healed} HP`, '#7bf1a8', true);
    burst(c.x, c.y - 14, '#7bf1a8', 20, 110);
    sfx.heal();
    log(`${u.name} mends ${target.name} for ${healed} HP (${target.hp}/${target.maxHp}).`);
    const events = []; gainXp(u, 25, events);
    finishAction(u);
    return;
  }
  const dmg = u.cls === 'mage' ? 9 : u.cls === 'archer' ? 6 : 8;
  const tiles = abilityTiles(u, cx, cy);
  let hitAny = false;
  for (const t of tiles) {
    const c = tileCenter(t.x, t.y);
    burst(c.x, c.y - 10, u.cls === 'mage' ? '#ff9f43' : u.cls === 'archer' ? '#ffe9a8' : '#b8f1ff', 14, 150);
    const victim = unitAt(S.units, t.x, t.y);
    if (victim && victim.team === 'enemy') {
      hitAny = true;
      victim.hp -= dmg; victim.flash = 1; victim.shake = 1;
      if (u.cls === 'mage') applyStatus(victim, 'burn', 2);
      if (u.cls === 'archer') applyStatus(victim, 'root', 1);
      floater(c.x, c.y - 46, `−${dmg}`, '#ffd60a', true);
      if (victim.hp <= 0) {
        victim.hp = 0; victim.alive = false; S.kills++;
        floater(c.x, c.y - 72, 'DEFEATED!', '#ff5964', true);
        log(`${ability.name} defeats ${victim.name}!`);
      } else log(`${ability.name} hits ${victim.name} for ${dmg} (${victim.hp}/${victim.maxHp} HP).`);
    }
  }
  if (u.cls === 'mage') sfx.fire(); else if (u.cls === 'archer') sfx.bow(); else sfx.sword();
  log(`${u.name} uses ${ability.name}!${hitAny ? '' : ' It hits no one.'}`);
  chargeCombo(S, 'ability');
  const events = []; gainXp(u, hitAny ? 30 : 8, events);
  for (const ev of events) log(`${ev.unit.name} reaches level ${ev.unit.level}!`);
  finishAction(u);
}

function abilityAimValid(u, x, y) {
  const d = Math.abs(x - u.x) + Math.abs(y - u.y);
  const [lo, hi] = abilityRange(u.cls);
  if (d < lo || d > hi) return false;
  if (u.cls === 'cleric') { const t = unitAt(S.units, x, y); return !!t && t.team === 'hero' && t.hp < t.maxHp; }
  if (u.cls === 'lancer') return d === 1;
  return true;
}

// --- Phases ----------------------------------------------------------------
function trySurge() {
  if (S.phase !== 'player' || S.busy) return;
  const healed = unleashSurge(S, S.units);
  if (!healed) { sfx.error(); log(`Banner Surge is ${S.combo}/100 — land hits, crits and kills to charge it.`); return; }
  banner('✦ BANNER SURGE!', 1800);
  sfx.victory();
  for (const { unit, amount } of healed) {
    const c = tileCenter(unit.x, unit.y);
    floater(c.x, c.y - 58, `✦ +${amount} HP 🛡`, '#ffd60a', true);
    burst(c.x, c.y - 14, '#ffd60a', 24, 160);
  }
  log('Banner Surge! All heroes heal 6, gain Shield, cleanse status, abilities refreshed.');
  refreshIntents();
}

function spawnReinforcements() {
  const fresh = [];
  for (const wave of reinforcementPlan(map(), S.turn)) {
    for (const [cls, x, y] of wave.units) {
      let spot = null;
      for (let r = 0; r < 4 && !spot; r++) {
        for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r; dx++) {
          const nx = clamp(x + dx, 0, COLS - 1), ny = clamp(y + dy, 0, ROWS - 1);
          if (!unitAt(S.units, nx, ny) && isFinite(terrainAt(map(), nx, ny).move)) { spot = { x: nx, y: ny }; break; }
        }
      }
      if (!spot) continue;
      const names = { brute: 'Ghor', cutthroat: 'Vex', ashbow: 'Rook', shaman: 'Mora', pyre: 'Pyre Acolyte' };
      const u = makeUnit(`r${S.mapIndex}-${S.turn}-${cls}-${spot.x}`, `${names[cls] || 'Raider'} ✦`, cls, 'enemy', spot.x, spot.y);
      S.units.push(u); fresh.push(u);
      const c = tileCenter(spot.x, spot.y);
      burst(c.x, c.y - 12, '#ff7847', 26, 170);
      floater(c.x, c.y - 56, '⚠ REINFORCEMENT', '#ff8a7a', true);
    }
    banner('⚠ REINFORCEMENTS ARRIVE!', 1700);
    log(`Reinforcements arrive! ${enemies().filter((e) => e.alive).length} enemies now on the map.`);
    sfx.turn();
  }
  applyDifficulty(fresh, S.difficulty);
}

function endPlayerPhase() {
  if (S.phase !== 'player' || S.busy) return;
  S.phase = 'enemy'; S.selectedId = null; S.mode = 'select';
  S.reach = null; S.zones = null;
  banner('⚔ ENEMY PHASE', 1300);
  sfx.turn();
  log('— Enemy phase —');
  runEnemyPhase();
}

async function runEnemyPhase() {
  S.busy = true;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(650);
  for (const enemy of enemies()) {
    if (!enemy.alive || S.phase !== 'enemy') continue;
    const plan = planEnemyMove(map(), S.units, enemy, S.weather);
    if (plan.holding) log('The Ash Warden holds his fort, waiting. Lure him out or storm it together.');
    if (plan.dest.x !== enemy.x || plan.dest.y !== enemy.y) {
      enemy.path = pathTo(reachableTiles(map(), S.units, enemy), plan.dest.x, plan.dest.y).slice(1);
      enemy.x = plan.dest.x; enemy.y = plan.dest.y;
      sfx.move();
      await wait(430);
    }
    if (plan.target && plan.target.alive && inRange(map(), enemy, plan.target)) {
      S.cursor = { x: plan.target.x, y: plan.target.y };
      attack(enemy, plan.target);
      await wait(780);
      if (checkEnd()) { S.busy = false; return; }
    } else {
      await wait(220);
    }
  }
  S.busy = false;
  if (S.phase !== 'enemy') return;
  startPlayerPhase();
}

function startPlayerPhase() {
  S.turn++;
  S.totalTurns++;
  S.phase = 'player';
  const wx = weatherFor(map(), S.turn);
  if (!S.weather || wx.id !== S.weather.id) {
    S.weather = wx;
    banner(`${wx.icon} ${wx.name.toUpperCase()}`, 1600);
    log(`Weather turns: ${wx.icon} ${wx.name} — ${wx.blurb}`);
  }
  for (const ev of tickStatuses(S.units, S.weather.id === 'ember' ? 3 : 2)) {
    const c = tileCenter(ev.unit.x, ev.unit.y);
    floater(c.x, c.y - 52, `🔥 −${ev.damage}`, '#ff9f43', true);
    log(`${ev.unit.name} burns for ${ev.damage}${ev.killed ? ' and falls!' : ` (${ev.unit.hp}/${ev.unit.maxHp} HP)`}.`);
    if (ev.killed && ev.unit.team === 'enemy') S.kills++;
    if (ev.killed && ev.unit.team === 'hero') S.heroesLost++;
  }
  if (checkEnd()) return;
  spawnReinforcements();
  for (const u of S.units) {
    if (!u.alive) continue;
    u.acted = false; u.moved = false;
    if (u.cd > 0) u.cd--;
    if (u.guardTurns > 0) u.guardTurns--;
    const terr = terrainAt(map(), u.x, u.y);
    if (terr.heal && u.hp < u.maxHp) {
      const healed = Math.min(terr.heal, u.maxHp - u.hp);
      u.hp += healed;
      const c = tileCenter(u.x, u.y);
      floater(c.x, c.y - 50, `✦ +${healed} HP`, '#7bf1a8');
      log(`${u.name} rests in the Lantern Fort (+${healed} HP).`);
    }
  }
  for (const u of S.units) { // Ember Vents erupt under anyone camping on one
    if (!u.alive) continue;
    const terr = terrainAt(map(), u.x, u.y);
    if (terr.hazard) {
      u.hp -= terr.hazard; u.flash = 1; u.shake = 1;
      const c = tileCenter(u.x, u.y);
      burst(c.x, c.y - 8, '#ff6b35', 24, 180);
      floater(c.x, c.y - 56, `🌋 VENT −${terr.hazard}`, '#ff9f43', true);
      if (u.hp <= 0) {
        u.hp = 0; u.alive = false;
        log(`${u.name} is consumed by an Ember Vent!`);
        if (u.team === 'enemy') S.kills++; else S.heroesLost++;
      } else log(`${u.name} is scorched by an Ember Vent (−${terr.hazard} HP).`);
    }
  }
  if (checkEnd()) return;
  banner(`✦ PLAYER PHASE · TURN ${S.turn}`, 1300);
  sfx.turn();
  log(`— Turn ${S.turn}: your move. ${enemies().filter((e) => e.alive).length} enemies remain. —`);
  refreshIntents();
  const first = heroes().find((h) => h.alive);
  if (first) S.cursor = { x: first.x, y: first.y };
}

// --- Input -----------------------------------------------------------------
function tileFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * W;
  const my = ((e.clientY - rect.top) / rect.height) * H;
  const tx = Math.floor((mx - OX) / TILE), ty = Math.floor((my - OY) / TILE);
  return { mx, my, tile: inBoard(tx, ty) ? { x: tx, y: ty } : null };
}

function clickTile(x, y) {
  startMusic();
  if (S.phase !== 'player' || S.busy) return;
  S.cursor = { x, y };
  const clicked = unitAt(S.units, x, y);
  const u = selected();

  if (S.mode === 'ability' && u) {
    if (abilityAimValid(u, x, y)) castAbility(u, x, y);
    else { sfx.error(); log(`${CLASSES[u.cls].ability.name} cannot target there.`); }
    return;
  }
  if (u && clicked && clicked.team === 'enemy' && S.zones.now.has(key(x, y)) && inRange(map(), u, clicked)) {
    attack(u, clicked);
    finishAction(u);
    return;
  }
  if (clicked && clicked.team === 'hero' && !clicked.acted) {
    if (u && u.moved && clicked !== u) { sfx.error(); log(`${u.name} has moved — attack, use an ability, Wait (W), or undo with Esc.`); return; }
    selectUnit(clicked);
    return;
  }
  if (u && !u.moved && S.reach && S.reach.has(key(x, y)) && !(x === u.x && y === u.y)) {
    moveUnit(u, x, y);
    return;
  }
  if (clicked) { // inspect any unit
    S.inspectId = clicked.id;
    sfx.click();
    return;
  }
  if (u && !u.moved) selectUnit(null);
}

canvas.addEventListener('mousemove', (e) => {
  const { tile } = tileFromEvent(e);
  S.hover = tile;
  if (tile) S.cursor = tile;
});
canvas.addEventListener('click', (e) => {
  const { mx, my, tile } = tileFromEvent(e);
  startMusic();
  for (const b of S.buttons) {
    if (!b.disabled && mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      b.action();
      return;
    }
  }
  if (tile) clickTile(tile.x, tile.y);
});
canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); cancelOrUndo(); });

function cancelOrUndo() {
  const u = selected();
  if (S.mode === 'ability') { S.mode = 'select'; sfx.click(); return; }
  if (u && u.moved && S.preMove) {
    u.x = S.preMove.x; u.y = S.preMove.y; u.moved = false; S.preMove = null;
    log(`${u.name} steps back. Move undone.`);
    refreshZones(); sfx.click();
    return;
  }
  selectUnit(null);
}

window.addEventListener('keydown', (e) => {
  startMusic();
  const k = e.key.toLowerCase();
  if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') {
    e.preventDefault();
    const d = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[k];
    S.cursor = { x: clamp(S.cursor.x + d[0], 0, COLS - 1), y: clamp(S.cursor.y + d[1], 0, ROWS - 1) };
    S.hover = S.cursor;
  } else if (k === 'enter' || k === ' ') { e.preventDefault(); clickTile(S.cursor.x, S.cursor.y); }
  else if (k === 'escape') cancelOrUndo();
  else if (k === 'tab') {
    e.preventDefault();
    const ready = heroes().filter((h) => h.alive && !h.acted);
    if (ready.length && S.phase === 'player' && !S.busy) {
      const idx = ready.findIndex((h) => h.id === S.selectedId);
      selectUnit(ready[(idx + 1) % ready.length]);
    }
  } else if (k === 'e') endPlayerPhase();
  else if (k === 'w') { const u = selected(); if (u && S.phase === 'player' && !S.busy) { log(`${u.name} waits.`); finishAction(u); } }
  else if (k === 'q') tryAbility();
  else if (k === 'b') trySurge();
  else if (k === 'g') {
    S.difficulty = (S.difficulty + 1) % DIFFICULTIES.length;
    log(`Difficulty: ${DIFFICULTIES[S.difficulty].name} — ${DIFFICULTIES[S.difficulty].blurb} Applies from the next map/restart [R].`);
    banner(`DIFFICULTY: ${DIFFICULTIES[S.difficulty].name.toUpperCase()}`, 1400);
  }
  else if (k === 't') {
    S.showThreat = !S.showThreat;
    log(S.showThreat ? '⚠ Threat overlay ON: purple tiles are where raiders can strike next phase.' : 'Threat overlay off.');
  }
  else if (k === 'v') saveGame();
  else if (k === 'l') loadGame();
  else if (k === 'm') { log(toggleMute() ? 'Sound off.' : 'Sound on.'); }
  else if (k === 'h') S.help = !S.help;
  else if (k === 'r') { loadMap(S.mapIndex); log('Map restarted.'); }
  else if (['1', '2', '3', '4', '5'].includes(k)) {
    const h = heroes()[Number(k) - 1];
    if (h && h.alive && !h.acted && S.phase === 'player' && !S.busy) selectUnit(h);
  }
});

// Save/load: the whole campaign state (map, turn, weather, every unit's
// stats/status/position, surge, kills) in one localStorage slot.
const SAVE_KEY = 'lentera-banner-save-v2';
function saveGame() {
  try {
    const data = {
      mapIndex: S.mapIndex, turn: S.turn, totalTurns: S.totalTurns,
      combo: S.combo, kills: S.kills, heroesLost: S.heroesLost,
      difficulty: S.difficulty,
      units: S.units.map((u) => ({ ...u, path: undefined })),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    banner('💾 CAMPAIGN SAVED', 1400);
    log(`Saved on ${map().name}, turn ${S.turn}. Press L to load it back any time.`);
  } catch (err) { log('Save failed in this browser — the campaign continues unsaved.'); }
}
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) { log('No saved campaign yet — press V to save.'); return; }
    const data = JSON.parse(raw);
    S.mapIndex = clamp(data.mapIndex, 0, MAPS.length - 1);
    S.turn = data.turn; S.totalTurns = data.totalTurns; S.combo = data.combo;
    S.kills = data.kills; S.heroesLost = data.heroesLost;
    S.difficulty = data.difficulty; S.phase = 'player'; S.busy = false;
    S.selectedId = null; S.mode = 'select'; S.reach = null; S.zones = null;
    S.units = data.units.map((u) => ({ ...u, px: u.x, py: u.y, flash: 0, shake: 0 }));
    S.weather = weatherFor(map(), S.turn);
    refreshIntents();
    banner('💾 CAMPAIGN LOADED', 1400);
    log(`Loaded ${map().name}, turn ${S.turn} — ${S.weather.icon} ${S.weather.name}.`);
  } catch (err) { log('That save could not be read — starting fresh is safer.'); }
}

function tryAbility() {
  const u = selected();
  if (!u || S.phase !== 'player') return;
  if (u.cd > 0) { sfx.error(); log(`${CLASSES[u.cls].ability.name} is ready in ${u.cd} turn(s).`); return; }
  if (u.cls === 'knight') { castAbility(u, u.x, u.y); return; }
  S.mode = S.mode === 'ability' ? 'select' : 'ability';
  sfx.click();
  log(`Aim ${CLASSES[u.cls].ability.name}: ${CLASSES[u.cls].ability.desc} Click a highlighted tile.`);
}

// --- Drawing ---------------------------------------------------------------
function text(str, x, y, size, color, align = 'left', weight = '600') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxWidth, size, color, lineHeight = size + 5, weight = '500') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxWidth && line) {
      text(line.trim(), x, yy, size, color, 'left', weight);
      line = ''; yy += lineHeight;
    }
    line += word + ' ';
  }
  if (line.trim()) text(line.trim(), x, yy, size, color, 'left', weight);
  return yy + lineHeight;
}

function drawBoard(t) {
  const m = map();
  // board frame
  ctx.fillStyle = '#23402a';
  roundRect(ctx, OX - 8, OY - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.fill();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    drawTerrain(ctx, m.terrain[y][x], OX + x * TILE, OY + y * TILE, TILE, x, y, t);
  }

  // [T] threat overlay: every tile raiders can strike next phase
  if (S.showThreat && S.phase === 'player') {
    for (const k of enemyThreatTiles(m, S.units)) {
      const [tx, ty] = k.split(',').map(Number);
      tileTint(tx, ty, 'rgba(150,60,220,.34)', 'rgba(190,110,255,.55)');
    }
  }
  // weather atmosphere: mist drifts, ember rain falls, ash wind streaks
  if (S.weather && S.weather.id !== 'clear') {
    ctx.save();
    ctx.beginPath(); ctx.rect(OX, OY, COLS * TILE, ROWS * TILE); ctx.clip();
    if (S.weather.id === 'mist') {
      ctx.fillStyle = 'rgba(220,235,255,.20)'; ctx.fillRect(OX, OY, COLS * TILE, ROWS * TILE);
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      for (let i = 0; i < 7; i++) {
        const mx = OX + ((i * 173 + t * 26) % (COLS * TILE + 220)) - 110;
        ctx.beginPath(); ctx.ellipse(mx, OY + 60 + i * 78, 130, 26, 0, 0, 7); ctx.fill();
      }
    } else if (S.weather.id === 'ember') {
      ctx.strokeStyle = 'rgba(255,140,60,.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for (let i = 0; i < 46; i++) {
        const ex = OX + ((i * 97) % (COLS * TILE));
        const ey = OY + ((i * 61 + t * 330) % (ROWS * TILE));
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - 5, ey + 15); ctx.stroke();
      }
    } else if (S.weather.id === 'wind') {
      ctx.strokeStyle = 'rgba(255,240,210,.55)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      for (let i = 0; i < 30; i++) {
        const wxp = OX + ((i * 131 + t * 420) % (COLS * TILE + 90)) - 45;
        const wyp = OY + ((i * 53) % (ROWS * TILE));
        ctx.beginPath(); ctx.moveTo(wxp, wyp); ctx.lineTo(wxp + 42, wyp - 6); ctx.stroke();
      }
    }
    ctx.restore();
  }

  const u = selected();
  if (u && S.phase === 'player') {
    if (S.mode === 'ability') {
      // ability aim zone + shape preview under the cursor
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (abilityAimValid(u, x, y)) tileTint(x, y, 'rgba(255,170,40,.34)', 'rgba(255,140,0,.85)');
      }
      const aim = S.hover || S.cursor;
      if (aim && abilityAimValid(u, aim.x, aim.y)) {
        for (const tile of abilityTiles(u, aim.x, aim.y)) {
          tileTint(tile.x, tile.y, 'rgba(255,80,40,.48)', '#ff3b30', 3);
          const victim = unitAt(S.units, tile.x, tile.y);
          if (victim && victim.team === 'enemy') drawTargetReticle(tile.x, tile.y, t);
        }
      }
    } else if (S.zones) {
      // red threat zone first, blue move tiles on top — overlay never hides units
      for (const k of S.zones.threat) {
        const [x, y] = k.split(',').map(Number);
        if (!S.reach.has(k)) tileTint(x, y, 'rgba(255,70,60,.30)', 'rgba(255,70,60,.35)');
      }
      for (const tile of S.reach.values()) {
        if (tile.x === u.x && tile.y === u.y) continue;
        tileTint(tile.x, tile.y, 'rgba(60,150,255,.42)', 'rgba(30,110,255,.75)');
        text(String(tile.cost), OX + tile.x * TILE + 11, OY + tile.y * TILE + 11, 12, 'rgba(255,255,255,.92)', 'center', '800');
      }
      // path preview to the hovered move tile
      const aim = S.hover || S.cursor;
      if (aim && S.reach.has(key(aim.x, aim.y)) && !u.moved) {
        const path = pathTo(S.reach, aim.x, aim.y);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.setLineDash([1, 11]); ctx.lineDashOffset = -t * 30;
        ctx.beginPath();
        path.forEach((p, i) => {
          const c = tileCenter(p.x, p.y);
          if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
        });
        ctx.stroke(); ctx.setLineDash([]);
        const dest = path[path.length - 1];
        if (dest) {
          const c = tileCenter(dest.x, dest.y);
          ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3.4;
          ctx.beginPath(); ctx.arc(c.x, c.y, 13 + Math.sin(t * 6) * 2, 0, 7); ctx.stroke();
        }
      }
      // enemies attackable right now get a pulsing reticle
      for (const e of enemies()) {
        if (e.alive && inRange(map(), u, e)) drawTargetReticle(e.x, e.y, t);
      }
    }
  }

  // hover / cursor frame
  const cur = S.hover || S.cursor;
  if (cur) {
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2.6;
    roundRect(ctx, OX + cur.x * TILE + 2, OY + cur.y * TILE + 2, TILE - 4, TILE - 4, 8); ctx.stroke();
  }

  // enemy-intent telegraphs: who each raider plans to strike next phase
  if (S.phase === 'player') {
    for (const intent of S.intents.slice(0, 4)) {
      if (!intent.target || !intent.enemy.alive || !intent.target.alive) continue;
      drawIntentArrow(ctx, tileCenter(intent.enemy.x, intent.enemy.y),
        tileCenter(intent.target.x, intent.target.y), t, intent.lethal);
    }
  }

  // units, back row first
  const sorted = [...S.units].filter((x) => x.alive).sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    const cx = OX + unit.px * TILE + TILE / 2;
    const cy = OY + unit.py * TILE + TILE / 2;
    drawUnit(ctx, unit, cx, cy, TILE, t, { selected: unit.id === S.selectedId, dimActed: true });
    if (unit.guardTurns > 0) text('🛡', cx + 24, cy - 30, 17, '#fff', 'center');
    if (unit.status && unit.status.burn > 0) text('🔥', cx + 24, cy - 48, 16, '#fff', 'center');
    if (unit.status && unit.status.root > 0) text('🌿', cx - 24, cy - 48, 16, '#fff', 'center');
    if (unit.team === 'hero' && unit.cd === 0 && !unit.acted && S.phase === 'player') {
      text('✦', cx - 24, cy - 30, 15, '#ffd60a', 'center', '800');
    }
  }

  // particles + floaters
  for (const p of S.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const now = performance.now();
  for (const f of S.floaters) {
    const age = (now - f.born) / 1000;
    ctx.globalAlpha = clamp(1.4 - age, 0, 1);
    ctx.font = `800 ${f.big ? 25 : 16}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4.5; ctx.strokeStyle = 'rgba(20,30,40,.85)';
    const yy = f.y - age * 34;
    ctx.strokeText(f.text, f.x, yy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, yy);
  }
  ctx.globalAlpha = 1;
}

function tileTint(x, y, fill, stroke = null, width = 2) {
  ctx.fillStyle = fill;
  roundRect(ctx, OX + x * TILE + 2.5, OY + y * TILE + 2.5, TILE - 5, TILE - 5, 8); ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}
function drawTargetReticle(x, y, t) {
  const c = tileCenter(x, y);
  ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 3.4;
  const r = 25 + Math.sin(t * 7) * 2.5;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + t * 1.4;
    ctx.beginPath();
    ctx.arc(c.x, c.y - 6, r, a, a + 0.85);
    ctx.stroke();
  }
  text('⚔', c.x, c.y - 38, 16, '#ff3b30', 'center', '800');
}

function drawTopBar(t) {
  ctx.fillStyle = '#17283a';
  ctx.fillRect(0, 0, W, 60);
  drawLantern(ctx, 30, 8, t);
  text('LENTERA BANNER', 52, 22, 21, '#ffd166', 'left', '800');
  text('Emberfall Tactics', 52, 43, 13, '#bcd6f5', 'left', '600');
  // turn order: every living unit by speed, acted ones dimmed
  text('TURN ORDER ▸', 252, 30, 12.5, '#8fb6dd', 'left', '800');
  const order = [...S.units].filter((u) => u.alive).sort((a, b) => b.spd - a.spd || a.name.localeCompare(b.name));
  let x = 348;
  for (const u of order) {
    const c = CLASSES[u.cls];
    ctx.globalAlpha = u.acted && u.team === 'hero' ? 0.38 : 1;
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(x + 15, 30, 15, 0, 7); ctx.fill();
    ctx.strokeStyle = u.id === S.selectedId ? '#ffd60a' : u.team === 'hero' ? '#6db9ff' : '#ff8a7a';
    ctx.lineWidth = u.id === S.selectedId ? 3.4 : 2;
    ctx.stroke();
    text(c.icon, x + 15, 31, 14, '#ffffff', 'center', '800');
    text(u.name.split(' ').pop().slice(0, 6), x + 15, 53, 9.5, '#d7e7f8', 'center', '700');
    ctx.globalAlpha = 1;
    x += 38;
    if (x > 1010) break;
  }
  const phaseLabel = S.phase === 'player' ? `✦ TURN ${S.turn} · YOUR MOVE`
    : S.phase === 'enemy' ? '⚔ ENEMY PHASE'
    : S.phase === 'victory' ? '🏆 VICTORY' : S.phase === 'defeat' ? '💀 DEFEAT' : '✦ MAP CLEAR';
  ctx.fillStyle = S.phase === 'enemy' ? '#8e2f22' : '#1d5c38';
  roundRect(ctx, 1052, 11, 208, 38, 10); ctx.fill();
  text(phaseLabel, 1156, 31, 15.5, '#ffffff', 'center', '800');
}

function addButton(x, y, w, h, label, action, opts = {}) {
  S.buttons.push({ x, y, w, h, label, action, disabled: !!opts.disabled });
  ctx.fillStyle = opts.disabled ? '#33475e' : opts.primary ? '#e8871e' : opts.danger ? '#8e2f22' : '#26507e';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 0.5, opts.size || 15, opts.disabled ? '#8aa3bb' : '#ffffff', 'center', '800');
}

function drawPanel(t) {
  S.buttons = S.buttons.filter((b) => b.overlay);
  ctx.fillStyle = '#1b3049';
  roundRect(ctx, PANEL_X, OY - 8, PANEL_W, ROWS * TILE + 16, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(140,190,240,.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  const px = PANEL_X + 18, pw = PANEL_W - 36;
  let y = OY + 12;
  text(map().name, px, y, 19, '#ffd166', 'left', '800');
  y += 24;
  text(`🎯 ${map().objective}`, px, y, 14.5, '#d7e7f8', 'left', '700');
  const aliveE = enemies().filter((e) => e.alive).length;
  text(`Enemies left: ${aliveE}`, PANEL_X + PANEL_W - 18, y, 14.5, '#ffb3a7', 'right', '800');
  y += 16;
  ctx.strokeStyle = 'rgba(140,190,240,.3)';
  ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px + pw, y); ctx.stroke();
  y += 13;
  text(`✦ SURGE ${S.combo}/100`, px, y + 8, 13, S.combo >= 100 ? '#ffd60a' : '#8fb6dd', 'left', '800');
  ctx.fillStyle = 'rgba(10,20,30,.8)';
  roundRect(ctx, px + 118, y, 140, 15, 7); ctx.fill();
  if (S.combo > 0) {
    ctx.fillStyle = S.combo >= 100 ? '#ffd60a' : '#ff9f43';
    roundRect(ctx, px + 118, y, 140 * S.combo / 100, 15, 7); ctx.fill();
  }
  text(DIFFICULTIES[S.difficulty].name, px + 264, y + 8, 12, '#bcd6f5', 'left', '800');
  addButton(px + pw - 92, y - 4, 92, 24, S.combo >= 100 ? '✦ SURGE [B]' : 'Surge [B]',
    trySurge, { disabled: S.combo < 100 || S.phase !== 'player' || S.busy, primary: S.combo >= 100, size: 12 });
  y += 25;
  const prog = objectiveProgress(map(), S.units, S.turn);
  text(`⚠ Intent: ${intentSummary(S.intents, 1)}`, px, y, 12, '#ffb3a7', 'left', '700');
  y += 16;
  if (S.weather) {
    text(`${S.weather.icon} ${S.weather.name} (changes in ${nextWeatherIn(map(), S.turn)} turn${nextWeatherIn(map(), S.turn) > 1 ? 's' : ''}) · ${S.showThreat ? '⚠ Threat [T] ON' : 'Threat [T]'} · Save [V] Load [L]`,
      px, y, 12, '#ffe9a8', 'left', '700');
    y += 16;
  }
  if (prog.reinforcementTurn) {
    text(`⚠ Reinforcements on turn ${prog.reinforcementTurn} — finish fast or hold the fort.`, px, y, 12, '#ffd9a8', 'left', '700');
    y += 16;
  }

  const hoverUnit = S.hover ? unitAt(S.units, S.hover.x, S.hover.y) : null;
  const focus = hoverUnit || selected() || S.units.find((u) => u.id === S.inspectId && u.alive) || heroes().find((h) => h.alive);
  const u = selected();

  if (focus) y = drawUnitCard(focus, px, y, pw, t);
  y += 6;

  // Forecast: selected hero aiming at a hovered enemy (or vice versa).
  let fc = null, fcA = null, fcD = null;
  if (u && S.mode === 'select' && hoverUnit && hoverUnit.team === 'enemy' && inRange(map(), u, hoverUnit)) {
    fcA = u; fcD = hoverUnit; fc = forecast(map(), S.units, u, hoverUnit, u.x, u.y, S.weather);
  } else if (u && S.mode === 'ability' && S.hover && abilityAimValid(u, S.hover.x, S.hover.y) && u.cls !== 'cleric') {
    const victims = abilityTiles(u, S.hover.x, S.hover.y)
      .map((tile) => unitAt(S.units, tile.x, tile.y)).filter((v) => v && v.team === 'enemy');
    const dmg = u.cls === 'mage' ? 9 : u.cls === 'archer' ? 6 : 8;
    ctx.fillStyle = 'rgba(255,140,0,.16)';
    roundRect(ctx, px, y, pw, 64, 10); ctx.fill();
    ctx.strokeStyle = '#ff9f43'; ctx.lineWidth = 1.8; ctx.stroke();
    text(`✦ ${CLASSES[u.cls].ability.name} — ${dmg} damage, always hits`, px + 12, y + 17, 15, '#ffd9a8', 'left', '800');
    wrap(victims.length ? `Hits: ${victims.map((v) => `${v.name} (${v.hp}→${Math.max(0, v.hp - dmg)} HP)`).join(', ')}` : 'Hits no enemy here — aim again.',
      px + 12, y + 38, pw - 24, 13.5, '#ffffff', 17, '600');
    y += 74;
  }
  if (fc) {
    ctx.fillStyle = 'rgba(255,70,60,.15)';
    roundRect(ctx, px, y, pw, 92, 10); ctx.fill();
    ctx.strokeStyle = '#ff6b5e'; ctx.lineWidth = 1.8; ctx.stroke();
    text(`⚔ FORECAST  ${fcA.name} → ${fcD.name}`, px + 12, y + 16, 15, '#ffc9c2', 'left', '800');
    text(`Damage ${fc.damage}${fc.kills ? '  ☠ LETHAL' : ''}   Hit ${fc.hit}%   Crit ${fc.crit}%`,
      px + 12, y + 40, 16.5, '#ffffff', 'left', '800');
    text(fc.counter ? `Counter: ${fc.counter.damage} dmg at ${fc.counter.hit}% (crit ${fc.counter.crit}%) — strikes back!`
      : 'No counter — safe shot! 🎯', px + 12, y + 62, 13.5, fc.counter ? '#ffd9a8' : '#7bf1a8', 'left', '700');
    if (fc.reasons.length) text(fc.reasons.join(' · '), px + 12, y + 81, 12, '#bcd6f5', 'left', '600');
    y += 102;
  } else if (!(u && S.mode === 'ability')) {
    // Terrain card for the hovered tile + a hint line.
    const tile = S.hover || S.cursor;
    if (tile) {
      const code = map().terrain[tile.y][tile.x];
      const terr = TERRAIN[code];
      ctx.fillStyle = 'rgba(120,190,255,.12)';
      roundRect(ctx, px, y, pw, 58, 10); ctx.fill();
      text(`◆ ${terr.name}`, px + 12, y + 16, 15, '#bfe3ff', 'left', '800');
      text(terr.blurb, px + 12, y + 38, 13.5, '#e6f2ff', 'left', '600');
      y += 68;
    }
  }

  // Action buttons
  const canAct = S.phase === 'player' && !S.busy;
  const bw = (pw - 12) / 2;
  if (u) {
    const ability = CLASSES[u.cls].ability;
    addButton(px, y, bw, 42, u.cd > 0 ? `✦ ${ability.name} (${u.cd})` : `✦ ${ability.name} [Q]`,
      tryAbility, { disabled: !canAct || u.cd > 0, primary: S.mode === 'ability', size: 14 });
    addButton(px + bw + 12, y, bw, 42, '⏳ Wait [W]',
      () => { log(`${u.name} waits.`); finishAction(u); }, { disabled: !canAct });
  } else {
    addButton(px, y, bw, 42, '» Select a hero', () => {}, { disabled: true, size: 14 });
    addButton(px + bw + 12, y, bw, 42, '⇥ Next hero [Tab]', () => {
      const ready = heroes().filter((h) => h.alive && !h.acted);
      if (ready.length) selectUnit(ready[0]);
    }, { disabled: !canAct, size: 14 });
  }
  y += 52;
  addButton(px, y, bw, 42, '⚔ END TURN [E]', endPlayerPhase, { disabled: !canAct, danger: true });
  addButton(px + bw + 12, y, bw, 42, S.help ? '✕ Close help [H]' : '? How to play [H]',
    () => { S.help = !S.help; }, { size: 14 });
  y += 52;
  addButton(px, y, bw, 36, isMuted() ? '♪ Sound off [M]' : '♪ Sound on [M]',
    () => log(toggleMute() ? 'Sound off.' : 'Sound on.'), { size: 13.5 });
  addButton(px + bw + 12, y, bw, 36, '↻ Restart map [R]',
    () => { loadMap(S.mapIndex); log('Map restarted.'); }, { size: 13.5 });
  y += 46;

  // Battle log
  text('» BATTLE LOG', px, y, 12.5, '#8fb6dd', 'left', '800');
  y += 17;
  const lines = S.log.slice(-3);
  for (const line of lines) {
    if (y > OY + ROWS * TILE - 24) break;
    y = wrap(line, px, y, pw, 13, '#d7e7f8', 17, '500');
  }
}

function drawUnitCard(u, px, y, pw, t) {
  const c = CLASSES[u.cls];
  ctx.fillStyle = 'rgba(255,255,255,.07)';
  roundRect(ctx, px, y, pw, 134, 10); ctx.fill();
  ctx.strokeStyle = u.team === 'hero' ? 'rgba(109,185,255,.6)' : 'rgba(255,138,122,.6)';
  ctx.lineWidth = 1.8; ctx.stroke();
  // portrait box
  ctx.fillStyle = 'rgba(20,40,30,.55)';
  roundRect(ctx, px + 10, y + 10, 86, 114, 9); ctx.fill();
  drawUnit(ctx, { ...u, acted: false, shake: 0, flash: 0 }, px + 53, y + 64, 76, t, { hpBar: false, still: true });
  const tx = px + 108;
  text(`${c.icon} ${u.name}`, tx, y + 20, 19, '#ffffff', 'left', '800');
  text(`${u.promoted ? '👑 ' + u.promotionTitle : c.title} · Lv ${u.level}${u.team === 'hero' ? ` · XP ${u.xp}/100` : ''}${statusLabel(u) ? ' · ' + statusLabel(u) : ''}`, tx, y + 42, 13, '#bcd6f5', 'left', '600');
  // HP bar
  const hpW = pw - 128;
  ctx.fillStyle = 'rgba(10,20,30,.8)';
  roundRect(ctx, tx, y + 54, hpW, 15, 6); ctx.fill();
  const frac = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = frac > 0.5 ? '#37d67a' : frac > 0.25 ? '#ffb703' : '#ef476f';
  if (frac > 0) { roundRect(ctx, tx, y + 54, hpW * frac, 15, 6); ctx.fill(); }
  text(`HP ${u.hp}/${u.maxHp}`, tx + hpW / 2, y + 62, 12.5, '#ffffff', 'center', '800');
  const [lo, hi] = rangeOf(map(), u);
  text(`ATK ${u.atk}   DEF ${u.def}${u.guardTurns ? '+5🛡' : ''}   SPD ${u.spd}   SKL ${u.skl}   MOV ${u.move}   RNG ${lo}–${hi}`,
    tx, y + 84, 13, '#ffe9a8', 'left', '800');
  wrap(u.team === 'hero'
    ? `✦ ${c.ability.name}${u.cd > 0 ? ` (ready in ${u.cd})` : ' READY'} — ${c.ability.desc}`
    : c.blurb, tx, y + 103, pw - 118, 12.5, '#d7e7f8', 16, '600');
  return y + 142;
}

function drawBottomBar() {
  ctx.fillStyle = '#17283a';
  ctx.fillRect(0, H - 56, W, 56);
  const hint = S.phase !== 'player'
    ? 'Watch the enemy move… then plan your counterattack.'
    : S.mode === 'ability'
      ? '✦ Ability aim: orange tiles are valid targets — the shape preview shows exactly who gets hit. Esc cancels.'
      : selected()
        ? `${selected().name} selected: blue = move (number = cost), red = attack range, white dots = path. Hover an enemy for the forecast, then click to strike.`
        : 'Click a hero (or press 1–5 / Tab). Blue tiles = movement, red zone = attack range. Forest & hills protect you — check the forecast before striking!';
  wrap(hint, 24, H - 40, 900, 14.5, '#e6f2ff', 19, '600');
  text(`Map ${S.mapIndex + 1}/${MAPS.length} · ${S.weather ? S.weather.icon + ' ' + S.weather.name : ''} · Kills ${S.kills} · Surge ${S.combo}/100`, W - 24, H - 28, 14, '#8fb6dd', 'right', '700');
}

function drawBanner(now) {
  if (!S.banner || now > S.bannerUntil) return;
  const remain = (S.bannerUntil - now) / 1000;
  ctx.globalAlpha = clamp(remain, 0, 1);
  ctx.fillStyle = 'rgba(15,28,42,.82)';
  const w = Math.min(760, 90 + S.banner.length * 17);
  roundRect(ctx, OX + (COLS * TILE - w) / 2, OY + 14, w, 68, 16); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4; ctx.stroke();
  text(S.banner, OX + COLS * TILE / 2, OY + 49, 27, '#ffd166', 'center', '800');
  ctx.globalAlpha = 1;
}

function drawOverlay(t) {
  if (S.help) {
    ctx.fillStyle = 'rgba(10,20,32,.88)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#1b3049';
    roundRect(ctx, 240, 44, 800, 632, 18); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4; ctx.stroke();
    text('✦ HOW TO PLAY — LENTERA BANNER', W / 2, 80, 27, '#ffd166', 'center', '800');
    const lines = [
      ['Goal', 'Win all 5 maps: bridge, ambush, Ember Gate, Lanternfall Keep, Dawn of the First Lantern. Boss maps end when the boss falls.'],
      ['Your turn', 'Each hero acts once: move (blue tiles), then attack (red reticle), use an ability ✦, or Wait. End Turn [E] when done.'],
      ['Forecast', 'Hover an enemy before striking: damage, hit %, crit %, and whether they counter. No surprises.'],
      ['Terrain', 'Pinewood +1 DEF & −20% to be hit · Ember Hill +2 DEF & +1 range · Lantern Fort +3 DEF & heals · River blocks, bridge crosses.'],
      ['Abilities', 'Bram Shield Wall guards allies · Sinta Sky Volley 3×3 · Laras Ember Nova cross · Tio Mend heals 14 · Dimas Piercing Charge hits a line.'],
      ['Combos', 'Shield Wall + forest makes Bram nearly untouchable. Nova/Volley soften groups, Lancer finishes, Cleric keeps everyone standing.'],
      ['Flank & status', 'An ally beside your target = flanking (+2 dmg, +10% hit). Hills give high ground. Fire burns, Sky Volley roots, Mend cleanses + shields.'],
      ['Intent & surge', 'Red arrows telegraph exactly who each raider will strike — move them out of reach! Hits charge Banner Surge [B]: heal, shield, refresh abilities. Reinforcements are announced by turn.'],
      ['Enemy AI', 'Raiders focus your wounded and fragile heroes, take flanks, spread burn, prefer cover, and avoid shielded heroes and bad counters.'],
      ['Weather & threat', 'Weather turns every 2 turns: Dawn Clear heroes +5% hit · Lantern Mist ranged −12% · Ember Rain magic +2 & burn 3 · Ash Wind arrows −15%, charges +2. Press T: purple = every tile raiders can strike next phase. Adjacent allies bond: +5% hit, +3% crit. Ember Vents erupt for 3 — never camp on one.'],
      ['Keys', 'Arrows + Enter · 1–5 select · Tab next · Q ability · B surge · T threat · V save · L load · G difficulty · W wait · E end turn · Esc undo · H help · M mute · R restart. Heroes promote at level 3.'],
    ];
    let y = 116;
    for (const [head, body] of lines) {
      text(head, 292, y, 16, '#ffd166', 'left', '800');
      y = wrap(body, 430, y, 560, 14.5, '#e6f2ff', 19, '500') + 7;
    }
    addButton(W / 2 - 110, 618, 220, 42, '▶ Back to battle [H]', () => { S.help = false; }, { primary: true });
    S.buttons[S.buttons.length - 1].overlay = true;
    return;
  }
  if (S.phase === 'mapclear' || S.phase === 'victory' || S.phase === 'defeat') {
    ctx.fillStyle = 'rgba(10,20,32,.62)';
    ctx.fillRect(0, 60, W, H - 116);
    const cx = W / 2;
    ctx.fillStyle = '#1b3049';
    roundRect(ctx, cx - 330, 150, 660, 400, 20); ctx.fill();
    ctx.strokeStyle = S.phase === 'defeat' ? '#ff6b5e' : '#ffd166'; ctx.lineWidth = 3; ctx.stroke();
    drawLantern(ctx, cx - 250, 185, t);
    drawLantern(ctx, cx + 250, 185, t + 2);
    if (S.phase === 'defeat') {
      text('💀 THE LANTERNS GO DARK', cx, 222, 34, '#ff8a7a', 'center', '800');
      wrap('Your heroes have fallen — but every defeat teaches the map. Hold the forest and hills, '
        + 'check every forecast, and never let Sinta or Laras be caught in melee.',
        cx - 270, 272, 540, 16, '#e6f2ff', 23);
      addButton(cx - 130, 420, 260, 52, '↻ Retry this map', () => loadMap(S.mapIndex), { primary: true, size: 17 });
    } else {
      const alive = heroes().filter((h) => h.alive).length;
      const stars = S.phase === 'victory' ? (alive >= 5 ? 3 : alive >= 3 ? 2 : 1) : 0;
      text(S.phase === 'victory' ? '🏆 THE BANNER FLIES AGAIN!' : '✦ MAP CLEAR!', cx, 222, 34, '#ffd166', 'center', '800');
      if (stars) text('★'.repeat(stars) + '☆'.repeat(3 - stars), cx, 268, 40, '#ffd60a', 'center', '800');
      const rating = battleRating({ heroesAlive: alive, turns: S.totalTurns, kills: S.kills, difficultyIndex: S.difficulty });
      text(`Turns: ${S.totalTurns}  Heroes: ${alive}/5  Defeated: ${S.kills}  Rating: ${rating.title} (${rating.score})`,
        cx, stars ? 312 : 282, 17, '#e6f2ff', 'center', '700');
      const roster = heroes().map((h) => `${h.name} Lv${h.level}`).join(' · ');
      text(roster, cx, (stars ? 312 : 282) + 34, 15, '#bcd6f5', 'center', '600');
      if (S.phase === 'mapclear') {
        text('Heroes keep their levels and heal before the next map.', cx, 392, 15, '#7bf1a8', 'center', '600');
        addButton(cx - 150, 424, 300, 52, `▶ ${MAPS[S.mapIndex + 1].name.split('·')[1].trim()} →`,
          () => loadMap(S.mapIndex + 1, heroes()), { primary: true, size: 17 });
      } else {
        wrap('The Cinder Sovereign is defeated, the First Lantern burns again, and every lantern along the bridge '
          + 'burns bright again. Thank you for playing Lentera Banner!', cx - 270, 372, 540, 16, '#e6f2ff', 23);
        addButton(cx - 140, 458, 280, 52, '↻ Play campaign again',
          () => { S.kills = 0; S.heroesLost = 0; loadMap(0); }, { primary: true, size: 17 });
      }
    }
    S.buttons[S.buttons.length - 1].overlay = true;
  }
}

// --- Screenshot staging (?shot=cover|ability|boss|victory) ------------------
function stageShot(name) {
  const place = (id, x, y, hp) => {
    const u = S.units.find((v) => v.id === id);
    if (u) { u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp; }
    return u;
  };
  if (name === 'cover') {
    loadMap(0);
    S.turn = 3;
    place('bram', 5, 4); place('sinta', 4, 2); place('laras', 3, 5, 15);
    place('tio', 4, 6); place('dimas', 5, 3, 21);
    place('e0-0', 7, 4, 24); place('e0-1', 8, 3); place('e0-2', 9, 5);
    place('e0-3', 8, 6, 18); place('e0-4', 8, 2); place('e0-5', 10, 4);
    S.units.find((u) => u.id === 'bram').guardTurns = 1;
    const bramC = S.units.find((u) => u.id === 'bram');
    bramC.level = 3; applyPromotion(bramC); applyStatus(bramC, 'shield', 2);
    applyStatus(S.units.find((u) => u.id === 'e0-0'), 'burn', 2);
    S.combo = 72;
    S.showThreat = true;
    S.weather = weatherFor(map(), 3);
    const sinta = S.units.find((u) => u.id === 'sinta');
    sinta.level = 2;
    selectUnit(sinta);
    S.hover = { x: 8, y: 2 }; S.cursor = S.hover; // forecast vs cutthroat in range
    S.banner = ''; S.log = [
      '👑 Bram promoted to Banner Paladin — Shield Wall guards the bridge.',
      '⚠ Intent arrows show who raiders strike next — reposition!',
      'Surge 72/100: one crit charges Banner Surge [B].',
    ];
  } else if (name === 'ability') {
    loadMap(1);
    S.turn = 2;
    place('bram', 5, 5); place('sinta', 4, 6); place('laras', 5, 4);
    place('tio', 6, 6); place('dimas', 7, 5, 19);
    place('e1-4', 5, 2, 26); place('e1-5', 6, 2); place('e1-6', 4, 3, 22);
    place('e1-7', 7, 3); place('e1-2', 3, 4); place('e1-3', 8, 4);
    const laras = S.units.find((u) => u.id === 'laras');
    laras.level = 3; applyPromotion(laras);
    applyStatus(S.units.find((u) => u.id === 'e1-4'), 'burn', 2);
    applyStatus(S.units.find((u) => u.id === 'e1-6'), 'root', 1);
    S.combo = 100;
    selectUnit(laras);
    S.mode = 'ability';
    S.hover = { x: 5, y: 2 }; S.cursor = S.hover;
    S.banner = '';
    S.log = [
      '👑 Ember Archmage Laras aims Ember Nova — cross catches three.',
      '🔥 Ghor burns, 🌿 rooted raider cannot flee the blast.',
      '✦ Banner Surge READY [B] — reinforcements arrive turn 3!',
    ];
  } else if (name === 'boss') {
    loadMap(4);
    S.turn = 5; S.phase = 'player'; S.combo = 100;
    S.weather = { id: 'ember', icon: '🌋', name: 'Ember Rain', blurb: 'Magic +2 damage, burn ticks for 3.' };
    S.showThreat = true;
    place('bram', 5, 2, 24); place('sinta', 3, 2); place('laras', 3, 5, 14);
    place('tio', 4, 6); place('dimas', 5, 5, 18);
    const bram = S.units.find((u) => u.id === 'bram');
    bram.guardTurns = 1; bram.level = 4; applyPromotion(bram); applyStatus(bram, 'shield', 2);
    heroes().forEach((h) => { if (h.level < 3) h.level = 3; applyPromotion(h); });
    place('e4-0', 6, 2, 49); place('e4-3', 6, 4, 16); place('e4-4', 8, 2);
    place('e4-5', 8, 5); place('e4-6', 7, 5, 11); place('e4-1', 8, 1); place('e4-2', 9, 6);
    applyStatus(S.units.find((u) => u.id === 'e4-0'), 'burn', 2);
    S.units.find((u) => u.id === 'e4-7').alive = false;
    selectUnit(bram);
    S.hover = { x: 6, y: 2 }; S.cursor = S.hover;
    S.banner = '';
    S.log = [
      'Map 5: 🌋 Ember Rain — magic +2, burn ticks 3. Sovereign burns!',
      '⚠ Purple [T] = every tile raiders can strike. Bonded Bram holds.',
      '✦ Surge READY [B]. Flank her: +2 dmg, +10% hit. Take the First Lantern!',
    ];
  } else if (name === 'victory') {
    loadMap(4);
    S.turn = 8; S.totalTurns = 31; S.kills = 39; S.combo = 64;
    place('bram', 5, 3, 17); place('sinta', 4, 2); place('laras', 4, 5, 11);
    place('tio', 5, 6); place('dimas', 6, 4, 14);
    for (const e of enemies()) e.alive = false;
    heroes().forEach((h, i) => { h.level = 3 + (i % 3); applyPromotion(h); });
    S.phase = 'victory';
    S.banner = '';
    S.log = ['The Cinder Sovereign falls. All 5 maps clear — First Lantern relit! ✦'];
  }
  refreshIntents();
  window.__shotReady = true;
}

// --- Main loop ---------------------------------------------------------------
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const t = now / 1000;
  // smooth unit movement + decay flashes
  for (const u of S.units) {
    const wp = u.path && u.path.length ? u.path[0] : { x: u.x, y: u.y };
    u.px += (wp.x - u.px) * Math.min(1, dt * 10);
    u.py += (wp.y - u.py) * Math.min(1, dt * 10);
    if (Math.abs(wp.x - u.px) < 0.06 && Math.abs(wp.y - u.py) < 0.06) {
      u.px = wp.x; u.py = wp.y;
      if (u.path && u.path.length) u.path.shift();
    }
    u.flash = Math.max(0, u.flash - dt * 2.6);
    u.shake = Math.max(0, u.shake - dt * 2.2);
  }
  S.particles = S.particles.filter((p) => p.life > 0);
  for (const p of S.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= p.decay * dt;
  }
  S.floaters = S.floaters.filter((f) => now - f.born < 1900);

  // sky backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#274b63'); sky.addColorStop(0.5, '#1d3a4a'); sky.addColorStop(1, '#17283a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  S.buttons = [];
  drawTopBar(t);
  drawBoard(t);
  drawPanel(t);
  drawBottomBar();
  drawBanner(now);
  drawOverlay(t);
  requestAnimationFrame(frame);
}

const shot = params.get('shot');
if (shot) stageShot(shot);
else {
  loadMap(0);
  log('Click a hero to see movement (blue) and attack range (red). Hover an enemy for the forecast.');
}
requestAnimationFrame(frame);
