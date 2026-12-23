// karts.js — kart definitions, arcade driving physics, the AI drivers and
// kart-to-kart collisions. A kart's race progress is tracked in centerline
// samples travelled, which drives laps and live rankings.

import {
  SAMPLES, TOTAL_LAPS, ROAD_HALF, pointAt, nearestSample, wrapAngle,
  distToSegment, SHORTCUT,
} from './track.js';

export const RACERS = [
  { name: '你',     color: '#ff2d55', helmet: '#ffffff' },
  { name: '阿橙',   color: '#ff9500', helmet: '#1c1c2e' },
  { name: '小青',   color: '#00c7be', helmet: '#ffffff' },
  { name: '蓝莓',   color: '#0a84ff', helmet: '#ffd60a' },
  { name: '葡萄',   color: '#bf5af2', helmet: '#ffffff' },
  { name: '柠檬',   color: '#ffd60a', helmet: '#1c1c2e' },
  { name: '薄荷',   color: '#30d158', helmet: '#ffffff' },
  { name: '桃子',   color: '#ff6482', helmet: '#5e2b97' },
];

const MAX_SPEED = 472;        // px/s on the road (~50 s for the 3 laps)
const BOOST_SPEED = 645;
const REVERSE_SPEED = 190;

// Grid slots: two columns behind the start line, player starts last (8th)
// so there is a whole field to chase through the market.
export function gridSlot(slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  return { idx: -16 - row * 15, lateral: col === 0 ? -48 : 48 };
}

export function createKarts(samples) {
  return RACERS.map((racer, i) => {
    const slot = i === 0 ? 7 : i - 1;         // player in the last slot
    const { idx, lateral } = gridSlot(slot);
    const p = pointAt(samples, idx, lateral);
    return {
      ...racer,
      isPlayer: i === 0,
      x: p.x, y: p.y, vx: 0, vy: 0, angle: p.angle,
      steerVis: 0, drift: false, driftDir: 0, driftCharge: 0,
      sampleIdx: ((idx % SAMPLES) + SAMPLES) % SAMPLES,
      // Samples travelled (can be < 0). The right column of each grid row
      // starts a hair behind the left, so ranks are never tied on the grid.
      prog: idx - (slot % 2) * 0.6,
      lap: 1, rank: slot + 1, finished: false, finishTime: 0,
      item: null, itemAge: 0, boostT: 0, shieldT: 0, spinT: 0,
      offroad: false, speed: 0,
      aiSkill: 0.90 + ((i * 37) % 10) * 0.016,   // 0.90 … 1.04 of max speed
      aiOffset: ((i * 53) % 90) - 45,
      aiPhase: i * 1.7,
    };
  });
}

export function forwardSpeed(kart) {
  return kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
}

