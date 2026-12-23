// Race engine: centreline sampling, kart physics with drift-boost, AI
// rivals, lap counting, item effects, hazards and standings. Pure logic —
// render.js draws the state this module produces.
import { KARTS } from "./karts.js";
import { rollItem, itemById } from "./items.js";

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SAMPLES = 720;

export function sampleTrack(track) {
  const pts = track.points;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < SAMPLES; i++) {
    const u = (i / SAMPLES) * n;
    const i0 = Math.floor(u) % n;
    const f = u - Math.floor(u);
    const p0 = pts[(i0 + n - 1) % n], p1 = pts[i0], p2 = pts[(i0 + 1) % n], p3 = pts[(i0 + 2) % n];
    const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);
    samples.push({ x: cr(p0[0], p1[0], p2[0], p3[0]), y: cr(p0[1], p1[1], p2[1], p3[1]) });
  }
  let length = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[i], b = samples[(i + 1) % SAMPLES];
    a.arc = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
    const c = samples[(i + SAMPLES - 1) % SAMPLES];
    const dx = b.x - c.x, dy = b.y - c.y, m = Math.hypot(dx, dy) || 1;
    a.tx = dx / m; a.ty = dy / m;
  }
  return { samples, length };
}

export function pointAt(line, arc) {
  const L = line.length;
  const wrapped = ((arc % L) + L) % L;
  const idx = Math.floor((wrapped / L) * SAMPLES) % SAMPLES;
  const s = line.samples[idx];
  return { x: s.x, y: s.y, tx: s.tx, ty: s.ty, idx };
}

function nearestSample(line, kart) {
  let best = kart.sampleIdx, bestD = Infinity;
  for (let k = -46; k <= 46; k++) {
    const idx = (kart.sampleIdx + k + SAMPLES) % SAMPLES;
    const s = line.samples[idx];
    const d = (s.x - kart.x) ** 2 + (s.y - kart.y) ** 2;
    if (d < bestD) { bestD = d; best = idx; }
  }
  return best;
}

export function createRace(track, playerKartId, seed = 1) {
  const rand = mulberry32(seed);
  const line = sampleTrack(track);
  const order = KARTS.map((k) => k.id);
  // Player starts 4th on the grid; rivals shuffle around them.
  const rivals = order.filter((id) => id !== playerKartId);
  for (let i = rivals.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rivals[i], rivals[j]] = [rivals[j], rivals[i]];
  }
  const grid = [...rivals.slice(0, 3), playerKartId, ...rivals.slice(3)];
  const karts = grid.map((id, slot) => {
    const spec = KARTS.find((k) => k.id === id);
    const row = Math.floor(slot / 2), col = slot % 2;
    const back = 70 + row * 78;
    const p = pointAt(line, -back);
    const lateral = col === 0 ? -46 : 46;
    return {
      id, spec, isPlayer: id === playerKartId, slot,
      x: p.x - p.ty * lateral, y: p.y + p.tx * lateral,
      angle: Math.atan2(p.ty, p.tx), vx: 0, vy: 0, speed: 0,
      sampleIdx: p.idx, arc: line.length - back, progress: -back,
      lap: 1, finished: false, finishTime: 0, position: slot + 1,
      item: null, itemCharges: 0, itemTimer: 0, coins: 0,
      boost: 0, spin: 0, shrink: 0, shield: false, ghost: 0, air: 0,
      magnet: 0, bubble: 0, drifting: 0, driftCharge: 0, driftDir: 0,
      offroad: false, aiOffset: (rand() - 0.5) * 90, aiPhase: rand() * 6.28,
      smoke: 0, wrongWay: false,
    };
  });
  const boxes = [];
  for (const frac of track.boxes) {
    for (const lateral of [-52, 0, 52]) {
      const p = pointAt(line, frac * line.length);
      boxes.push({ x: p.x - p.ty * lateral, y: p.y + p.tx * lateral, frac, timer: 0 });
    }
  }
  const coins = [];
  for (const frac of [0.12, 0.3, 0.55, 0.74, 0.95]) {
    for (let i = 0; i < 5; i++) {
      const p = pointAt(line, (frac + i * 0.006) * line.length);
      const lateral = Math.sin(i * 1.2) * 44;
      coins.push({ x: p.x - p.ty * lateral, y: p.y + p.tx * lateral, taken: false, spin: rand() * 6.28 });
    }
  }
  const pads = track.pads.map((frac) => {
    const p = pointAt(line, frac * line.length);
    return { x: p.x, y: p.y, tx: p.tx, ty: p.ty, frac };
  });
  // The shortcut: a dirt chord cutting one corner, full speed if you find it.
  const cutA = pointAt(line, 0.315 * line.length);
  const cutB = pointAt(line, 0.405 * line.length);
  return {
    track, line, karts, boxes, coins, pads,
    shortcut: { ax: cutA.x, ay: cutA.y, bx: cutB.x, by: cutB.y },
    hazards: [], projectiles: [], particles: [], events: [],
    phase: "countdown", countdown: 3.4, time: 0, rand,
    message: "", messageTimer: 0, seed,
  };
}

