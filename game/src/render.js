// render.js — all artwork is drawn with Canvas code: the rain-slick neon
// circuit, market stalls with glowing signs, lantern strings, the finish
// arch, item boxes and the karts themselves. The static market is
// pre-rendered once to an offscreen canvas; karts/particles draw per frame.

import {
  WORLD, ROAD_HALF, SAMPLES, pointAt, mulberry32, SIGN_COLORS, SHORTCUT,
} from './track.js';
import { ITEMS } from './items.js';

export const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif';
const LANTERN_COLORS = ['#ff4757', '#ffd166', '#ff2d95', '#00e5ff', '#7cfc9a', '#ff9500'];

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

function centerlinePath(ctx, samples, lateral = 0, step = 3) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES; i += step) {
    const p = pointAt(samples, i % SAMPLES, lateral);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function strokeSegments(ctx, samples, lateral, width, colorFor, segLen = 8, alpha = 1) {
  ctx.lineWidth = width;
  ctx.lineCap = 'butt';
  ctx.globalAlpha = alpha;
  let seg = 0;
  for (let i = 0; i < SAMPLES; i += segLen, seg++) {
    const a = pointAt(samples, i, lateral);
    const b = pointAt(samples, i + segLen, lateral);
    ctx.strokeStyle = colorFor(seg, i);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawStall(ctx, stall) {
  ctx.save();
  ctx.translate(stall.x, stall.y);
  let rot = stall.angle;
  if (Math.cos(rot) < 0) rot += Math.PI;      // keep the sign readable
  ctx.rotate(rot);
  const w = stall.w, h = stall.h;
  // Shadow + wooden base.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  rr(ctx, -w / 2 + 5, -h / 2 + 8, w, h, 8); ctx.fill();
  ctx.fillStyle = '#3d2b4f';
  rr(ctx, -w / 2, -h / 2, w, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)';
  ctx.lineWidth = 2;
  rr(ctx, -w / 2, -h / 2, w, h, 8); ctx.stroke();
  // Striped awning.
  ctx.save();
  rr(ctx, -w / 2 + 4, -h / 2 + 4, w - 8, h * 0.52, 6);
  ctx.clip();
  for (let x = -w / 2; x < w / 2; x += 18) {
    ctx.fillStyle = (Math.floor((x + w / 2) / 18) % 2 === 0) ? stall.awning : '#fff6e5';
    ctx.fillRect(x, -h / 2, 18, h * 0.56);
  }
  ctx.fillStyle = 'rgba(20,10,40,0.18)';
  ctx.fillRect(-w / 2, -h / 2 + h * 0.4, w, h * 0.16);
  ctx.restore();
  // Counter with goods.
  ctx.fillStyle = '#5b3a29';
  ctx.fillRect(-w / 2 + 8, h * 0.08, w - 16, h * 0.3);
  const rng = mulberry32(Math.floor(stall.seed * 1e6));
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = LANTERN_COLORS[Math.floor(rng() * LANTERN_COLORS.length)];
    ctx.beginPath();
    ctx.arc(-w / 2 + 16 + rng() * (w - 32), h * 0.14 + rng() * h * 0.18, 5 + rng() * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Glowing neon sign board.
  ctx.shadowColor = stall.color;
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#171233';
  const signW = Math.min(w - 14, 26 + stall.sign.length * 30);
  rr(ctx, -signW / 2, -h / 2 - 30, signW, 34, 8); ctx.fill();
  ctx.strokeStyle = stall.color;
  ctx.lineWidth = 2.5;
  rr(ctx, -signW / 2, -h / 2 - 30, signW, 34, 8); ctx.stroke();
  ctx.fillStyle = stall.color;
  ctx.font = `bold 24px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(stall.sign, 0, -h / 2 - 12);
  ctx.shadowBlur = 0;
  // Hanging lanterns under the awning lip.
  for (let i = -1; i <= 1; i++) {
    const lx = i * (w / 3.2), ly = h * 0.02;
    ctx.strokeStyle = 'rgba(255,240,200,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(lx, ly - 12); ctx.lineTo(lx, ly - 5); ctx.stroke();
    ctx.shadowColor = LANTERN_COLORS[(i + 4) % LANTERN_COLORS.length];
    ctx.shadowBlur = 12;
    ctx.fillStyle = LANTERN_COLORS[(i + 4) % LANTERN_COLORS.length];
    ctx.beginPath(); ctx.ellipse(lx, ly + 3, 7, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function drawLantern(ctx, x, y, r, color) {
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, r * 0.85, r, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,246,220,0.85)';
  ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.3, r * 0.28, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a5a12';
  ctx.fillRect(x - r * 0.35, y - r - 2, r * 0.7, 3);
  ctx.fillRect(x - r * 0.35, y + r - 1, r * 0.7, 3);
}

// Pre-render everything that never moves: ground, stalls, road, curbs,
// reflections, checker line, lantern strings, the shortcut alley.
export function createStaticScene(samples, stalls, shortcut) {
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const ctx = c.getContext('2d');
  const rng = mulberry32(987654);

  // Night ground: deep indigo plaza with paving grid and colour washes.
  const bg = ctx.createRadialGradient(1300, 920, 200, 1300, 920, 1700);
  bg.addColorStop(0, '#241d52');
  bg.addColorStop(0.55, '#191440');
  bg.addColorStop(1, '#100d2e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  ctx.strokeStyle = 'rgba(140,150,255,0.07)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= WORLD.w; x += 92) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD.h); ctx.stroke(); }
  for (let y = 0; y <= WORLD.h; y += 92) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD.w, y); ctx.stroke(); }
  for (let i = 0; i < 46; i++) {
    ctx.fillStyle = `rgba(${[255, 45, 149, 0, 229, 255, 255, 209, 102][i % 9]},0.05)`;
    ctx.beginPath();
    ctx.ellipse(rng() * WORLD.w, rng() * WORLD.h, 90 + rng() * 220, 50 + rng() * 110, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Central market plaza with a giant lantern (infield landmark).
  const cx = 1300, cy = 905;
  ctx.fillStyle = 'rgba(58,44,102,0.85)';
  ctx.beginPath(); ctx.arc(cx, cy, 265, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.4)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, 265, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 195, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    drawLantern(ctx, cx + Math.cos(a) * 232, cy + Math.sin(a) * 232, 13,
      LANTERN_COLORS[i % LANTERN_COLORS.length]);
  }
  ctx.shadowColor = '#ff4757'; ctx.shadowBlur = 60;
  const giant = ctx.createRadialGradient(cx - 30, cy - 40, 20, cx, cy, 130);
  giant.addColorStop(0, '#ffb3ab'); giant.addColorStop(0.5, '#ff4757'); giant.addColorStop(1, '#c9184a');
  ctx.fillStyle = giant;
  ctx.beginPath(); ctx.ellipse(cx, cy, 105, 128, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,220,150,0.65)';
  ctx.lineWidth = 3;
  for (const f of [-0.62, -0.32, 0, 0.32, 0.62]) {
    ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(f) * 105 + 8, 128, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 64px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('夜市', cx, cy + 2);
  ctx.fillStyle = '#8a5a12';
  ctx.fillRect(cx - 46, cy - 142, 92, 16);
  ctx.fillRect(cx - 46, cy + 126, 92, 16);

  // Stalls first so the road verge tucks against them.
  for (const stall of stalls) drawStall(ctx, stall);

  // Shortcut alley between the stalls (drivable, signposted).
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#4a3566';
  ctx.lineWidth = SHORTCUT.halfWidth * 2 + 26;
  ctx.beginPath(); ctx.moveTo(shortcut.a.x, shortcut.a.y); ctx.lineTo(shortcut.b.x, shortcut.b.y); ctx.stroke();
  ctx.strokeStyle = '#33294f';
  ctx.lineWidth = SHORTCUT.halfWidth * 2;
  ctx.beginPath(); ctx.moveTo(shortcut.a.x, shortcut.a.y); ctx.lineTo(shortcut.b.x, shortcut.b.y); ctx.stroke();
  ctx.setLineDash([26, 22]);
  ctx.strokeStyle = 'rgba(255,209,102,0.75)';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(shortcut.a.x, shortcut.a.y); ctx.lineTo(shortcut.b.x, shortcut.b.y); ctx.stroke();
  ctx.setLineDash([]);
  const midX = (shortcut.a.x + shortcut.b.x) / 2, midY = (shortcut.a.y + shortcut.b.y) / 2;
  ctx.save();
  ctx.translate(midX, midY);
  ctx.rotate(Math.atan2(shortcut.b.y - shortcut.a.y, shortcut.b.x - shortcut.a.x));
  ctx.fillStyle = '#171233';
  rr(ctx, -86, -92, 172, 44, 10); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  rr(ctx, -86, -92, 172, 44, 10); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText('近道小巷 →', 0, -69);
  ctx.restore();

  // The road: verge, asphalt, wet sheen.
  ctx.lineJoin = 'round';
  const layers = [
    [ROAD_HALF * 2 + 44, '#3a2b5c'],
    [ROAD_HALF * 2 + 26, '#241d47'],
    [ROAD_HALF * 2, '#272741'],
    [150, 'rgba(96,116,214,0.20)'],
    [76, 'rgba(170,190,255,0.10)'],
  ];
  for (const [width, color] of layers) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    centerlinePath(ctx, samples);
    ctx.stroke();
  }

  // Rain-slick neon reflections smeared along the asphalt.
  const refl = ['#ff2d95', '#00e5ff', '#ffd166', '#7cfc9a'];
  strokeSegments(ctx, samples, -58, 11, (s) => refl[s % 4], 9, 0.30);
  strokeSegments(ctx, samples, 58, 11, (s) => refl[(s + 2) % 4], 9, 0.30);
  strokeSegments(ctx, samples, -26, 6, (s) => refl[(s + 1) % 4], 13, 0.18);
  strokeSegments(ctx, samples, 26, 6, (s) => refl[(s + 3) % 4], 13, 0.18);
  // Puddle glints.
  for (let i = 0; i < 90; i++) {
    const p = pointAt(samples, rng() * SAMPLES, (rng() - 0.5) * 150);
    ctx.fillStyle = `rgba(190,215,255,${0.10 + rng() * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 14 + rng() * 34, 4 + rng() * 7, p.angle, 0, Math.PI * 2);
    ctx.fill();
  }

  // Red/white curbs and neon edge lines.
  strokeSegments(ctx, samples, ROAD_HALF + 7, 14, (s) => (s % 2 ? '#f5f2ff' : '#ff4757'), 7);
  strokeSegments(ctx, samples, -ROAD_HALF - 7, 14, (s) => (s % 2 ? '#ff4757' : '#f5f2ff'), 7);
  strokeSegments(ctx, samples, ROAD_HALF - 7, 4.5, () => '#ff2d95', 12, 0.85);
  strokeSegments(ctx, samples, -ROAD_HALF + 7, 4.5, () => '#00e5ff', 12, 0.85);
  // Centre dashes.
  strokeSegments(ctx, samples, 0, 5, (s) => (s % 2 ? 'rgba(255,255,255,0)' : 'rgba(255,246,220,0.55)'), 6);

  // Direction chevrons.
  for (let i = 36; i < SAMPLES; i += 72) {
    const p = pointAt(samples, i, 0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = 'rgba(255,209,102,0.6)';
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(-8, -17); ctx.lineTo(-2, 0); ctx.lineTo(-8, 17);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // Checker finish line across the road at sample 0.
  const origin = pointAt(samples, 0, 0);
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(origin.angle);
  const sq = (ROAD_HALF * 2) / 10;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 10; col++) {
      ctx.fillStyle = (row + col) % 2 ? '#14121f' : '#ffffff';
      ctx.fillRect(-sq + row * sq, -ROAD_HALF + col * sq, sq, sq);
    }
  }
  ctx.restore();

  // Lantern strings sagging across the track.
  for (let i = 45; i < SAMPLES; i += 90) {
    const a = pointAt(samples, i, ROAD_HALF + 26);
    const b = pointAt(samples, i, -ROAD_HALF - 26);
    ctx.strokeStyle = 'rgba(255,240,200,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + 26, b.x, b.y);
    ctx.stroke();
    for (let k = 1; k < 8; k++) {
      const t = k / 8;
      const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * ((a.x + b.x) / 2) + t * t * b.x;
      const y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * ((a.y + b.y) / 2 + 26) + t * t * b.y;
      drawLantern(ctx, x, y + 8, 9, LANTERN_COLORS[(k + i) % LANTERN_COLORS.length]);
    }
  }
  // Edge lanterns lining both verges.
  for (let i = 0; i < SAMPLES; i += 15) {
    for (const side of [1, -1]) {
      const p = pointAt(samples, i + (side > 0 ? 0 : 7), side * (ROAD_HALF + 24));
      drawLantern(ctx, p.x, p.y, 8, LANTERN_COLORS[(i / 15 + (side > 0 ? 0 : 3)) % 6 | 0]);
    }
  }
  return c;
}

// ---- dynamic pieces -------------------------------------------------------

export function drawItemBox(ctx, box, time) {
  if (!box.active) {
    ctx.save();
    ctx.translate(box.x, box.y);
    ctx.strokeStyle = 'rgba(255,209,102,0.25)';
    ctx.lineWidth = 2;
    rr(ctx, -17, -17, 34, 34, 9); ctx.stroke();
    ctx.restore();
    return;
  }
  const bobY = Math.sin(time * 3 + box.bob) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bobY);
  ctx.rotate(Math.sin(time * 2 + box.bob) * 0.12);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
  glow.addColorStop(0, 'rgba(255,209,102,0.55)');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createLinearGradient(-20, -20, 20, 20);
  body.addColorStop(0, '#ffe29a');
  body.addColorStop(0.5, '#ffb703');
  body.addColorStop(1, '#fb8500');
  ctx.shadowColor = '#ffb703';
  ctx.shadowBlur = 18;
  ctx.fillStyle = body;
  rr(ctx, -21, -21, 42, 42, 11); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 3;
  rr(ctx, -21, -21, 42, 42, 11); ctx.stroke();
  ctx.fillStyle = '#c9184a';
  ctx.fillRect(-10, -27, 20, 7);
  ctx.fillRect(-10, 20, 20, 7);
  ctx.fillStyle = '#7f1d1d';
  ctx.font = `bold 32px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

export function drawTrap(ctx, trap, time) {
  ctx.save();
  ctx.translate(trap.x, trap.y);
  const wob = 1 + Math.sin(time * 6 + trap.x) * 0.06;
  ctx.scale(wob, 1 / wob);
  ctx.fillStyle = 'rgba(126,237,255,0.5)';
  ctx.beginPath(); ctx.ellipse(0, 0, 30, 20, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(220,250,255,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, 0, 30, 20, 0.4, 0, Math.PI * 2); ctx.stroke();
  for (const [bx, by, r] of [[-14, -6, 6], [4, 4, 8], [16, -8, 5], [-2, -12, 4]]) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#0369a1';
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('肥皂', 0, 1);
  ctx.restore();
}

export function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Ground shadow + neon underglow (player gets a gold ring).
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath(); ctx.ellipse(5, 8, 34, 21, kart.angle, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.rotate(kart.angle);
  const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 52);
  glow.addColorStop(0, kart.color + '55');
  glow.addColorStop(1, kart.color + '00');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();

  // Boost flames.
  if (kart.boostT > 0) {
    const flick = 26 + Math.sin(time * 42 + kart.x) * 9;
    for (const fy of [-10, 10]) {
      const flame = ctx.createLinearGradient(-28, fy, -28 - flick, fy);
      flame.addColorStop(0, '#fff3b0');
      flame.addColorStop(0.45, '#ff9500');
      flame.addColorStop(1, 'rgba(255,45,85,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-27, fy - 6);
      ctx.lineTo(-27 - flick, fy);
      ctx.lineTo(-27, fy + 6);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels (front pair steers).
  ctx.fillStyle = '#14121f';
  for (const [wx, wy, front] of [[18, -19, 1], [18, 19, 1], [-18, -20, 0], [-18, 20, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVis * 0.42);
    rr(ctx, -10, -6, 20, 12, 5); ctx.fill();
    ctx.fillStyle = '#8e9bb5';
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#14121f';
    ctx.restore();
  }

  // Body shell with side pods and nose.
  const bodyGrad = ctx.createLinearGradient(0, -19, 0, 19);
  bodyGrad.addColorStop(0, shade(kart.color, 1.35));
  bodyGrad.addColorStop(0.5, kart.color);
  bodyGrad.addColorStop(1, shade(kart.color, 0.62));
  ctx.fillStyle = bodyGrad;
  rr(ctx, -28, -18, 56, 36, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(10,8,28,0.65)';
  ctx.lineWidth = 2.5;
  rr(ctx, -28, -18, 56, 36, 12); ctx.stroke();
  ctx.fillStyle = shade(kart.color, 0.8);
  rr(ctx, -12, -23, 30, 9, 4); ctx.fill();
  rr(ctx, -12, 14, 30, 9, 4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  rr(ctx, -24, -4.5, 48, 9, 4); ctx.fill();               // racing stripe
  // Rear spoiler.
  ctx.fillStyle = '#1c1c2e';
  rr(ctx, -34, -22, 9, 44, 4); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.fillRect(-34, -22, 9, 7);
  ctx.fillRect(-34, 15, 9, 7);
  // Seat + driver.
  ctx.fillStyle = '#23233d';
  rr(ctx, -16, -12, 22, 24, 8); ctx.fill();
  ctx.fillStyle = shade(kart.color, 0.75);
  ctx.beginPath(); ctx.ellipse(-6, 0, 10, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(-4, 0, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(10,8,28,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(-4, 0, 11.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = kart.color;
  ctx.fillRect(-15.5, -3, 23, 6);                          // helmet stripe
  ctx.fillStyle = '#101828';
  ctx.beginPath(); ctx.ellipse(3, 0, 6, 8.5, 0, -Math.PI / 2, Math.PI / 2); ctx.fill(); // visor
  // Number roundel on the nose.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(18, 0, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#141233';
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.number || 1), 18, 0.5);
  ctx.restore();

  // Lantern shield bubble.
  if (kart.shieldT > 0) {
    const pulse = 42 + Math.sin(time * 5) * 3;
    ctx.fillStyle = 'rgba(255,209,102,0.14)';
    ctx.beginPath(); ctx.arc(0, 0, pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, pulse, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = time * 1.6 + (i / 6) * Math.PI * 2;
      drawLantern(ctx, Math.cos(a) * pulse, Math.sin(a) * pulse, 7, '#ffd166');
    }
  }
  ctx.restore();

  // Name tag (screen-aligned) + player marker.
  ctx.save();
  ctx.translate(kart.x, kart.y - 46);
  if (kart.isPlayer) {
    const bounce = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(0, -8 + bounce); ctx.lineTo(-9, -22 + bounce); ctx.lineTo(9, -22 + bounce);
    ctx.closePath(); ctx.fill();
  }
  ctx.font = `bold 14px ${FONT}`;
  const label = kart.isPlayer ? '你' : kart.name;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = kart.isPlayer ? 'rgba(201,24,74,0.92)' : 'rgba(16,13,44,0.78)';
  rr(ctx, -w / 2, -10, w, 20, 10); ctx.fill();
  ctx.strokeStyle = kart.color;
  ctx.lineWidth = 1.6;
  rr(ctx, -w / 2, -10, w, 20, 10); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0.5);
  ctx.restore();
}

// The lantern arch over the finish line, drawn above the karts.
export function drawArch(ctx, samples, time) {
  const mid = pointAt(samples, 0, 0);
  const a = pointAt(samples, 0, ROAD_HALF + 30);
  const b = pointAt(samples, 0, -ROAD_HALF - 30);
  for (const post of [a, b]) {
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(post.x + 5, post.y + 7, 22, 14, 0, 0, Math.PI * 2); ctx.fill();
    const grad = ctx.createLinearGradient(post.x - 14, post.y, post.x + 14, post.y);
    grad.addColorStop(0, '#8f1d2c'); grad.addColorStop(0.5, '#e63946'); grad.addColorStop(1, '#8f1d2c');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(post.x, post.y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(post.x, post.y, 17, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(post.x, post.y, 6, 0, Math.PI * 2); ctx.fill();
    drawLantern(ctx, post.x, post.y - 30, 13, '#ff4757');
  }
  // Banner beam + hanging lanterns.
  ctx.strokeStyle = '#8f1d2c';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  for (let k = 1; k < 9; k++) {
    const t = k / 9;
    drawLantern(ctx, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + 16, 10,
      LANTERN_COLORS[k % LANTERN_COLORS.length]);
  }
  // Plaque across the road, hung just behind the checker line so the line
  // itself stays visible, with the text kept readable (never upside down).
  const s0 = samples[0];
  ctx.save();
  ctx.translate(mid.x - s0.tx * 34, mid.y - s0.ty * 34);
  let plaqueRot = Math.atan2(b.y - a.y, b.x - a.x);
  if (Math.cos(plaqueRot) < 0) plaqueRot += Math.PI;
  ctx.rotate(plaqueRot);
  ctx.shadowColor = '#ff2d95';
  ctx.shadowBlur = 24;
  const plaque = ctx.createLinearGradient(-170, 0, 170, 0);
  plaque.addColorStop(0, '#9d174d'); plaque.addColorStop(0.5, '#e11d63'); plaque.addColorStop(1, '#9d174d');
  ctx.fillStyle = plaque;
  rr(ctx, -172, -25, 344, 50, 13); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 4;
  rr(ctx, -172, -25, 344, 50, 13); ctx.stroke();
  ctx.fillStyle = '#fff7e0';
  ctx.font = `bold 33px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('夜市大奖赛 · 终点', 0, 2);
  ctx.restore();
  void time;
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const t = Math.max(0, p.life / p.maxLife);
    if (p.type === 'smoke') {
      ctx.fillStyle = `rgba(225,228,245,${0.34 * t})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - t * 0.6), 0, Math.PI * 2); ctx.fill();
    } else if (p.type === 'spark') {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = t;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (p.type === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
      ctx.globalAlpha = 1;
    } else if (p.type === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = t * 0.8;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.8 - t), 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

// Full world render for one frame.
export function drawScene(ctx, state, viewW, viewH) {
  const { camera } = state;
  ctx.fillStyle = '#100d2e';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  ctx.drawImage(state.staticScene, 0, 0);

  // Skid marks under everything dynamic.
  for (const skid of state.skids) {
    ctx.save();
    ctx.translate(skid.x, skid.y);
    ctx.rotate(skid.angle);
    ctx.fillStyle = `rgba(12,10,24,${0.4 * Math.min(1, skid.life / 2)})`;
    rr(ctx, -13, -3.5, 26, 7, 3.5); ctx.fill();
    ctx.restore();
  }
  for (const trap of state.traps) drawTrap(ctx, trap, state.time);
  for (const box of state.boxes) drawItemBox(ctx, box, state.time);
  const ordered = [...state.karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const kart of ordered) drawKart(ctx, kart, state.time);
  drawParticles(ctx, state.particles);
  drawArch(ctx, state.samples, state.time);
  ctx.restore();
}

export { ITEMS, SIGN_COLORS };
