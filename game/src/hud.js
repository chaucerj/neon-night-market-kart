// hud.js — race HUD (lap, position, speed, item slot, minimap, timer),
// centre banners, countdown, title screen, pause and results panels.
// Everything is Canvas-drawn so screenshots show the real interface.

import { FONT, rr } from './render.js';
import { ITEMS } from './items.js';
import { TOTAL_LAPS, WORLD, SAMPLES } from './track.js';

export function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function pill(ctx, x, y, w, h, fill = 'rgba(16,13,44,0.82)') {
  ctx.fillStyle = fill;
  rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.65)';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 16); ctx.stroke();
}

// Vector item icons (no emoji font dependency).
export function drawItemIcon(ctx, id, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 44;
  ctx.scale(s, s);
  if (id === 'chili') {
    ctx.fillStyle = '#ff4757';
    ctx.beginPath();
    ctx.moveTo(-6, -14);
    ctx.bezierCurveTo(14, -10, 18, 8, 2, 20);
    ctx.bezierCurveTo(-2, 22, -6, 18, -2, 12);
    ctx.bezierCurveTo(4, 2, 0, -6, -10, -8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(2, -2, 3.4, 9, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2fbf71';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, -13); ctx.quadraticCurveTo(-14, -20, -6, -24); ctx.stroke();
  } else if (id === 'shield') {
    ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 14;
    const g = ctx.createRadialGradient(-5, -7, 3, 0, 0, 24);
    g.addColorStop(0, '#fff3c4'); g.addColorStop(0.6, '#ffd166'); g.addColorStop(1, '#f59e0b');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 21, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(146,64,14,0.7)';
    ctx.lineWidth = 2;
    for (const f of [-0.55, 0, 0.55]) {
      ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(f) * 17 + 3, 21, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-8, -26, 16, 6);
    ctx.fillRect(-8, 20, 16, 6);
    ctx.fillStyle = '#b91c1c';
    ctx.font = `bold 19px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('福', 0, 1);
  } else if (id === 'soap') {
    ctx.fillStyle = '#a5f3fc';
    rr(ctx, -19, -11, 38, 24, 10); ctx.fill();
    ctx.strokeStyle = '#0891b2';
    ctx.lineWidth = 2.5;
    rr(ctx, -19, -11, 38, 24, 10); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [bx, by, r] of [[-9, -16, 7], [6, -19, 9], [16, -12, 5], [-2, -8, 4]]) {
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(8,145,178,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = '#0369a1';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('滑', 0, 2);
  }
  ctx.restore();
}

function drawMinimap(ctx, state, x, y, w, h) {
  pill(ctx, x, y, w, h, 'rgba(16,13,44,0.78)');
  const pad = 14;
  const sx = (w - pad * 2) / WORLD.w;
  const sy = (h - pad * 2) / WORLD.h;
  const px = (wx) => x + pad + wx * sx;
  const py = (wy) => y + pad + wy * sy;
  ctx.strokeStyle = 'rgba(255,246,220,0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES; i += 12) {
    const s = state.samples[i % SAMPLES];
    if (i === 0) ctx.moveTo(px(s.x), py(s.y)); else ctx.lineTo(px(s.x), py(s.y));
  }
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,209,102,0.9)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(px(state.shortcut.a.x), py(state.shortcut.a.y));
  ctx.lineTo(px(state.shortcut.b.x), py(state.shortcut.b.y));
  ctx.stroke();
  ctx.setLineDash([]);
  // Start marker.
  const start = state.samples[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px(start.x) - 4, py(start.y) - 4, 8, 8);
  for (const kart of state.karts) {
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(px(kart.x), py(kart.y), kart.isPlayer ? 6 : 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = kart.isPlayer ? '#ffd166' : 'rgba(255,255,255,0.8)';
    ctx.lineWidth = kart.isPlayer ? 2.5 : 1.4;
    ctx.beginPath(); ctx.arc(px(kart.x), py(kart.y), kart.isPlayer ? 6 : 4.5, 0, Math.PI * 2); ctx.stroke();
  }
}

export function drawHUD(ctx, state, W, H) {
  const p = state.player;
  ctx.textBaseline = 'middle';

  // Lap + race clock, top-left.
  pill(ctx, 22, 20, 196, 86);
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 17px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('LAP 圈数', 40, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillText(`${p.lap} / ${TOTAL_LAPS}`, 40, 80);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillText(`⏱ ${formatTime(state.raceTime)}`, 232, 48);

  // Position, top-centre.
  pill(ctx, W / 2 - 104, 18, 208, 92, 'rgba(120,16,60,0.85)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillText('POS 名次', W / 2, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 52px ${FONT}`;
  ctx.fillText(`${p.rank} / ${state.karts.length}`, W / 2, 82);

  drawMinimap(ctx, state, W - 232, 20, 210, 152);

  // Item slot, bottom-left.
  const slotX = 24, slotY = H - 128;
  pill(ctx, slotX, slotY, 104, 104, p.item ? 'rgba(80,40,10,0.88)' : 'rgba(16,13,44,0.82)');
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('道具 · E', slotX + 52, slotY + 16);
  if (p.item) {
    drawItemIcon(ctx, p.item, slotX + 52, slotY + 52, 52);
    ctx.fillStyle = ITEMS[p.item].color;
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText(ITEMS[p.item].name, slotX + 52, slotY + 90);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 6]);
    rr(ctx, slotX + 26, slotY + 30, 52, 52, 12); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText('?', slotX + 52, slotY + 57);
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText('撞灯笼箱', slotX + 52, slotY + 92);
  }
  if (p.shieldT > 0) {
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText(`护盾 ${p.shieldT.toFixed(0)}s`, slotX + 52, slotY - 14);
  }

  // Speedometer + drift charge, bottom-right.
  const kmh = Math.round(Math.abs(p.speed) * 0.42);
  pill(ctx, W - 252, H - 128, 228, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = p.boostT > 0 ? '#ff9500' : '#ffffff';
  ctx.font = `bold 54px ${FONT}`;
  ctx.fillText(String(kmh), W - 104, H - 82);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillText('km/h', W - 42, H - 66);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rr(ctx, W - 232, H - 48, 188, 12, 6); ctx.fill();
  const ratio = Math.min(1, Math.abs(p.speed) / 645);
  const barGrad = ctx.createLinearGradient(W - 232, 0, W - 44, 0);
  barGrad.addColorStop(0, '#00e5ff'); barGrad.addColorStop(0.65, '#ffd166'); barGrad.addColorStop(1, '#ff2d55');
  ctx.fillStyle = barGrad;
  if (ratio > 0.01) { rr(ctx, W - 232, H - 48, 188 * ratio, 12, 6); ctx.fill(); }
  if (p.drift || p.driftCharge > 0) {
    ctx.textAlign = 'right';
    ctx.fillStyle = p.driftCharge > 0.45 ? '#ffd166' : 'rgba(255,255,255,0.8)';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText(p.driftCharge > 0.45 ? '松开漂移 · 喷射！' : '漂移蓄力…', W - 42, H - 146);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    rr(ctx, W - 232, H - 138, 188, 10, 5); ctx.fill();
    ctx.fillStyle = p.driftCharge > 0.45 ? '#ffd166' : '#00e5ff';
    rr(ctx, W - 232, H - 138, 188 * Math.min(1, p.driftCharge / 0.9), 10, 5); ctx.fill();
  }

  // Controls hint, bottom-centre (fades after the opening seconds).
  if (state.raceTime < 14 || state.mode === 'countdown') {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,8,32,0.55)';
    rr(ctx, W / 2 - 330, H - 46, 660, 32, 16); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('WASD / 方向键驾驶 · Shift 漂移蓄力 · E 用道具 · P 暂停 · M 静音 · R 回赛道', W / 2, H - 29);
  }

  // Centre banner (FINAL LAP, 冲线, item pickups…).
  if (state.banner && state.banner.t > 0) {
    const t = state.banner.t;
    const scale = t > 1.7 ? 1 + (t - 1.7) * 0.7 : 1;
    ctx.save();
    ctx.translate(W / 2, 196);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.min(1, t * 2.2);
    ctx.textAlign = 'center';
    ctx.shadowColor = '#ff2d95';
    ctx.shadowBlur = 26;
    ctx.fillStyle = '#fff7e0';
    ctx.font = `bold 58px ${FONT}`;
    ctx.fillText(state.banner.text, 0, 0);
    ctx.shadowBlur = 0;
    if (state.banner.sub) {
      ctx.fillStyle = '#ffd166';
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillText(state.banner.sub, 0, 44);
    }
    ctx.restore();
  }
}

export function drawCountdown(ctx, state, W, H) {
  const remain = state.countdown;
  const label = remain > 0.55 ? String(Math.ceil(remain - 0.55)) : 'GO!';
  const frac = remain > 0.55 ? 1 - ((remain - 0.55) % 1) : 1;
  ctx.save();
  ctx.translate(W / 2, 238);
  const scale = 0.8 + frac * 0.32;
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, frac * 2.4);
  ctx.beginPath();
  ctx.arc(0, 0, 66, 0, Math.PI * 2);
  ctx.fillStyle = label === 'GO!' ? 'rgba(20,140,70,0.9)' : 'rgba(150,20,60,0.9)';
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 66, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${label === 'GO!' ? 48 : 72}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 4);
  ctx.restore();
  void W; void H;
}

