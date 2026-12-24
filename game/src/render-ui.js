// render-ui.js — every screen the player reads: title with the realm's
// exact contents, HUD with health/energy/gold and quest tracker, circular
// minimap with route, the full atlas map, codex, journal, market, pause,
// help, death and victory. Buttons register click regions as they draw.

import { clamp, dist } from './rng.js';
import { REGIONS, ITEMS, VEHICLES, COUNTS } from './world-data.js';
import { regionAt } from './worldgen.js';
import { completionPercent, clockLabel, itemCount } from './state.js';
import { trackedTarget, nearestInteractable, itemById } from './systems.js';
import { getTerrainCanvas, roundRect } from './render-world.js';

const INK = '#f4ecd8';
const PANEL = 'rgba(16,22,34,0.88)';
const GOLD = '#ffd166';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.45)'; ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, r); ctx.stroke();
}

function text(ctx, str, x, y, size = 15, color = INK, align = 'left', weight = 600, font = 'Georgia, serif') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

function button(state, ctx, x, y, w, h, label, action, primary = false) {
  const hover = state.mouse.x >= x && state.mouse.x <= x + w && state.mouse.y >= y && state.mouse.y <= y + h;
  ctx.fillStyle = primary ? (hover ? '#e8b84b' : GOLD) : (hover ? 'rgba(70,88,116,0.95)' : 'rgba(38,50,72,0.92)');
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = primary ? '#8a6d2f' : 'rgba(255,209,102,0.5)'; ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 10); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 6, 17, primary ? '#3a2c10' : INK, 'center', 700);
  state.uiButtons.push({ x, y, w, h, action });
}

export function renderUI(ctx, state, world, view) {
  state.uiButtons = [];
  if (state.screen === 'title') return drawTitle(ctx, state, world, view);
  drawHud(ctx, state, world, view);
  if (state.screen === 'map') drawAtlas(ctx, state, world, view);
  else if (state.screen === 'codex') drawCodex(ctx, state, world, view);
  else if (state.screen === 'journal') drawJournal(ctx, state, world, view);
  else if (state.screen === 'shop') drawShop(ctx, state, world, view);
  else if (state.screen === 'pause') drawPause(ctx, state, view);
  else if (state.screen === 'help') drawHelp(ctx, state, view);
  else if (state.screen === 'dead') drawDead(ctx, state, view);
  else if (state.screen === 'victory') drawVictory(ctx, state, world, view);
}

function countsLine() {
  return `${COUNTS.regions} regions · ${COUNTS.towns} towns · ${COUNTS.landmarks} landmarks · ${COUNTS.quests} quests · ${COUNTS.items} items · ${COUNTS.vehicles} vehicles · ${COUNTS.shards} star shards`;
}

function drawTitle(ctx, state, world, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.h);
  grad.addColorStop(0, 'rgba(10,16,34,0.25)');
  grad.addColorStop(0.62, 'rgba(10,16,34,0.55)');
  grad.addColorStop(1, 'rgba(8,12,26,0.92)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, view.w, view.h);
  const cx = view.w / 2;
  text(ctx, '✦  A E T H E R F A L L  ✦', cx, view.h * 0.2, 64, GOLD, 'center', 800);
  text(ctx, 'Realm of the Nine Bells', cx, view.h * 0.2 + 44, 27, INK, 'center', 600);
  text(ctx, 'An open world to cross on foot, hoof, hull and wing. Ring the nine bells,', cx, view.h * 0.2 + 86, 17, '#d8e2ee', 'center', 500);
  text(ctx, 'fill the codex, run the races, and leave ribbons at every shrine.', cx, view.h * 0.2 + 110, 17, '#d8e2ee', 'center', 500);
  panel(ctx, cx - 430, view.h * 0.2 + 132, 860, 46);
  text(ctx, countsLine(), cx, view.h * 0.2 + 161, 18, GOLD, 'center', 700);
  const by = view.h * 0.68;
  button(state, ctx, cx - 150, by, 300, 54, '▶  Begin the Journey', 'start', true);
  button(state, ctx, cx - 150, by + 68, 144, 44, 'How to Play', 'help');
  button(state, ctx, cx + 6, by + 68, 144, 44, 'View Atlas', 'atlas');
  text(ctx, 'WASD move · Shift sprint · E interact / ride · M atlas · Tab codex · J journal · Space spark bolt · wheel zoom', cx, view.h - 34, 15, '#b9c6d8', 'center', 500);
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(10,14,24,0.75)';
  roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { roundRect(ctx, x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), h - 4, (h - 4) / 2); ctx.fill(); }
  text(ctx, label, x + 10, y + h - 4, 12, '#ffffff', 'left', 700, 'system-ui, sans-serif');
}