export function playerKart(state) {
  return state.karts.find((k) => k.isPlayer);
}

export function standings(state) {
  return [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function say(state, text) {
  state.message = text;
  state.messageTimer = 2.4;
}

export function useItem(state, kart) {
  if (!kart.item || kart.spin > 0 || kart.finished) return;
  const id = kart.item;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  const ev = (type) => state.events.push({ type, kart: kart.id });
  if (id === "turbo" || id === "triple") {
    kart.boost = Math.max(kart.boost, 1.15);
    ev("boost");
    if (id === "triple" && --kart.itemCharges > 0) return;
  } else if (id === "peel" || id === "oil") {
    state.hazards.push({ kind: id, x: kart.x - fx * 34, y: kart.y - fy * 34, owner: kart.id, age: 0 });
    ev("drop");
  } else if (id === "berry" || id === "seed") {
    state.projectiles.push({
      kind: id, x: kart.x + fx * 36, y: kart.y + fy * 36,
      vx: fx * 520 + kart.vx * 0.4, vy: fy * 520 + kart.vy * 0.4,
      owner: kart.id, life: 5,
    });
    ev("fire");
  } else if (id === "shield") {
    kart.shield = true; ev("shield");
  } else if (id === "magnet") {
    kart.magnet = 6; ev("magnet");
  } else if (id === "jam") {
    for (const other of state.karts) {
      if (other !== kart && other.progress > kart.progress && !other.finished) other.shrink = 4.5;
    }
    ev("jam");
    if (kart.isPlayer) say(state, "Lightning Jam! Everyone ahead shrinks!");
  } else if (id === "feather") {
    kart.air = 0.85; ev("hop");
  } else if (id === "pepper") {
    kart.ghost = 3.2; kart.boost = Math.max(kart.boost, 2.6); ev("boost");
  } else if (id === "bubble") {
    kart.bubble = 4; ev("bubble");
  }
  kart.item = null;
  kart.itemCharges = 0;
}

function hitKart(state, kart, source) {
  if (kart.finished || kart.air > 0 || kart.ghost > 0) return false;
  if (kart.shield) {
    kart.shield = false;
    state.events.push({ type: "block", kart: kart.id });
    if (kart.isPlayer) say(state, "Starfruit Shield blocked the hit!");
    return true;
  }
  if (kart.spin <= 0) {
    kart.spin = 1.15;
    kart.boost = 0;
    kart.driftCharge = 0;
    state.events.push({ type: "spin", kart: kart.id, source });
    if (kart.isPlayer) say(state, "Spun out! Mash the throttle to recover!");
  }
  return true;
}

function aiInput(state, kart, dt) {
  const line = state.line;
  const lookAhead = 130 + Math.abs(kart.speed) * 0.55;
  const wobble = Math.sin(state.time * 0.35 + kart.aiPhase) * 34;
  const target = pointAt(line, kart.arc + lookAhead);
  const lateral = kart.aiOffset + wobble;
  const tx = target.x - target.ty * lateral;
  const ty = target.y + target.tx * lateral;
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  let diff = want - kart.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const sharp = Math.abs(diff) > 0.62;
  // Rubber-band gently so the pack stays a race, never a parade.
  const player = playerKart(state);
  const gap = kart.progress - player.progress;
  const band = Math.max(0.93, Math.min(1.06, 1 - gap / 9000));
  kart.bandFactor = band * kart.spec.skill + (1 - kart.spec.skill) * 0.92;
  if (kart.item) {
    kart.itemTimer -= dt;
    if (kart.itemTimer <= 0) useItem(state, kart);
  }
  return {
    throttle: sharp && kart.speed > 240 ? 0.25 : 1,
    steer,
    drift: Math.abs(diff) > 0.5 && kart.speed > 230,
    item: false,
  };
}

function stepKart(state, kart, input, dt) {
  const spec = kart.spec;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fwd = kart.vx * fx + kart.vy * fy;
  let lat = -kart.vx * fy + kart.vy * fx;
  kart.speed = fwd;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 9;
    fwd *= Math.exp(-2.6 * dt);
    lat *= Math.exp(-3 * dt);
  } else if (!kart.finished) {
    const speedFactor = Math.max(0, Math.min(1, Math.abs(fwd) / 150));
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && fwd > 190;
    if (wantDrift && !kart.drifting) { kart.drifting = 1; kart.driftDir = Math.sign(input.steer); }
    if (!input.drift && kart.drifting) {
      // Release: drift charge becomes boost, blue then orange.
      if (kart.driftCharge > 1.5) kart.boost = Math.max(kart.boost, 1.5);
      else if (kart.driftCharge > 0.65) kart.boost = Math.max(kart.boost, 0.85);
      if (kart.driftCharge > 0.65) state.events.push({ type: "driftboost", kart: kart.id });
      kart.drifting = 0; kart.driftCharge = 0;
    }
    if (kart.drifting) kart.driftCharge += dt;
    const turn = input.steer * (kart.drifting ? 2.55 : 1.95) * speedFactor;
    kart.angle += turn * dt * (fwd < 0 ? -1 : 1);
  }

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  // Re-decompose velocity in the (possibly turned) frame.
  fwd = kart.vx * nfx + kart.vy * nfy;
  lat = -kart.vx * nfy + kart.vy * nfx;

  let top = spec.topSpeed * (kart.bandFactor || 1);
  if (kart.boost > 0) { top += 150; kart.boost -= dt; }
  if (kart.shrink > 0) { top *= 0.62; kart.shrink -= dt; }
  if (kart.offroad && kart.air <= 0) top = Math.min(top, 168);
  for (const other of state.karts) {
    if (other !== kart && other.bubble > 0 &&
        Math.hypot(other.x - kart.x, other.y - kart.y) < 190) top *= 0.7;
  }
  if (kart.bubble > 0) kart.bubble -= dt;
  if (kart.ghost > 0) kart.ghost -= dt;
  if (kart.air > 0) kart.air -= dt;
  if (kart.magnet > 0) kart.magnet -= dt;

  if (state.phase === "racing" && kart.spin <= 0) {
    if (input.throttle > 0) {
      const accel = spec.accel * (1 + Math.min(10, kart.coins) * 0.008) * (kart.boost > 0 ? 1.7 : 1);
      fwd += accel * input.throttle * dt * Math.max(0.12, 1 - fwd / (top * 1.25));
    } else if (input.throttle < 0) {
      fwd += (fwd > 12 ? -330 : -130) * dt;
      fwd = Math.max(fwd, -95);
    }
  }
  // Drag toward the cap; boost and pads push past the normal top speed.
  if (fwd > top) fwd -= (fwd - top) * Math.min(1, 1.9 * dt);
  fwd *= Math.exp(-0.14 * dt);
  const gripRate = spec.grip * (kart.drifting ? 2.1 : 7.5) * (kart.offroad ? 0.75 : 1);
  lat *= Math.exp(-gripRate * dt);

  kart.vx = nfx * fwd - nfy * lat;
  kart.vy = nfy * fwd + nfx * lat;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = fwd;

  // Progress along the centreline, clamped so a shortcut cannot fake a lap.
  const idx = nearestSample(state.line, kart);
  const s = state.line.samples[idx];
  let delta = s.arc - kart.arc;
  const L = state.line.length;
  if (delta > L / 2) delta -= L;
  if (delta < -L / 2) delta += L;
  const maxDelta = Math.abs(fwd) * dt * 1.7 + 6;
  delta = Math.max(-maxDelta, Math.min(maxDelta, delta));
  kart.progress += delta;
  kart.arc = s.arc;
  kart.sampleIdx = idx;
  const lateralDist = Math.hypot(kart.x - s.x, kart.y - s.y);
  const onCut = distToSegment(kart.x, kart.y, state.shortcut.ax, state.shortcut.ay, state.shortcut.bx, state.shortcut.by) < 62;
  kart.offroad = lateralDist > state.track.width / 2 && !onCut;
  kart.onShortcut = onCut && lateralDist > state.track.width / 2;
  kart.wrongWay = fwd > 60 && (nfx * s.tx + nfy * s.ty) < -0.35;

  const newLap = Math.max(1, Math.min(state.track.laps, Math.floor(kart.progress / L) + 1));
  if (newLap > kart.lap && !kart.finished) {
    kart.lap = newLap;
    if (kart.isPlayer) {
      say(state, newLap === state.track.laps ? "Final lap!" : `Lap ${newLap} of ${state.track.laps}`);
      state.events.push({ type: "lap" });
    }
  }
  if (!kart.finished && kart.progress >= state.track.laps * L) {
    kart.finished = true;
    kart.finishTime = state.time;
    if (kart.isPlayer) {
      say(state, "Finish!");
      state.events.push({ type: "finish" });
    }
  }

  // Boost pads.
  for (const pad of state.pads) {
    if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 58 && kart.boost < 0.9) {
      kart.boost = 0.95;
      state.events.push({ type: "pad", kart: kart.id });
    }
  }
  // Item boxes.
  for (const box of state.boxes) {
    if (box.timer > 0) continue;
    const pull = kart.magnet > 0 ? 150 : 34;
    if (!kart.item && Math.hypot(kart.x - box.x, kart.y - box.y) < pull) {
      kart.item = rollItem(kart.position, state.rand);
      kart.itemCharges = kart.item === "triple" ? 3 : 1;
      kart.itemTimer = 1.2 + state.rand() * 3.2;
      box.timer = 4;
      state.events.push({ type: "item", kart: kart.id, item: kart.item });
      if (kart.isPlayer) say(state, `${itemById(kart.item).name} — Space to use!`);
    }
  }
  // Coins: each one is a whisper of top speed, ten is a shout.
  for (const coin of state.coins) {
    if (coin.taken) continue;
    const pull = kart.magnet > 0 ? 170 : 32;
    const d = Math.hypot(kart.x - coin.x, kart.y - coin.y);
    if (d < pull) {
      if (kart.magnet > 0 && d > 34) {
        coin.x += (kart.x - coin.x) * Math.min(1, 6 * dt);
        coin.y += (kart.y - coin.y) * Math.min(1, 6 * dt);
      } else {
        coin.taken = true;
        kart.coins = Math.min(10, kart.coins + 1);
        state.events.push({ type: "coin", kart: kart.id });
      }
    }
  }
  // Hazards.
  for (const hz of state.hazards) {
    if (hz.age < 0.6 && hz.owner === kart.id) continue;
    if (Math.hypot(kart.x - hz.x, kart.y - hz.y) < 30) {
      if (hitKart(state, kart, hz.kind)) hz.age = 999;
    }
  }
  // Drift smoke and boost flames for render.js.
  if ((kart.drifting && Math.abs(lat) > 40) || kart.boost > 0 || kart.offroad) {
    kart.smoke += dt * 40;
    while (kart.smoke > 1) {
      kart.smoke -= 1;
      state.particles.push({
        x: kart.x - nfx * 22, y: kart.y - nfy * 22,
        vx: -kart.vx * 0.15 + (state.rand() - 0.5) * 40,
        vy: -kart.vy * 0.15 + (state.rand() - 0.5) * 40,
        life: 0.55, kind: kart.boost > 0 ? "flame" : kart.offroad ? "dust" : "smoke",
        color: kart.driftCharge > 1.5 ? "#ff9f2b" : kart.driftCharge > 0.65 ? "#4dc3ff" : "#ffffff",
      });
    }
  }
}

