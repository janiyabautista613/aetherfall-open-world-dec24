// main.js — boots Aetherfall: generates the realm, wires input, runs the
// fixed-step loop, routes screens and mouse clicks, and stages the
// ?shot= scenes used for the entry screenshots (real renders, same code).

import { generateWorld, regionAt, terrainAt, isWater } from './worldgen.js';
import { REGIONS, COUNTS, ITEMS } from './world-data.js';
import { createState, showBanner, showToast } from './state.js';
import { attachInput, wasPressed, endFrameInput } from './input.js';
import { spawnAmbientLife, updateGame, doInteract, castBolt, buyItem, sellItem, useItem, fastTravelTo, respawn } from './systems.js';
import { buildTerrainCanvas, renderWorld, screenToWorld } from './render-world.js';
import { renderUI, atlasRect } from './render-ui.js';
import { initAudio, updateAmbience, setMuted, sfx } from './audio.js';
import { clamp, dist } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const view = { w: 1280, h: 720 };

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || undefined;
const world = generateWorld(seed);
const state = createState(world);
buildTerrainCanvas(world);
spawnAmbientLife(state, world);
// The first bell is tracked from the start so the route line always leads.
state.questState.set(0, 'active');

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  canvas.style.width = `${view.w}px`;
  canvas.style.height = `${view.h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view.dpr = dpr;
}
window.addEventListener('resize', resize);
resize();

function setScreen(screen) {
  if (screen !== state.screen) state.previousScreen = state.screen;
  state.screen = screen;
  state.codexScroll = 0;
}

function handleAction(action) {
  initAudio();
  if (action === 'start') {
    setScreen('play');
    showBanner(state, 'Bellhaven, Heartlands', 'Follow the gold route to the Bell of Crossroads — or wander. The realm is yours.');
    sfx.quest();
  } else if (action === 'help') setScreen('help');
  else if (action === 'back') setScreen(state.previousScreen === 'help' ? 'title' : state.previousScreen || 'play');
  else if (action === 'atlas') setScreen('map');
  else if (action === 'codex') setScreen('codex');
  else if (action === 'resume') setScreen('play');
  else if (action === 'mute') { state.muted = !state.muted; setMuted(state.muted); }
  else if (action === 'respawn') respawn(state, world);
  else if (action === 'close-shop') setScreen('play');
  else if (action.startsWith('tab:')) { state.codexTab = action.slice(4); state.codexScroll = 0; sfx.click(); }
  else if (action.startsWith('track:')) {
    state.trackedQuest = Number(action.slice(6));
    const quest = world.quests[state.trackedQuest];
    showToast(state, `Tracking: ${quest.title}`);
    sfx.click();
  } else if (action.startsWith('buy:')) buyItem(state, action.slice(4));
  else if (action.startsWith('sell:')) sellItem(state, action.slice(5));
  else if (action.startsWith('use:')) useItem(state, action.slice(4));
}

attachInput(canvas, state, {
  onKey(key) {
    initAudio();
    if (key === '0') { state.muted = !state.muted; setMuted(state.muted); showToast(state, state.muted ? 'Sound off.' : 'Sound on.'); }
    if (state.screen === 'title') {
      if (key === 'enter' || key === ' ') handleAction('start');
      return;
    }
    if (key === 'escape' || key === 'p') {
      if (['map', 'codex', 'journal', 'shop', 'help', 'pause'].includes(state.screen)) setScreen('play');
      else if (state.screen === 'play') setScreen('pause');
      return;
    }
    if (state.screen === 'play') {
      if (key === 'm') setScreen('map');
      else if (key === 'tab' || key === 'c') setScreen('codex');
      else if (key === 'j') setScreen('journal');
      else if (key === 'h') setScreen('help');
      else if (key === 'e') doInteract(state, world);
      else if (key === ' ') {
        const target = screenToWorld(state, view, state.mouse.x, state.mouse.y);
        castBolt(state, world, target.x, target.y);
      } else if (key >= '1' && key <= '6') {
        const item = (state.hotbarCache || [])[Number(key) - 1];
        if (item) useItem(state, item.id);
      }
    } else if (key === 'm' && state.screen === 'map') setScreen('play');
    else if ((key === 'tab' || key === 'c') && state.screen === 'codex') setScreen('play');
    else if (key === 'j' && state.screen === 'journal') setScreen('play');
  },
  onClick(x, y, button) {
    initAudio();
    // UI buttons first.
    for (const btn of state.uiButtons || []) {
      if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
        handleAction(btn.action);
        return;
      }
    }
    if (state.screen === 'map') {
      const r = atlasRect(view);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        const wx = ((x - r.x) / r.w) * world.width;
        const wy = ((y - r.y) / r.h) * world.height;
        // Clicking a discovered shrine fast-travels; anywhere else waypoints.
        const shrine = world.landmarks.find((lm) => lm.fastTravel && state.discovered.has(lm.id)
          && dist(lm.x, lm.y, wx, wy) < 90);
        if (shrine) fastTravelTo(state, world, shrine);
        else {
          state.waypoint = { x: wx, y: wy, label: `Waypoint — ${REGIONS[regionAt(wx, wy)].name}` };
          state.trackedQuest = -1;
          showToast(state, `Waypoint set in ${REGIONS[regionAt(wx, wy)].name}. The gold route leads there.`);
          sfx.click();
        }
      }
      return;
    }
    if (state.screen === 'play' && button === 0) {
      const target = screenToWorld(state, view, x, y);
      castBolt(state, world, target.x, target.y);
    }
  },
  onWheel(deltaY) {
    if (state.screen === 'codex' || state.screen === 'journal') {
      const maxScroll = state.screen === 'journal' ? world.quests.length * 58 : 3200;
      state.codexScroll = clamp(state.codexScroll + deltaY * 0.9, 0, maxScroll);
    } else if (state.screen === 'play') {
      state.camera.zoom = clamp(state.camera.zoom * (deltaY < 0 ? 1.1 : 0.9), 0.55, 1.7);
    }
  },
});

// Keep the hotbar order in sync with render-ui (heal/energy items carried).
function refreshHotbar() {
  state.hotbarCache = ITEMS.filter((i) => (i.use === 'heal' || i.use === 'energy') && (state.inventory.get(i.id) || 0) > 0).slice(0, 6);
}

// ---- Screenshot staging: ?shot=city|map|codex|drive ----
function stageShot(kind) {
  state.shotMode = kind;
  // A lived-in save: many discoveries, bells rung, quests done, good gear.
  world.landmarks.forEach((lm, i) => { if (i % 2 === 0 || lm.fastTravel) state.discovered.add(lm.id); });
  world.towns.forEach((t) => state.visitedTowns.add(t.id));
  REGIONS.forEach((_, i) => state.visitedRegions.add(i));
  world.bells.forEach((bell, i) => { if (i < 5) { bell.rung = true; state.bellsRung += 1; } });
  world.quests.forEach((q, i) => { if (i < 5 || i % 3 === 0) { state.questState.set(q.id, 'done'); state.stats.questsDone += 1; } });
  state.shardsFound = 34;
  world.shards.forEach((s, i) => { if (i < 34) s.taken = true; });
  state.player.gold = 486;
  state.player.renown = 2140;
  state.player.level = 4;
  state.player.maxHealth = 130;
  state.player.health = 118;
  state.inventory.set('hearty-stew', 2);
  state.inventory.set('dawn-tonic', 1);
  state.inventory.set('star-shard', 9);
  state.ownedBuffs.add('swift-boots').add('lantern').add('compass');
  state.trackedQuest = 5; // Bell of Hot Wind, Sunscar Desert

  const capital = world.towns[0];
  if (kind === 'city') {
    state.screen = 'play';
    state.clock = 10.2;
    state.weather = 'clear';
    state.player.x = capital.x - 40;
    state.player.y = capital.y + 120;
    state.player.angle = -0.7;
    // Park a carriage beside the hero so vehicles read in the cover shot.
    const carriage = world.vehicles.find((v) => v.type === 'swift-carriage');
    if (carriage) { carriage.x = capital.x + 130; carriage.y = capital.y + 96; carriage.angle = -0.5; }
    const pony = world.vehicles.find((v) => v.type === 'courier-horse');
    if (pony) { pony.x = capital.x - 170; pony.y = capital.y + 60; pony.angle = 0.4; }
    showBanner(state, 'Bellhaven, Heartlands', 'Capital of the realm — markets, races and the road to every bell.');
    state.banner.until = state.time + 999;
  } else if (kind === 'map') {
    state.screen = 'map';
    state.clock = 11;
    state.player.x = capital.x; state.player.y = capital.y;
    state.waypoint = null;
  } else if (kind === 'codex') {
    state.screen = 'codex';
    state.codexTab = 'landmarks';
    state.player.x = capital.x; state.player.y = capital.y;
  } else if (kind === 'drive') {
    state.screen = 'play';
    state.clock = 16.7; // late afternoon gold, still bright
    state.weather = 'clear';
    const sloop = world.vehicles.find((v) => v.type === 'coral-sloop');
    const landing = world.towns.find((t) => t.name === 'Coral Landing');
    if (sloop && landing) {
      // Find open water off Coral Landing and sail it toward the tracked bell.
      const spot = openWaterNear(landing.x, landing.y);
      sloop.x = spot.x; sloop.y = spot.y;
      const bell = world.bells[5];
      sloop.angle = Math.atan2(bell.y - spot.y, bell.x - spot.x);
      sloop.speed = 320;
      state.player.vehicle = sloop; sloop.rider = 'player';
      state.player.x = sloop.x; state.player.y = sloop.y; state.player.angle = sloop.angle;
      state.player.speed = 320;
    }
    showBanner(state, 'Coral Shallows', 'Sailing the Coral Sloop at golden hour — route set for the Bell of Hot Wind.');
    state.banner.until = state.time + 999;
  }
  state.camera.x = state.player.x;
  state.camera.y = state.player.y;
  state.camera.zoom = kind === 'drive' ? 1.14 : 1.05;
  // Warm the simulation so NPCs, traffic and particles are alive in frame,
  // then restore the staged clock/banner the warm-up may have overwritten.
  const stagedClock = state.clock;
  const stagedBanner = state.banner;
  const stagedPos = { x: state.player.x, y: state.player.y, angle: state.player.angle };
  for (let i = 0; i < 90; i++) updateGame(state, world, 1 / 30);
  state.clock = stagedClock;
  state.banner = stagedBanner;
  if (state.banner) state.banner.until = state.time + 999;
  state.toast = null;
  state.dialogue = null;
  if (kind === 'drive' && state.player.vehicle) {
    const v = state.player.vehicle;
    v.x = stagedPos.x; v.y = stagedPos.y; v.angle = stagedPos.angle; v.speed = 320;
    state.player.x = v.x; state.player.y = v.y; state.player.angle = v.angle;
    state.camera.x = v.x; state.camera.y = v.y;
  }
  if (kind === 'city') {
    state.player.x = stagedPos.x; state.player.y = stagedPos.y;
    state.camera.x = stagedPos.x; state.camera.y = stagedPos.y - 30;
  }
}

function openWaterNear(cx, cy) {
  // Spiral out from a town until the water is wide open in every direction.
  for (let d = 240; d < 1600; d += 90) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
      const x = clamp(cx + Math.cos(a) * d, 200, world.width - 200);
      const y = clamp(cy + Math.sin(a) * d, 200, world.height - 200);
      let clear = true;
      for (const [dx, dy] of [[0, 0], [260, 0], [-260, 0], [0, 200], [0, -200], [180, 140], [-180, -140]]) {
        if (!isWater(terrainAt(world, x + dx, y + dy))) { clear = false; break; }
      }
      if (clear) return { x, y };
    }
  }
  return { x: cx + 500, y: cy + 400 };
}

const shot = params.get('shot');
if (shot) stageShot(shot);

// Title backdrop: slow pan across the realm behind the menu.
let titlePan = 0;

let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  refreshHotbar();
  if (state.screen === 'title') {
    titlePan += dt;
    state.time += dt;
    state.camera.x = world.width / 2 + Math.cos(titlePan * 0.045) * 1500;
    state.camera.y = world.height / 2 + Math.sin(titlePan * 0.037) * 950;
    state.camera.zoom = 0.78;
    state.clock = 10.6;
    for (const cart of state.traffic) { /* traffic updates in updateGame; title uses light step */ }
    updateGame(state, world, dt * 0.6);
    state.player.x = state.camera.x; state.player.y = state.camera.y;
  } else if (state.screen === 'play') {
    accumulator += dt;
    const step = 1 / 60;
    while (accumulator >= step) {
      updateGame(state, world, step);
      accumulator -= step;
    }
    updateAmbience(state, dt);
  } else {
    state.time += dt * 0.25; // menus keep a gentle pulse
  }
  renderWorld(ctx, state, world, view);
  renderUI(ctx, state, world, view);
  endFrameInput(state);
  if (statusEl && frame.count++ % 30 === 0) {
    statusEl.textContent = `${state.screen}, ${state.bellsRung} of 9 bells, ${state.discovered.size} of ${COUNTS.landmarks} landmarks discovered`;
  }
}
frame.count = 0;
requestAnimationFrame(frame);

// Exposed for the headless smoke test and curious consoles.
window.__aetherfall = { state, world, COUNTS };
