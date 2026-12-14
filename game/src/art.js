// Lentera Banner — all art is canvas paths: bright readable terrain and
// units whose class you can tell from the silhouette alone.

import { CLASSES } from './data.js';

// Deterministic per-tile decoration so the board never flickers.
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function textVent(ctx, x, y) {
  ctx.fillStyle = '#ffd60a'; ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('⚠', x, y);
}

export function drawTerrain(ctx, code, px, py, size, x, y, t) {
  const checker = (x + y) % 2 === 0;
  let base = checker ? '#8fd06a' : '#82c45e';
  if (code === 'w') base = checker ? '#3f9fd8' : '#3792cc';
  if (code === 's') base = checker ? '#e8cf9a' : '#dfc389';
  if (code === 'h') base = checker ? '#a8c86a' : '#9cbb5e';
  if (code === 'f') base = checker ? '#6db457' : '#63a94f';
  ctx.fillStyle = base;
  ctx.fillRect(px, py, size, size);

  const r1 = hash(x, y), r2 = hash(y + 40, x + 9);
  if (code === '.' || code === 'r') {
    // grass tufts + occasional flower
    ctx.strokeStyle = 'rgba(46,110,40,.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const gx = px + 10 + hash(x * 3 + i, y) * (size - 20);
      const gy = py + size - 8 - hash(x, y * 3 + i) * 14;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 8);
      ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 6, gy - 9); ctx.stroke();
    }
    if (r1 > 0.72) {
      ctx.fillStyle = r1 > 0.86 ? '#ff8fab' : '#fff3b0';
      const fx = px + 12 + r2 * (size - 24), fy = py + 12 + r1 * (size - 24);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 4, fy + Math.sin(a) * 4, 3.4, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#f4a261';
      ctx.beginPath(); ctx.arc(fx, fy, 3, 0, 7); ctx.fill();
    }
  }
  if (code === 'r') { // lantern road: packed earth + paper lanterns on posts
    ctx.fillStyle = '#d9b878';
    ctx.fillRect(px, py + size * 0.22, size, size * 0.56);
    ctx.fillStyle = 'rgba(160,120,60,.5)';
    ctx.fillRect(px, py + size * 0.22, size, 3);
    ctx.fillRect(px, py + size * 0.78 - 3, size, 3);
    if ((x + y) % 2 === 0) drawLantern(ctx, px + size - 13, py + 8, t + x);
  }
  if (code === 'f') { // pinewood: two layered pines
    drawPine(ctx, px + size * 0.34, py + size * 0.82, size * 0.62);
    drawPine(ctx, px + size * 0.68, py + size * 0.7, size * 0.48);
  }
  if (code === 'h') { // ember hill: warm rocky peak + flag
    ctx.fillStyle = '#a9805a';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + size - 6); ctx.lineTo(px + size / 2, py + 8); ctx.lineTo(px + size - 6, py + size - 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c4a06e';
    ctx.beginPath();
    ctx.moveTo(px + size / 2, py + 8); ctx.lineTo(px + size - 6, py + size - 6); ctx.lineTo(px + size / 2, py + size - 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(px + size / 2, py + 8); ctx.lineTo(px + size / 2, py - 2); ctx.stroke();
    ctx.fillStyle = '#ff7847';
    ctx.beginPath();
    ctx.moveTo(px + size / 2, py - 2); ctx.lineTo(px + size / 2 + 13, py + 2); ctx.lineTo(px + size / 2, py + 7);
    ctx.closePath(); ctx.fill();
  }
  if (code === 'w') { // river with moving wavelets
    ctx.strokeStyle = 'rgba(255,255,255,.65)';
    ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * (size / 3) + Math.sin(t * 1.6 + x + i * 2) * 2;
      const wx = px + 8 + ((r1 * 20 + i * 13) % 18);
      ctx.beginPath();
      ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 9, wy - 5, wx + 18, wy);
      ctx.quadraticCurveTo(wx + 27, wy + 5, wx + 36, wy);
      ctx.stroke();
    }
  }
  if (code === 'b') { // stone bridge planks over water
    ctx.fillStyle = '#3792cc'; ctx.fillRect(px, py, size, size);
    ctx.fillStyle = '#c49a63'; ctx.fillRect(px, py + 7, size, size - 14);
    ctx.fillStyle = '#966f3e';
    for (let i = 0; i < 4; i++) ctx.fillRect(px, py + 10 + i * ((size - 20) / 4), size, 3);
    ctx.fillStyle = '#7a5a30';
    ctx.fillRect(px, py + 4, size, 5); ctx.fillRect(px, py + size - 9, size, 5);
  }
  if (code === 'F') { // lantern fort: stone walls, red roof, glowing lantern
    ctx.fillStyle = '#cbb9a0'; ctx.fillRect(px + 5, py + 16, size - 10, size - 20);
    ctx.fillStyle = '#b39d7d';
    for (let i = 0; i < 3; i++) ctx.fillRect(px + 8 + i * ((size - 16) / 3), py + 10, 12, 12);
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.moveTo(px + 2, py + 18); ctx.lineTo(px + size / 2, py + 2); ctx.lineTo(px + size - 2, py + 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a4632'; ctx.fillRect(px + size / 2 - 7, py + size - 24, 14, 20);
    drawLantern(ctx, px + size - 14, py + 20, t + y * 2);
  }
  if (code === 'x') { // ember vent: cracked black rock, glowing fissures
    ctx.fillStyle = '#4a3a34'; ctx.fillRect(px, py, size, size);
    ctx.strokeStyle = '#ff6b35'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    const glow = 0.65 + Math.sin(t * 3 + x * 2 + y) * 0.35;
    ctx.globalAlpha = glow;
    ctx.beginPath();
    ctx.moveTo(px + 10, py + size - 12); ctx.lineTo(px + size * 0.42, py + size * 0.55);
    ctx.lineTo(px + size * 0.55, py + size * 0.72); ctx.lineTo(px + size - 12, py + 14);
    ctx.moveTo(px + size * 0.42, py + size * 0.55); ctx.lineTo(px + 16, py + 16);
    ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.arc(px + size * 0.42, py + size * 0.55, 4.5, 0, 7); ctx.fill();
    textVent(ctx, px + size - 11, py + 12);
  }
  if (code === 's') {
    ctx.fillStyle = 'rgba(170,130,70,.55)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(px + 8 + hash(x + i, y * 2) * (size - 16), py + 8 + hash(x * 2, y + i) * (size - 16), 2.4, 0, 7);
      ctx.fill();
    }
  }
  const shade = ctx.createLinearGradient(px, py, px, py + size);
  shade.addColorStop(0, 'rgba(255,255,230,.14)');
  shade.addColorStop(0.55, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(20,50,25,.16)');
  ctx.fillStyle = shade;
  ctx.fillRect(px, py, size, size);
  ctx.strokeStyle = 'rgba(30,70,35,.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
}

