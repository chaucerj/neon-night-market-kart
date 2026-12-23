// main.js — game state machine, input, camera, particles and the three
// deterministic screenshot setups (?shot=grid | drift | final), which place
// the real game into those exact race moments using the same render code.

import {
  buildTrack, buildStalls, shortcutEnds, pointAt, SAMPLES, TOTAL_LAPS,
} from './track.js';
import {
  createKarts, driveKart, updateProgress, updateRanks, aiControl,
  collideKarts, forwardSpeed,
} from './karts.js';
import { buildItemBoxes, updateItemBoxes, tryPickup, useItem, updateTraps, ITEMS } from './items.js';
import { createStaticScene, drawScene } from './render.js';
import { drawHUD, drawCountdown, drawTitle, drawResults, drawPaused } from './hud.js';
import { GameAudio } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new GameAudio();

const samples = buildTrack();
const shortcut = shortcutEnds(samples);
const state = {
  samples,
  shortcut,
  staticScene: createStaticScene(samples, buildStalls(samples), shortcut),
  karts: [], player: null, boxes: [], traps: [], particles: [], skids: [],
  camera: { x: 430, y: 830, zoom: 0.92 },
  mode: 'title',           // title | countdown | racing | paused | finished
  time: 0, raceTime: 0, countdown: 0, lastCount: 4,
  banner: null, results: [], shot: null,
};

function resetRace() {
  state.karts = createKarts(samples);
  state.karts.forEach((kart, i) => { kart.number = i + 1; });
  state.player = state.karts[0];
  state.boxes = buildItemBoxes(samples);
  state.traps = [];
  state.particles = [];
  state.skids = [];
  state.raceTime = 0;
  state.banner = null;
  state.results = [];
  updateRanks(state.karts);
  const focus = pointAt(samples, -10, 0);
  state.camera = { x: focus.x + 130, y: focus.y - 20, zoom: 0.9 };
}

function setBanner(text, sub = '', t = 2) {
  state.banner = { text, sub, t };
}

// ---- particles -------------------------------------------------------------
function spawnSmoke(x, y, n = 2) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      type: 'smoke', x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 36, vy: (Math.random() - 0.5) * 36 - 14,
      life: 0.75, maxLife: 0.75, size: 11 + Math.random() * 9,
    });
  }
}
function spawnSparks(x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 90 + Math.random() * 240;
    state.particles.push({
      type: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.5, maxLife: 0.5, size: 2.5 + Math.random() * 2.5, color,
    });
  }
}
const CONFETTI = ['#ff2d95', '#00e5ff', '#ffd166', '#7cfc9a', '#ff9500', '#c792ff'];
function spawnConfetti(x, y, n = 90) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      type: 'confetti',
      x: x + (Math.random() - 0.5) * 340, y: y + (Math.random() - 0.5) * 120 - 60,
      vx: (Math.random() - 0.5) * 130, vy: 40 + Math.random() * 130,
      life: 2.6 + Math.random(), maxLife: 3.2,
      size: 9 + Math.random() * 8,
      color: CONFETTI[i % CONFETTI.length],
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 9,
    });
  }
}
function spawnRing(x, y, color) {
  state.particles.push({
    type: 'ring', x, y, vx: 0, vy: 0, life: 0.55, maxLife: 0.55, size: 30, color,
  });
}
function updateParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) { state.particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.type === 'confetti') { p.rot += p.vr * dt; p.vx *= Math.exp(-0.7 * dt); }
    if (p.type === 'spark') { p.vx *= Math.exp(-2.4 * dt); p.vy *= Math.exp(-2.4 * dt); }
  }
  for (let i = state.skids.length - 1; i >= 0; i--) {
    state.skids[i].life -= dt;
    if (state.skids[i].life <= 0) state.skids.splice(i, 1);
  }
}

// ---- input -----------------------------------------------------------------
const keys = new Set();
function playerControl() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    driftHeld: keys.has('shift') || keys.has(' '),
  };
}

function startRace() {
  resetRace();
  state.mode = 'countdown';
  state.countdown = 3.55;
  state.lastCount = 4;
}