function drawHud(ctx, state, world, view) {
  const p = state.player;
  // Top-left vitals.
  panel(ctx, 16, 14, 292, 104);
  text(ctx, `Lv ${p.level}  Wayfarer`, 30, 40, 17, GOLD, 'left', 700);
  text(ctx, `🪙 ${p.gold}   ✦ ${p.renown} renown   ${completionPercent(state)}%`, 30, 62, 14.5, INK, 'left', 600);
  bar(ctx, 30, 72, 264, 17, p.health / p.maxHealth, '#e05252', `♥ ${Math.ceil(p.health)}/${p.maxHealth}`);
  bar(ctx, 30, 94, 264, 15, p.energy / p.maxEnergy, '#57b06b', `⚡ ${Math.ceil(p.energy)}`);
  // Clock + weather under vitals.
  const region = REGIONS[regionAt(p.x, p.y)];
  panel(ctx, 16, 126, 292, 40);
  const weatherIcon = { clear: '☀', rain: '🌧', fog: '🌫', storm: '⛈' }[state.weather];
  text(ctx, `${weatherIcon} ${clockLabel(state)} · ${region.name}`, 30, 151, 15, INK, 'left', 600);
  text(ctx, `🔔 ${state.bellsRung}/9`, 296, 151, 15, GOLD, 'right', 700);

  drawMinimap(ctx, state, world, view);
  drawQuestTracker(ctx, state, world, view);
  drawHotbar(ctx, state, view);

  // Interaction prompt.
  if (state.screen === 'play') {
    const target = nearestInteractable(state, world);
    if (target) {
      const label = target.label;
      ctx.font = '600 16px Georgia, serif';
      const w = ctx.measureText(label).width + 36;
      panel(ctx, view.w / 2 - w / 2, view.h - 128, w, 38, 19);
      text(ctx, label, view.w / 2, view.h - 103, 16, GOLD, 'center', 700);
    }
  }
  // Dialogue bubble.
  if (state.dialogue && state.time < state.dialogue.until) {
    const d = state.dialogue;
    panel(ctx, view.w / 2 - 320, view.h - 216, 640, 74);
    text(ctx, `${d.name}, ${d.role}`, view.w / 2 - 296, view.h - 188, 16, GOLD, 'left', 700);
    text(ctx, `“${d.line}”`, view.w / 2 - 296, view.h - 162, 15.5, INK, 'left', 500);
  }
  // Banner + toast.
  if (state.banner && state.time < state.banner.until) {
    const remain = state.banner.until - state.time;
    ctx.save();
    ctx.globalAlpha = clamp(Math.min(remain, 0.6) / 0.6, 0, 1);
    text(ctx, state.banner.title, view.w / 2, 92, 34, GOLD, 'center', 800);
    text(ctx, state.banner.sub, view.w / 2, 122, 16.5, '#ffffff', 'center', 600);
    ctx.restore();
  } else if (state.toast && state.time < state.toast.until) {
    ctx.font = '600 15.5px Georgia, serif';
    const w = ctx.measureText(state.toast.text).width + 40;
    panel(ctx, view.w / 2 - w / 2, 138, w, 38, 19);
    text(ctx, state.toast.text, view.w / 2, 162, 15.5, INK, 'center', 600);
  }
  // Race timer.
  if (state.race) {
    const course = world.races[state.race.courseId];
    panel(ctx, view.w / 2 - 150, 14, 300, 52);
    text(ctx, `🏁 Gate ${Math.min(state.race.gate + 1, course.gates.length)}/${course.gates.length}`, view.w / 2, 38, 17, GOLD, 'center', 700);
    text(ctx, `${Math.max(0, state.race.timeLeft).toFixed(1)}s`, view.w / 2, 59, 15, state.race.timeLeft < 10 ? '#ff8a7a' : INK, 'center', 700);
  }
}

