// track.js — the night-market circuit: a closed Catmull-Rom spline sampled
// into a centerline, plus everything placed relative to it (item rows,
// market stalls, lantern strings, the shortcut alley, the finish arch).

export const WORLD = { w: 2600, h: 1850 };
export const ROAD_HALF = 104;          // half the drivable road width (px)
export const SAMPLES = 720;            // centerline samples around the loop
export const TOTAL_LAPS = 3;

// Control points of the loop (world px). Sample 0 is the start/finish line
// on the west straight, under the lantern arch.
const CONTROL = [
  [430, 830], [640, 420], [1080, 265], [1600, 300], [2020, 520],
  [2140, 940], [1880, 1330], [1330, 1500], [760, 1420], [400, 1180],
];

// Deterministic RNG so the market looks identical on every load / screenshot.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centerline with tangent / normal / curvature per sample.
export function buildTrack() {
  const pts = [];
  const per = SAMPLES / CONTROL.length;
  for (let i = 0; i < CONTROL.length; i++) {
    const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % CONTROL.length];
    const p3 = CONTROL[(i + 2) % CONTROL.length];
    for (let j = 0; j < per; j++) pts.push(catmull(p0, p1, p2, p3, j / per));
  }
  const samples = pts.map(([x, y], i) => {
    const [px, py] = pts[(i - 1 + SAMPLES) % SAMPLES];
    const [nx, ny] = pts[(i + 1) % SAMPLES];
    let tx = nx - px, ty = ny - py;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len; ty /= len;
    return { x, y, tx, ty, nx: -ty, ny: tx, angle: Math.atan2(ty, tx), curve: 0 };
  });
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[(i - 14 + SAMPLES) % SAMPLES].angle;
    const b = samples[(i + 14) % SAMPLES].angle;
    samples[i].curve = Math.abs(wrapAngle(b - a));
  }
  return samples;
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function wrapIndex(i) {
  return ((Math.round(i) % SAMPLES) + SAMPLES) % SAMPLES;
}

// Point on the circuit at fractional sample `idx`, offset `lateral` px
// along the normal (positive = left of travel direction).
export function pointAt(samples, idx, lateral = 0) {
  const i0 = Math.floor(idx);
  const frac = idx - i0;
  const a = samples[wrapIndex(i0)];
  const b = samples[wrapIndex(i0 + 1)];
  const x = a.x + (b.x - a.x) * frac;
  const y = a.y + (b.y - a.y) * frac;
  const nx = a.nx + (b.nx - a.nx) * frac;
  const ny = a.ny + (b.ny - a.ny) * frac;
  return { x: x + nx * lateral, y: y + ny * lateral, angle: a.angle, nx, ny };
}

// Nearest centerline sample to (x, y), searching a window around `hint`
// so progress tracking never teleports across the infield.
export function nearestSample(samples, x, y, hint) {
  let best = wrapIndex(hint), bestD = Infinity;
  for (let d = -110; d <= 110; d += 2) {
    const i = wrapIndex(hint + d);
    const s = samples[i];
    const dist = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (dist < bestD) { bestD = dist; best = i; }
  }
  for (let d = -2; d <= 2; d++) {
    const i = wrapIndex(best + d);
    const s = samples[i];
    const dist = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (dist < bestD) { bestD = dist; best = i; }
  }
  const s = samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, dist: Math.sqrt(bestD), lateral };
}

// Item-box rows: fractions of a lap, three boxes across the road each.
export const ITEM_ROWS = [0.045, 0.16, 0.30, 0.44, 0.58, 0.72, 0.86];
export const ITEM_LATERALS = [-56, 0, 56];

// The shortcut: a paved alley between the stalls cutting the south-west
// bend. Endpoints are centerline samples; the corridor between them is
// drivable at full speed, everything else off-road is slow market ground.
export const SHORTCUT = { fromFrac: 0.795, toFrac: 0.905, halfWidth: 58 };

export function shortcutEnds(samples) {
  return {
    a: pointAt(samples, SHORTCUT.fromFrac * SAMPLES, 0),
    b: pointAt(samples, SHORTCUT.toFrac * SAMPLES, 0),
  };
}

export function distToSegment(x, y, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y;
  const t = Math.max(0, Math.min(1,
    ((x - a.x) * abx + (y - a.y) * aby) / (abx * abx + aby * aby || 1)));
  return Math.hypot(x - (a.x + abx * t), y - (a.y + aby * t));
}

// Neon sign texts for the stalls (all original, generic night-market fare).
export const SIGN_TEXTS = [
  '夜市', '烧烤', '珍珠奶茶', '糖葫芦', '臭豆腐', '章鱼烧', '烤玉米',
  '冰粉', '串串香', '柠檬茶', '大排档', '小笼包', '烤冷面', '西瓜汁',
  '鸡蛋仔', '卤味', '炒粉', '椰子冻', '麻辣烫', '豆花',
];
export const SIGN_COLORS = [
  '#ff2d95', '#00e5ff', '#ffd166', '#7CFC9A', '#ff7b54', '#c792ff', '#4dd0e1',
];

// Stall placements along both verges (deterministic).
export function buildStalls(samples) {
  const rng = mulberry32(20261223);
  const stalls = [];
  for (let i = 18; i < SAMPLES; i += 26) {
    for (const side of [1, -1]) {
      if (rng() < 0.22) continue;               // gaps for lantern poles
      const lateral = side * (ROAD_HALF + 78 + rng() * 26);
      const p = pointAt(samples, i + rng() * 8, lateral);
      if (p.x < 90 || p.y < 80 || p.x > WORLD.w - 90 || p.y > WORLD.h - 80) continue;
      stalls.push({
        x: p.x, y: p.y, angle: p.angle, side,
        w: 118 + rng() * 36, h: 74 + rng() * 18,
        sign: SIGN_TEXTS[Math.floor(rng() * SIGN_TEXTS.length)],
        color: SIGN_COLORS[Math.floor(rng() * SIGN_COLORS.length)],
        awning: SIGN_COLORS[Math.floor(rng() * SIGN_COLORS.length)],
        seed: rng(),
      });
    }
  }
  return stalls;
}