function usePlayerItem() {
  if (state.mode !== 'racing') return;
  const used = useItem(state.player, state.traps);
  if (!used) return;
  if (used === 'chili') { audio.boost(); spawnSparks(state.player.x, state.player.y, '#ff9500', 18); }
  if (used === 'shield') { audio.shield(); spawnRing(state.player.x, state.player.y, '#ffd166'); }
  if (used === 'soap') audio.dropSoap();
}

function resetPlayerToTrack() {
  const p = state.player;
  const spot = pointAt(samples, p.sampleIdx, Math.max(-60, Math.min(60, p.lateral || 0)));
  p.x = spot.x; p.y = spot.y; p.angle = spot.angle;
  p.vx = 0; p.vy = 0; p.spinT = 0; p.drift = false; p.driftCharge = 0;
  spawnRing(p.x, p.y, '#00e5ff');
}

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  audio.ensure();
  if (e.repeat) return;
  keys.add(key);
  if (key === 'enter' && (state.mode === 'title' || state.mode === 'finished')) startRace();
  else if (key === 'e') usePlayerItem();
  else if (key === 'p' && state.mode === 'racing') state.mode = 'paused';
  else if (key === 'p' && state.mode === 'paused') state.mode = 'racing';
  else if (key === 'm') { audio.setMuted(!audio.muted); setBanner(audio.muted ? '已静音' : '声音开启', '', 1.1); }
  else if (key === 'r' && state.mode === 'racing') resetPlayerToTrack();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', () => {
  audio.ensure();
  if (state.mode === 'title' || state.mode === 'finished') startRace();
  else usePlayerItem();
});

// ---- race update -------------------------------------------------------------
function onKartEvents(events) {
  for (const ev of events) {
    if (ev.type === 'driftBoost') {
      spawnSparks(ev.kart.x, ev.kart.y, '#00e5ff', 12);
      if (ev.kart.isPlayer) audio.driftBoost();
    } else if (ev.type === 'crash') {
      spawnSparks(ev.x, ev.y, '#ffd166', 12);
      if (ev.a.isPlayer || ev.b.isPlayer) audio.crash();
    }
  }
}

function updateRace(dt) {
  state.raceTime += dt;
  const player = state.player;

  for (const kart of state.karts) {
    const control = kart.isPlayer
      ? playerControl()
      : aiControl(kart, samples, player, state.raceTime);
    onKartEvents(driveKart(kart, control, dt, samples, shortcut));
    const lapBefore = kart.lap;
    const justFinished = updateProgress(kart, samples, state.raceTime);
    if (kart.isPlayer && !justFinished && kart.lap > lapBefore) {
      if (kart.lap === TOTAL_LAPS) { setBanner('最后一圈！', 'FINAL LAP · 冲向灯笼拱门', 2.2); audio.lap(); }
      else { setBanner(`第 ${kart.lap} 圈`, '', 1.6); audio.lap(); }
    }
    if (justFinished && kart.isPlayer) finishRace();
    // Drift smoke + skid marks.
    if (kart.drift && Math.abs(kart.speed) > 180) {
      const backX = kart.x - Math.cos(kart.angle) * 24;
      const backY = kart.y - Math.sin(kart.angle) * 24;
      spawnSmoke(backX, backY, kart.isPlayer ? 3 : 2);
      state.skids.push({ x: backX, y: backY, angle: kart.angle, life: 5 });
      if (state.skids.length > 420) state.skids.splice(0, state.skids.length - 420);
    }
    if (kart.boostT > 0) spawnSparks(
      kart.x - Math.cos(kart.angle) * 34, kart.y - Math.sin(kart.angle) * 34,
      '#ff9500', 2);
    if (kart.offroad && Math.abs(kart.speed) > 160 && Math.random() < 0.5) {
      spawnSmoke(kart.x, kart.y, 1);
    }
    // AI uses items after a beat.
    if (!kart.isPlayer && kart.item && kart.itemAge > 1.4 + (kart.aiPhase % 2) &&
        Math.random() < dt * 0.8) {
      useItem(kart, state.traps);
    }
  }
  onKartEvents(collideKarts(state.karts));
  updateRanks(state.karts);

  updateItemBoxes(state.boxes, dt);
  for (const kart of state.karts) {
    const got = tryPickup(kart, state.boxes);
    if (got && kart.isPlayer) {
      audio.pickup();
      spawnRing(kart.x, kart.y, ITEMS[got].color);
      setBanner(ITEMS[got].name, '按 E 或点击使用', 1.5);
    } else if (got) {
      spawnRing(kart.x, kart.y, ITEMS[got].color);
    }
  }
  for (const ev of updateTraps(state.traps, state.karts, dt)) {
    spawnSparks(ev.x, ev.y, '#7bedff', 16);
    if (ev.kart.isPlayer) {
      if (ev.type === 'slip') { audio.slip(); setBanner('肥皂滑溜！', '打滑了…', 1.5); }
      else { audio.shield(); setBanner('护盾挡下了！', '', 1.5); }
    }
  }

  // Camera: follow with velocity look-ahead, ease out at speed.
  const lookX = player.x + player.vx * 0.34;
  const lookY = player.y + player.vy * 0.34;
  const k = Math.min(1, dt * 4.2);
  state.camera.x += (lookX - state.camera.x) * k;
  state.camera.y += (lookY - state.camera.y) * k;
  const targetZoom = 0.99 - Math.min(1, Math.abs(player.speed) / 645) * 0.17;
  state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 2.4);

  audio.engine(Math.abs(forwardSpeed(player)) / 645, true);
}

