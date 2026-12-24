// worldgen.js — builds the whole realm from one seed: terrain height and
// moisture fields, nine regions, twelve towns with houses, a road network,
// 120 named landmarks, 80 quests, townsfolk, parked vehicles, wildlife
// anchors and 60 star shards. Pure data, no DOM, so node can test it.

import { mulberry32, fbm, clamp, lerp, pick, shuffle, dist } from './rng.js';
import { WORLD, REGIONS, TOWNS, LANDMARK_KINDS, NAME_A, NAME_B, EPITHETS, ITEMS, VEHICLES, NPC_FIRST, NPC_ROLES, COUNTS } from './world-data.js';

export const TILE = WORLD.tile;
export const COLS = Math.ceil(WORLD.width / TILE);
export const ROWS = Math.ceil(WORLD.height / TILE);

// Terrain codes stored in the grid.
export const T = { DEEP: 0, WATER: 1, SAND: 2, GRASS: 3, FOREST: 4, ROCK: 5, SNOW: 6, DESERT: 7, SWAMP: 8, ASH: 9, LAVA: 10, MEADOW: 11, HIGHLAND: 12 };

export function regionAt(x, y) {
  const col = clamp(Math.floor((x / WORLD.width) * 3), 0, 2);
  const row = clamp(Math.floor((y / WORLD.height) * 3), 0, 2);
  return row * 3 + col;
}

function regionCenter(i) {
  const col = i % 3, row = Math.floor(i / 3);
  return { x: ((col + 0.5) / 3) * WORLD.width, y: ((row + 0.5) / 3) * WORLD.height };
}

export function generateWorld(seed = WORLD.seed) {
  const rng = mulberry32(seed);
  const world = {
    seed, width: WORLD.width, height: WORLD.height,
    heightField: new Float32Array(COLS * ROWS),
    moistField: new Float32Array(COLS * ROWS),
    terrain: new Uint8Array(COLS * ROWS),
    towns: [], roads: [], landmarks: [], quests: [], npcs: [],
    vehicles: [], shards: [], trees: [], lamps: [], bells: [], races: [],
    spawn: { x: WORLD.width / 2, y: WORLD.height / 2 },
  };
  buildTerrain(world, rng);
  placeTowns(world, rng);
  buildRoads(world, rng);
  placeLandmarks(world, rng);
  placeBells(world, rng);
  buildQuests(world, rng);
  placePeopleAndVehicles(world, rng);
  scatterNature(world, rng);
  return world;
}

function buildTerrain(world, rng) {
  const seaBias = 0.42;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = c * TILE, y = r * TILE;
      const region = REGIONS[regionAt(x, y)];
      // Island falloff keeps an ocean rim so boats matter and edges read.
      const nx = (x / WORLD.width - 0.5) * 2, ny = (y / WORLD.height - 0.5) * 2;
      const edge = Math.max(Math.abs(nx), Math.abs(ny));
      const falloff = clamp(1 - Math.pow(Math.max(0, edge - 0.62) / 0.38, 2) * 0.85, 0, 1);
      let h = fbm(c / 26, r / 26, world.seed, 5) * 0.78 + fbm(c / 7, r / 7, world.seed + 77, 3) * 0.22;
      h = h * falloff + (region.biome === 'snow' || region.biome === 'highland' ? 0.13 : 0)
        + (region.biome === 'coast' ? -0.16 : 0) + (region.biome === 'volcanic' ? 0.05 : 0);
      const moist = clamp(fbm(c / 30 + 40, r / 30 + 40, world.seed + 913, 4) * 0.55 + region.moist * 0.55, 0, 1);
      const i = r * COLS + c;
      world.heightField[i] = h;
      world.moistField[i] = moist;
      world.terrain[i] = classify(h, moist, region, seaBias, rng);
    }
  }
}

function classify(h, moist, region, sea, rng) {
  if (h < sea - 0.13) return T.DEEP;
  if (h < sea) return T.WATER;
  if (h < sea + 0.022) return T.SAND;
  if (region.biome === 'volcanic' && h > 0.78 && rng() < 0.5) return T.LAVA;
  if (h > 0.86) return region.temp < 0.3 ? T.SNOW : T.ROCK;
  if (h > 0.76) return region.biome === 'snow' ? T.SNOW : T.ROCK;
  switch (region.biome) {
    case 'snow': return h > 0.62 ? T.SNOW : (moist > 0.55 ? T.FOREST : T.GRASS);
    case 'forest': return moist > 0.42 ? T.FOREST : T.GRASS;
    case 'highland': return moist > 0.6 ? T.FOREST : T.HIGHLAND;
    case 'meadow': return moist > 0.72 ? T.FOREST : T.MEADOW;
    case 'desert': return moist > 0.62 ? T.GRASS : T.DESERT;
    case 'coast': return moist > 0.75 ? T.SWAMP : T.GRASS;
    case 'volcanic': return moist > 0.6 ? T.FOREST : T.ASH;
    case 'ash': return moist > 0.7 ? T.SWAMP : T.ASH;
    default: return moist > 0.68 ? T.FOREST : (moist > 0.45 ? T.MEADOW : T.GRASS);
  }
}

