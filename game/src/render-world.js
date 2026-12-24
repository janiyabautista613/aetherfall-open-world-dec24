// render-world.js — draws the realm: a pre-rendered terrain atlas with
// coastlines and roads, then live layers for towns, landmarks, bells,
// trees, townsfolk, wildlife, traffic, vehicles, the hero, wisps,
// particles, the route line, day/night light and weather.

import { clamp, dist, hash2, lerp } from './rng.js';
import { TILE, COLS, ROWS, T, terrainAt, isWater } from './worldgen.js';
import { daylight } from './state.js';
import { trackedTarget } from './systems.js';

const TERRAIN_COLORS = {
  [T.DEEP]: '#1d4e6b', [T.WATER]: '#2e7fa8', [T.SAND]: '#e6d29a',
  [T.GRASS]: '#79a85b', [T.FOREST]: '#4e7d46', [T.ROCK]: '#8a8378',
  [T.SNOW]: '#eef4f8', [T.DESERT]: '#e3bd7d', [T.SWAMP]: '#5f7a52',
  [T.ASH]: '#9a948c', [T.LAVA]: '#d95d28', [T.MEADOW]: '#93bd63',
  [T.HIGHLAND]: '#a79bc4',
};

let terrainCanvas = null;
let minimapCanvas = null;

export function buildTerrainCanvas(world) {
  terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = COLS * 4;
  terrainCanvas.height = ROWS * 4;
  const g = terrainCanvas.getContext('2d');
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const t = world.terrain[r * COLS + c];
      g.fillStyle = shade(TERRAIN_COLORS[t], (hash2(c, r, 4242) - 0.5) * 0.13);
      g.fillRect(c * 4, r * 4, 4, 4);
      // Foam where water meets land, sparkle on the shallows.
      if (isWater(t)) {
        const nearLand = [world.terrain[r * COLS + c - 1], world.terrain[r * COLS + c + 1],
          world.terrain[(r - 1) * COLS + c], world.terrain[(r + 1) * COLS + c]]
          .some((n) => n !== undefined && !isWater(n));
        if (nearLand) { g.fillStyle = 'rgba(240,250,255,0.55)'; g.fillRect(c * 4, r * 4, 4, 1.6); }
        else if (hash2(c, r, 777) > 0.93) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(c * 4 + 1, r * 4 + 1, 2, 1); }
      }
      if (t === T.LAVA && hash2(c, r, 31337) > 0.5) { g.fillStyle = '#ffb347'; g.fillRect(c * 4 + 1, r * 4 + 1, 2, 2); }
    }
  }
  // Roads burned into the atlas so the map and the world agree.
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const road of world.roads) {
    for (const [width, color] of [[7, 'rgba(120,92,58,0.85)'], [4.4, '#cbb27f']]) {
      g.strokeStyle = color; g.lineWidth = width;
      g.beginPath();
      road.points.forEach((pt, i) => {
        const x = (pt.x / TILE) * 4, y = (pt.y / TILE) * 4;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      });
      g.stroke();
    }
  }
  minimapCanvas = terrainCanvas;
  return terrainCanvas;
}

export function getTerrainCanvas() { return terrainCanvas; }

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * (1 + amount), 0, 255);
  const g = clamp(((n >> 8) & 255) * (1 + amount), 0, 255);
  const b = clamp((n & 255) * (1 + amount), 0, 255);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function worldToScreen(state, view, x, y) {
  return {
    x: (x - state.camera.x) * state.camera.zoom + view.w / 2,
    y: (y - state.camera.y) * state.camera.zoom + view.h / 2,
  };
}
export function screenToWorld(state, view, x, y) {
  return {
    x: (x - view.w / 2) / state.camera.zoom + state.camera.x,
    y: (y - view.h / 2) / state.camera.zoom + state.camera.y,
  };
}

export function renderWorld(ctx, state, world, view) {
  const cam = state.camera, z = cam.zoom;
  ctx.fillStyle = '#1d4e6b';
  ctx.fillRect(0, 0, view.w, view.h);
  // Terrain atlas, scaled from its 4px-per-tile render.
  const scale = (TILE / 4) * z;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(terrainCanvas,
    view.w / 2 - cam.x * z, view.h / 2 - cam.y * z,
    COLS * 4 * scale, ROWS * 4 * scale);

  const viewR = Math.hypot(view.w, view.h) / 2 / z + 140;
  const visible = (x, y, pad = 0) => dist(x, y, cam.x, cam.y) < viewR + pad;

  drawRouteLine(ctx, state, world, view);
  drawShards(ctx, state, world, view, visible);
  drawLandmarks(ctx, state, world, view, visible);
  drawBells(ctx, state, world, view, visible);
  drawTowns(ctx, state, world, view, visible);
  drawTrees(ctx, state, world, view, visible);
  drawTraffic(ctx, state, view);
  for (const v of world.vehicles) if (visible(v.x, v.y)) drawVehicle(ctx, state, view, v, false);
  for (const w of state.wildlife) if (visible(w.x, w.y)) drawWildlife(ctx, state, view, w);
  for (const npc of world.npcs) if (visible(npc.x, npc.y)) drawPerson(ctx, state, view, npc.x, npc.y, npc.angle, `hsl(${npc.hue} 45% 52%)`, npc.name, state.time * 6 + npc.seed * 9);
  drawPlayer(ctx, state, world, view);
  for (const wisp of state.wisps) drawWisp(ctx, state, view, wisp);
  drawParticles(ctx, state, view);
  drawObjectiveBeacon(ctx, state, world, view);
  applyLighting(ctx, state, world, view, visible);
}