function finishRace() {
  state.mode = 'finished';
  state.results = updateRanks(state.karts);
  setBanner('冲线！', `第 ${state.player.rank} 名`, 2.4);
  spawnConfetti(state.player.x, state.player.y, 130);
  audio.fanfare();
  audio.engine(0, false);
}

function update(dt) {
  if (state.mode === 'paused') return;
  state.time += dt;
  if (state.banner) state.banner.t -= dt;
  updateParticles(dt);

  if (state.mode === 'countdown') {
    state.countdown -= dt;
    const count = Math.ceil(state.countdown - 0.55);
    if (count !== state.lastCount && count >= 0) {
      state.lastCount = count;
      audio.countBeep(count === 0);
    }
    if (state.countdown <= 0.55) {
      state.mode = 'racing';
      setBanner('GO!', '冲向夜市深处', 1.1);
    }
    audio.engine(0.12, false);
  } else if (state.mode === 'racing') {
    updateRace(dt);
  } else if (state.mode === 'finished') {
    if (Math.random() < dt * 2.2) {
      spawnConfetti(state.player.x + (Math.random() - 0.5) * 500,
        state.player.y - 160, 26);
    }
  }
}

// ---- deterministic screenshot setups -----------------------------------------
function placeKart(kart, idx, lateral, { angleOffset = 0, speed = 0, lap = 1, rank = 1 } = {}) {
  const p = pointAt(samples, idx, lateral);
  kart.x = p.x; kart.y = p.y;
  kart.angle = p.angle + angleOffset;
  kart.sampleIdx = ((Math.round(idx) % SAMPLES) + SAMPLES) % SAMPLES;
  kart.prog = (lap - 1) * SAMPLES + idx;
  kart.lap = lap;
  kart.rank = rank;
  kart.speed = speed;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
}