export function terrainAt(world, x, y) {
  const c = clamp(Math.floor(x / TILE), 0, COLS - 1);
  const r = clamp(Math.floor(y / TILE), 0, ROWS - 1);
  return world.terrain[r * COLS + c];
}
export function heightAt(world, x, y) {
  const c = clamp(Math.floor(x / TILE), 0, COLS - 1);
  const r = clamp(Math.floor(y / TILE), 0, ROWS - 1);
  return world.heightField[r * COLS + c];
}
export const isWater = (t) => t === T.DEEP || t === T.WATER;
export const isBlockedLand = (t) => t === T.ROCK || t === T.LAVA;

// Find dry, gentle ground near a point by spiralling outward.
function findLand(world, rng, cx, cy, radius) {
  for (let attempt = 0; attempt < 400; attempt++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * radius;
    const x = clamp(cx + Math.cos(a) * d, 90, WORLD.width - 90);
    const y = clamp(cy + Math.sin(a) * d, 90, WORLD.height - 90);
    const t = terrainAt(world, x, y);
    if (!isWater(t) && !isBlockedLand(t) && t !== T.SWAMP) return { x, y };
  }
  return { x: cx, y: cy };
}

const ROOFS = ['#b5523c', '#8c5a3c', '#5d7a8c', '#7a5c8c', '#4f7a5a', '#a8763e', '#96504f', '#546e7a'];
const WALLS = ['#e8dcc3', '#dfd0b4', '#e3cfa8', '#d8c7a3', '#ead9c2', '#e0d6c8'];

function placeTowns(world, rng) {
  TOWNS.forEach((def, ti) => {
    const centre = regionCenter(def.region);
    const jitter = def.kind === 'capital' ? 60 : 380;
    const spot = findLand(world, rng, centre.x + (rng() - 0.5) * jitter, centre.y + (rng() - 0.5) * jitter, 460);
    const town = {
      id: ti, name: def.name, kind: def.kind, region: def.region,
      x: spot.x, y: spot.y, radius: 150 + def.houses * 4.4,
      houses: [], shop: [], plaza: { x: spot.x, y: spot.y },
    };
    // Houses ring the plaza in loose streets; the capital gets a bell tower.
    for (let i = 0; i < def.houses; i++) {
      const a = (i / def.houses) * Math.PI * 2 + rng() * 0.5;
      const d = 56 + Math.pow(rng(), 0.7) * town.radius;
      const hx = spot.x + Math.cos(a) * d, hy = spot.y + Math.sin(a) * d * 0.82;
      if (isWater(terrainAt(world, hx, hy))) continue;
      const w = 34 + rng() * 30, h = 28 + rng() * 24;
      town.houses.push({
        x: hx - w / 2, y: hy - h / 2, w, h,
        roof: pick(rng, ROOFS), wall: pick(rng, WALLS),
        tower: def.kind === 'capital' && i === 0,
        shop: i % 7 === 3, chimney: rng() < 0.6, seed: rng(),
      });
    }
    // Each town shop stocks a rotating slice of the 40-item catalog.
    const stock = shuffle(rng, ITEMS.filter((it) => it.use !== 'quest')).slice(0, 8);
    town.shop = stock.map((it) => it.id);
    world.towns.push(town);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      world.lamps.push({ x: spot.x + Math.cos(a) * 74, y: spot.y + Math.sin(a) * 60 });
    }
  });
  const capital = world.towns[0];
  world.spawn = { x: capital.x, y: capital.y + 46 };
}