function drawMinimap(ctx, state, world, view) {
  const size = 196, x = view.w - size - 16, y = 14;
  const terrain = getTerrainCanvas();
  ctx.save();
  ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2); ctx.clip();
  // Window of the atlas around the player.
  const span = 1500;
  const sx = ((state.player.x - span / 2) / world.width) * terrain.width;
  const sy = ((state.player.y - span / 2) / world.height) * terrain.height;
  const sw = (span / world.width) * terrain.width;
  const sh = (span / world.height) * terrain.height;
  ctx.drawImage(terrain, sx, sy, sw, sh, x, y, size, size);
  ctx.fillStyle = 'rgba(10,16,30,0.16)'; ctx.fillRect(x, y, size, size);
  const toMini = (wx, wy) => ({
    x: x + ((wx - (state.player.x - span / 2)) / span) * size,
    y: y + ((wy - (state.player.y - span / 2)) / span) * size,
  });
  // Landmarks, towns, bells.
  for (const lm of world.landmarks) {
    if (!state.discovered.has(lm.id)) continue;
    const m = toMini(lm.x, lm.y);
    ctx.fillStyle = '#ffe9b0';
    ctx.fillRect(m.x - 2, m.y - 2, 4, 4);
  }
  for (const town of world.towns) {
    const m = toMini(town.x, town.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(m.x, m.y, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const bell of world.bells) {
    const m = toMini(bell.x, bell.y);
    ctx.fillStyle = bell.rung ? GOLD : '#c9a44a';
    ctx.beginPath(); ctx.arc(m.x, m.y, 4.4, 0, Math.PI * 2); ctx.fill();
  }
  // Route line to the tracked objective.
  const target = trackedTarget(state, world);
  if (target) {
    const m = toMini(target.x, target.y);
    ctx.strokeStyle = 'rgba(255,209,102,0.95)'; ctx.lineWidth = 2.4;
    ctx.setLineDash([1, 6]); ctx.lineCap = 'round';
    ctx.lineDashOffset = -state.time * 22;
    ctx.beginPath(); ctx.moveTo(x + size / 2, y + size / 2); ctx.lineTo(m.x, m.y); ctx.stroke();
    ctx.setLineDash([]);
    const cx = clamp(m.x, x + 12, x + size - 12), cy = clamp(m.y, y + 12, y + size - 12);
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx, cy + 8); ctx.lineTo(cx - 6, cy); ctx.closePath(); ctx.fill();
  }
  // Player arrow.
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate(state.player.angle);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#2a6f97'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-7, -6); ctx.lineTo(-3, 0); ctx.lineTo(-7, 6); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,209,102,0.8)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'N', x + size / 2, y + 18, 14, '#ffffff', 'center', 800, 'system-ui, sans-serif');
  text(ctx, 'M — atlas', x + size / 2, y + size + 20, 13, '#cfe0f2', 'center', 600);
}

function drawQuestTracker(ctx, state, world, view) {
  const quest = world.quests[state.trackedQuest];
  const x = view.w - 330, y = 238, w = 314;
  panel(ctx, x, y, w, quest && state.questState.get(quest.id) !== 'done' ? 108 : 62);
  text(ctx, '◆ TASK', x + 16, y + 26, 13, GOLD, 'left', 800, 'system-ui, sans-serif');
  if (!quest || state.questState.get(quest.id) === 'done') {
    text(ctx, 'Open the journal (J) to track a quest,', x + 16, y + 50, 14, INK);
    return;
  }
  wrapText(ctx, quest.title, x + 16, y + 50, w - 32, 16.5, INK, 700);
  const d = Math.round(dist(state.player.x, state.player.y, quest.x, quest.y));
  const need = quest.item && (quest.type === 'delivery' || quest.type === 'collect')
    ? ` · carry ${itemById(quest.item).name} (${itemCount(state, quest.item)})` : '';
  text(ctx, `${quest.type.toUpperCase()} · ${d}m away${need}`, x + 16, y + 92, 13.5, '#b9c6d8', 'left', 600);
}

function wrapText(ctx, str, x, y, maxW, size, color, weight = 600) {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW && line) {
      text(ctx, line, x, yy, size, color, 'left', weight);
      line = word; yy += size + 5;
    } else line = line ? `${line} ${word}` : word;
  }
  text(ctx, line, x, yy, size, color, 'left', weight);
  return yy;
}

function drawHotbar(ctx, state, view) {
  const usable = ITEMS.filter((i) => (i.use === 'heal' || i.use === 'energy') && itemCount(state, i.id) > 0).slice(0, 6);
  if (!usable.length) return;
  const slot = 52, gap = 8;
  const totalW = usable.length * (slot + gap) - gap;
  const x0 = view.w / 2 - totalW / 2, y = view.h - slot - 16;
  usable.forEach((item, i) => {
    const x = x0 + i * (slot + gap);
    panel(ctx, x, y, slot, slot, 10);
    text(ctx, item.icon, x + slot / 2, y + 30, 24, INK, 'center', 400);
    text(ctx, `×${itemCount(state, item.id)}`, x + slot - 6, y + slot - 6, 12, GOLD, 'right', 700, 'system-ui, sans-serif');
    text(ctx, `${i + 1}`, x + 7, y + 15, 12, '#b9c6d8', 'left', 700, 'system-ui, sans-serif');
    state.uiButtons.push({ x, y, w: slot, h: slot, action: `use:${item.id}` });
  });
}