function drawPine(ctx, cx, baseY, h) {
  ctx.fillStyle = '#7a4a21';
  ctx.fillRect(cx - 3, baseY - h * 0.18, 6, h * 0.18);
  const layers = [['#1f6b3a', 0.52, 0.16], ['#27854a', 0.4, 0.42], ['#31a35c', 0.27, 0.68]];
  for (const [color, w, lift] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - h * w, baseY - h * lift);
    ctx.lineTo(cx, baseY - h * (lift + 0.42));
    ctx.lineTo(cx + h * w, baseY - h * lift);
    ctx.closePath(); ctx.fill();
  }
}

export function drawLantern(ctx, cx, topY, t) {
  const sway = Math.sin(t * 2) * 1.6;
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, topY); ctx.lineTo(cx + sway, topY + 7); ctx.stroke();
  const glow = ctx.createRadialGradient(cx + sway, topY + 15, 2, cx + sway, topY + 15, 20);
  glow.addColorStop(0, 'rgba(255,205,90,.75)');
  glow.addColorStop(1, 'rgba(255,205,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx + sway, topY + 15, 20, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffb703';
  ctx.beginPath(); ctx.ellipse(cx + sway, topY + 15, 7, 9, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c77d0a'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.ellipse(cx + sway, topY + 15, 7, 9, 0, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + sway - 7, topY + 15); ctx.lineTo(cx + sway + 7, topY + 15); ctx.stroke();
}

// One unit figure centred at (cx, cy), `s` = tile size. `opts`: selected,
// acted (greyed), boss scale, facing. Distinct silhouette per class.
export function drawUnit(ctx, unit, cx, cy, s, t, opts = {}) {
  const c = CLASSES[unit.cls];
  const boss = unit.cls === 'warden' || unit.cls === 'keeper';
  const scale = (boss ? 1.28 : 1) * (opts.scale || 1);
  const bob = unit.alive && !opts.still ? Math.sin(t * 3 + unit.x * 1.7 + unit.y) * 1.6 : 0;
  const shakeX = unit.shake > 0 ? Math.sin(t * 55) * 3 * unit.shake : 0;
  ctx.save();
  ctx.translate(cx + shakeX, cy + bob);
  ctx.scale(scale, scale);
  if (unit.acted && unit.team === 'hero' && opts.dimActed) ctx.globalAlpha = 0.55;

  // ground shadow + team ring
  ctx.fillStyle = 'rgba(20,40,20,.30)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.36, s * 0.3, s * 0.1, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.team === 'hero' ? '#1f7ae0' : '#e03a2f';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.ellipse(0, s * 0.36, s * 0.32, s * 0.11, 0, 0, 7); ctx.stroke();
  if (opts.selected) {
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3.6;
    ctx.setLineDash([7, 5]); ctx.lineDashOffset = -t * 26;
    ctx.beginPath(); ctx.ellipse(0, s * 0.36, s * 0.4, s * 0.15, 0, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }

  const skin = unit.team === 'hero' ? '#f2c79b' : '#d9a06b';
  const body = c.color, accent = c.accent;
  const u = s / 64; // unit scale factor
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  if (unit.cls === 'lancer') { ctx.save(); ctx.translate(0, 3 * u); drawHorse(ctx, u * 1.18, body, accent); ctx.restore(); }

  // legs / robe
  if (['mage', 'cleric', 'shaman'].includes(unit.cls)) {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-11 * u, 22 * u); ctx.lineTo(-7 * u, -6 * u); ctx.lineTo(7 * u, -6 * u); ctx.lineTo(11 * u, 22 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = accent; ctx.fillRect(-11 * u, 17 * u, 22 * u, 4 * u);
  } else if (unit.cls !== 'lancer') {
    ctx.strokeStyle = '#3d4451'; ctx.lineWidth = 6.5 * u;
    ctx.beginPath(); ctx.moveTo(-5 * u, 6 * u); ctx.lineTo(-7 * u, 21 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5 * u, 6 * u); ctx.lineTo(8 * u, 21 * u); ctx.stroke();
    // torso armour / tunic
    ctx.fillStyle = body;
    roundRect(ctx, -11 * u, -13 * u, 22 * u, 21 * u, 6 * u); ctx.fill();
    ctx.fillStyle = accent; ctx.fillRect(-11 * u, 2 * u, 22 * u, 4 * u);
  } else {
    // rider torso above the horse
    ctx.fillStyle = body;
    roundRect(ctx, -10 * u, -26 * u, 20 * u, 20 * u, 6 * u); ctx.fill();
    ctx.fillStyle = accent; ctx.fillRect(-10 * u, -11 * u, 20 * u, 4 * u);
  }

  // head
  const headY = unit.cls === 'lancer' ? -35 * u : -22 * u;
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, headY, 9.5 * u, 0, 7); ctx.fill();
  // eyes
  ctx.fillStyle = '#26303a';
  ctx.beginPath(); ctx.arc(-3.4 * u, headY + 0.5 * u, 1.5 * u, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(3.4 * u, headY + 0.5 * u, 1.5 * u, 0, 7); ctx.fill();
  if (unit.team === 'enemy') { // angry brows
    ctx.strokeStyle = '#26303a'; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.moveTo(-6 * u, headY - 4 * u); ctx.lineTo(-1.5 * u, headY - 2 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6 * u, headY - 4 * u); ctx.lineTo(1.5 * u, headY - 2 * u); ctx.stroke();
  }

  drawClassGear(ctx, unit.cls, u, body, accent, headY, t);
  if (unit.promoted) { // level-3 promotion crown, visible at a glance
    ctx.fillStyle = '#ffd60a';
    const cy2 = headY - 17 * u;
    ctx.beginPath();
    ctx.moveTo(-9 * u, cy2 + 5 * u); ctx.lineTo(-9 * u, cy2 - 3 * u); ctx.lineTo(-4 * u, cy2 + 1 * u);
    ctx.lineTo(0, cy2 - 6 * u); ctx.lineTo(4 * u, cy2 + 1 * u); ctx.lineTo(9 * u, cy2 - 3 * u);
    ctx.lineTo(9 * u, cy2 + 5 * u); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c77d0a'; ctx.lineWidth = 1.4 * u; ctx.stroke();
  }
  if (unit.status && unit.status.shield > 0) { // shield bubble
    ctx.strokeStyle = 'rgba(120,200,255,.85)'; ctx.lineWidth = 2.4 * u;
    ctx.setLineDash([6 * u, 4 * u]); ctx.lineDashOffset = -t * 18;
    ctx.beginPath(); ctx.arc(0, -6 * u, 27 * u, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (unit.status && unit.status.burn > 0) { // licking flames
    for (let i = 0; i < 3; i++) {
      const fx = (-12 + i * 12) * u, fh = (10 + Math.sin(t * 9 + i * 2.1) * 4) * u;
      ctx.fillStyle = i % 2 ? '#ff7847' : '#ffb703';
      ctx.beginPath();
      ctx.moveTo(fx - 5 * u, 20 * u);
      ctx.quadraticCurveTo(fx, 20 * u - fh, fx + 5 * u, 20 * u);
      ctx.closePath(); ctx.fill();
    }
  }

  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, -6 * u, 24 * u, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // HP bar + level pips (not scaled by boss size, always readable)
  if (opts.hpBar !== false && unit.alive) {
    const w = s * 0.72, h = 7;
    const bx = cx - w / 2, by = cy + s * 0.42;
    ctx.fillStyle = 'rgba(15,25,35,.78)';
    roundRect(ctx, bx - 1.5, by - 1.5, w + 3, h + 3, 4); ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#37d67a' : frac > 0.25 ? '#ffb703' : '#ef476f';
    if (frac > 0) { roundRect(ctx, bx, by, w * frac, h, 3); ctx.fill(); }
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(s * 0.19)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(unit.hp), cx, by + h / 2 + 0.5);
  }
}

function drawHorse(ctx, u, body, accent) {
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath(); ctx.ellipse(0, 8 * u, 21 * u, 11 * u, 0, 0, 7); ctx.fill(); // barrel
  ctx.beginPath(); // neck + head
  ctx.moveTo(13 * u, 2 * u); ctx.lineTo(24 * u, -12 * u); ctx.lineTo(31 * u, -7 * u);
  ctx.lineTo(24 * u, 4 * u); ctx.lineTo(16 * u, 10 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5f3c1e'; // mane + tail
  ctx.beginPath();
  ctx.moveTo(12 * u, -2 * u); ctx.lineTo(22 * u, -14 * u); ctx.lineTo(18 * u, 2 * u); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-20 * u, 0); ctx.quadraticCurveTo(-30 * u, 10 * u, -25 * u, 22 * u);
  ctx.lineTo(-18 * u, 12 * u); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#754c28'; ctx.lineWidth = 5.5 * u; // legs
  for (const lx of [-14, -7, 9, 16]) {
    ctx.beginPath(); ctx.moveTo(lx * u, 15 * u); ctx.lineTo((lx + (lx < 0 ? -2 : 2)) * u, 27 * u); ctx.stroke();
  }
  ctx.fillStyle = body; // saddle blanket
  roundRect(ctx, -11 * u, -4 * u, 22 * u, 12 * u, 4 * u); ctx.fill();
  ctx.fillStyle = accent; ctx.fillRect(-11 * u, 4 * u, 22 * u, 3.5 * u);
  ctx.fillStyle = '#26303a';
  ctx.beginPath(); ctx.arc(25 * u, -8 * u, 1.8 * u, 0, 7); ctx.fill();
}

function drawClassGear(ctx, cls, u, body, accent, headY, t) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (cls === 'knight') {
    // plumed helmet + tower shield + sword
    ctx.fillStyle = '#c7d2dd';
    ctx.beginPath(); ctx.arc(0, headY - 2 * u, 10.5 * u, Math.PI, 0); ctx.fill();
    ctx.fillRect(-10.5 * u, headY - 3 * u, 21 * u, 4 * u);
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(-3 * u, headY - 12 * u); ctx.quadraticCurveTo(8 * u, headY - 17 * u, 12 * u, headY - 9 * u);
    ctx.quadraticCurveTo(4 * u, headY - 8 * u, -3 * u, headY - 8 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = body; // shield
    ctx.beginPath();
    ctx.moveTo(-22 * u, -12 * u); ctx.lineTo(-9 * u, -12 * u); ctx.lineTo(-9 * u, 6 * u);
    ctx.quadraticCurveTo(-15 * u, 16 * u, -22 * u, 6 * u); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = 2.6 * u; ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(-15.5 * u, -2 * u, 4 * u, 0, 7); ctx.fill();
    drawSword(ctx, 15 * u, -4 * u, u, -0.5);
  } else if (cls === 'archer' || cls === 'ashbow') {
    // hood + big bow with arrow nocked
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, headY - 1 * u, 11.5 * u, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-11 * u, headY - 2 * u); ctx.lineTo(-8 * u, headY + 9 * u); ctx.lineTo(-3 * u, headY + 4 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3.6 * u;
    ctx.beginPath(); ctx.arc(16 * u, -8 * u, 17 * u, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.6 * u;
    const bx = 16 * u + Math.cos(1.25) * 17 * u;
    ctx.beginPath();
    ctx.moveTo(bx, -8 * u - Math.sin(1.25) * 17 * u);
    ctx.lineTo(10 * u, -8 * u);
    ctx.lineTo(bx, -8 * u + Math.sin(1.25) * 17 * u);
    ctx.stroke();
    ctx.strokeStyle = '#d9c8a9'; ctx.lineWidth = 2.4 * u;
    ctx.beginPath(); ctx.moveTo(6 * u, -8 * u); ctx.lineTo(30 * u, -8 * u); ctx.stroke();
    ctx.fillStyle = '#e8edf2';
    ctx.beginPath();
    ctx.moveTo(30 * u, -11 * u); ctx.lineTo(36 * u, -8 * u); ctx.lineTo(30 * u, -5 * u);
    ctx.closePath(); ctx.fill();
  } else if (cls === 'mage') {
    // tall pointed hat + staff with ember orb
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-13 * u, headY - 4 * u); ctx.lineTo(3 * u, headY - 30 * u); ctx.lineTo(11 * u, headY - 4 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = accent; ctx.fillRect(-12 * u, headY - 7 * u, 24 * u, 4.5 * u);
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3.6 * u;
    ctx.beginPath(); ctx.moveTo(17 * u, 20 * u); ctx.lineTo(15 * u, -26 * u); ctx.stroke();
    const pulse = 1 + Math.sin(t * 5) * 0.14;
    const glow = ctx.createRadialGradient(15 * u, -30 * u, 1, 15 * u, -30 * u, 15 * u * pulse);
    glow.addColorStop(0, 'rgba(255,180,80,.95)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(15 * u, -30 * u, 15 * u * pulse, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath(); ctx.arc(15 * u, -30 * u, 6 * u * pulse, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(13 * u, -32 * u, 2.2 * u, 0, 7); ctx.fill();
  } else if (cls === 'cleric') {
    // halo + sun staff + white-gold robe trim
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3.2 * u;
    ctx.beginPath(); ctx.ellipse(0, headY - 14 * u, 9 * u, 3.4 * u, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath(); ctx.arc(0, headY - 3 * u, 10 * u, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#b08954'; ctx.lineWidth = 3.4 * u;
    ctx.beginPath(); ctx.moveTo(-16 * u, 20 * u); ctx.lineTo(-15 * u, -22 * u); ctx.stroke();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.arc(-15 * u, -27 * u, 7 * u, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2.6 * u;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + t * 0.7;
      ctx.beginPath();
      ctx.moveTo(-15 * u + Math.cos(a) * 9 * u, -27 * u + Math.sin(a) * 9 * u);
      ctx.lineTo(-15 * u + Math.cos(a) * 13 * u, -27 * u + Math.sin(a) * 13 * u);
      ctx.stroke();
    }
    ctx.fillStyle = '#e63946'; // red cross on chest
    ctx.fillRect(-2 * u, -8 * u, 4 * u, 12 * u);
    ctx.fillRect(-6 * u, -4 * u, 12 * u, 4 * u);
  } else if (cls === 'lancer') {
    // winged helm + long lance with pennant
    ctx.fillStyle = '#c7d2dd';
    ctx.beginPath(); ctx.arc(0, headY - 2 * u, 10.5 * u, Math.PI, 0); ctx.fill();
    ctx.fillStyle = accent;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 8 * u, headY - 8 * u);
      ctx.quadraticCurveTo(dir * 20 * u, headY - 16 * u, dir * 22 * u, headY - 6 * u);
      ctx.quadraticCurveTo(dir * 13 * u, headY - 4 * u, dir * 8 * u, headY - 3 * u);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3.8 * u;
    ctx.beginPath(); ctx.moveTo(8 * u, -14 * u); ctx.lineTo(34 * u, -30 * u); ctx.stroke();
    ctx.fillStyle = '#e8edf2';
    ctx.beginPath();
    ctx.moveTo(34 * u, -34 * u); ctx.lineTo(42 * u, -32 * u); ctx.lineTo(35 * u, -26 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e63946';
    const wave = Math.sin(t * 6) * 2 * u;
    ctx.beginPath();
    ctx.moveTo(31 * u, -29 * u); ctx.lineTo(19 * u, -25 * u + wave); ctx.lineTo(30 * u, -21 * u);
    ctx.closePath(); ctx.fill();
  } else if (cls === 'brute') {
    // horned helm + huge axe
    ctx.fillStyle = '#4a4f57';
    ctx.beginPath(); ctx.arc(0, headY - 2 * u, 11 * u, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#e8dcc3';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 9 * u, headY - 8 * u);
      ctx.quadraticCurveTo(dir * 20 * u, headY - 14 * u, dir * 21 * u, headY - 24 * u);
      ctx.quadraticCurveTo(dir * 13 * u, headY - 16 * u, dir * 8 * u, headY - 13 * u);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#5f3c1e'; ctx.lineWidth = 4.4 * u;
    ctx.beginPath(); ctx.moveTo(13 * u, 16 * u); ctx.lineTo(20 * u, -22 * u); ctx.stroke();
    ctx.fillStyle = '#aeb9c4';
    ctx.beginPath();
    ctx.moveTo(20 * u, -26 * u);
    ctx.quadraticCurveTo(38 * u, -22 * u, 36 * u, -6 * u);
    ctx.quadraticCurveTo(27 * u, -12 * u, 20 * u, -12 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7d8894'; ctx.lineWidth = 2 * u; ctx.stroke();
  } else if (cls === 'cutthroat') {
    // mask + twin daggers
    ctx.fillStyle = '#2b2f36';
    ctx.fillRect(-10 * u, headY - 1 * u, 20 * u, 9 * u);
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, headY - 2 * u, 11 * u, Math.PI, 0); ctx.fill();
    drawSword(ctx, -16 * u, 2 * u, u * 0.72, 0.7);
    drawSword(ctx, 16 * u, 2 * u, u * 0.72, -0.7);
  } else if (cls === 'shaman') {
    // crescent mask + cinder staff
    ctx.fillStyle = '#e8dcc3';
    ctx.beginPath(); ctx.arc(0, headY, 10.5 * u, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b2f36';
    ctx.beginPath(); ctx.arc(-3.6 * u, headY, 2.4 * u, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(3.6 * u, headY, 2.4 * u, 0, 7); ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = 3 * u;
    ctx.beginPath(); ctx.arc(0, headY - 13 * u, 7 * u, Math.PI * 0.25, Math.PI * 1.55); ctx.stroke();
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 3.6 * u;
    ctx.beginPath(); ctx.moveTo(17 * u, 20 * u); ctx.lineTo(16 * u, -24 * u); ctx.stroke();
    ctx.fillStyle = '#b388ff';
    ctx.beginPath(); ctx.arc(16 * u, -28 * u, 5.6 * u, 0, 7); ctx.fill();
  } else if (cls === 'warden' || cls === 'keeper') {
    // iron crown + greatsword + ember cape
    ctx.fillStyle = '#8e2f22';
    ctx.beginPath();
    ctx.moveTo(-14 * u, -12 * u); ctx.lineTo(-20 * u, 24 * u); ctx.lineTo(-6 * u, 18 * u);
    ctx.lineTo(-6 * u, -12 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2f333b';
    ctx.fillRect(-11 * u, headY - 13 * u, 22 * u, 7 * u);
    for (let i = 0; i < 4; i++) {
      const sx = (-9 + i * 6) * u;
      ctx.beginPath();
      ctx.moveTo(sx, headY - 13 * u); ctx.lineTo(sx + 3 * u, headY - 23 * u); ctx.lineTo(sx + 6 * u, headY - 13 * u);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ff7847';
    ctx.beginPath(); ctx.arc(0, headY - 9.5 * u, 3 * u, 0, 7); ctx.fill();
    drawSword(ctx, 18 * u, -6 * u, u * 1.35, -0.35);
  }
}

function drawSword(ctx, x, y, u, tilt) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(tilt);
  ctx.strokeStyle = '#5f3c1e'; ctx.lineWidth = 4 * u;
  ctx.beginPath(); ctx.moveTo(0, 8 * u); ctx.lineTo(0, 0); ctx.stroke();
  ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 3.4 * u;
  ctx.beginPath(); ctx.moveTo(-6 * u, 0); ctx.lineTo(6 * u, 0); ctx.stroke();
  ctx.fillStyle = '#dfe7ee';
  ctx.beginPath();
  ctx.moveTo(-3 * u, 0); ctx.lineTo(0, -24 * u); ctx.lineTo(3 * u, 0);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// Dashed red intent arrow: this raider plans to strike that hero next phase.
export function drawIntentArrow(ctx, from, to, t, lethal = false) {
  ctx.save();
  ctx.strokeStyle = lethal ? 'rgba(255,40,40,.95)' : 'rgba(255,90,70,.72)';
  ctx.lineWidth = lethal ? 4 : 3;
  ctx.setLineDash([8, 7]);
  ctx.lineDashOffset = -t * 42;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y - 34);
  ctx.quadraticCurveTo((from.x + to.x) / 2, Math.min(from.y, to.y) - 74, to.x, to.y - 40);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = lethal ? '#ff2828' : '#ff5a46';
  ctx.beginPath();
  ctx.moveTo(to.x, to.y - 30);
  ctx.lineTo(to.x - 8, to.y - 46);
  ctx.lineTo(to.x + 8, to.y - 46);
  ctx.closePath(); ctx.fill();
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(lethal ? '☠' : '⚠', (from.x + to.x) / 2, Math.min(from.y, to.y) - 66);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