// Roads: a minimum-spanning web between towns plus a few scenic extras,
// drawn as gently wandering polylines the route line can follow.
function buildRoads(world, rng) {
  const towns = world.towns;
  const inTree = new Set([0]);
  const edges = [];
  while (inTree.size < towns.length) {
    let best = null;
    for (const a of inTree) for (let b = 0; b < towns.length; b++) {
      if (inTree.has(b)) continue;
      const d = dist(towns[a].x, towns[a].y, towns[b].x, towns[b].y);
      if (!best || d < best.d) best = { a, b, d };
    }
    edges.push(best); inTree.add(best.b);
  }
  // Extra loops so route choice matters.
  const pairs = [];
  for (let a = 0; a < towns.length; a++) for (let b = a + 1; b < towns.length; b++) pairs.push({ a, b, d: dist(towns[a].x, towns[a].y, towns[b].x, towns[b].y) });
  pairs.sort((p, q) => p.d - q.d);
  for (const p of pairs) {
    if (edges.length >= 17) break;
    if (!edges.some((e) => (e.a === p.a && e.b === p.b) || (e.a === p.b && e.b === p.a))) edges.push(p);
  }
  for (const e of edges) {
    const A = towns[e.a], B = towns[e.b];
    const points = [];
    const steps = Math.max(6, Math.floor(e.d / 130));
    const bend = (rng() - 0.5) * 0.34;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sway = Math.sin(t * Math.PI) * bend * e.d * 0.32;
      const px = lerp(A.x, B.x, t) + (-(B.y - A.y) / e.d) * sway + (rng() - 0.5) * 26;
      const py = lerp(A.y, B.y, t) + ((B.x - A.x) / e.d) * sway + (rng() - 0.5) * 26;
      points.push({ x: i === 0 ? A.x : i === steps ? B.x : px, y: i === 0 ? A.y : i === steps ? B.y : py });
    }
    world.roads.push({ from: e.a, to: e.b, points, length: e.d });
  }
}

function uniqueName(rng, used, kindLabel) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const base = pick(rng, NAME_A) + pick(rng, NAME_B);
    const style = rng();
    const name = style < 0.45 ? `${base} ${kindLabel}`
      : style < 0.75 ? `${kindLabel} of ${base}`
      : `${base} ${kindLabel}, ${pick(rng, EPITHETS)}`;
    if (!used.has(name)) { used.add(name); return name; }
  }
  const fallback = `${pick(rng, NAME_A)}${pick(rng, NAME_B)} ${kindLabel} ${used.size + 1}`;
  used.add(fallback);
  return fallback;
}

function placeLandmarks(world, rng) {
  const used = new Set();
  const kinds = [];
  // 10 of each of the 12 kinds = exactly 120 landmarks.
  for (const k of LANDMARK_KINDS) for (let i = 0; i < 10; i++) kinds.push(k);
  const shuffled = shuffle(rng, kinds);
  let placed = 0, guard = 0;
  while (placed < COUNTS.landmarks && guard++ < 9000) {
    const kind = shuffled[placed];
    const region = placed % COUNTS.regions;
    const centre = regionCenter(region);
    const cx = centre.x + (rng() - 0.5) * (WORLD.width / 3) * 0.92;
    const cy = centre.y + (rng() - 0.5) * (WORLD.height / 3) * 0.92;
    // First pass prefers dry ground all around; later passes relax so the
    // count always reaches exactly 120 even in the wettest regions.
    const strict = guard < 2600;
    let spot = null;
    for (let attempt = 0; attempt < 80 && !spot; attempt++) {
      const spread = attempt < 40 ? 560 : 980;
      const x = clamp(cx + (rng() - 0.5) * spread, 80, WORLD.width - 80);
      const y = clamp(cy + (rng() - 0.5) * spread, 80, WORLD.height - 80);
      const t = terrainAt(world, x, y);
      if (isWater(t) || t === T.LAVA) continue;
      if (strict) {
        const dryAround = [[40, 0], [-40, 0], [0, 34], [0, -34]]
          .every(([dx, dy]) => !isWater(terrainAt(world, x + dx, y + dy)));
        if (!dryAround) continue;
      }
      spot = { x, y };
      if (world.landmarks.some((l) => dist(l.x, l.y, spot.x, spot.y) < (strict ? 190 : 130))) spot = null;
      if (spot && world.towns.some((tw) => dist(tw.x, tw.y, spot.x, spot.y) < 200)) spot = null;
    }
    if (!spot) continue;
    world.landmarks.push({
      id: placed, kind: kind.kind, label: kind.label, icon: kind.icon,
      name: uniqueName(rng, used, kind.label),
      x: spot.x, y: spot.y, region, renown: kind.renown,
      fastTravel: kind.fastTravel, lore: kind.lore, seed: rng(),
    });
    placed++;
  }
}

