// state.js — the living game state: player, clock, weather, quest journal,
// codex discoveries, inventory and completion scoring. One object the
// systems mutate and the renderers read.

import { COUNTS } from './world-data.js';

export function createState(world) {
  return {
    screen: 'title',            // title | play | map | codex | journal | pause | help | dead | victory
    previousScreen: 'play',
    time: 0,                    // seconds played
    clock: 9.4,                 // hour of day, 0..24
    dayLength: 420,             // real seconds per full day
    weather: 'clear',           // clear | rain | fog | storm
    weatherTimer: 50,
    player: {
      x: world.spawn.x, y: world.spawn.y, vx: 0, vy: 0,
      angle: -Math.PI / 2, speed: 0, walkPhase: 0,
      health: 100, maxHealth: 100, energy: 100, maxEnergy: 100,
      gold: 85, renown: 0, level: 1,
      vehicle: null, swimming: false, hurtTimer: 0, dead: false,
    },
    camera: { x: world.spawn.x, y: world.spawn.y, zoom: 1 },
    keys: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false },
    inventory: new Map([['trail-bread', 3], ['honey-cake', 2], ['bell-hammer', 1], ['mint-tea', 2]]),
    ownedBuffs: new Set(),
    discovered: new Set(),      // landmark ids in the codex
    visitedTowns: new Set([0]),
    visitedRegions: new Set([4]),
    questState: new Map(),      // quest id -> 'active' | 'done'
    trackedQuest: 0,
    waypoint: null,             // {x, y, label} set from the map
    shardsFound: 0,
    bellsRung: 0,
    race: null,                 // {questId, gate, timeLeft, startedAt}
    banner: null,               // {title, sub, until}
    toast: null,                // {text, until}
    dialogue: null,             // {name, role, line, until}
    particles: [],
    wisps: [],
    wildlife: [],
    traffic: [],
    shopTown: null,
    codexTab: 'landmarks',
    codexScroll: 0,
    muted: false,
    shotMode: null,
    stats: { distanceOnFoot: 0, distanceByVehicle: 0, questsDone: 0, deaths: 0 },
  };
}

export function addItem(state, id, n = 1) {
  state.inventory.set(id, (state.inventory.get(id) || 0) + n);
}
export function removeItem(state, id, n = 1) {
  const have = state.inventory.get(id) || 0;
  if (have < n) return false;
  if (have === n) state.inventory.delete(id); else state.inventory.set(id, have - n);
  return true;
}
export function itemCount(state, id) { return state.inventory.get(id) || 0; }

// Completion: bells weigh most, then landmarks, quests, shards, towns.
export function completionPercent(state) {
  const bells = state.bellsRung / COUNTS.mainQuests;
  const landmarks = state.discovered.size / COUNTS.landmarks;
  const quests = state.stats.questsDone / COUNTS.quests;
  const shards = state.shardsFound / COUNTS.shards;
  const towns = state.visitedTowns.size / COUNTS.towns;
  return Math.round((bells * 0.34 + landmarks * 0.26 + quests * 0.22 + shards * 0.1 + towns * 0.08) * 1000) / 10;
}

export function showBanner(state, title, sub) {
  state.banner = { title, sub, until: state.time + 3.4 };
}
export function showToast(state, text) {
  state.toast = { text, until: state.time + 3.2 };
}

export function gainRenown(state, amount) {
  state.player.renown += amount;
  const newLevel = 1 + Math.floor(state.player.renown / 600);
  if (newLevel > state.player.level) {
    state.player.level = newLevel;
    state.player.maxHealth += 10;
    state.player.health = state.player.maxHealth;
    state.player.energy = state.player.maxEnergy;
    showBanner(state, `Renown Level ${newLevel}`, 'The realm knows your name a little better. Health restored.');
  }
}

// Daylight factor 0 (midnight) .. 1 (noon) for lighting and NPC behaviour.
export function daylight(state) {
  const t = (state.clock - 6) / 12; // sunrise 6, sunset 18
  if (t < 0 || t > 1) return 0.08;
  return 0.08 + 0.92 * Math.sin(t * Math.PI);
}

export function clockLabel(state) {
  const h = Math.floor(state.clock);
  const m = Math.floor((state.clock - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