// Shared arcade physics. `control` = { throttle: -1..1, steer: -1..1,
// driftHeld: bool }. Returns events (drift boost released, wall scrape).
export function driveKart(kart, control, dt, samples, shortcut) {
  const events = [];
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fwd = kart.vx * fx + kart.vy * fy;
  let lat = -kart.vx * fy + kart.vy * fx;

  if (kart.spinT > 0) {
    kart.spinT -= dt;
    kart.angle += dt * 9;
    fwd *= Math.exp(-2.4 * dt);
    lat *= Math.exp(-2.4 * dt);
    kart.drift = false;
    kart.driftCharge = 0;
  } else {
    const wantDrift = control.driftHeld && Math.abs(control.steer) > 0.1 && fwd > 205;
    if (wantDrift && !kart.drift) { kart.drift = true; kart.driftDir = Math.sign(control.steer); }
    if (kart.drift && (!control.driftHeld || fwd < 150)) {
      if (kart.driftCharge > 0.45) {
        kart.boostT = Math.max(kart.boostT, 0.55 + kart.driftCharge * 0.55);
        events.push({ type: 'driftBoost', kart });
      }
      kart.drift = false;
      kart.driftCharge = 0;
    }
    if (kart.drift) kart.driftCharge = Math.min(1.4, kart.driftCharge + dt);

    const steerAuthority = Math.max(-1, Math.min(1, fwd / 230));
    const turnRate = kart.drift ? 3.35 : 2.45;
    kart.angle += control.steer * turnRate * steerAuthority * dt *
      (kart.drift ? 1 : 0.92);
    kart.steerVis += (control.steer - kart.steerVis) * Math.min(1, dt * 10);

    // Where are we relative to the road? Off-road market ground is slow,
    // the shortcut alley counts as road.
    const near = nearestSample(samples, kart.x, kart.y, kart.sampleIdx);
    const inAlley = distToSegment(kart.x, kart.y, shortcut.a, shortcut.b) <
      SHORTCUT.halfWidth;
    kart.offroad = near.dist > ROAD_HALF && !inAlley;

    let cap = kart.boostT > 0 ? BOOST_SPEED : MAX_SPEED;
    if (kart.offroad) cap = Math.min(cap, 265);
    const accel = kart.boostT > 0 ? 640 : 470;
    if (control.throttle > 0) {
      fwd += accel * control.throttle * dt * (fwd < cap ? 1 : 0.15);
    } else if (control.throttle < 0) {
      fwd += (fwd > 30 ? -620 : -300) * dt;
      fwd = Math.max(fwd, -REVERSE_SPEED);
    }
    // Rolling drag + soft cap.
    fwd -= fwd * (kart.offroad ? 0.85 : 0.32) * dt;
    if (fwd > cap) fwd += (cap - fwd) * Math.min(1, dt * 2.2);

    const grip = kart.drift ? 2.1 : 8.5;
    lat *= Math.exp(-grip * dt);
    if (kart.drift) fwd -= fwd * 0.10 * dt;
  }

  if (kart.boostT > 0) kart.boostT -= dt;
  if (kart.shieldT > 0) kart.shieldT -= dt;
  kart.itemAge += dt;

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fwd - nfy * lat;
  kart.vy = nfy * fwd + nfx * lat;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = fwd;
  return events;
}

// Advance lap / progress bookkeeping after movement.
export function updateProgress(kart, samples, raceTime) {
  const near = nearestSample(samples, kart.x, kart.y, kart.sampleIdx);
  let delta = near.index - kart.sampleIdx;
  if (delta > SAMPLES / 2) delta -= SAMPLES;
  if (delta < -SAMPLES / 2) delta += SAMPLES;
  if (Math.abs(delta) < 160) kart.prog += delta;
  kart.sampleIdx = near.index;
  kart.lateral = near.lateral;
  kart.lap = Math.max(1, Math.min(TOTAL_LAPS, Math.floor(kart.prog / SAMPLES) + 1));
  if (!kart.finished && kart.prog >= TOTAL_LAPS * SAMPLES) {
    kart.finished = true;
    kart.finishTime = raceTime;
    return true;
  }
  return false;
}

export function updateRanks(karts) {
  const order = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.prog - a.prog;
  });
  order.forEach((kart, i) => { kart.rank = i + 1; });
  return order;
}

// AI control: chase a point on the racing line, brake for curvature,
// drift the sharp bends, rubber-band gently toward the player's pace.
export function aiControl(kart, samples, player, raceTime) {
  const lookAhead = 26 + Math.max(0, kart.speed) * 0.055;
  const wander = Math.sin(raceTime * 0.35 + kart.aiPhase) * 26;
  const target = pointAt(samples, kart.sampleIdx + lookAhead,
    kart.aiOffset * 0.7 + wander);
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(desired - kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.6));

  const curveAhead = samples[(kart.sampleIdx + 42) % SAMPLES].curve;
  let rubber = 1 + Math.max(-0.055, Math.min(0.075,
    (player.prog - kart.prog) / 2600));
  if (kart.finished) rubber = 0.55;
  const cornerFactor = 1 - Math.min(0.42, curveAhead * 0.85);
  const targetSpeed = MAX_SPEED * kart.aiSkill * cornerFactor * rubber;
  const throttle = kart.speed < targetSpeed ? 1 : (kart.speed > targetSpeed + 90 ? -0.4 : 0.25);

  return {
    throttle,
    steer,
    driftHeld: Math.abs(diff) > 0.52 && kart.speed > 285 && curveAhead > 0.34,
  };
}

// Soft circle collisions: push apart and trade a little momentum.
export function collideKarts(karts) {
  const events = [];
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 46;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const impulse = -rel * 0.55;
        a.vx -= ux * impulse; a.vy -= uy * impulse;
        b.vx += ux * impulse; b.vy += uy * impulse;
        if (-rel > 150) events.push({ type: 'crash', a, b, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
  }
  return events;
}
