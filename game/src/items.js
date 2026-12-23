// items.js — glowing lantern item boxes and the three night-market items:
// chili boost, lantern shield, and the soap-slick trap.

import { ITEM_ROWS, ITEM_LATERALS, SAMPLES, pointAt } from './track.js';

// Icons are drawn as vectors in hud.js, so no emoji-font dependency.
export const ITEMS = {
  chili:  { id: 'chili',  name: '辣椒加速', short: '辣椒', color: '#ff4757' },
  shield: { id: 'shield', name: '灯笼护盾', short: '护盾', color: '#ffd166' },
  soap:   { id: 'soap',   name: '肥皂滑溜', short: '肥皂', color: '#7bedff' },
};
const ITEM_IDS = Object.keys(ITEMS);

export function randomItem(rng = Math.random) {
  // Slightly favour the boost so races stay lively.
  const r = rng();
  return r < 0.42 ? 'chili' : r < 0.72 ? 'shield' : 'soap';
}

// Fresh set of item boxes for a race. `bob` phase is per-box so the row
// shimmers instead of pulsing in lockstep.
export function buildItemBoxes(samples) {
  const boxes = [];
  for (const frac of ITEM_ROWS) {
    for (const lateral of ITEM_LATERALS) {
      const p = pointAt(samples, frac * SAMPLES, lateral);
      boxes.push({
        x: p.x, y: p.y, angle: p.angle,
        active: true, respawnT: 0, bob: (frac * 17 + lateral) % (Math.PI * 2),
      });
    }
  }
  return boxes;
}

export function updateItemBoxes(boxes, dt) {
  for (const box of boxes) {
    if (!box.active) {
      box.respawnT -= dt;
      if (box.respawnT <= 0) box.active = true;
    }
  }
}

// Returns the item id granted, or null. A kart can hold one item at a time.
export function tryPickup(kart, boxes) {
  if (kart.item || kart.finished) return null;
  for (const box of boxes) {
    if (!box.active) continue;
    const dx = kart.x - box.x, dy = kart.y - box.y;
    if (dx * dx + dy * dy < 46 * 46) {
      box.active = false;
      box.respawnT = 6;
      kart.item = randomItem();
      kart.itemAge = 0;
      return kart.item;
    }
  }
  return null;
}

// Use the held item. Soap drops a trap into `traps`; returns what happened
// so the caller can play the right sound / particles.
export function useItem(kart, traps) {
  if (!kart.item) return null;
  const id = kart.item;
  kart.item = null;
  if (id === 'chili') {
    kart.boostT = Math.max(kart.boostT, 1.7);
  } else if (id === 'shield') {
    kart.shieldT = 7;
  } else if (id === 'soap') {
    traps.push({
      x: kart.x - Math.cos(kart.angle) * 52,
      y: kart.y - Math.sin(kart.angle) * 52,
      owner: kart, age: 0, life: 22,
    });
  }
  return id;
}

// Soap traps: spin out whoever touches one (the owner is immune briefly).
// A lantern shield eats one slip. Returns events for sound/particles.
export function updateTraps(traps, karts, dt) {
  const events = [];
  for (let i = traps.length - 1; i >= 0; i--) {
    const trap = traps[i];
    trap.age += dt;
    if (trap.age > trap.life) { traps.splice(i, 1); continue; }
    for (const kart of karts) {
      if (kart.finished || kart.spinT > 0) continue;
      if (kart === trap.owner && trap.age < 1.2) continue;
      const dx = kart.x - trap.x, dy = kart.y - trap.y;
      if (dx * dx + dy * dy < 40 * 40) {
        traps.splice(i, 1);
        if (kart.shieldT > 0) {
          kart.shieldT = 0;
          events.push({ type: 'shieldBlock', kart, x: trap.x, y: trap.y });
        } else {
          kart.spinT = 1.15;
          kart.boostT = 0;
          events.push({ type: 'slip', kart, x: trap.x, y: trap.y });
        }
        break;
      }
    }
  }
  return events;
}

export { ITEM_IDS };