// The Nine Bells: one great bell per region, the main quest chain's spine.
function placeBells(world, rng) {
  const names = ['Bell of First Light', 'Bell of Pine Smoke', 'Bell of Fallen Stars', 'Bell of Bees', 'Bell of Crossroads', 'Bell of Hot Wind', 'Bell of Tides', 'Bell of Embers', 'Bell of Ashes'];
  for (let region = 0; region < 9; region++) {
    const centre = regionCenter(region);
    const spot = findLand(world, rng, centre.x + (rng() - 0.5) * 700, centre.y + (rng() - 0.5) * 520, 800);
    world.bells.push({ id: region, name: names[region], region, x: spot.x, y: spot.y, rung: false });
  }
}

function buildQuests(world, rng) {
  const quests = [];
  // Main chain: ring each region's bell, in atlas order, ending in the Ashen Wastes.
  world.bells.forEach((bell, i) => {
    quests.push({
      id: quests.length, type: 'main', title: `Ring the ${bell.name}`,
      text: i === 8
        ? 'The ninth bell fell silent a hundred years ago. Cross the Ashen Wastes and wake it.'
        : `Travel to ${REGIONS[bell.region].name} and ring the ${bell.name} with the Bell Hammer.`,
      giver: i === 0 ? 'Bellkeeper Odessa' : 'The Bellkeepers',
      x: bell.x, y: bell.y, bell: bell.id, gold: 60 + i * 25, renown: 120 + i * 30,
    });
  });
  const towns = world.towns, landmarks = world.landmarks;
  const sellable = ITEMS.filter((it) => it.use === 'sell' || it.use === 'heal');
  // 24 deliveries between towns.
  for (let i = 0; i < 24; i++) {
    const from = towns[Math.floor(rng() * towns.length)];
    let to = towns[Math.floor(rng() * towns.length)];
    if (to === from) to = towns[(from.id + 5) % towns.length];
    const item = pick(rng, sellable);
    quests.push({
      id: quests.length, type: 'delivery',
      title: `Deliver ${item.name} to ${to.name}`,
      text: `${from.name} needs a rider: carry a ${item.name} to ${to.name}, across ${REGIONS[to.region].name}.`,
      giver: `${pick(rng, NPC_FIRST)} of ${from.name}`,
      x: to.x, y: to.y, town: to.id, item: item.id,
      gold: 35 + Math.floor(dist(from.x, from.y, to.x, to.y) / 38), renown: 40,
    });
  }
  // 18 gathering quests at landmarks.
  for (let i = 0; i < 18; i++) {
    const lm = landmarks[Math.floor(rng() * landmarks.length)];
    const item = pick(rng, sellable);
    quests.push({
      id: quests.length, type: 'collect',
      title: `Gather ${item.name} at ${lm.name}`,
      text: `A collector in ${pick(rng, towns).name} pays well for a ${item.name} found near ${lm.name}.`,
      giver: 'The Collectors’ Circle',
      x: lm.x, y: lm.y, landmark: lm.id, item: item.id,
      gold: 45 + Math.floor(rng() * 55), renown: 55,
    });
  }
  // 12 races: checkpoint courses between landmarks near a town.
  for (let i = 0; i < COUNTS.races; i++) {
    const town = towns[i % towns.length];
    const near = landmarks.filter((l) => dist(l.x, l.y, town.x, town.y) < 1500)
      .sort((a, b) => dist(a.x, a.y, town.x, town.y) - dist(b.x, b.y, town.x, town.y));
    const gates = [];
    const pool = shuffle(rng, near.slice(0, 14));
    for (let g = 0; g < 5 && g < pool.length; g++) gates.push({ x: pool[g].x, y: pool[g].y, name: pool[g].name });
    if (gates.length < 3) gates.push({ x: town.x + 400, y: town.y }, { x: town.x, y: town.y + 400 }, { x: town.x - 400, y: town.y });
    const course = { id: i, town: town.id, gates, par: 55 + gates.length * 16 };
    world.races.push(course);
    quests.push({
      id: quests.length, type: 'race',
      title: `${town.name} Checkpoint Race`,
      text: `Thread ${gates.length} gates around ${town.name} inside ${course.par} seconds. Any mount, any boat, no excuses.`,
      giver: `${town.name} Race Marshal`,
      x: town.x, y: town.y, race: i, gold: 70 + i * 6, renown: 80,
    });
  }
  // 17 survey/visit quests fill the journal to exactly 80.
  for (let i = 0; i < 17; i++) {
    const lm = landmarks[Math.floor(rng() * landmarks.length)];
    quests.push({
      id: quests.length, type: 'visit',
      title: `Survey ${lm.name}`,
      text: `The atlas has a smudge where ${lm.name} should be. Go, stand there, and make it true.`,
      giver: 'Royal Cartographer Fenwick',
      x: lm.x, y: lm.y, landmark: lm.id,
      gold: 30 + Math.floor(rng() * 40), renown: 45,
    });
  }
  world.quests = quests;
}