export function stepRace(state, dt, playerInput) {
  state.events.length = 0;
  if (state.messageTimer > 0) state.messageTimer -= dt;
  if (state.phase === "countdown") {
    state.countdown -= dt;
    if (state.countdown <= 0) {
      state.phase = "racing";
      say(state, "GO!");
      state.events.push({ type: "go" });
    }
  } else if (state.phase === "racing") {
    state.time += dt;
  }
  for (const box of state.boxes) if (box.timer > 0) box.timer -= dt;
  for (const hz of state.hazards) hz.age += dt;
  state.hazards = state.hazards.filter((h) => h.age < 26);
  for (const p of state.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  state.particles = state.particles.filter((p) => p.life > 0);

  for (const kart of state.karts) {
    const input = kart.isPlayer ? playerInput : aiInput(state, kart, dt);
    if (kart.isPlayer && input.item) useItem(state, kart);
    stepKart(state, kart, state.phase === "racing" ? input : { throttle: 0, steer: 0, drift: false }, dt);
  }
  // Kart-on-kart: the heavier kart keeps its line.
  for (let i = 0; i < state.karts.length; i++) {
    for (let j = i + 1; j < state.karts.length; j++) {
      const a = state.karts[i], b = state.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 44) {
        const push = (44 - d) / 2;
        const wa = b.spec.weight / (a.spec.weight + b.spec.weight);
        a.x -= (dx / d) * push * wa * 2 * 0.5;
        a.y -= (dy / d) * push * wa * 2 * 0.5;
        b.x += (dx / d) * push * (1 - wa) * 2 * 0.5;
        b.y += (dy / d) * push * (1 - wa) * 2 * 0.5;
        const bump = 26;
        a.vx -= (dx / d) * bump * wa; a.vy -= (dy / d) * bump * wa;
        b.vx += (dx / d) * bump * (1 - wa); b.vy += (dy / d) * bump * (1 - wa);
      }
    }
  }
  // Projectiles.
  for (const proj of state.projectiles) {
    proj.life -= dt;
    if (proj.kind === "berry") {
      let target = null, best = Infinity;
      for (const kart of state.karts) {
        if (kart.id === proj.owner || kart.finished) continue;
        const d = Math.hypot(kart.x - proj.x, kart.y - proj.y);
        if (d < best) { best = d; target = kart; }
      }
      if (target) {
        const want = Math.atan2(target.y - proj.y, target.x - proj.x);
        const cur = Math.atan2(proj.vy, proj.vx);
        let diff = want - cur;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        const turn = Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
        const speed = Math.hypot(proj.vx, proj.vy);
        proj.vx = Math.cos(cur + turn) * speed;
        proj.vy = Math.sin(cur + turn) * speed;
      }
    }
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    for (const kart of state.karts) {
      if (kart.id === proj.owner && proj.life > 4.4) continue;
      if (Math.hypot(kart.x - proj.x, kart.y - proj.y) < 34) {
        if (hitKart(state, kart, proj.kind)) proj.life = 0;
      }
    }
  }
  state.projectiles = state.projectiles.filter((p) => p.life > 0);

  const order = standings(state);
  order.forEach((kart, i) => { kart.position = i + 1; });
  if (playerKart(state).finished && state.phase === "racing") {
    state.phase = "finished";
  }
  return state;
}