export function drawTitle(ctx, state, W, H) {
  const dim = ctx.createLinearGradient(0, 0, 0, H);
  dim.addColorStop(0, 'rgba(10,8,36,0.55)');
  dim.addColorStop(0.6, 'rgba(10,8,36,0.35)');
  dim.addColorStop(1, 'rgba(10,8,36,0.72)');
  ctx.fillStyle = dim;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = '#ff2d95'; ctx.shadowBlur = 34;
  ctx.fillStyle = '#fff7e0';
  ctx.font = `bold 86px ${FONT}`;
  ctx.fillText('霓虹夜市卡丁车', W / 2, 128);
  ctx.shadowColor = '#00e5ff'; ctx.shadowBlur = 20;
  ctx.fillStyle = '#a5f3fc';
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText('NEON NIGHT MARKET KART', W / 2, 188);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 23px ${FONT}`;
  ctx.fillText('雨后反光的夜市赛道 · 漂移蓄力 · 辣椒 / 护盾 / 肥皂道具 · 近道小巷', W / 2, 232);

  pill(ctx, W / 2 - 360, 278, 720, 196, 'rgba(14,11,42,0.88)');
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 22px ${FONT}`;
  const lines = [
    '驾驶：W A S D 或方向键        漂移：Shift / 空格（蓄力松开喷射）',
    '道具：E 或鼠标点击            暂停：P    静音：M    回赛道：R',
    '撞开金色灯笼箱拿道具，3 圈决胜负——从第 8 名一路追到灯笼拱门！',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 322 + i * 46));
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `18px ${FONT}`;
  ctx.fillText('西南弯有「近道小巷」，切过去能抢一个身位，小心肥皂！', W / 2, 446);

  const pulse = 1 + Math.sin(state.time * 4) * 0.04;
  ctx.save();
  ctx.translate(W / 2, 548);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e11d63';
  rr(ctx, -230, -36, 460, 72, 36); ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3.5;
  rr(ctx, -230, -36, 460, 72, 36); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 32px ${FONT}`;
  ctx.fillText('点击或按 Enter 开始比赛', 0, 2);
  ctx.restore();
}

export function drawResults(ctx, state, W, H) {
  ctx.fillStyle = 'rgba(10,8,36,0.55)';
  ctx.fillRect(0, 0, W, H);
  pill(ctx, W / 2 - 300, 86, 600, 500, 'rgba(14,11,42,0.94)');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 22;
  ctx.fillStyle = '#fff7e0';
  ctx.font = `bold 52px ${FONT}`;
  const rank = state.player.rank;
  ctx.fillText(rank === 1 ? '🏆 夜市冠军！' : `完赛 · 第 ${rank} 名`, W / 2, 140);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 21px ${FONT}`;
  ctx.fillText(`你的成绩 ${formatTime(state.player.finishTime || state.raceTime)}`, W / 2, 186);

  state.results.forEach((kart, i) => {
    const y = 232 + i * 40;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(225,29,99,0.35)';
      rr(ctx, W / 2 - 262, y - 18, 524, 37, 10); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 23px ${FONT}`;
    ctx.fillText(`${i + 1}`, W / 2 - 238, y);
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(W / 2 - 196, y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W / 2 - 196, y, 11, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 23px ${FONT}`;
    ctx.fillText(kart.isPlayer ? '你（玩家）' : kart.name, W / 2 - 172, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `20px ${FONT}`;
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : '未完赛', W / 2 + 238, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a5f3fc';
  ctx.font = `bold 24px ${FONT}`;
  ctx.fillText('按 Enter 或点击，再来一局', W / 2, 556);
}

export function drawPaused(ctx, W, H) {
  ctx.fillStyle = 'rgba(10,8,36,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 58px ${FONT}`;
  ctx.fillText('已暂停', W / 2, H / 2 - 30);
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 23px ${FONT}`;
  ctx.fillText('按 P 继续 · M 静音 · R 回赛道', W / 2, H / 2 + 28);
}