function placePeopleAndVehicles(world, rng) {
  let npcId = 0;
  for (const town of world.towns) {
    const count = 5 + Math.floor(town.houses.length / 5);
    for (let i = 0; i < count; i++) {
      const home = findLand(world, rng, town.x + (rng() - 0.5) * town.radius * 1.2, town.y + (rng() - 0.5) * town.radius, 300);
      world.npcs.push({
        id: npcId++, name: pick(rng, NPC_FIRST), role: pick(rng, NPC_ROLES),
        town: town.id, x: home.x, y: home.y, homeX: town.x, homeY: town.y,
        angle: rng() * Math.PI * 2, speed: 34 + rng() * 30, wait: rng() * 3,
        hue: Math.floor(rng() * 360), seed: rng(),
      });
    }
  }
  // Parked vehicles: every one of the 16 types appears at least twice,
  // land rigs near towns, watercraft at the nearest shore.
  let vid = 0;
  VEHICLES.forEach((def, vi) => {
    for (let copy = 0; copy < 2; copy++) {
      const town = world.towns[(vi * 2 + copy * 5) % world.towns.length];
      let spot;
      if (def.mode === 'water') spot = findShore(world, rng, town.x, town.y);
      else spot = findLand(world, rng, town.x + (rng() - 0.5) * 340, town.y + (rng() - 0.5) * 300, 420);
      world.vehicles.push({
        id: vid++, type: def.id, name: def.name, mode: def.mode,
        x: spot.x, y: spot.y, angle: rng() * Math.PI * 2, speed: 0,
        color: def.color, maxSpeed: def.speed, turn: def.turn, rider: null,
      });
    }
  });
  // Star shards: 60 glints scattered to reward leaving the road.
  for (let i = 0; i < COUNTS.shards; i++) {
    const spot = findLand(world, rng, rng() * WORLD.width, rng() * WORLD.height, 900);
    world.shards.push({ id: i, x: spot.x, y: spot.y, taken: false, seed: rng() });
  }
}

function findShore(world, rng, cx, cy) {
  for (let attempt = 0; attempt < 500; attempt++) {
    const a = rng() * Math.PI * 2, d = 120 + rng() * 1100;
    const x = clamp(cx + Math.cos(a) * d, 70, WORLD.width - 70);
    const y = clamp(cy + Math.sin(a) * d, 70, WORLD.height - 70);
    if (isWater(terrainAt(world, x, y))) return { x, y };
  }
  return { x: cx, y: cy };
}

function scatterNature(world, rng) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const t = world.terrain[r * COLS + c];
      const density = t === T.FOREST ? 0.55 : t === T.MEADOW || t === T.GRASS ? 0.07 : t === T.HIGHLAND ? 0.1 : t === T.SNOW ? 0.12 : 0;
      if (rng() < density) {
        const x = c * TILE + rng() * TILE, y = r * TILE + rng() * TILE;
        if (world.towns.some((tw) => dist(tw.x, tw.y, x, y) < tw.radius * 0.8)) continue;
        world.trees.push({ x, y, size: 13 + rng() * 17, seed: rng(), pine: t === T.SNOW || t === T.FOREST && rng() < 0.4 });
      }
    }
  }
}

// Shortest road-following route between two towns (Dijkstra over the road web).
export function routeBetweenTowns(world, fromId, toId) {
  const distTo = new Array(world.towns.length).fill(Infinity);
  const prev = new Array(world.towns.length).fill(-1);
  distTo[fromId] = 0;
  const done = new Set();
  while (done.size < world.towns.length) {
    let u = -1, best = Infinity;
    for (let i = 0; i < distTo.length; i++) if (!done.has(i) && distTo[i] < best) { best = distTo[i]; u = i; }
    if (u < 0) break;
    done.add(u);
    for (const road of world.roads) {
      const v = road.from === u ? road.to : road.to === u ? road.from : -1;
      if (v >= 0 && distTo[u] + road.length < distTo[v]) { distTo[v] = distTo[u] + road.length; prev[v] = u; }
    }
  }
  const path = [];
  let cur = toId;
  while (cur >= 0) { path.unshift(cur); if (cur === fromId) break; cur = prev[cur]; }
  return { towns: path, distance: distTo[toId] };
}