function drawRouteLine(ctx, state, world, view) {
  const target = trackedTarget(state, world);
  if (!target) return;
  const p = state.player;
  const a = worldToScreen(state, view, p.x, p.y);
  const b = worldToScreen(state, view, target.x, target.y);
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d < 40) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,209,102,0.9)';
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 14]);
  ctx.lineDashOffset = -state.time * 46;
  ctx.lineCap = 'round';
  ctx.beginPath();
  // A gentle arc so the route reads as a journey, not a laser.
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - Math.min(120, d * 0.14);
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(mx, my, b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Edge arrow when the objective is off-screen.
  if (b.x < 30 || b.x > view.w - 30 || b.y < 30 || b.y > view.h - 30) {
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const ex = clamp(b.x, 56, view.w - 56), ey = clamp(b.y, 86, view.h - 96);
    ctx.translate(ex, ey); ctx.rotate(angle);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-9, -10); ctx.lineTo(-4, 0); ctx.lineTo(-9, 10); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawObjectiveBeacon(ctx, state, world, view) {
  const target = trackedTarget(state, world);
  if (!target) return;
  const s = worldToScreen(state, view, target.x, target.y);
  if (s.x < -80 || s.x > view.w + 80 || s.y < -120 || s.y > view.h + 80) return;
  const bob = Math.sin(state.time * 3.2) * 6;
  ctx.save();
  const grad = ctx.createLinearGradient(s.x, s.y - 190, s.x, s.y);
  grad.addColorStop(0, 'rgba(255,209,102,0)');
  grad.addColorStop(1, 'rgba(255,209,102,0.4)');
  ctx.fillStyle = grad;
  ctx.fillRect(s.x - 13, s.y - 190, 26, 190);
  ctx.fillStyle = '#ffd166';
  ctx.strokeStyle = 'rgba(90,60,10,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(s.x, s.y - 52 + bob); ctx.lineTo(s.x + 15, s.y - 30 + bob);
  ctx.lineTo(s.x, s.y - 8 + bob); ctx.lineTo(s.x - 15, s.y - 30 + bob);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawShards(ctx, state, world, view, visible) {
  for (const shard of world.shards) {
    if (shard.taken || !visible(shard.x, shard.y)) continue;
    const s = worldToScreen(state, view, shard.x, shard.y);
    const pulse = 0.75 + Math.sin(state.time * 4 + shard.seed * 20) * 0.25;
    ctx.save();
    ctx.translate(s.x, s.y - 10 - Math.sin(state.time * 2.4 + shard.seed * 9) * 4);
    ctx.rotate(state.time * 1.6 + shard.seed * 6);
    ctx.fillStyle = `rgba(255,226,130,${pulse})`;
    ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 14;
    const r = 8 * state.camera.zoom;
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.42, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.42, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

const LANDMARK_DRAW = {
  shrine: drawShrine, tower: drawTower, ruin: drawRuin, falls: drawFalls,
  grove: drawGrove, obelisk: drawObelisk, cave: drawCave, lighthouse: drawLighthouse,
  statue: drawStatue, crystal: drawCrystal, spring: drawSpring, bridge: drawBridge,
};

function drawLandmarks(ctx, state, world, view, visible) {
  for (const lm of world.landmarks) {
    if (!visible(lm.x, lm.y, 90)) continue;
    const s = worldToScreen(state, view, lm.x, lm.y);
    const z = state.camera.zoom;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(z, z);
    // Soft shadow + discovery ring.
    ctx.fillStyle = 'rgba(30,40,30,0.28)';
    ctx.beginPath(); ctx.ellipse(4, 10, 30, 11, 0, 0, Math.PI * 2); ctx.fill();
    if (state.discovered.has(lm.id)) {
      ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 8, 40, 15, 0, 0, Math.PI * 2); ctx.stroke();
    }
    LANDMARK_DRAW[lm.kind]?.(ctx, state, lm);
    ctx.restore();
    // Name plate for nearby or discovered landmarks.
    const d = dist(lm.x, lm.y, state.player.x, state.player.y);
    if (d < 560 || state.discovered.has(lm.id)) {
      label(ctx, s.x, s.y - 66 * z, `${lm.icon} ${lm.name}`, state.discovered.has(lm.id) ? '#ffe9b0' : '#ffffff');
    }
  }
}

function label(ctx, x, y, text, color = '#fff', size = 13) {
  ctx.save();
  ctx.font = `600 ${size}px Georgia, serif`;
  ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 16;
  ctx.fillStyle = 'rgba(18,24,32,0.62)';
  roundRect(ctx, x - w / 2, y - size - 4, w, size + 11, 7); ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawShrine(ctx, state, lm) {
  ctx.fillStyle = '#cfc4ae';
  ctx.fillRect(-20, -6, 40, 14);
  ctx.fillStyle = '#e8dfca';
  for (const dx of [-16, 12]) ctx.fillRect(dx, -38, 6, 34);
  ctx.fillStyle = '#b5523c';
  ctx.beginPath(); ctx.moveTo(-26, -38); ctx.lineTo(0, -56); ctx.lineTo(26, -38); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 12 + Math.sin(state.time * 3 + lm.seed * 8) * 5;
  ctx.beginPath(); ctx.arc(0, -22, 6, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  // Prayer ribbons.
  const cols = ['#e63946', '#ffd166', '#457b9d', '#7fb069'];
  cols.forEach((c, i) => {
    ctx.strokeStyle = c; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-14 + i * 9, -36);
    ctx.quadraticCurveTo(-12 + i * 9 + Math.sin(state.time * 4 + i) * 3, -26, -13 + i * 9, -17);
    ctx.stroke();
  });
}
function drawTower(ctx, state, lm) {
  ctx.fillStyle = '#a89c88'; ctx.fillRect(-15, -78, 30, 86);
  ctx.fillStyle = '#968a74'; ctx.fillRect(-15, -78, 9, 86);
  ctx.fillStyle = '#7d7260';
  for (let i = 0; i < 4; i++) ctx.fillRect(-17 + i * 10, -88, 7, 12);
  ctx.fillStyle = '#5d4a36'; ctx.fillRect(-6, -18, 12, 26);
  ctx.fillStyle = state.clock > 18 || state.clock < 6 ? '#ffd166' : '#3d4a57';
  ctx.fillRect(-4, -62, 8, 11); ctx.fillRect(-4, -42, 8, 11);
  ctx.strokeStyle = '#e63946'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, -88); ctx.lineTo(0, -104); ctx.stroke();
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.moveTo(0, -104); ctx.lineTo(20 + Math.sin(state.time * 5 + lm.seed * 7) * 3, -99); ctx.lineTo(0, -94); ctx.closePath(); ctx.fill();
}
function drawRuin(ctx, state, lm) {
  ctx.fillStyle = '#b8ab90';
  const cols = [[-26, 34], [-9, 52], [9, 26], [24, 44]];
  for (const [dx, h] of cols) { ctx.fillRect(dx - 5, -h, 10, h + 8); ctx.fillRect(dx - 7, -h - 5, 14, 6); }
  ctx.save(); ctx.rotate(0.16); ctx.fillRect(-30, -58, 62, 8); ctx.restore();
  ctx.fillStyle = '#7d7260';
  ctx.beginPath(); ctx.ellipse(-14, 10, 12, 6, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(18, 12, 9, 5, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(127,176,105,0.8)';
  ctx.beginPath(); ctx.ellipse(0, 6, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
}
function drawFalls(ctx, state) {
  ctx.fillStyle = '#8a8378';
  ctx.beginPath(); ctx.moveTo(-38, 12); ctx.lineTo(-24, -52); ctx.lineTo(24, -52); ctx.lineTo(38, 12); ctx.closePath(); ctx.fill();
  const grad = ctx.createLinearGradient(0, -52, 0, 16);
  grad.addColorStop(0, '#bfe8f7'); grad.addColorStop(1, '#5db6dd');
  ctx.fillStyle = grad; ctx.fillRect(-13, -52, 26, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const x = -9 + i * 6;
    const off = (state.time * 130 + i * 23) % 58;
    ctx.beginPath(); ctx.moveTo(x, -50 + off); ctx.lineTo(x, -38 + off); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(220,245,255,0.75)';
  ctx.beginPath(); ctx.ellipse(0, 15, 30 + Math.sin(state.time * 6) * 3, 8, 0, 0, Math.PI * 2); ctx.fill();
}
function drawGrove(ctx, state, lm) {
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + lm.seed * 3;
    const x = Math.cos(a) * 30, y = Math.sin(a) * 15;
    ctx.fillStyle = '#5d4a36'; ctx.fillRect(x - 2.5, y - 12, 5, 16);
    ctx.fillStyle = i % 2 ? '#4e7d46' : '#63975a';
    ctx.beginPath(); ctx.arc(x, y - 24, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(x - 5, y - 30, 7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffd166'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.arc(0, -14 + Math.sin(state.time * 2.6) * 3, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
}
function drawObelisk(ctx, state) {
  ctx.fillStyle = '#6d6875';
  ctx.beginPath(); ctx.moveTo(-11, 10); ctx.lineTo(-7, -74); ctx.lineTo(0, -90); ctx.lineTo(7, -74); ctx.lineTo(11, 10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.moveTo(-11, 10); ctx.lineTo(-7, -74); ctx.lineTo(0, -90); ctx.lineTo(0, 10); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.arc(0, -62 + i * 17, 4.5, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#8d8577'; ctx.fillRect(-19, 6, 38, 8);
}
function drawCave(ctx) {
  ctx.fillStyle = '#7d7668';
  ctx.beginPath(); ctx.moveTo(-42, 12); ctx.quadraticCurveTo(-30, -46, 0, -50);
  ctx.quadraticCurveTo(34, -46, 42, 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#241f1a';
  ctx.beginPath(); ctx.moveTo(-17, 12); ctx.quadraticCurveTo(-15, -26, 0, -30);
  ctx.quadraticCurveTo(16, -26, 17, 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a8dadc'; ctx.shadowColor = '#a8dadc'; ctx.shadowBlur = 9;
  for (const [x, y] of [[-7, -8], [5, -16], [9, -2]]) {
    ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 3.5, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 3.5, y); ctx.closePath(); ctx.fill();
  }
  ctx.shadowBlur = 0;
}
function drawLighthouse(ctx, state) {
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#e63946' : '#f4f1de';
    const w = 26 - i * 2.4;
    ctx.fillRect(-w / 2, -i * 17 - 17, w, 17);
  }
  ctx.fillStyle = '#2b2d42'; ctx.fillRect(-10, -98, 20, 13);
  ctx.fillStyle = '#ffd166'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 18;
  ctx.beginPath(); ctx.arc(0, -91, 6, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  if (state.clock > 17.5 || state.clock < 6.5) {
    const a = state.time * 0.55;
    const grad = ctx.createLinearGradient(0, -91, Math.cos(a) * 190, -91 + Math.sin(a) * 60);
    grad.addColorStop(0, 'rgba(255,225,140,0.4)'); grad.addColorStop(1, 'rgba(255,225,140,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(0, -91);
    ctx.lineTo(Math.cos(a - 0.16) * 200, -91 + Math.sin(a - 0.16) * 70);
    ctx.lineTo(Math.cos(a + 0.16) * 200, -91 + Math.sin(a + 0.16) * 70);
    ctx.closePath(); ctx.fill();
  }
}
function drawStatue(ctx) {
  ctx.fillStyle = '#9b9484'; ctx.fillRect(-18, -4, 36, 14);
  ctx.fillStyle = '#b5ad9a'; ctx.fillRect(-13, -16, 26, 13);
  ctx.fillStyle = '#c9c2ae';
  ctx.beginPath(); ctx.arc(0, -58, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-8, -16); ctx.quadraticCurveTo(-13, -46, -4, -50);
  ctx.lineTo(5, -50); ctx.quadraticCurveTo(13, -40, 9, -16); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#c9c2ae'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(6, -44); ctx.lineTo(24, -62); ctx.stroke();
  ctx.strokeStyle = '#8d8577'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(24, -62); ctx.lineTo(30, -84); ctx.stroke();
}
function drawCrystal(ctx, state, lm) {
  const shards = [[0, -72, 17, '#b388ff'], [-20, -44, 12, '#9575cd'], [19, -50, 13, '#ce93d8'], [-8, -30, 9, '#e1bee7']];
  for (const [x, top, w, color] of shards) {
    ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 13;
    ctx.beginPath(); ctx.moveTo(x - w / 2, 10); ctx.lineTo(x, top); ctx.lineTo(x + w / 2, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.moveTo(x - w / 2, 10); ctx.lineTo(x, top); ctx.lineTo(x, 10); ctx.closePath(); ctx.fill();
  }
  ctx.shadowBlur = 0;
  if (Math.sin(state.time * 2 + lm.seed * 10) > 0.72) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(4, -58, 3, 0, Math.PI * 2); ctx.fill();
  }
}
function drawSpring(ctx, state) {
  ctx.fillStyle = '#7fc8bc';
  ctx.beginPath(); ctx.ellipse(0, 4, 36, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a8e6dc';
  ctx.beginPath(); ctx.ellipse(-4, 1, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
  const ripple = (state.time * 0.5) % 1;
  ctx.beginPath(); ctx.ellipse(0, 3, 8 + ripple * 24, 3.5 + ripple * 10, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#8a8378';
  for (const [x, y, r] of [[-34, 8, 8], [30, 10, 10], [16, -8, 7], [-22, -7, 6]]) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
}
function drawBridge(ctx) {
  ctx.fillStyle = '#8d6e63';
  ctx.beginPath(); ctx.moveTo(-52, 14); ctx.quadraticCurveTo(0, -22, 52, 14);
  ctx.lineTo(52, 24); ctx.quadraticCurveTo(0, -8, -52, 24); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#6d4c41'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-52, 2); ctx.quadraticCurveTo(0, -34, 52, 2); ctx.stroke();
  ctx.lineWidth = 3;
  for (let i = -4; i <= 4; i++) {
    const x = i * 12, y = 8 - (1 - (i / 4.6) ** 2) * 18;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 13); ctx.stroke();
  }
}

function drawBells(ctx, state, world, view, visible) {
  for (const bell of world.bells) {
    if (!visible(bell.x, bell.y, 120)) continue;
    const s = worldToScreen(state, view, bell.x, bell.y);
    const z = state.camera.zoom;
    ctx.save(); ctx.translate(s.x, s.y); ctx.scale(z, z);
    ctx.fillStyle = 'rgba(30,40,30,0.3)';
    ctx.beginPath(); ctx.ellipse(6, 14, 52, 16, 0, 0, Math.PI * 2); ctx.fill();
    // Stone arch with the great bell hanging in it.
    ctx.fillStyle = '#a89c88';
    ctx.fillRect(-40, -86, 13, 98); ctx.fillRect(27, -86, 13, 98);
    ctx.fillRect(-46, -100, 92, 16);
    ctx.fillStyle = '#968a74'; ctx.fillRect(-46, -100, 92, 6);
    ctx.fillStyle = '#b5523c';
    ctx.beginPath(); ctx.moveTo(-54, -100); ctx.lineTo(0, -128); ctx.lineTo(54, -100); ctx.closePath(); ctx.fill();
    const swing = bell.rung ? Math.sin(state.time * 2.2 + bell.id) * 0.16 : 0;
    ctx.save(); ctx.translate(0, -84); ctx.rotate(swing);
    const grad = ctx.createLinearGradient(-24, 0, 24, 0);
    grad.addColorStop(0, '#8a6d2f'); grad.addColorStop(0.45, bell.rung ? '#ffd166' : '#c9a44a'); grad.addColorStop(1, '#7a5f28');
    ctx.fillStyle = grad;
    if (bell.rung) { ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 26; }
    ctx.beginPath();
    ctx.moveTo(-9, 0); ctx.quadraticCurveTo(-24, 16, -26, 44);
    ctx.lineTo(26, 44); ctx.quadraticCurveTo(24, 16, 9, 0); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#6d5522'; ctx.fillRect(-28, 42, 56, 7);
    ctx.beginPath(); ctx.arc(0, 56, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (bell.rung) {
      ctx.strokeStyle = `rgba(255,209,102,${0.35 + Math.sin(state.time * 2.2) * 0.15})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 12, 66, 22, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    label(ctx, s.x, s.y - 140 * z, `🔔 ${bell.name}${bell.rung ? ' — ringing' : ''}`, bell.rung ? '#ffe9b0' : '#ffffff', 14);
  }
}

function drawTowns(ctx, state, world, view, visible) {
  const night = daylight(state) < 0.42;
  for (const town of world.towns) {
    if (!visible(town.x, town.y, town.radius)) continue;
    // Plaza
    const ps = worldToScreen(state, view, town.x, town.y);
    const z = state.camera.zoom;
    ctx.fillStyle = 'rgba(203,178,127,0.85)';
    ctx.beginPath(); ctx.ellipse(ps.x, ps.y, 62 * z, 44 * z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(140,110,70,0.7)'; ctx.lineWidth = 2 * z;
    ctx.beginPath(); ctx.ellipse(ps.x, ps.y, 46 * z, 32 * z, 0, 0, Math.PI * 2); ctx.stroke();
    // Fountain / market stalls at the plaza heart.
    ctx.fillStyle = '#7fc8bc';
    ctx.beginPath(); ctx.ellipse(ps.x, ps.y, 17 * z, 12 * z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8f6f8';
    ctx.beginPath(); ctx.ellipse(ps.x, ps.y - 2 * z, 9 * z, 6 * z, 0, 0, Math.PI * 2); ctx.fill();
    const stallCols = ['#e63946', '#ffd166', '#457b9d', '#7fb069'];
    stallCols.forEach((c, i) => {
      const a = i * (Math.PI / 2) + 0.6;
      const x = ps.x + Math.cos(a) * 44 * z, y = ps.y + Math.sin(a) * 30 * z;
      ctx.fillStyle = '#8d6e63'; ctx.fillRect(x - 11 * z, y - 4 * z, 22 * z, 11 * z);
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(x - 14 * z, y - 4 * z); ctx.lineTo(x, y - 17 * z); ctx.lineTo(x + 14 * z, y - 4 * z); ctx.closePath(); ctx.fill();
    });
    const houses = [...town.houses].sort((a, b) => a.y - b.y);
    for (const house of houses) drawHouse(ctx, state, view, house, night);
    if (dist(town.x, town.y, state.player.x, state.player.y) < 900) {
      label(ctx, ps.x, ps.y - (town.radius * 0.72 + 26) * z, `⌂ ${town.name}`, '#ffffff', 15);
    }
  }
}

function drawHouse(ctx, state, view, house, night) {
  const s = worldToScreen(state, view, house.x, house.y);
  const z = state.camera.zoom;
  const w = house.w * z, h = house.h * z;
  ctx.fillStyle = 'rgba(30,40,30,0.3)';
  ctx.beginPath(); ctx.ellipse(s.x + w / 2 + 5 * z, s.y + h + 3 * z, w * 0.58, 8 * z, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = house.wall;
  ctx.fillRect(s.x, s.y + h * 0.34, w, h * 0.66);
  // Roof with ridge shading.
  ctx.fillStyle = house.roof;
  ctx.beginPath();
  ctx.moveTo(s.x - 4 * z, s.y + h * 0.4);
  ctx.lineTo(s.x + w / 2, s.y - h * 0.24);
  ctx.lineTo(s.x + w + 4 * z, s.y + h * 0.4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.moveTo(s.x + w / 2, s.y - h * 0.24);
  ctx.lineTo(s.x + w + 4 * z, s.y + h * 0.4);
  ctx.lineTo(s.x + w / 2, s.y + h * 0.4);
  ctx.closePath(); ctx.fill();
  if (house.tower) {
    ctx.fillStyle = '#a89c88'; ctx.fillRect(s.x + w * 0.32, s.y - h * 1.15, w * 0.36, h * 1.2);
    ctx.fillStyle = '#b5523c';
    ctx.beginPath(); ctx.moveTo(s.x + w * 0.26, s.y - h * 1.15); ctx.lineTo(s.x + w / 2, s.y - h * 1.62); ctx.lineTo(s.x + w * 0.74, s.y - h * 1.15); ctx.closePath(); ctx.fill();
  }
  if (house.chimney) {
    ctx.fillStyle = '#8d8577'; ctx.fillRect(s.x + w * 0.68, s.y - h * 0.16, 7 * z, 15 * z);
    if (night || state.weather === 'rain') {
      ctx.fillStyle = 'rgba(240,240,240,0.4)';
      const puff = (state.time * 0.35 + house.seed) % 1;
      ctx.beginPath(); ctx.arc(s.x + w * 0.68 + 4 * z + puff * 12 * z, s.y - h * 0.16 - puff * 26 * z, (4 + puff * 7) * z, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Door and windows; windows glow after dark.
  ctx.fillStyle = '#5d4a36';
  ctx.fillRect(s.x + w * 0.42, s.y + h * 0.62, w * 0.16, h * 0.38);
  ctx.fillStyle = night ? '#ffd166' : '#b8d4e3';
  if (night) { ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 9; }
  ctx.fillRect(s.x + w * 0.14, s.y + h * 0.52, w * 0.15, h * 0.2);
  ctx.fillRect(s.x + w * 0.71, s.y + h * 0.52, w * 0.15, h * 0.2);
  ctx.shadowBlur = 0;
  if (house.shop) {
    ctx.fillStyle = '#ffd166';
    ctx.font = `700 ${13 * z}px Georgia, serif`; ctx.textAlign = 'center';
    ctx.fillText('⚖', s.x + w / 2, s.y + h * 0.3);
  }
}

function drawTrees(ctx, state, world, view, visible) {
  const z = state.camera.zoom;
  for (const tree of world.trees) {
    if (!visible(tree.x, tree.y)) continue;
    const s = worldToScreen(state, view, tree.x, tree.y);
    const size = tree.size * z;
    const sway = Math.sin(state.time * 1.4 + tree.seed * 20) * size * 0.04;
    ctx.fillStyle = 'rgba(30,40,30,0.26)';
    ctx.beginPath(); ctx.ellipse(s.x + size * 0.24, s.y + size * 0.3, size * 0.72, size * 0.26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d4a36';
    ctx.fillRect(s.x - size * 0.09, s.y - size * 0.3, size * 0.18, size * 0.55);
    if (tree.pine) {
      ctx.fillStyle = '#2f5d3a';
      for (let i = 0; i < 3; i++) {
        const w = size * (1.05 - i * 0.26), y = s.y - size * (0.25 + i * 0.42);
        ctx.beginPath(); ctx.moveTo(s.x - w / 2 + sway * i * 0.4, y); ctx.lineTo(s.x + sway * (i + 1) * 0.4, y - size * 0.62); ctx.lineTo(s.x + w / 2 + sway * i * 0.4, y); ctx.closePath(); ctx.fill();
      }
    } else {
      const greens = ['#4e7d46', '#5c8f52', '#63975a'];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = greens[i];
        const a = tree.seed * 6 + i * 2.1;
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(a) * size * 0.3 + sway, s.y - size * 0.62 + Math.sin(a) * size * 0.2, size * (0.62 - i * 0.1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(s.x - size * 0.24 + sway, s.y - size * 0.86, size * 0.3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawTraffic(ctx, state, view) {
  for (const cart of state.traffic) {
    if (cart.x === undefined) continue;
    drawVehicleShape(ctx, state, view, cart.x, cart.y, cart.angle, cart.color, 'cart', 0.92);
  }
}

export function drawVehicle(ctx, state, view, v, ridden) {
  drawVehicleShape(ctx, state, view, v.x, v.y, v.angle, v.color, v.mode, 1, v.type);
  if (!ridden && dist(v.x, v.y, state.player.x, state.player.y) < 420) {
    const s = worldToScreen(state, view, v.x, v.y);
    label(ctx, s.x, s.y - 44 * state.camera.zoom, v.name, '#d7ecff', 12);
  }
}

function drawVehicleShape(ctx, state, view, x, y, angle, color, mode, scale = 1, type = '') {
  const s = worldToScreen(state, view, x, y);
  const z = state.camera.zoom * scale;
  ctx.save(); ctx.translate(s.x, s.y); ctx.scale(z, z); ctx.rotate(angle);
  ctx.fillStyle = 'rgba(25,35,35,0.3)';
  ctx.beginPath(); ctx.ellipse(3, 9, 30, 11, 0, 0, Math.PI * 2); ctx.fill();
  if (mode === 'water') {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(34, 0); ctx.quadraticCurveTo(16, 15, -26, 12);
    ctx.lineTo(-32, 0); ctx.lineTo(-26, -12); ctx.quadraticCurveTo(16, -15, 34, 0); ctx.fill();
    ctx.fillStyle = '#e8dcc3'; ctx.fillRect(-22, -8, 38, 16);
    if (type.includes('sail') || type.includes('sloop') || type.includes('ice')) {
      ctx.strokeStyle = '#5d4a36'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(2, -52); ctx.stroke();
      ctx.fillStyle = 'rgba(250,247,238,0.96)';
      ctx.beginPath(); ctx.moveTo(4, -52); ctx.quadraticCurveTo(30, -30, 6, -6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.beginPath(); ctx.moveTo(2, -52); ctx.lineTo(-16, -47); ctx.lineTo(2, -42); ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      const row = Math.sin(state.time * 3.4) * 6;
      ctx.beginPath(); ctx.moveTo(-2, -8); ctx.lineTo(-12 + row, -24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2, 8); ctx.lineTo(-12 + row, 24); ctx.stroke();
    }
  } else if (mode === 'air') {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(-14, -34); ctx.lineTo(-6, 0); ctx.lineTo(-14, 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(-6, 0); ctx.lineTo(-14, -34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d4a36'; ctx.fillRect(-12, -3, 26, 6);
  } else {
    const isCart = type.includes('cart') || type.includes('carriage') || type.includes('sled') || type === '' ;
    if (isCart) {
      // Horse + cart.
      drawHorse(ctx, state, 24, 0, color);
      ctx.strokeStyle = '#5d4a36'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(8, -6); ctx.lineTo(-12, -8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, 6); ctx.lineTo(-12, 8); ctx.stroke();
      ctx.fillStyle = color; roundRect(ctx, -40, -15, 30, 30, 5); ctx.fill();
      ctx.fillStyle = 'rgba(250,247,238,0.92)';
      ctx.beginPath(); ctx.ellipse(-25, 0, 14, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3d2c1e';
      for (const wy of [-17, 17]) {
        ctx.beginPath(); ctx.arc(-26, wy, 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#cbb27f'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(-26, wy, 5, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (type.includes('trike')) {
      ctx.fillStyle = color; roundRect(ctx, -24, -11, 46, 22, 9); ctx.fill();
      ctx.fillStyle = '#2b2d42';
      for (const [wx, wy] of [[20, 0], [-16, -14], [-16, 14]]) { ctx.beginPath(); ctx.arc(wx, wy, 8, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ffd166'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(26, 0, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      if (Math.sin(state.time * 9) > 0) {
        ctx.fillStyle = 'rgba(200,200,200,0.45)';
        ctx.beginPath(); ctx.arc(-32, 0, 6, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      drawHorse(ctx, state, 0, 0, color, true);
    }
  }
  ctx.restore();
}

function drawHorse(ctx, state, x, y, color, saddle = false) {
  const gallop = Math.sin(state.time * 11 + x) * 5;
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = shade(color, -0.25); ctx.lineWidth = 4.4; ctx.lineCap = 'round';
  for (const [lx, ly, ph] of [[12, -7, 0], [12, 7, Math.PI], [-13, -7, Math.PI], [-13, 7, 0]]) {
    ctx.beginPath(); ctx.moveTo(lx, ly);
    ctx.lineTo(lx + Math.sin(state.time * 11 + ph) * 7, ly + Math.sign(ly) * 9);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(0, 0, 21, 10.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(19, 0); ctx.rotate(-0.5 + gallop * 0.008);
  ctx.fillStyle = color; roundRect(ctx, -4, -6, 20, 11, 5); ctx.fill();
  ctx.fillStyle = shade(color, -0.35);
  ctx.beginPath(); ctx.moveTo(-3, -7); ctx.lineTo(3, -13); ctx.lineTo(7, -6); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = shade(color, -0.4); ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-20, 0); ctx.quadraticCurveTo(-30, 3 + gallop * 0.5, -33, 10); ctx.stroke();
  if (saddle) { ctx.fillStyle = '#7a4a2b'; roundRect(ctx, -8, -8, 15, 16, 4); ctx.fill(); }
  ctx.restore();
}

function drawWildlife(ctx, state, view, w) {
  const s = worldToScreen(state, view, w.x, w.y);
  const z = state.camera.zoom;
  ctx.save(); ctx.translate(s.x, s.y); ctx.scale(z, z); ctx.rotate(w.angle);
  if (w.kind === 'bird') {
    const flap = Math.sin(state.time * 14 + w.seed * 20) * 7;
    ctx.strokeStyle = '#3d4a57'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-9, -flap); ctx.quadraticCurveTo(0, 2, 9, -flap); ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(30,40,30,0.25)';
    ctx.beginPath(); ctx.ellipse(2, 7, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a98467';
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(15, -3, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a5c3e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(17, -8); ctx.lineTo(21, -15); ctx.moveTo(19, -11); ctx.lineTo(25, -13); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [dx, dy] of [[-6, -3], [1, 2], [-2, -5]]) { ctx.beginPath(); ctx.arc(dx, dy, 1.9, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

export function drawPerson(ctx, state, view, x, y, angle, tunic, name, phase, isPlayer = false) {
  const s = worldToScreen(state, view, x, y);
  const z = state.camera.zoom;
  ctx.save(); ctx.translate(s.x, s.y); ctx.scale(z, z);
  ctx.fillStyle = 'rgba(25,35,30,0.32)';
  ctx.beginPath(); ctx.ellipse(3, 13, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  const bob = Math.abs(Math.sin(phase)) * 2.2;
  const swing = Math.sin(phase) * 6;
  ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-3, 4 - bob); ctx.lineTo(-3 + swing * 0.5, 13); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3, 4 - bob); ctx.lineTo(3 - swing * 0.5, 13); ctx.stroke();
  // Cloak / tunic body.
  ctx.fillStyle = tunic;
  ctx.beginPath();
  ctx.moveTo(-8, 8 - bob); ctx.quadraticCurveTo(-10, -12 - bob, 0, -14 - bob);
  ctx.quadraticCurveTo(10, -12 - bob, 8, 8 - bob); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = tunic; ctx.lineWidth = 4.6;
  ctx.beginPath(); ctx.moveTo(-7, -8 - bob); ctx.lineTo(-11, 2 - bob + swing * 0.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(7, -8 - bob); ctx.lineTo(11, 2 - bob - swing * 0.4); ctx.stroke();
  // Head, hair, and a facing cue.
  ctx.fillStyle = '#eec39a';
  ctx.beginPath(); ctx.arc(0, -19 - bob, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = isPlayer ? '#5d3a1a' : '#6b4a2f';
  ctx.beginPath(); ctx.arc(0, -21.5 - bob, 7, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  if (isPlayer) {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(0, -27 - bob, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 13, 16, 6, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  if (name && dist(x, y, state.player.x, state.player.y) < 380) {
    label(ctx, s.x, s.y - 40 * z, name, '#ffffff', 12);
  }
}

function drawPlayer(ctx, state, world, view) {
  const p = state.player;
  if (p.vehicle) {
    drawVehicle(ctx, state, view, p.vehicle, true);
    const s = worldToScreen(state, view, p.x, p.y);
    ctx.save(); ctx.translate(s.x, s.y); ctx.scale(state.camera.zoom, state.camera.zoom);
    ctx.fillStyle = '#2a6f97';
    ctx.beginPath(); ctx.arc(0, -16, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eec39a';
    ctx.beginPath(); ctx.arc(0, -25, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d3a1a';
    ctx.beginPath(); ctx.arc(0, -27.5, 6.5, Math.PI, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
  if (p.swimming) {
    const s = worldToScreen(state, view, p.x, p.y);
    ctx.save(); ctx.translate(s.x, s.y); ctx.scale(state.camera.zoom, state.camera.zoom);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    const ripple = (state.time * 0.9) % 1;
    ctx.beginPath(); ctx.ellipse(0, 4, 12 + ripple * 16, 5 + ripple * 7, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#eec39a';
    ctx.beginPath(); ctx.arc(0, -4, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d3a1a';
    ctx.beginPath(); ctx.arc(0, -6.5, 7, Math.PI, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
  const phase = p.speed > 14 ? p.walkPhase : state.time * 2;
  drawPerson(ctx, state, view, p.x, p.y, p.angle, p.hurtTimer > 0 ? '#c0392b' : '#2a6f97', null, phase, true);
}

function drawWisp(ctx, state, view, wisp) {
  const s = worldToScreen(state, view, wisp.x, wisp.y);
  const z = state.camera.zoom;
  const flicker = 0.8 + Math.sin(state.time * 9 + wisp.seed * 30) * 0.2;
  ctx.save(); ctx.translate(s.x, s.y - 16 * z); ctx.scale(z, z);
  const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 26 * flicker);
  grad.addColorStop(0, 'rgba(220,240,255,0.95)');
  grad.addColorStop(0.35, 'rgba(130,200,255,0.65)');
  grad.addColorStop(1, 'rgba(80,140,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, 26 * flicker, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#10304a';
  ctx.beginPath(); ctx.arc(-3.4, -1, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(3.4, -1, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, state, view) {
  for (const pt of state.particles) {
    const s = worldToScreen(state, view, pt.x, pt.y);
    if (s.x < -40 || s.x > view.w + 40 || s.y < -40 || s.y > view.h + 40) continue;
    const alpha = clamp(pt.life / pt.maxLife, 0, 1);
    if (pt.kind === 'rain') {
      ctx.strokeStyle = `rgba(180,215,240,${alpha * 0.55})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + pt.vx * 0.03, s.y + 22); ctx.stroke();
    } else if (pt.kind === 'bolt') {
      ctx.fillStyle = `rgba(160,220,255,${alpha})`;
      ctx.shadowColor = '#7fd4ff'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    } else if (pt.kind === 'dust' || pt.kind === 'wake') {
      ctx.fillStyle = pt.kind === 'wake' ? `rgba(240,250,255,${alpha * 0.6})` : `rgba(210,190,150,${alpha * 0.45})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, 5 + (1 - alpha) * 9, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255,220,130,${alpha})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Night tint, lamp glow, fog and a soft vignette — the polish layer.
function applyLighting(ctx, state, world, view, visible) {
  const light = daylight(state);
  const darkness = clamp(1 - light, 0, 0.82);
  if (darkness > 0.04) {
    ctx.fillStyle = `rgba(16,22,52,${darkness * 0.62})`;
    ctx.fillRect(0, 0, view.w, view.h);
    // Warm pools around lamps, shrines and the hero's lantern.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, strength) => {
      const s = worldToScreen(state, view, x, y);
      const grad = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, r * state.camera.zoom);
      grad.addColorStop(0, `rgba(255,190,90,${strength * darkness})`);
      grad.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(s.x, s.y, r * state.camera.zoom, 0, Math.PI * 2); ctx.fill();
    };
    for (const lamp of world.lamps) if (visible(lamp.x, lamp.y)) glow(lamp.x, lamp.y, 78, 0.3);
    const lanternR = state.ownedBuffs.has('lantern') ? 230 : 150;
    glow(state.player.x, state.player.y, lanternR, 0.42);
    ctx.restore();
    // Stars when it is properly night.
    if (darkness > 0.55) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 90; i++) {
        const x = hash2(i, 5, 2026) * view.w, y = hash2(i, 9, 2026) * view.h * 0.5;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(state.time * 1.7 + i));
        ctx.globalAlpha = tw * (darkness - 0.5);
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }
  if (state.weather === 'fog') {
    ctx.fillStyle = 'rgba(225,232,238,0.34)';
    ctx.fillRect(0, 0, view.w, view.h);
    for (let i = 0; i < 7; i++) {
      const x = ((hash2(i, 3, 55) * view.w + state.time * 14 * (i % 3 + 1)) % (view.w + 420)) - 210;
      const y = hash2(i, 8, 55) * view.h;
      const grad = ctx.createRadialGradient(x, y, 10, x, y, 240);
      grad.addColorStop(0, 'rgba(240,245,248,0.35)');
      grad.addColorStop(1, 'rgba(240,245,248,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x, y, 240, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (state.weather === 'storm') {
    ctx.fillStyle = 'rgba(40,48,70,0.22)';
    ctx.fillRect(0, 0, view.w, view.h);
  }
  // Vignette.
  const vg = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.42, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.74);
  vg.addColorStop(0, 'rgba(10,14,24,0)');
  vg.addColorStop(1, 'rgba(10,14,24,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, view.w, view.h);
  if (state.player.hurtTimer > 0) {
    ctx.fillStyle = `rgba(200,40,30,${state.player.hurtTimer * 0.5})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }
}

export { label, TERRAIN_COLORS };
