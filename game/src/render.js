// All drawing: the track, karts, items, particles, HUD and menus.
// The camera follows the player kart; everything is vector shapes on canvas,
// so the game needs no image files and works fully offline.
import { TRACKS } from "./tracks.js";
import { KARTS } from "./karts.js";
import { ITEMS, itemById } from "./items.js";
import { playerKart, standings, mulberry32 } from "./engine.js";

export const VIEW_W = 1280;
export const VIEW_H = 720;

export function ordinal(n) {
  return n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] || "th");
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const decoCache = new Map();
function decorations(state) {
  const key = state.track.id;
  if (decoCache.has(key)) return decoCache.get(key);
  const rand = mulberry32(state.seed * 7919 + key.length * 131);
  const items = [];
  const samples = state.line.samples;
  for (let i = 0; i < 900 && items.length < 240; i++) {
    const x = (rand() - 0.5) * 2300;
    const y = (rand() - 0.5) * 1900;
    let near = false;
    for (let s = 0; s < samples.length; s += 6) {
      const dx = samples[s].x - x, dy = samples[s].y - y;
      if (dx * dx + dy * dy < 150 * 150) { near = true; break; }
    }
    if (!near) items.push({ x, y, r: 12 + rand() * 22, flip: rand() > 0.5 });
  }
  decoCache.set(key, items);
  return items;
}