function setupShot(kind) {
  resetRace();
  state.shot = kind;
  state.time = 2.0;
  const [player, ...ai] = state.karts;

  if (kind === 'grid') {
    state.mode = 'countdown';
    state.countdown = 3.55;                 // shows the big "3"
    state.raceTime = 0;
    const focus = pointAt(samples, -16, 0);
    // Shift east so the grid, arch and market fill the frame (the west
    // verge outside the circuit is empty ground).
    state.camera = { x: focus.x + 150, y: focus.y - 30, zoom: 0.9 };
  } else if (kind === 'drift') {
    state.mode = 'racing';
    state.raceTime = 16.8;
    // Player mid-drift into the north-east bend, item row just ahead.
    placeKart(player, 196, 22, { angleOffset: 0.42, speed: 412, lap: 2, rank: 3 });
    player.drift = true;
    player.driftCharge = 0.82;
    player.steerVis = 1;
    player.item = 'chili';
    placeKart(ai[0], 238, -34, { speed: 452, lap: 2, rank: 1 });
    placeKart(ai[1], 219, -58, { speed: 461, lap: 2, rank: 2 });
    placeKart(ai[2], 178, 62, { speed: 466, lap: 2, rank: 4 });
    placeKart(ai[3], 166, -40, { speed: 440, lap: 2, rank: 5 });
    placeKart(ai[4], 150, 30, { speed: 431, lap: 2, rank: 6 });
    placeKart(ai[5], 132, -18, { speed: 420, lap: 2, rank: 7 });
    placeKart(ai[6], 116, 44, { speed: 405, lap: 2, rank: 8 });
    ai[1].drift = true; ai[1].steerVis = 1;
    ai[2].item = 'soap';
    // Smoke trail + skid arc behind the player (soft, broken-up puffs).
    for (let i = 0; i < 26; i++) {
      const back = pointAt(samples, 196 - i * 0.85, 22 + i * 0.9 + Math.sin(i * 2.3) * 7);
      state.particles.push({
        type: 'smoke', x: back.x, y: back.y, vx: 0, vy: -8,
        life: 0.42 - i * 0.008, maxLife: 0.75, size: 10 + i * 0.5,
      });
      state.skids.push({ x: back.x, y: back.y, angle: back.angle + 0.35, life: 5 });
    }
    const focus = pointAt(samples, 208, 0);
    state.camera = { x: focus.x, y: focus.y, zoom: 0.96 };
  } else if (kind === 'final') {
    state.mode = 'racing';
    state.raceTime = 41.6;
    // Player just past the checker line under the arch, field behind.
    placeKart(player, 19, -12, { speed: 452, lap: 3, rank: 1 });
    player.boostT = 1.2;
    player.shieldT = 4;
    player.item = 'chili';
    placeKart(ai[0], -18, 46, { speed: 492, lap: 3, rank: 2 });
    placeKart(ai[1], -34, -52, { speed: 481, lap: 3, rank: 3 });
    placeKart(ai[2], -50, 18, { speed: 470, lap: 3, rank: 4 });
    placeKart(ai[3], -66, -30, { speed: 455, lap: 3, rank: 5 });
    placeKart(ai[4], -82, 52, { speed: 441, lap: 3, rank: 6 });
    placeKart(ai[5], -98, -8, { speed: 430, lap: 3, rank: 7 });
    placeKart(ai[6], -114, 34, { speed: 418, lap: 3, rank: 8 });
    ai[0].item = 'shield';
    const arch = pointAt(samples, 0, 0);
    spawnConfetti(arch.x, arch.y, 85);
    for (const [fx, fy, color] of [[-160, -210, '#ff2d95'], [150, -250, '#00e5ff'], [0, -320, '#ffd166']]) {
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        state.particles.push({
          type: 'spark', x: arch.x + fx + Math.cos(a) * 46, y: arch.y + fy + Math.sin(a) * 46,
          vx: Math.cos(a) * 60, vy: Math.sin(a) * 60,
          life: 0.9, maxLife: 0.9, size: 3.4, color,
        });
      }
    }
    setBanner('冲线！', '第 1 名 · 夜市冠军', 2);
    const focus = pointAt(samples, -4, 0);
    state.camera = { x: focus.x + 120, y: focus.y - 64, zoom: 0.88 };
  }
}

// ---- frame loop ----------------------------------------------------------------
function draw() {
  drawScene(ctx, state, W, H);
  if (state.mode === 'title') {
    drawTitle(ctx, state, W, H);
  } else {
    drawHUD(ctx, state, W, H);
    if (state.mode === 'countdown') drawCountdown(ctx, state, W, H);
    if (state.mode === 'paused') drawPaused(ctx, W, H);
    if (state.mode === 'finished') drawResults(ctx, state, W, H);
  }
}

const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam && ['grid', 'drift', 'final'].includes(shotParam)) {
  setupShot(shotParam);
} else {
  resetRace();
  state.mode = 'title';
}

draw();   // synchronous first frame (headless screenshots included)

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!state.shot) update(dt);   // screenshot setups hold their exact moment
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
