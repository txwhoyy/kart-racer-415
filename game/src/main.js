// Boot, screens, input, sound and the deterministic ?shot= scenes used for
// the entry screenshots. Game logic lives in engine.js, drawing in render.js.
import { TRACKS, trackById } from "./tracks.js";
import { KARTS } from "./karts.js";
import { createRace, stepRace, playerKart, pointAt } from "./engine.js";
import {
  VIEW_W, VIEW_H, drawRace, drawTitle, drawTrackSelect, drawKartSelect,
  drawResults, trackCardRect, kartCardRect,
} from "./render.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const shot = params.get("shot");
const seed = Number(params.get("seed") || 7);

let screen = "title";
let chosenTrack = TRACKS[0];
let chosenKart = KARTS[0].id;
let race = null;
let hover = -1;
let paused = false;
let muted = false;
const keys = new Set();
let pointer = null;

// ---- tiny synth sound -----------------------------------------------------
let audio = null;
function ensureAudio() {
  if (!audio && !muted) {
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; }
  }
  if (audio && audio.state === "suspended") audio.resume();
}
function beep(freq, dur = 0.12, type = "square", gain = 0.05, slide = 0) {
  if (!audio || muted) return;
  const t = audio.currentTime;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(audio.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
function playEvents(events) {
  const player = race ? playerKart(race) : null;
  for (const ev of events) {
    const mine = player && ev.kart === player.id;
    if (ev.type === "go") { beep(880, 0.35, "square", 0.07); }
    else if (ev.type === "lap") { beep(660, 0.14); setTimeout(() => beep(990, 0.2), 130); }
    else if (ev.type === "finish") { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.28, "triangle", 0.08), i * 160)); }
    else if (!mine) continue;
    else if (ev.type === "item") beep(1180, 0.1, "triangle", 0.06, 500);
    else if (ev.type === "coin") beep(1560, 0.07, "sine", 0.045);
    else if (ev.type === "boost" || ev.type === "driftboost" || ev.type === "pad") beep(300, 0.32, "sawtooth", 0.05, 700);
    else if (ev.type === "spin") beep(700, 0.4, "square", 0.06, -520);
    else if (ev.type === "fire") beep(900, 0.16, "square", 0.05, -450);
    else if (ev.type === "jam") beep(140, 0.45, "sawtooth", 0.07, 900);
    else if (ev.type === "block") beep(520, 0.18, "triangle", 0.07);
    else if (ev.type === "hop") beep(500, 0.2, "sine", 0.06, 600);
  }
}

// ---- input ----------------------------------------------------------------
function playerInput() {
  const left = keys.has("ArrowLeft") || keys.has("KeyA");
  const right = keys.has("ArrowRight") || keys.has("KeyD");
  const up = keys.has("ArrowUp") || keys.has("KeyW");
  const down = keys.has("ArrowDown") || keys.has("KeyS");
  let steer = (right ? 1 : 0) - (left ? 1 : 0);
  let throttle = (up ? 1 : 0) - (down ? 1 : 0);
  if (pointer && screen === "race") {
    throttle = 1;
    steer = Math.max(-1, Math.min(1, (pointer.x - VIEW_W / 2) / 260));
  }
  return {
    throttle,
    steer,
    drift: keys.has("ShiftLeft") || keys.has("ShiftRight"),
    item: keys.has("Space") || keys.has("Enter"),
  };
}