// ---- The atlas: full world map with regions, route and legend ----
export function atlasRect(view) {
  const h = Math.min(view.h - 176, 620);
  const w = Math.min(view.w - 120, h * (4 / 3));
  return { x: (view.w - w) / 2, y: (view.h - h) / 2 - 26, w, h };
}

function drawAtlas(ctx, state, world, view) {
  ctx.fillStyle = 'rgba(8,12,22,0.72)';
  ctx.fillRect(0, 0, view.w, view.h);
  const r = atlasRect(view);
  const terrain = getTerrainCanvas();
  text(ctx, '🗺  ATLAS OF AETHERFALL', view.w / 2, r.y - 22, 27, GOLD, 'center', 800);
  panel(ctx, r.x - 10, r.y - 10, r.w + 20, r.h + 20, 16);
  ctx.save();
  roundRect(ctx, r.x, r.y, r.w, r.h, 10); ctx.clip();
  ctx.drawImage(terrain, r.x, r.y, r.w, r.h);
  const toMap = (wx, wy) => ({ x: r.x + (wx / world.width) * r.w, y: r.y + (wy / world.height) * r.h });
  // Region tints + names.
  REGIONS.forEach((region, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const rx = r.x + (col / 3) * r.w, ry = r.y + (row / 3) * r.h;
    ctx.fillStyle = region.tint + '2e';
    ctx.fillRect(rx, ry, r.w / 3, r.h / 3);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
    ctx.strokeRect(rx, ry, r.w / 3, r.h / 3);
    text(ctx, region.name.toUpperCase(), rx + r.w / 6, ry + 26, 15, 'rgba(255,255,255,0.92)', 'center', 800, 'system-ui, sans-serif');
  });
  // Landmarks: discovered named dots, undiscovered faint question marks.
  for (const lm of world.landmarks) {
    const m = toMap(lm.x, lm.y);
    if (state.discovered.has(lm.id)) {
      ctx.fillStyle = lm.fastTravel ? '#7fe0c3' : '#ffe9b0';
      ctx.beginPath(); ctx.arc(m.x, m.y, lm.fastTravel ? 4.6 : 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(40,30,10,0.7)'; ctx.lineWidth = 1; ctx.stroke();
    } else {
      text(ctx, '?', m.x, m.y + 4, 11, 'rgba(255,255,255,0.55)', 'center', 700, 'system-ui, sans-serif');
    }
  }
  // Towns and bells.
  for (const town of world.towns) {
    const m = toMap(town.x, town.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(m.x, m.y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, town.name, m.x, m.y - 10, 13.5, '#ffffff', 'center', 700);
  }
  for (const bell of world.bells) {
    const m = toMap(bell.x, bell.y);
    text(ctx, '🔔', m.x, m.y + 6, 17, GOLD, 'center', 400);
    if (bell.rung) {
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(m.x, m.y, 13, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // Route to tracked objective.
  const target = trackedTarget(state, world);
  const pm = toMap(state.player.x, state.player.y);
  if (target) {
    const tm = toMap(target.x, target.y);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.setLineDash([2, 9]); ctx.lineCap = 'round';
    ctx.lineDashOffset = -state.time * 30;
    ctx.beginPath(); ctx.moveTo(pm.x, pm.y);
    ctx.quadraticCurveTo((pm.x + tm.x) / 2, (pm.y + tm.y) / 2 - 40, tm.x, tm.y);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(tm.x, tm.y - 13); ctx.lineTo(tm.x + 9, tm.y); ctx.lineTo(tm.x, tm.y + 13); ctx.lineTo(tm.x - 9, tm.y); ctx.closePath(); ctx.fill();
    text(ctx, target.label, tm.x, tm.y - 22, 14, GOLD, 'center', 700);
  }
  if (state.waypoint) {
    const wm = toMap(state.waypoint.x, state.waypoint.y);
    text(ctx, '📍', wm.x, wm.y + 6, 18, INK, 'center', 400);
  }
  // Player.
  ctx.save(); ctx.translate(pm.x, pm.y); ctx.rotate(state.player.angle);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#2a6f97'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-9, -8); ctx.lineTo(-4, 0); ctx.lineTo(-9, 8); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  // Footer: counts, legend, instructions.
  const fy = r.y + r.h + 34;
  text(ctx, countsLine(), view.w / 2, fy, 16, GOLD, 'center', 700);
  text(ctx, `Discovered ${state.discovered.size}/${COUNTS.landmarks} landmarks · ${state.bellsRung}/9 bells · ${state.stats.questsDone}/${COUNTS.quests} quests · ${state.shardsFound}/${COUNTS.shards} shards · ${completionPercent(state)}% complete`, view.w / 2, fy + 26, 15, INK, 'center', 600);
  text(ctx, 'Click the map to set a waypoint · click a green shrine ◆ to fast-travel · M or Esc to close', view.w / 2, fy + 50, 14, '#b9c6d8', 'center', 500);
}

// ---- Codex: dense catalogue of everything in the realm ----
function drawCodex(ctx, state, world, view) {
  ctx.fillStyle = 'rgba(8,12,22,0.78)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = Math.min(view.w - 100, 1120), h = Math.min(view.h - 110, 700);
  const x = (view.w - w) / 2, y = (view.h - h) / 2;
  panel(ctx, x, y, w, h, 16);
  text(ctx, '📖  CODEX OF AETHERFALL', x + 28, y + 44, 26, GOLD, 'left', 800);
  text(ctx, countsLine(), x + w - 28, y + 44, 14.5, '#b9c6d8', 'right', 600);
  const tabs = [
    ['landmarks', `◆ Landmarks ${state.discovered.size}/${COUNTS.landmarks}`],
    ['quests', `✦ Quests ${state.stats.questsDone}/${COUNTS.quests}`],
    ['items', `🎒 Items ${COUNTS.items}`],
    ['vehicles', `⛵ Vehicles ${COUNTS.vehicles}`],
    ['regions', `🗺 Regions & Towns`],
  ];
  tabs.forEach(([id, label], i) => {
    const tx = x + 28 + i * 212;
    const active = state.codexTab === id;
    ctx.fillStyle = active ? GOLD : 'rgba(38,50,72,0.92)';
    roundRect(ctx, tx, y + 62, 200, 38, 9); ctx.fill();
    text(ctx, label, tx + 100, y + 87, 15, active ? '#3a2c10' : INK, 'center', 700);
    state.uiButtons.push({ x: tx, y: y + 62, w: 200, h: 38, action: `tab:${id}` });
  });
  const listY = y + 118, listH = h - 156;
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 18, listY, w - 36, listH); ctx.clip();
  const scroll = state.codexScroll;
  if (state.codexTab === 'landmarks') drawCodexLandmarks(ctx, state, world, x + 28, listY - scroll, w - 56);
  else if (state.codexTab === 'quests') drawCodexQuests(ctx, state, world, x + 28, listY - scroll, w - 56);
  else if (state.codexTab === 'items') drawCodexItems(ctx, state, x + 28, listY - scroll, w - 56);
  else if (state.codexTab === 'vehicles') drawCodexVehicles(ctx, state, x + 28, listY - scroll, w - 56);
  else drawCodexRegions(ctx, state, world, x + 28, listY - scroll, w - 56);
  ctx.restore();
  text(ctx, 'Mouse wheel scrolls · Tab / C / Esc closes', x + w / 2, y + h - 16, 13.5, '#8fa3bd', 'center', 500);
}

function codexRow(ctx, x, y, w, icon, title, sub, right, dim = false) {
  ctx.fillStyle = dim ? 'rgba(30,40,58,0.55)' : 'rgba(42,56,80,0.75)';
  roundRect(ctx, x, y, w, 44, 8); ctx.fill();
  text(ctx, icon, x + 26, y + 30, 20, INK, 'center', 400);
  text(ctx, title, x + 52, y + 21, 15.5, dim ? '#93a5bd' : INK, 'left', 700);
  text(ctx, sub, x + 52, y + 38, 12.5, '#a9bcd4', 'left', 500);
  if (right) text(ctx, right, x + w - 14, y + 28, 13.5, GOLD, 'right', 700);
}

function drawCodexLandmarks(ctx, state, world, x, y, w) {
  const colW = (w - 14) / 2;
  world.landmarks.forEach((lm, i) => {
    const cx = x + (i % 2) * (colW + 14);
    const cy = y + Math.floor(i / 2) * 50;
    const found = state.discovered.has(lm.id);
    codexRow(ctx, cx, cy, colW, found ? lm.icon : '?',
      found ? lm.name : `Undiscovered ${lm.label}`,
      found ? `${lm.label} · ${REGIONS[lm.region].name}${lm.fastTravel ? ' · shrine travel' : ''}` : `Somewhere in ${REGIONS[lm.region].name}…`,
      found ? `+${lm.renown} ✦` : '', !found);
  });
}

function drawCodexQuests(ctx, state, world, x, y, w) {
  const colW = (w - 14) / 2;
  const icons = { main: '🔔', delivery: '✉️', collect: '🧺', race: '🏁', visit: '🧭' };
  world.quests.forEach((quest, i) => {
    const cx = x + (i % 2) * (colW + 14);
    const cy = y + Math.floor(i / 2) * 50;
    const done = state.questState.get(quest.id) === 'done';
    codexRow(ctx, cx, cy, colW, icons[quest.type], quest.title,
      `${quest.type} · from ${quest.giver}`, done ? '✓ done' : `${quest.gold} 🪙`, done);
  });
}

function drawCodexItems(ctx, state, x, y, w) {
  const colW = (w - 14) / 2;
  ITEMS.forEach((item, i) => {
    const cx = x + (i % 2) * (colW + 14);
    const cy = y + Math.floor(i / 2) * 50;
    const owned = item.use === 'buff' ? state.ownedBuffs.has(item.id) : itemCount(state, item.id) > 0;
    codexRow(ctx, cx, cy, colW, item.icon, item.name, item.text,
      owned ? (item.use === 'buff' ? 'equipped' : `×${itemCount(state, item.id)}`) : `${item.price} 🪙`, !owned);
  });
}

function drawCodexVehicles(ctx, state, x, y, w) {
  const colW = (w - 14) / 2;
  VEHICLES.forEach((v, i) => {
    const cx = x + (i % 2) * (colW + 14);
    const cy = y + Math.floor(i / 2) * 50;
    codexRow(ctx, cx, cy, colW, v.mode === 'water' ? '⛵' : v.mode === 'air' ? '🪂' : '🐴',
      v.name, v.text, `${v.mode} · ${v.speed} pace`);
  });
}

function drawCodexRegions(ctx, state, world, x, y, w) {
  REGIONS.forEach((region, i) => {
    const towns = world.towns.filter((t) => t.region === i).map((t) => t.name).join(' · ') || 'no towns — wild country';
    const bell = world.bells[i];
    codexRow(ctx, x, y + i * 56, w, '🗺', `${region.name} — ${region.blurb}`,
      `Towns: ${towns}`, bell.rung ? '🔔 ringing' : '🔔 silent', !state.visitedRegions.has(i));
  });
  text(ctx, 'Twelve towns keep the realm fed, shod and gossiped about. Every market stocks 8 of the 40 items; stock rotates by town.', x, y + 9 * 56 + 26, 14.5, '#b9c6d8');
}

// ---- Journal ----
function drawJournal(ctx, state, world, view) {
  ctx.fillStyle = 'rgba(8,12,22,0.78)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = Math.min(view.w - 100, 980), h = Math.min(view.h - 110, 700);
  const x = (view.w - w) / 2, y = (view.h - h) / 2;
  panel(ctx, x, y, w, h, 16);
  text(ctx, '✦  QUEST JOURNAL', x + 28, y + 44, 26, GOLD, 'left', 800);
  text(ctx, `${state.stats.questsDone} of ${COUNTS.quests} complete · click a quest to track its route`, x + w - 28, y + 44, 14.5, '#b9c6d8', 'right', 600);
  const listY = y + 64, listH = h - 100;
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 18, listY, w - 36, listH); ctx.clip();
  const icons = { main: '🔔', delivery: '✉️', collect: '🧺', race: '🏁', visit: '🧭' };
  world.quests.forEach((quest, i) => {
    const cy = listY + i * 58 - state.codexScroll;
    if (cy < listY - 60 || cy > listY + listH) return;
    const done = state.questState.get(quest.id) === 'done';
    const tracked = state.trackedQuest === quest.id;
    ctx.fillStyle = tracked ? 'rgba(120,92,30,0.85)' : done ? 'rgba(30,40,58,0.55)' : 'rgba(42,56,80,0.8)';
    roundRect(ctx, x + 28, cy, w - 56, 52, 9); ctx.fill();
    if (tracked) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2; roundRect(ctx, x + 28, cy, w - 56, 52, 9); ctx.stroke(); }
    text(ctx, icons[quest.type], x + 56, cy + 35, 22, INK, 'center', 400);
    text(ctx, `${quest.title}${tracked ? '  ◆ tracked' : ''}`, x + 86, cy + 23, 16, done ? '#93a5bd' : INK, 'left', 700);
    text(ctx, quest.text, x + 86, cy + 43, 13, '#a9bcd4', 'left', 500);
    text(ctx, done ? '✓' : `${quest.gold} 🪙 · ${quest.renown} ✦`, x + w - 44, cy + 32, 14, GOLD, 'right', 700);
    state.uiButtons.push({ x: x + 28, y: cy, w: w - 56, h: 52, action: `track:${quest.id}` });
  });
  ctx.restore();
  text(ctx, 'Mouse wheel scrolls · J / Esc closes', x + w / 2, y + h - 16, 13.5, '#8fa3bd', 'center', 500);
}

// ---- Market ----
function drawShop(ctx, state, world, view) {
  const town = state.shopTown;
  if (!town) return;
  ctx.fillStyle = 'rgba(8,12,22,0.7)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = 860, h = 560;
  const x = (view.w - w) / 2, y = (view.h - h) / 2;
  panel(ctx, x, y, w, h, 16);
  text(ctx, `⚖  ${town.name} Market`, x + 30, y + 46, 26, GOLD, 'left', 800);
  text(ctx, `🪙 ${state.player.gold} gold`, x + w - 30, y + 46, 18, GOLD, 'right', 700);
  text(ctx, 'Click to buy. Shift-click a carried item to sell it back at 60%.', x + 30, y + 74, 14.5, '#b9c6d8');
  const colW = (w - 74) / 2;
  town.shop.forEach((id, i) => {
    const item = itemById(id);
    const cx = x + 30 + (i % 2) * (colW + 14);
    const cy = y + 92 + Math.floor(i / 2) * 62;
    const owned = item.use === 'buff' && state.ownedBuffs.has(id);
    const afford = state.player.gold >= item.price;
    ctx.fillStyle = owned ? 'rgba(46,74,52,0.8)' : 'rgba(42,56,80,0.85)';
    roundRect(ctx, cx, cy, colW, 54, 9); ctx.fill();
    text(ctx, item.icon, cx + 28, cy + 37, 24, INK, 'center', 400);
    text(ctx, item.name, cx + 56, cy + 24, 16, INK, 'left', 700);
    text(ctx, item.text, cx + 56, cy + 43, 12.5, '#a9bcd4', 'left', 500);
    text(ctx, owned ? 'equipped' : `${item.price} 🪙`, cx + colW - 14, cy + 34, 15, afford || owned ? GOLD : '#ff8a7a', 'right', 700);
    state.uiButtons.push({ x: cx, y: cy, w: colW, h: 54, action: `buy:${id}` });
  });
  // Sell row: carried sellable goods.
  const sellable = ITEMS.filter((i) => i.use === 'sell' && itemCount(state, i.id) > 0).slice(0, 8);
  text(ctx, 'Your pack (click to sell):', x + 30, y + h - 92, 15, INK, 'left', 700);
  if (!sellable.length) text(ctx, 'Nothing to sell yet — gather shards, pearls and relics out in the wilds.', x + 30, y + h - 64, 14, '#a9bcd4');
  sellable.forEach((item, i) => {
    const cx = x + 30 + i * 102;
    panel(ctx, cx, y + h - 82, 94, 56, 9);
    text(ctx, item.icon, cx + 47, y + h - 52, 22, INK, 'center', 400);
    text(ctx, `×${itemCount(state, item.id)} · ${Math.floor(item.price * 0.6)}🪙`, cx + 47, y + h - 33, 12.5, GOLD, 'center', 700);
    state.uiButtons.push({ x: cx, y: y + h - 82, w: 94, h: 56, action: `sell:${item.id}` });
  });
  button(state, ctx, x + w - 170, y + h - 62, 140, 42, 'Leave (Esc)', 'close-shop');
}

// ---- Pause / help / death / victory ----
function drawPause(ctx, state, view) {
  ctx.fillStyle = 'rgba(8,12,22,0.66)';
  ctx.fillRect(0, 0, view.w, view.h);
  const cx = view.w / 2;
  text(ctx, '❚❚  PAUSED', cx, view.h * 0.3, 44, GOLD, 'center', 800);
  text(ctx, countsLine(), cx, view.h * 0.3 + 40, 16, INK, 'center', 600);
  button(state, ctx, cx - 140, view.h * 0.42, 280, 50, 'Resume', 'resume', true);
  button(state, ctx, cx - 140, view.h * 0.42 + 64, 280, 46, 'Atlas (M)', 'atlas');
  button(state, ctx, cx - 140, view.h * 0.42 + 124, 280, 46, 'Codex (Tab)', 'codex');
  button(state, ctx, cx - 140, view.h * 0.42 + 184, 280, 46, `Sound: ${state.muted ? 'off' : 'on'} (0)`, 'mute');
}

function drawHelp(ctx, state, view) {
  ctx.fillStyle = 'rgba(8,12,22,0.82)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = 880, h = 600;
  const x = (view.w - w) / 2, y = (view.h - h) / 2;
  panel(ctx, x, y, w, h, 16);
  text(ctx, 'How to Play Aetherfall', x + w / 2, y + 52, 30, GOLD, 'center', 800);
  const rows = [
    ['Goal', 'Ring the Nine Bells (one per region), then chase 100%: 120 landmarks, 80 quests, 60 shards, 12 towns.'],
    ['Move', 'WASD / arrows · Shift sprint · mouse wheel zoom · click ground to cast toward it'],
    ['Interact', 'E — talk, shop, start races, mount / leave any of the 16 vehicles (horses, carts, boats, glider)'],
    ['Drive', 'W/S throttle and brake, A/D steer, Shift boost. Boats need water; the glider crosses anything but lava.'],
    ['Atlas', 'M — full map with route line. Click to set a waypoint; click a discovered shrine to fast-travel.'],
    ['Codex & Journal', 'Tab/C — every landmark, quest, item and vehicle. J — track any quest; the gold route leads there.'],
    ['Survive', 'Eat from the hotbar (keys 1–6). Night wisps sting — scatter them with Space spark bolts.'],
    ['Earn', 'Deliveries, races, surveys and gathering pay gold and renown; markets sell gear that changes how you travel.'],
    ['Modes', 'Story bells · 12 checkpoint races · 24 deliveries · collection codex · free exploration with day/night + weather.'],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 96 + i * 52;
    text(ctx, k, x + 36, ry, 16.5, GOLD, 'left', 700);
    wrapText(ctx, v, x + 200, ry, w - 240, 15.5, INK, 500);
  });
  button(state, ctx, x + w / 2 - 110, y + h - 66, 220, 46, 'Back', 'back', true);
}

function drawDead(ctx, state, view) {
  ctx.fillStyle = 'rgba(30,8,10,0.72)';
  ctx.fillRect(0, 0, view.w, view.h);
  const cx = view.w / 2;
  text(ctx, 'The road goes dark…', cx, view.h * 0.34, 46, '#ff9d8a', 'center', 800);
  text(ctx, `Deaths so far: ${state.stats.deaths}. The bells still wait, and so does everyone who owes you gold.`, cx, view.h * 0.34 + 44, 17, INK, 'center', 500);
  button(state, ctx, cx - 170, view.h * 0.52, 340, 54, 'Wake in the Nearest Town', 'respawn', true);
}

function drawVictory(ctx, state, world, view) {
  ctx.fillStyle = 'rgba(20,16,6,0.66)';
  ctx.fillRect(0, 0, view.w, view.h);
  const cx = view.w / 2;
  text(ctx, '🔔  ALL NINE BELLS ARE RINGING  🔔', cx, view.h * 0.26, 42, GOLD, 'center', 800);
  text(ctx, 'From Frostmere ice to the Ashen Wastes, the realm answers itself again. You did that.', cx, view.h * 0.26 + 42, 18, INK, 'center', 500);
  const lines = [
    `Completion ${completionPercent(state)}% · Renown ${state.player.renown} (level ${state.player.level}) · Gold ${state.player.gold}`,
    `Landmarks ${state.discovered.size}/${COUNTS.landmarks} · Quests ${state.stats.questsDone}/${COUNTS.quests} · Shards ${state.shardsFound}/${COUNTS.shards} · Towns ${state.visitedTowns.size}/${COUNTS.towns}`,
    `Travelled ${Math.round(state.stats.distanceOnFoot)}m on foot and ${Math.round(state.stats.distanceByVehicle)}m by vehicle · ${state.stats.deaths} deaths`,
  ];
  lines.forEach((line, i) => text(ctx, line, cx, view.h * 0.26 + 92 + i * 30, 16.5, '#e8dfca', 'center', 600));
  button(state, ctx, cx - 190, view.h * 0.58, 380, 54, 'Keep Exploring for 100%', 'resume', true);
  button(state, ctx, cx - 140, view.h * 0.58 + 68, 280, 46, 'View the Codex', 'codex');
}