function drawDeco(ctx, kind, d, palette) {
  ctx.save();
  ctx.translate(d.x, d.y);
  if (kind === "tree" || kind === "pine") {
    ctx.fillStyle = "rgba(0,0,0,.18)";
    ctx.beginPath(); ctx.ellipse(6, 8, d.r, d.r * 0.55, 0, 0, 7); ctx.fill();
    ctx.fillStyle = kind === "pine" ? "#2e6b4f" : "#3e7d32";
    ctx.beginPath(); ctx.arc(0, 0, d.r, 0, 7); ctx.fill();
    ctx.fillStyle = kind === "pine" ? "#3a8563" : "#57a047";
    ctx.beginPath(); ctx.arc(-d.r * 0.3, -d.r * 0.3, d.r * 0.62, 0, 7); ctx.fill();
    if (kind === "tree") {
      ctx.fillStyle = "#e23b3b";
      for (let i = 0; i < 5; i++) {
        const a = i * 1.7 + d.r;
        ctx.beginPath(); ctx.arc(Math.cos(a) * d.r * 0.55, Math.sin(a) * d.r * 0.55, 3.4, 0, 7); ctx.fill();
      }
    }
  } else if (kind === "cactus") {
    ctx.fillStyle = "#3f8f5f";
    roundRect(ctx, -6, -d.r, 12, d.r * 2, 6); ctx.fill();
    roundRect(ctx, -d.r * 0.8, -d.r * 0.4, 9, d.r * 0.8, 4); ctx.fill();
    roundRect(ctx, d.r * 0.55, -d.r * 0.7, 9, d.r * 0.9, 4); ctx.fill();
  } else if (kind === "crate") {
    ctx.fillStyle = d.flip ? "#b07a45" : "#8a5a2b";
    ctx.fillRect(-d.r * 0.7, -d.r * 0.7, d.r * 1.4, d.r * 1.4);
    ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 3;
    ctx.strokeRect(-d.r * 0.7, -d.r * 0.7, d.r * 1.4, d.r * 1.4);
    ctx.beginPath();
    ctx.moveTo(-d.r * 0.7, -d.r * 0.7); ctx.lineTo(d.r * 0.7, d.r * 0.7);
    ctx.moveTo(d.r * 0.7, -d.r * 0.7); ctx.lineTo(-d.r * 0.7, d.r * 0.7);
    ctx.stroke();
  } else if (kind === "ruin") {
    ctx.fillStyle = "#9a8f7a";
    ctx.fillRect(-d.r * 0.5, -d.r, d.r, d.r * 2);
    ctx.fillStyle = "#7d7260";
    ctx.fillRect(-d.r * 0.7, -d.r * 1.1, d.r * 1.4, d.r * 0.35);
    ctx.fillStyle = "#4c8a52";
    ctx.beginPath(); ctx.arc(0, -d.r * 0.9, d.r * 0.5, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = "#5d4a44";
    ctx.beginPath();
    ctx.moveTo(-d.r, d.r * 0.7); ctx.lineTo(-d.r * 0.3, -d.r); ctx.lineTo(d.r * 0.7, -d.r * 0.4); ctx.lineTo(d.r, d.r * 0.7);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ff7a33";
    ctx.beginPath(); ctx.arc(0, -d.r * 0.2, d.r * 0.22, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function strokeCentreline(ctx, state, width, style, dash) {
  const samples = state.line.samples;
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i += 2) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = "round";
  ctx.setLineDash(dash || []);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function drawKart(ctx, kart, scale = 1, label = true) {
  const spec = kart.spec;
  const shrinkScale = kart.shrink > 0 ? 0.64 : 1;
  const airScale = kart.air > 0 ? 1.22 : 1;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath();
  ctx.ellipse(4, 8 + (kart.air > 0 ? 12 : 0), 30 * scale, 17 * scale, kart.angle, 0, 7);
  ctx.fill();
  ctx.rotate(kart.angle);
  ctx.scale(scale * shrinkScale * airScale, scale * shrinkScale * airScale);
  if (kart.ghost > 0) ctx.globalAlpha = 0.55;
  // Wheels
  ctx.fillStyle = "#1c1f26";
  for (const [wx, wy] of [[16, -19], [16, 12], [-18, -20], [-18, 13]]) {
    roundRect(ctx, wx, wy, 15, 8, 3); ctx.fill();
  }
  // Body
  ctx.fillStyle = spec.color;
  roundRect(ctx, -26, -17, 54, 34, 11); ctx.fill();
  ctx.fillStyle = spec.accent;
  roundRect(ctx, 8, -13, 20, 26, 8); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.85)";
  roundRect(ctx, -24, -5, 30, 10, 5); ctx.fill();
  // Seat and driver
  ctx.fillStyle = "#26303c";
  roundRect(ctx, -18, -11, 20, 22, 7); ctx.fill();
  ctx.fillStyle = spec.accent;
  ctx.beginPath(); ctx.arc(-6, 0, 10.5, 0, 7); ctx.fill();
  ctx.fillStyle = spec.color;
  ctx.beginPath(); ctx.arc(-6, 0, 10.5, Math.PI * 0.9, Math.PI * 1.9); ctx.fill();
  ctx.fillStyle = "#2e7d32";
  ctx.beginPath(); ctx.ellipse(-13, -8, 7, 3.4, -0.7, 0, 7); ctx.fill();
  // Number roundel
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(17, 0, 8, 0, 7); ctx.fill();
  ctx.fillStyle = "#1c2430";
  ctx.font = "bold 11px Trebuchet MS, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(String(kart.slot + 1), 17, 1);
  ctx.restore();

  if (kart.shield) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,217,77,.95)";
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 7]);
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 40 * scale, performance.now() / 300, performance.now() / 300 + 7); ctx.stroke();
    ctx.restore();
  }
  if (kart.bubble > 0) {
    ctx.save();
    ctx.strokeStyle = "rgba(111,211,231,.8)";
    ctx.fillStyle = "rgba(111,211,231,.14)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 190 * scale, 0, 7); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  if (kart.spin > 0) {
    ctx.save();
    ctx.fillStyle = "#ffd94d";
    ctx.font = "bold 20px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    for (let i = 0; i < 3; i++) {
      const a = performance.now() / 160 + i * 2.1;
      ctx.fillText("✦", kart.x + Math.cos(a) * 30, kart.y - 30 + Math.sin(a) * 8);
    }
    ctx.restore();
  }
  if (label) {
    ctx.save();
    ctx.font = "bold 15px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(10,18,26,.62)";
    const w = ctx.measureText(kart.spec.name).width + 16;
    roundRect(ctx, kart.x - w / 2, kart.y - 58 * scale, w, 22, 11); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? "#ffd94d" : "#ffffff";
    ctx.fillText(kart.isPlayer ? `${kart.spec.name} (you)` : kart.spec.name, kart.x, kart.y - 42 * scale);
    if (kart.isPlayer) {
      ctx.fillStyle = "#ffd94d";
      ctx.beginPath();
      ctx.moveTo(kart.x - 9, kart.y - 78 * scale);
      ctx.lineTo(kart.x + 9, kart.y - 78 * scale);
      ctx.lineTo(kart.x, kart.y - 64 * scale);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawWorld(ctx, state, now) {
  const track = state.track;
  const pal = track.palette;
  const player = playerKart(state);
  const camX = player.x - VIEW_W / 2;
  const camY = player.y - VIEW_H / 2;
  ctx.fillStyle = pal.ground;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(-camX, -camY);
  // Mown checker ground
  ctx.fillStyle = pal.groundAlt;
  const cell = 170;
  const x0 = Math.floor(camX / cell) * cell, y0 = Math.floor(camY / cell) * cell;
  for (let gx = x0; gx < camX + VIEW_W + cell; gx += cell) {
    for (let gy = y0; gy < camY + VIEW_H + cell; gy += cell) {
      if (((gx / cell + gy / cell) & 1) === 0) ctx.fillRect(gx, gy, cell, cell);
    }
  }
  for (const d of decorations(state)) {
    if (d.x > camX - 80 && d.x < camX + VIEW_W + 80 && d.y > camY - 80 && d.y < camY + VIEW_H + 80) {
      drawDeco(ctx, pal.deco, d, pal);
    }
  }
  // Shortcut dirt chord
  const sc = state.shortcut;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#c9a86a";
  ctx.lineWidth = 104;
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.55)";
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 18]);
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  ctx.setLineDash([]);
  ctx.save();
  ctx.translate((sc.ax + sc.bx) / 2, (sc.ay + sc.by) / 2);
  ctx.rotate(Math.atan2(sc.by - sc.ay, sc.bx - sc.ax));
  ctx.font = "bold 21px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(70,48,20,.85)";
  ctx.fillText(track.shortcut.toUpperCase(), 0, 7);
  ctx.restore();

  // Road: edge, kerbs, asphalt, centre dashes
  strokeCentreline(ctx, state, track.width + 26, pal.edge);
  strokeCentreline(ctx, state, track.width + 14, pal.kerb, [42, 42]);
  strokeCentreline(ctx, state, track.width, pal.road);
  strokeCentreline(ctx, state, 5, "rgba(255,255,255,.5)", [30, 34]);

  // Start / finish checker band
  const s0 = state.line.samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(Math.atan2(s0.ty, s0.tx));
  const half = track.width / 2;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 10; col++) {
      ctx.fillStyle = (row + col) % 2 ? "#14181f" : "#ffffff";
      ctx.fillRect(-21 + row * 14, -half + col * (track.width / 10), 14, track.width / 10);
    }
  }
  ctx.restore();

  // Boost pads
  for (const pad of state.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(Math.atan2(pad.ty, pad.tx));
    ctx.fillStyle = "#ff8c2b";
    roundRect(ctx, -34, -52, 68, 104, 12); ctx.fill();
    ctx.fillStyle = "#ffe14d";
    for (const off of [-18, 4]) {
      ctx.beginPath();
      ctx.moveTo(off - 10, -34); ctx.lineTo(off + 16, 0); ctx.lineTo(off - 10, 34);
      ctx.lineTo(off - 2, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // Coins
  for (const coin of state.coins) {
    if (coin.taken) continue;
    const squish = Math.abs(Math.cos(now / 320 + coin.spin));
    ctx.save();
    ctx.translate(coin.x, coin.y);
    ctx.scale(0.35 + squish * 0.65, 1);
    ctx.fillStyle = "#f5b301";
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffd94d";
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill();
    ctx.restore();
  }
  // Item boxes
  for (const box of state.boxes) {
    if (box.timer > 0) continue;
    const bob = Math.sin(now / 260 + box.x * 0.01) * 5;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(now / 500 + box.y * 0.01) * 0.22);
    const grad = ctx.createLinearGradient(-20, -20, 20, 20);
    grad.addColorStop(0, "#ff6b81"); grad.addColorStop(0.5, "#ffd94d"); grad.addColorStop(1, "#4dc3ff");
    ctx.fillStyle = grad;
    roundRect(ctx, -21, -21, 42, 42, 9); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 3;
    roundRect(ctx, -21, -21, 42, 42, 9); ctx.stroke();
    ctx.fillStyle = "#17324a";
    ctx.font = "bold 30px Trebuchet MS, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("?", 0, 2);
    ctx.restore();
  }
  // Hazards
  for (const hz of state.hazards) {
    ctx.save();
    ctx.translate(hz.x, hz.y);
    if (hz.kind === "peel") {
      ctx.fillStyle = "#ffe14d";
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath(); ctx.ellipse(13, 0, 15, 6, 0.5, 0, 7); ctx.fill();
      }
      ctx.fillStyle = "#e8b90f";
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = "rgba(28,30,40,.88)";
      ctx.beginPath(); ctx.ellipse(0, 0, 30, 21, 0.4, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(120,90,200,.5)";
      ctx.beginPath(); ctx.ellipse(-8, -5, 13, 7, 0.4, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  // Particles under karts
  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / 0.55) * 0.75;
    ctx.fillStyle = p.kind === "flame" ? "#ff8c2b" : p.kind === "dust" ? "#c9a86a" : p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.kind === "flame" ? 11 : 9, 0, 7); ctx.fill();
    ctx.restore();
  }
  // Projectiles
  for (const proj of state.projectiles) {
    ctx.save();
    ctx.translate(proj.x, proj.y);
    ctx.rotate(Math.atan2(proj.vy, proj.vx));
    if (proj.kind === "berry") {
      ctx.fillStyle = "#e23b6e";
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(-4, -5, 5, 0, 7); ctx.fill();
      ctx.fillStyle = "#2e7d32";
      ctx.beginPath(); ctx.ellipse(2, -14, 8, 4, 0.5, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = "#8a5a2b";
      ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-14, -10); ctx.lineTo(-8, 0); ctx.lineTo(-14, 10); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // Karts, player last so it reads on top
  const sorted = [...state.karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const kart of sorted) drawKart(ctx, kart, 1.12, true);
  ctx.restore();
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(13,24,36,${alpha})`;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.22)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

function drawMinimap(ctx, state) {
  const x = VIEW_W - 236, y = 64, w = 212, h = 158;
  panel(ctx, x, y, w, h, 0.66);
  const samples = state.line.samples;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const s of samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  const scale = Math.min((w - 24) / (maxX - minX), (h - 24) / (maxY - minY));
  const ox = x + w / 2 - ((minX + maxX) / 2) * scale;
  const oy = y + h / 2 - ((minY + maxY) / 2) * scale;
  ctx.beginPath();
  samples.forEach((s, i) => {
    const px = ox + s.x * scale, py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 7;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.strokeStyle = "#5b5f6b";
  ctx.lineWidth = 4;
  ctx.stroke();
  for (const kart of state.karts) {
    ctx.fillStyle = kart.spec.color;
    ctx.beginPath();
    ctx.arc(ox + kart.x * scale, oy + kart.y * scale, kart.isPlayer ? 7 : 5, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.stroke();
  }
}

function drawHud(ctx, state) {
  const player = playerKart(state);
  ctx.textBaseline = "alphabetic";
  // Position + lap, top left
  panel(ctx, 22, 20, 252, 104);
  ctx.fillStyle = "#ffd94d";
  ctx.font = "bold 52px Trebuchet MS, sans-serif";
  ctx.textAlign = "left";
  const posText = ordinal(player.position);
  ctx.fillText(posText, 40, 76);
  const posWidth = ctx.measureText(posText).width;
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 24px Trebuchet MS, sans-serif";
  ctx.fillText(`/ 8`, 48 + posWidth, 76);
  ctx.font = "bold 25px Trebuchet MS, sans-serif";
  ctx.fillText(`LAP ${player.lap}/${state.track.laps}`, 40, 112);
  ctx.fillStyle = "#b9cdd9";
  ctx.font = "17px Trebuchet MS, sans-serif";
  ctx.fillText(state.track.name, 158, 112);

  // Time, top right
  panel(ctx, VIEW_W - 236, 20, 212, 38);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 24px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(formatTime(state.time), VIEW_W - 130, 48);
  drawMinimap(ctx, state);

  // Standings, right side under minimap
  const order = standings(state);
  panel(ctx, VIEW_W - 236, 234, 212, 8 * 27 + 14, 0.6);
  ctx.textAlign = "left";
  order.forEach((kart, i) => {
    const y = 234 + 30 + i * 27;
    ctx.fillStyle = kart.spec.color;
    ctx.beginPath(); ctx.arc(VIEW_W - 212, y - 6, 8, 0, 7); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? "#ffd94d" : "#ffffff";
    ctx.font = `${kart.isPlayer ? "bold " : ""}18px Trebuchet MS, sans-serif`;
    ctx.fillText(`${i + 1}. ${kart.spec.name}${kart.finished ? " ✓" : ""}`, VIEW_W - 196, y);
  });

  // Item slot, bottom left
  panel(ctx, 22, VIEW_H - 128, 252, 106);
  ctx.fillStyle = "#b9cdd9";
  ctx.font = "bold 15px Trebuchet MS, sans-serif";
  ctx.fillText("ITEM  [Space]", 40, VIEW_H - 102);
  if (player.item) {
    const item = itemById(player.item);
    ctx.fillStyle = item.color;
    roundRect(ctx, 40, VIEW_H - 92, 58, 58, 12); ctx.fill();
    ctx.fillStyle = "#17324a";
    ctx.font = "bold 30px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(item.icon, 69, VIEW_H - 53);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 21px Trebuchet MS, sans-serif";
    ctx.fillText(item.name, 112, VIEW_H - 66);
    ctx.fillStyle = "#b9cdd9";
    ctx.font = "16px Trebuchet MS, sans-serif";
    ctx.fillText(player.itemCharges > 1 ? `${item.blurb} ×${player.itemCharges}` : item.blurb, 112, VIEW_H - 42);
  } else {
    ctx.fillStyle = "rgba(255,255,255,.35)";
    roundRect(ctx, 40, VIEW_H - 92, 58, 58, 12); ctx.stroke();
    ctx.font = "bold 30px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("?", 69, VIEW_H - 53);
    ctx.textAlign = "left";
    ctx.fillStyle = "#b9cdd9";
    ctx.font = "17px Trebuchet MS, sans-serif";
    ctx.fillText("Drive through a ? box", 112, VIEW_H - 58);
  }

  // Speed + drift meter + coins, bottom right
  panel(ctx, VIEW_W - 274, VIEW_H - 128, 252, 106);
  const kmh = Math.round(Math.abs(player.speed) * 0.42);
  ctx.fillStyle = player.boost > 0 ? "#ff9f2b" : "#ffffff";
  ctx.font = "bold 46px Trebuchet MS, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(String(kmh), VIEW_W - 108, VIEW_H - 66);
  ctx.font = "bold 19px Trebuchet MS, sans-serif";
  ctx.fillText("km/h", VIEW_W - 44, VIEW_H - 66);
  ctx.fillStyle = "#f5b301";
  ctx.beginPath(); ctx.arc(VIEW_W - 248, VIEW_H - 80, 11, 0, 7); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 21px Trebuchet MS, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`× ${player.coins}`, VIEW_W - 230, VIEW_H - 72);
  // Drift charge bar
  ctx.fillStyle = "rgba(255,255,255,.2)";
  roundRect(ctx, VIEW_W - 252, VIEW_H - 48, 208, 14, 7); ctx.fill();
  const charge = Math.min(1, player.driftCharge / 1.5);
  if (charge > 0) {
    ctx.fillStyle = player.driftCharge > 1.5 ? "#ff9f2b" : player.driftCharge > 0.65 ? "#4dc3ff" : "#bfe6ff";
    roundRect(ctx, VIEW_W - 252, VIEW_H - 48, 208 * charge, 14, 7); ctx.fill();
  }
  ctx.fillStyle = "#b9cdd9";
  ctx.font = "14px Trebuchet MS, sans-serif";
  ctx.fillText(player.drifting ? "DRIFT! Release Shift to boost" : "Hold Shift + steer to drift", VIEW_W - 252, VIEW_H - 56 + 34);

  // Centre message / countdown
  ctx.textAlign = "center";
  if (state.phase === "countdown") {
    const n = Math.ceil(state.countdown - 0.4);
    ctx.font = "bold 110px Trebuchet MS, sans-serif";
    ctx.fillStyle = "rgba(13,24,36,.55)";
    ctx.fillText(n > 0 ? String(n) : "GO!", VIEW_W / 2 + 4, 196);
    ctx.fillStyle = "#ffd94d";
    ctx.fillText(n > 0 ? String(n) : "GO!", VIEW_W / 2, 192);
    ctx.font = "bold 30px Trebuchet MS, sans-serif";
    const sub = `${state.track.name} — ${state.track.laps} laps, 8 karts`;
    const subW = ctx.measureText(sub).width + 44;
    panel(ctx, VIEW_W / 2 - subW / 2, 212, subW, 50, 0.78);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(sub, VIEW_W / 2, 248);
  } else if (state.messageTimer > 0 && state.message) {
    ctx.font = "bold 38px Trebuchet MS, sans-serif";
    const w = ctx.measureText(state.message).width + 48;
    panel(ctx, VIEW_W / 2 - w / 2, 26, w, 58, 0.78);
    ctx.fillStyle = state.message === "GO!" ? "#7be495" : "#ffd94d";
    ctx.fillText(state.message, VIEW_W / 2, 68);
  }
  if (player.wrongWay) {
    ctx.font = "bold 44px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#ff5a5a";
    ctx.fillText("WRONG WAY!", VIEW_W / 2, 170);
  }
  if (player.onShortcut) {
    ctx.font = "bold 26px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#ffe14d";
    ctx.fillText(`Shortcut: ${state.track.shortcut}!`, VIEW_W / 2, 128);
  }
}

export function drawRace(ctx, state, now) {
  drawWorld(ctx, state, now);
  drawHud(ctx, state);
}

// ---- Menus ---------------------------------------------------------------

function menuBackground(ctx, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#8fd0f2");
  grad.addColorStop(0.55, "#cdeeb8");
  grad.addColorStop(1, "#79b657");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Rolling hills and a road ribbon
  ctx.fillStyle = "#6cab4e";
  ctx.beginPath();
  ctx.ellipse(240, 760, 560, 220, 0, 0, 7);
  ctx.ellipse(1080, 780, 620, 240, 0, 0, 7);
  ctx.fill();
  ctx.strokeStyle = "#5b5f6b";
  ctx.lineWidth = 92;
  ctx.beginPath();
  ctx.moveTo(-60, 640);
  ctx.bezierCurveTo(360, 520, 700, 700, 1340, 560);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.65)";
  ctx.lineWidth = 6;
  ctx.setLineDash([36, 30]);
  ctx.beginPath();
  ctx.moveTo(-60, 640);
  ctx.bezierCurveTo(360, 520, 700, 700, 1340, 560);
  ctx.stroke();
  ctx.setLineDash([]);
  // Parade of all eight karts
  KARTS.forEach((spec, i) => {
    const x = 120 + i * 148 + Math.sin(now / 420 + i) * 8;
    const y = 618 - Math.abs(Math.sin(now / 300 + i * 1.3)) * 10;
    drawKart(ctx, {
      spec, slot: i, x, y, angle: -0.06, shrink: 0, air: 0, ghost: 0,
      shield: false, bubble: 0, spin: 0, isPlayer: false,
    }, 1.25, false);
  });
}

export function drawTitle(ctx, now) {
  menuBackground(ctx, now);
  ctx.textAlign = "center";
  ctx.font = "bold 92px Trebuchet MS, sans-serif";
  ctx.fillStyle = "rgba(13,24,36,.45)";
  ctx.fillText("DRIFTFRUIT", VIEW_W / 2 + 4, 158);
  ctx.fillStyle = "#e23b3b";
  ctx.fillText("DRIFTFRUIT", VIEW_W / 2, 154);
  ctx.font = "bold 64px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#17324a";
  ctx.fillText("GRAND PRIX", VIEW_W / 2, 228);
  ctx.font = "bold 30px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#ffffff";
  const line = "8 karts  ·  6 tracks  ·  12 items  ·  drift-boost + lap counter";
  const w = ctx.measureText(line).width + 56;
  panel(ctx, VIEW_W / 2 - w / 2, 256, w, 54, 0.72);
  ctx.fillText(line, VIEW_W / 2, 293);
  ctx.font = "23px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#17324a";
  ctx.fillText("Arrows / WASD drive · Shift drift-boost · Space item · mouse works too", VIEW_W / 2, 372);
  const pulse = 1 + Math.sin(now / 280) * 0.03;
  ctx.save();
  ctx.translate(VIEW_W / 2, 448);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = "#e23b3b";
  roundRect(ctx, -190, -38, 380, 76, 38); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 34px Trebuchet MS, sans-serif";
  ctx.fillText("▶  START RACE", 0, 12);
  ctx.restore();
  ctx.font = "19px Trebuchet MS, sans-serif";
  ctx.fillStyle = "rgba(23,50,74,.85)";
  ctx.fillText("Pick a track, pick your fruit, cross the finish first.", VIEW_W / 2, 528);
}

export const TRACK_CARD = { x: 70, y: 150, w: 360, h: 218, gapX: 30, gapY: 26 };
export function trackCardRect(i) {
  const col = i % 3, row = Math.floor(i / 3);
  return {
    x: TRACK_CARD.x + col * (TRACK_CARD.w + TRACK_CARD.gapX),
    y: TRACK_CARD.y + row * (TRACK_CARD.h + TRACK_CARD.gapY),
    w: TRACK_CARD.w, h: TRACK_CARD.h,
  };
}

export function drawTrackSelect(ctx, now, hover) {
  menuBackground(ctx, now);
  ctx.textAlign = "center";
  ctx.font = "bold 54px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#17324a";
  ctx.fillText("Choose your track — 6 circuits", VIEW_W / 2, 92);
  ctx.font = "21px Trebuchet MS, sans-serif";
  ctx.fillText("Every track hides a shortcut. Click a card or press 1–6.", VIEW_W / 2, 128);
  TRACKS.forEach((track, i) => {
    const r = trackCardRect(i);
    ctx.save();
    panel(ctx, r.x, r.y, r.w, r.h, hover === i ? 0.92 : 0.8);
    if (hover === i) {
      ctx.strokeStyle = "#ffd94d"; ctx.lineWidth = 4;
      roundRect(ctx, r.x, r.y, r.w, r.h, 14); ctx.stroke();
    }
    // Mini outline of the real centreline shape
    const pts = track.points;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const [px, py] of pts) {
      minX = Math.min(minX, px); maxX = Math.max(maxX, px);
      minY = Math.min(minY, py); maxY = Math.max(maxY, py);
    }
    const scale = Math.min(150 / (maxX - minX), 104 / (maxY - minY));
    const ox = r.x + 96 - ((minX + maxX) / 2) * scale;
    const oy = r.y + 92 - ((minY + maxY) / 2) * scale;
    ctx.beginPath();
    pts.forEach(([px, py], j) => {
      const cx = ox + px * scale, cy = oy + py * scale;
      if (j === 0) ctx.moveTo(cx, cy);
      else {
        const [qx, qy] = pts[j - 1];
        ctx.quadraticCurveTo(ox + qx * scale, oy + qy * scale, (ox + qx * scale + cx) / 2, (oy + qy * scale + cy) / 2);
      }
    });
    ctx.closePath();
    ctx.strokeStyle = track.palette.kerb;
    ctx.lineWidth = 13; ctx.lineJoin = "round"; ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 8; ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffd94d";
    ctx.font = "bold 26px Trebuchet MS, sans-serif";
    ctx.fillText(`${i + 1}. ${track.name}`, r.x + 182, r.y + 52);
    ctx.fillStyle = "#ffffff";
    ctx.font = "18px Trebuchet MS, sans-serif";
    wrapText(ctx, track.tagline, r.x + 182, r.y + 86, 162, 23);
    ctx.fillStyle = "#b9cdd9";
    ctx.font = "bold 17px Trebuchet MS, sans-serif";
    ctx.fillText(`${track.laps} laps · shortcut:`, r.x + 24, r.y + r.h - 44);
    ctx.fillStyle = "#ffe14d";
    ctx.fillText(track.shortcut, r.x + 24, r.y + r.h - 18);
    ctx.restore();
  });
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "", yy = y;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word; yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

export const KART_CARD = { x: 86, y: 168, w: 258, h: 196, gapX: 26, gapY: 24 };
export function kartCardRect(i) {
  const col = i % 4, row = Math.floor(i / 4);
  return {
    x: KART_CARD.x + col * (KART_CARD.w + KART_CARD.gapX),
    y: KART_CARD.y + row * (KART_CARD.h + KART_CARD.gapY),
    w: KART_CARD.w, h: KART_CARD.h,
  };
}

function statBar(ctx, x, y, label, value, color) {
  ctx.fillStyle = "#b9cdd9";
  ctx.font = "bold 14px Trebuchet MS, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(label, x, y + 5);
  ctx.fillStyle = "rgba(255,255,255,.2)";
  roundRect(ctx, x + 58, y - 6, 120, 11, 5); ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x + 58, y - 6, 120 * Math.max(0.08, Math.min(1, value)), 11, 5); ctx.fill();
}

export function drawKartSelect(ctx, now, hover, trackName) {
  menuBackground(ctx, now);
  ctx.textAlign = "center";
  ctx.font = "bold 54px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#17324a";
  ctx.fillText("Choose your kart — 8 racers", VIEW_W / 2, 92);
  ctx.font = "21px Trebuchet MS, sans-serif";
  ctx.fillText(`Next up: ${trackName}. Click a kart or press 1–8.`, VIEW_W / 2, 128);
  KARTS.forEach((spec, i) => {
    const r = kartCardRect(i);
    panel(ctx, r.x, r.y, r.w, r.h, hover === i ? 0.94 : 0.82);
    if (hover === i) {
      ctx.strokeStyle = "#ffd94d"; ctx.lineWidth = 4;
      roundRect(ctx, r.x, r.y, r.w, r.h, 14); ctx.stroke();
    }
    drawKart(ctx, {
      spec, slot: i, x: r.x + 62, y: r.y + 52, angle: -0.12, shrink: 0, air: 0,
      ghost: 0, shield: false, bubble: 0, spin: 0, isPlayer: false,
    }, 1.35, false);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffd94d";
    ctx.font = "bold 27px Trebuchet MS, sans-serif";
    ctx.fillText(`${i + 1}. ${spec.name}`, r.x + 118, r.y + 48);
    ctx.fillStyle = "#ffffff";
    ctx.font = "18px Trebuchet MS, sans-serif";
    ctx.fillText(spec.fruit, r.x + 118, r.y + 76);
    statBar(ctx, r.x + 24, r.y + 116, "SPEED", (spec.topSpeed - 310) / 45, "#ff6b81");
    statBar(ctx, r.x + 24, r.y + 142, "ACCEL", (spec.accel - 180) / 55, "#ffd94d");
    statBar(ctx, r.x + 24, r.y + 168, "GRIP", (spec.grip - 0.82) / 0.34, "#4dc3ff");
  });
}

export function drawResults(ctx, state, now) {
  drawWorld(ctx, state, now);
  ctx.fillStyle = "rgba(10,18,28,.55)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const order = standings(state);
  const player = playerKart(state);
  const finalPosition = order.indexOf(player) + 1;
  panel(ctx, VIEW_W / 2 - 330, 56, 660, 560, 0.92);
  ctx.textAlign = "center";
  ctx.font = "bold 56px Trebuchet MS, sans-serif";
  ctx.fillStyle = finalPosition === 1 ? "#ffd94d" : "#ffffff";
  ctx.fillText(finalPosition === 1 ? "🏆 YOU WIN!" : `You finished ${ordinal(finalPosition)}`, VIEW_W / 2, 132);
  ctx.font = "22px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#b9cdd9";
  ctx.fillText(`${state.track.name} · ${state.track.laps} laps · your time ${formatTime(player.finishTime || state.time)}`, VIEW_W / 2, 168);
  // Podium top 3
  const podium = [order[1], order[0], order[2]];
  const heights = [86, 122, 62];
  podium.forEach((kart, i) => {
    if (!kart) return;
    const x = VIEW_W / 2 + (i - 1) * 168;
    const top = 392 - heights[i];
    drawKart(ctx, { ...kart, x, y: top - 34, angle: -Math.PI / 2, spin: 0 }, 1.3, false);
    ctx.fillStyle = ["#c0c8d4", "#ffd94d", "#e09a5a"][i];
    ctx.fillRect(x - 72, top, 144, heights[i]);
    ctx.fillStyle = "#17324a";
    ctx.font = "bold 40px Trebuchet MS, sans-serif";
    ctx.fillText(String([2, 1, 3][i]), x, top + 52);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 22px Trebuchet MS, sans-serif";
    ctx.fillText(kart.spec.name, x, top - 78);
  });
  // Full standings
  ctx.textAlign = "left";
  order.forEach((kart, i) => {
    const col = i < 4 ? 0 : 1;
    const row = i % 4;
    const x = VIEW_W / 2 - 288 + col * 310;
    const y = 448 + row * 34;
    ctx.fillStyle = kart.spec.color;
    ctx.beginPath(); ctx.arc(x + 10, y - 7, 9, 0, 7); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? "#ffd94d" : "#ffffff";
    ctx.font = `${kart.isPlayer ? "bold " : ""}21px Trebuchet MS, sans-serif`;
    ctx.fillText(`${i + 1}. ${kart.spec.name}${kart.isPlayer ? " (you)" : ""}`, x + 30, y);
    ctx.fillStyle = "#b9cdd9";
    ctx.font = "18px Trebuchet MS, sans-serif";
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : `lap ${kart.lap}`, x + 196, y);
  });
  ctx.textAlign = "center";
  ctx.fillStyle = "#7be495";
  ctx.font = "bold 25px Trebuchet MS, sans-serif";
  ctx.fillText("Enter: race again · T: change track · K: change kart", VIEW_W / 2, 592);
}

export function drawItemLegend(ctx) {
  // Used on the title screen footer strip in main.js when space allows.
  ctx.textAlign = "left";
  ctx.font = "bold 16px Trebuchet MS, sans-serif";
  ITEMS.forEach((item, i) => {
    const x = 46 + (i % 6) * 202;
    const y = 668 + Math.floor(i / 6) * 30;
    ctx.fillStyle = item.color;
    roundRect(ctx, x, y - 17, 24, 24, 6); ctx.fill();
    ctx.fillStyle = "#17324a";
    ctx.font = "bold 14px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(item.icon, x + 12, y);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px Trebuchet MS, sans-serif";
    ctx.fillText(item.name, x + 31, y);
  });
}