function startRace() {
  race = createRace(chosenTrack, chosenKart, (Math.random() * 1e9) | 0);
  screen = "race";
  paused = false;
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}
function inRect(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

canvas.addEventListener("pointermove", (event) => {
  const p = canvasPos(event);
  if (pointer) pointer = p;
  hover = -1;
  if (screen === "tracks") {
    TRACKS.forEach((_, i) => { if (inRect(p, trackCardRect(i))) hover = i; });
  } else if (screen === "karts") {
    KARTS.forEach((_, i) => { if (inRect(p, kartCardRect(i))) hover = i; });
  }
});
canvas.addEventListener("pointerdown", (event) => {
  ensureAudio();
  const p = canvasPos(event);
  pointer = p;
  if (screen === "title") screen = "tracks";
  else if (screen === "tracks") {
    TRACKS.forEach((track, i) => {
      if (inRect(p, trackCardRect(i))) { chosenTrack = track; screen = "karts"; }
    });
  } else if (screen === "karts") {
    KARTS.forEach((kart, i) => {
      if (inRect(p, kartCardRect(i))) { chosenKart = kart.id; startRace(); }
    });
  } else if (screen === "results") {
    startRace();
  }
});
window.addEventListener("pointerup", () => { pointer = null; });

window.addEventListener("keydown", (event) => {
  ensureAudio();
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
  if (event.repeat) return;
  keys.add(event.code);
  if (event.code === "KeyM") { muted = !muted; return; }
  if (screen === "title" && (event.code === "Enter" || event.code === "Space")) screen = "tracks";
  else if (screen === "tracks") {
    const n = Number(event.key);
    if (n >= 1 && n <= TRACKS.length) { chosenTrack = TRACKS[n - 1]; screen = "karts"; }
  } else if (screen === "karts") {
    const n = Number(event.key);
    if (n >= 1 && n <= KARTS.length) { chosenKart = KARTS[n - 1].id; startRace(); }
    if (event.code === "Escape") screen = "tracks";
  } else if (screen === "race") {
    if (event.code === "KeyP" || event.code === "Escape") paused = !paused;
    if (event.code === "KeyR") startRace();
  } else if (screen === "results") {
    if (event.code === "Enter" || event.code === "KeyR") startRace();
    if (event.code === "KeyT") screen = "tracks";
    if (event.code === "KeyK") screen = "karts";
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.code));

// ---- deterministic screenshot scenes ---------------------------------------
function autopilot(state) {
  const kart = playerKart(state);
  const target = pointAt(state.line, kart.arc + 170 + Math.abs(kart.speed) * 0.4);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  let diff = want - kart.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return {
    throttle: 1,
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    drift: Math.abs(diff) > 0.55 && kart.speed > 240,
    item: false,
  };
}
function simulate(state, seconds) {
  state.phase = "racing";
  state.countdown = 0;
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) stepRace(state, dt, autopilot(state));
  state.events.length = 0;
}
function stageShot(name) {
  if (name === "title") { screen = "title"; return; }
  if (name === "tracks") { screen = "tracks"; hover = 0; return; }
  if (name === "karts") { screen = "karts"; hover = 0; return; }
  if (name === "grid") {
    chosenTrack = trackById("orchard");
    race = createRace(chosenTrack, "pip", seed);
    race.countdown = 2.6;
    race.message = "";
    screen = "race";
    return;
  }
  if (name === "race") {
    chosenTrack = trackById("orchard");
    race = createRace(chosenTrack, "pip", seed);
    simulate(race, 18);
    const player = playerKart(race);
    player.item = "berry";
    player.itemCharges = 1;
    player.boost = Math.max(player.boost, 0.8);
    player.driftCharge = 1.7;
    player.drifting = 1;
    race.message = "Drift-boost! Homing Berry ready";
    race.messageTimer = 3;
    screen = "race";
    return;
  }
  if (name === "items") {
    chosenTrack = trackById("harbor");
    race = createRace(chosenTrack, "plum", seed);
    simulate(race, 22);
    const player = playerKart(race);
    player.item = "triple";
    player.itemCharges = 3;
    player.shield = true;
    const fx = Math.cos(player.angle), fy = Math.sin(player.angle);
    race.hazards.push(
      { kind: "peel", x: player.x + fx * 150 - fy * 40, y: player.y + fy * 150 + fx * 40, owner: "mango", age: 2 },
      { kind: "oil", x: player.x + fx * 230 + fy * 55, y: player.y + fy * 230 - fx * 55, owner: "kiwi", age: 2 },
    );
    race.projectiles.push({
      kind: "berry", x: player.x + fx * 110, y: player.y + fy * 110,
      vx: fx * 520, vy: fy * 520, owner: player.id, life: 4,
    });
    race.message = "Items everywhere — shield up!";
    race.messageTimer = 3;
    screen = "race";
    return;
  }
  if (name === "finish") {
    chosenTrack = trackById("volcano");
    race = createRace(chosenTrack, "pip", seed);
    simulate(race, 30);
    const player = playerKart(race);
    const L = race.line.length;
    player.progress = chosenTrack.laps * L + 40;
    player.lap = chosenTrack.laps;
    player.finished = true;
    player.finishTime = 142.6;
    race.karts.forEach((kart, i) => {
      if (kart === player) return;
      kart.progress = chosenTrack.laps * L - 260 - i * 190;
      kart.lap = chosenTrack.laps;
      kart.finished = i < 2;
      kart.finishTime = 144.1 + i * 1.7;
    });
    race.time = 142.6;
    race.phase = "finished";
    screen = "results";
  }
}
if (shot) stageShot(shot);

// ---- main loop --------------------------------------------------------------
let last = performance.now();
let accumulator = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (screen === "race" && race && !paused && !shot) {
    accumulator += dt;
    const step = 1 / 60;
    while (accumulator >= step) {
      stepRace(race, step, playerInput());
      playEvents(race.events);
      accumulator -= step;
      if (race.phase === "finished") {
        screen = "results";
        break;
      }
    }
  }
  if (screen === "title") drawTitle(ctx, now);
  else if (screen === "tracks") drawTrackSelect(ctx, now, hover);
  else if (screen === "karts") drawKartSelect(ctx, now, hover, chosenTrack.name);
  else if (screen === "race" && race) {
    drawRace(ctx, race, now);
    if (paused) {
      ctx.fillStyle = "rgba(10,18,28,.55)";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 64px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("PAUSED", VIEW_W / 2, 340);
      ctx.font = "25px Trebuchet MS, sans-serif";
      ctx.fillText("P resume · R restart · M mute", VIEW_W / 2, 392);
    }
  } else if (screen === "results" && race) drawResults(ctx, race, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
