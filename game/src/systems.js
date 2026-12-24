// systems.js — the simulation: walking, swimming and driving with weight,
// collision, town/region discovery, landmark codex entries, the 80-quest
// journal, checkpoint races, wild wisps, wildlife, traffic carts, weather
// and the day cycle. Renderers never mutate; this file owns the rules.

import { clamp, dist, angleLerp, mulberry32 } from './rng.js';
import { REGIONS, ITEMS, NPC_LINES, COUNTS } from './world-data.js';
import { terrainAt, isWater, isBlockedLand, regionAt, T } from './worldgen.js';
import { addItem, removeItem, itemCount, showBanner, showToast, gainRenown, completionPercent } from './state.js';
import { movementVector, sprinting, wasPressed } from './input.js';
import { sfx } from './audio.js';

const itemById = (id) => ITEMS.find((i) => i.id === id);
const fxRng = mulberry32(987654);

export function spawnAmbientLife(state, world) {
  // Deer and birds drift in the wild; carts run the road web between towns.
  for (let i = 0; i < 46; i++) {
    state.wildlife.push({
      kind: i % 3 === 0 ? 'bird' : 'deer',
      x: fxRng() * world.width, y: fxRng() * world.height,
      angle: fxRng() * Math.PI * 2, speed: 26 + fxRng() * 40, seed: fxRng(),
    });
  }
  world.roads.slice(0, 14).forEach((road, i) => {
    state.traffic.push({ road, t: fxRng(), dir: i % 2 ? 1 : -1, speed: 0.008 + fxRng() * 0.006, color: ['#bc6c25', '#606c38', '#457b9d', '#9d4edd'][i % 4] });
  });
}

export function updateGame(state, world, dt) {
  state.time += dt;
  state.clock = (state.clock + (dt / state.dayLength) * 24) % 24;
  updateWeather(state, dt);
  movePlayer(state, world, dt);
  updateCamera(state, world, dt);
  updateNpcs(state, world, dt);
  updateWildlife(state, world, dt);
  updateTraffic(state, dt);
  updateWisps(state, world, dt);
  updateParticles(state, dt);
  checkDiscoveries(state, world);
  checkQuestProgress(state, world, dt);
  checkPickups(state, world);
  regenPlayer(state, dt);
}

function updateWeather(state, dt) {
  state.weatherTimer -= dt;
  if (state.weatherTimer <= 0) {
    state.weatherTimer = 45 + fxRng() * 70;
    const roll = fxRng();
    const next = roll < 0.55 ? 'clear' : roll < 0.78 ? 'rain' : roll < 0.93 ? 'fog' : 'storm';
    if (next !== state.weather) {
      state.weather = next;
      showToast(state, { clear: 'The sky clears over the realm.', rain: 'Rain sweeps in from the coast.', fog: 'Fog pools in the low places.', storm: 'A storm shoulders across the highlands.' }[next]);
    }
  }
  if ((state.weather === 'rain' || state.weather === 'storm') && fxRng() < 0.85) {
    const p = state.player;
    state.particles.push({
      kind: 'rain', x: p.x + (fxRng() - 0.5) * 1500, y: p.y - 520 + fxRng() * 200,
      vx: state.weather === 'storm' ? -260 : -70, vy: 780, life: 0.85, maxLife: 0.85,
    });
  }
}

function movePlayer(state, world, dt) {
  const p = state.player;
  const move = movementVector(state);
  const terrain = terrainAt(world, p.x, p.y);
  const inWater = isWater(terrain);
  p.swimming = inWater && !p.vehicle;

  if (p.vehicle) {
    const v = p.vehicle;
    const throttle = (state.keys.has('w') || state.keys.has('arrowup') ? 1 : 0)
      - (state.keys.has('s') || state.keys.has('arrowdown') ? 0.55 : 0);
    const steer = (state.keys.has('d') || state.keys.has('arrowright') ? 1 : 0)
      - (state.keys.has('a') || state.keys.has('arrowleft') ? 1 : 0);
    const boost = sprinting(state) && p.energy > 1 ? 1.35 : 1;
    if (boost > 1 && throttle > 0) p.energy = Math.max(0, p.energy - dt * 9);
    v.speed += (throttle * v.maxSpeed * boost - v.speed) * Math.min(1, dt * 1.6);
    if (Math.abs(v.speed) > 12) v.angle += steer * v.turn * dt * Math.sign(v.speed) * clamp(Math.abs(v.speed) / 160, 0.35, 1);
    const nx = v.x + Math.cos(v.angle) * v.speed * dt;
    const ny = v.y + Math.sin(v.angle) * v.speed * dt;
    if (vehicleCanEnter(world, v, nx, ny)) { v.x = nx; v.y = ny; }
    else { v.speed *= 0.35; if (Math.abs(v.speed) > 60) hurtPlayer(state, 4, 'You scrape the hull of the world.'); }
    p.x = v.x; p.y = v.y; p.angle = v.angle; p.speed = Math.abs(v.speed);
    state.stats.distanceByVehicle += Math.abs(v.speed) * dt;
    if (Math.abs(v.speed) > 90 && fxRng() < 0.6) {
      state.particles.push({ kind: v.mode === 'water' ? 'wake' : 'dust', x: v.x - Math.cos(v.angle) * 26, y: v.y - Math.sin(v.angle) * 26, vx: (fxRng() - 0.5) * 30, vy: (fxRng() - 0.5) * 30, life: 0.7, maxLife: 0.7 });
    }
    return;
  }

  const buffSpeed = state.ownedBuffs.has('swift-boots') ? 1.12 : 1;
  let maxSpeed = 205 * buffSpeed;
  if (p.swimming) maxSpeed = state.ownedBuffs.has('swim-fins') ? 150 : 96;
  if (terrain === T.SNOW || terrain === T.DESERT || terrain === T.SWAMP) maxSpeed *= 0.78;
  const wantSprint = sprinting(state) && !p.swimming && p.energy > 1;
  if (wantSprint && (move.x || move.y)) { maxSpeed *= 1.55; p.energy = Math.max(0, p.energy - dt * 13); }
  const accel = p.swimming ? 3.2 : 9;
  p.vx += (move.x * maxSpeed - p.vx) * Math.min(1, dt * accel);
  p.vy += (move.y * maxSpeed - p.vy) * Math.min(1, dt * accel);
  const nx = clamp(p.x + p.vx * dt, 36, world.width - 36);
  const ny = clamp(p.y + p.vy * dt, 36, world.height - 36);
  if (walkableAt(state, world, nx, p.y)) p.x = nx; else p.vx *= 0.2;
  if (walkableAt(state, world, p.x, ny)) p.y = ny; else p.vy *= 0.2;
  p.speed = Math.hypot(p.vx, p.vy);
  if (p.speed > 14) {
    p.angle = angleLerp(p.angle, Math.atan2(p.vy, p.vx), Math.min(1, dt * 12));
    p.walkPhase += dt * p.speed * 0.055;
    state.stats.distanceOnFoot += p.speed * dt;
  }
  if (terrain === T.LAVA) hurtPlayer(state, dt * 16, 'The ember ground bites through your boots.');
  if (p.swimming && p.energy <= 0) hurtPlayer(state, dt * 7, 'You are swimming on empty lungs.');
  if (p.swimming) p.energy = Math.max(0, p.energy - dt * 4.5);
}

function walkableAt(state, world, x, y) {
  const t = terrainAt(world, x, y);
  if (isBlockedLand(t) && !(t === T.ROCK && state.ownedBuffs.has('climbing-kit'))) return false;
  for (const town of world.towns) {
    if (dist(town.x, town.y, x, y) > town.radius + 90) continue;
    for (const h of town.houses) {
      if (x > h.x - 4 && x < h.x + h.w + 4 && y > h.y - 4 && y < h.y + h.h + 4) return false;
    }
  }
  return true;
}

function vehicleCanEnter(world, v, x, y) {
  if (x < 40 || y < 40 || x > world.width - 40 || y > world.height - 40) return false;
  const t = terrainAt(world, x, y);
  if (v.mode === 'water') return isWater(t);
  if (v.mode === 'air') return t !== T.LAVA;
  return !isWater(t) && !isBlockedLand(t);
}

function updateCamera(state, world, dt) {
  const p = state.player, cam = state.camera;
  const lookAhead = p.vehicle ? 130 : 46;
  const tx = p.x + Math.cos(p.angle) * lookAhead * clamp(p.speed / 300, 0, 1);
  const ty = p.y + Math.sin(p.angle) * lookAhead * clamp(p.speed / 300, 0, 1);
  const k = Math.min(1, dt * 3.4);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  cam.x = clamp(cam.x, 300, world.width - 300);
  cam.y = clamp(cam.y, 240, world.height - 240);
}

function updateNpcs(state, world, dt) {
  const night = state.clock < 6 || state.clock > 20;
  for (const npc of world.npcs) {
    if (dist(npc.x, npc.y, state.player.x, state.player.y) > 1400) continue;
    npc.wait -= dt;
    if (npc.wait <= 0) {
      npc.wait = 1.5 + fxRng() * 4;
      const homeBias = night ? 0.85 : 0.35;
      if (fxRng() < homeBias) npc.angle = Math.atan2(npc.homeY - npc.y, npc.homeX - npc.x) + (fxRng() - 0.5);
      else npc.angle = fxRng() * Math.PI * 2;
    }
    const sp = night ? npc.speed * 0.55 : npc.speed;
    const nx = npc.x + Math.cos(npc.angle) * sp * dt;
    const ny = npc.y + Math.sin(npc.angle) * sp * dt;
    if (!isWater(terrainAt(world, nx, ny))) { npc.x = nx; npc.y = ny; }
    else npc.angle += Math.PI * 0.8;
  }
}

function updateWildlife(state, world, dt) {
  for (const w of state.wildlife) {
    if (dist(w.x, w.y, state.player.x, state.player.y) > 1700) {
      w.x = clamp(state.player.x + (fxRng() - 0.5) * 2400, 60, world.width - 60);
      w.y = clamp(state.player.y + (fxRng() - 0.5) * 1800, 60, world.height - 60);
      continue;
    }
    if (w.kind === 'deer' && dist(w.x, w.y, state.player.x, state.player.y) < 150) {
      w.angle = Math.atan2(w.y - state.player.y, w.x - state.player.x);
      w.speed = 190;
    } else w.speed += ((w.kind === 'bird' ? 95 : 42) - w.speed) * dt;
    if (fxRng() < dt * 0.25) w.angle += (fxRng() - 0.5) * 1.6;
    w.x = clamp(w.x + Math.cos(w.angle) * w.speed * dt, 50, world.width - 50);
    w.y = clamp(w.y + Math.sin(w.angle) * w.speed * dt, 50, world.height - 50);
  }
}

function updateTraffic(state, dt) {
  for (const cart of state.traffic) {
    cart.t += cart.dir * cart.speed * dt;
    if (cart.t > 1) { cart.t = 1; cart.dir = -1; }
    if (cart.t < 0) { cart.t = 0; cart.dir = 1; }
    const pts = cart.road.points;
    const f = cart.t * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(f));
    const a = pts[i], b = pts[i + 1], u = f - i;
    cart.x = a.x + (b.x - a.x) * u;
    cart.y = a.y + (b.y - a.y) * u;
    cart.angle = Math.atan2((b.y - a.y) * cart.dir, (b.x - a.x) * cart.dir);
  }
}

// Wild wisps: night hazards that drift toward the player and can be
// scattered with a spark bolt (Space or mouse click). Wisp Lantern calms them.
function updateWisps(state, world, dt) {
  const night = state.clock < 5.6 || state.clock > 19.4;
  if (night && state.wisps.length < 7 && fxRng() < dt * 0.5) {
    const a = fxRng() * Math.PI * 2;
    state.wisps.push({
      x: state.player.x + Math.cos(a) * 620, y: state.player.y + Math.sin(a) * 480,
      hp: 2, seed: fxRng(), touchTimer: 0,
    });
  }
  if (!night) state.wisps.length = 0;
  for (const wisp of state.wisps) {
    const d = dist(wisp.x, wisp.y, state.player.x, state.player.y);
    const calm = state.ownedBuffs.has('wisp-lantern') ? 0.25 : 1;
    const sp = (d > 90 ? 105 : 34) * calm;
    wisp.x += ((state.player.x - wisp.x) / (d || 1)) * sp * dt + Math.sin(state.time * 2.4 + wisp.seed * 9) * 26 * dt;
    wisp.y += ((state.player.y - wisp.y) / (d || 1)) * sp * dt + Math.cos(state.time * 2.1 + wisp.seed * 7) * 26 * dt;
    wisp.touchTimer -= dt;
    if (d < 34 && wisp.touchTimer <= 0 && !state.player.vehicle) {
      wisp.touchTimer = 1.1;
      hurtPlayer(state, 9, 'A wild wisp singes your sleeve.');
    }
    if (fxRng() < 0.35) state.particles.push({ kind: 'spark', x: wisp.x, y: wisp.y, vx: (fxRng() - 0.5) * 24, vy: -18 - fxRng() * 22, life: 0.6, maxLife: 0.6 });
  }
}

export function castBolt(state, world, tx, ty) {
  const p = state.player;
  if (p.energy < 6) { showToast(state, 'Too winded to cast. Eat or rest.'); return; }
  p.energy -= 6;
  sfx.bolt();
  const angle = Math.atan2(ty - p.y, tx - p.x);
  state.particles.push({ kind: 'bolt', x: p.x, y: p.y - 8, vx: Math.cos(angle) * 640, vy: Math.sin(angle) * 640, life: 0.55, maxLife: 0.55 });
  let best = null, bestD = 130;
  for (const wisp of state.wisps) {
    const along = (wisp.x - p.x) * Math.cos(angle) + (wisp.y - p.y) * Math.sin(angle);
    const perp = Math.abs(-(wisp.x - p.x) * Math.sin(angle) + (wisp.y - p.y) * Math.cos(angle));
    if (along > 0 && along < 380 && perp < bestD) { best = wisp; bestD = perp; }
  }
  if (best) {
    best.hp -= 1;
    burst(state, best.x, best.y, 'spark', 12);
    if (best.hp <= 0) {
      state.wisps.splice(state.wisps.indexOf(best), 1);
      const gold = 4 + Math.floor(fxRng() * 9);
      p.gold += gold;
      gainRenown(state, 12);
      showToast(state, `Wisp scattered. +${gold} gold, +12 renown.`);
      sfx.coin();
    }
  }
}

export function burst(state, x, y, kind, n) {
  for (let i = 0; i < n; i++) {
    const a = fxRng() * Math.PI * 2, sp = 40 + fxRng() * 150;
    state.particles.push({ kind, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.5 + fxRng() * 0.6, maxLife: 1 });
  }
}

function updateParticles(state, dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { state.particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    if (pt.kind === 'spark' || pt.kind === 'leaf') pt.vy += 60 * dt;
  }
  if (state.particles.length > 900) state.particles.splice(0, state.particles.length - 900);
}

function checkDiscoveries(state, world) {
  const p = state.player;
  const region = regionAt(p.x, p.y);
  if (!state.visitedRegions.has(region)) {
    state.visitedRegions.add(region);
    showBanner(state, REGIONS[region].name, REGIONS[region].blurb);
    gainRenown(state, 30);
  }
  for (const town of world.towns) {
    if (dist(p.x, p.y, town.x, town.y) < town.radius && !state.visitedTowns.has(town.id)) {
      state.visitedTowns.add(town.id);
      showBanner(state, town.name, `${town.kind[0].toUpperCase() + town.kind.slice(1)} of ${REGIONS[town.region].name} — shops, beds and gossip.`);
      gainRenown(state, 40);
      sfx.discover();
    }
  }
  const compass = state.ownedBuffs.has('compass') ? 190 : 130;
  for (const lm of world.landmarks) {
    if (state.discovered.has(lm.id)) continue;
    if (dist(p.x, p.y, lm.x, lm.y) < compass) {
      state.discovered.add(lm.id);
      showBanner(state, `${lm.icon} ${lm.name}`, `Codex updated — ${state.discovered.size} of ${COUNTS.landmarks} landmarks. +${lm.renown} renown.`);
      gainRenown(state, lm.renown);
      burst(state, lm.x, lm.y, 'spark', 22);
      sfx.discover();
    }
  }
}

function checkPickups(state, world) {
  const p = state.player;
  for (const shard of world.shards) {
    if (shard.taken || dist(p.x, p.y, shard.x, shard.y) > 42) continue;
    shard.taken = true;
    state.shardsFound += 1;
    addItem(state, 'star-shard');
    gainRenown(state, 18);
    showToast(state, `Star shard ${state.shardsFound} of ${COUNTS.shards} gathered.`);
    burst(state, shard.x, shard.y, 'spark', 16);
    sfx.coin();
  }
}

// Quest engine: main bells, deliveries, gathering, surveys and races all
// complete by reaching their marker with the right item or gate order.
function checkQuestProgress(state, world, dt) {
  const p = state.player;
  for (const quest of world.quests) {
    if (state.questState.get(quest.id) === 'done') continue;
    if (quest.type === 'main') {
      const bell = world.bells[quest.bell];
      if (!bell.rung && dist(p.x, p.y, bell.x, bell.y) < 78) ringBell(state, world, quest, bell);
      continue;
    }
    if (quest.type === 'race') continue; // handled by the race timer below
    const near = dist(p.x, p.y, quest.x, quest.y) < 86;
    if (!near) continue;
    if ((quest.type === 'delivery' || quest.type === 'collect') && itemCount(state, quest.item) < 1) {
      if (state.trackedQuest === quest.id && fxRng() < dt * 0.4) {
        showToast(state, `You need a ${itemById(quest.item).name} for “${quest.title}”. Shops stock them.`);
      }
      continue;
    }
    completeQuest(state, quest);
  }
  if (state.race) {
    const race = state.race;
    race.timeLeft -= dt;
    const course = world.races[race.courseId];
    const gate = course.gates[race.gate];
    if (gate && dist(p.x, p.y, gate.x, gate.y) < 95) {
      race.gate += 1;
      burst(state, gate.x, gate.y, 'spark', 18);
      sfx.gate();
      if (race.gate >= course.gates.length) {
        const quest = world.quests[race.questId];
        state.race = null;
        completeQuest(state, quest, `Finished with ${Math.ceil(race.timeLeft)}s to spare.`);
      } else showToast(state, `Gate ${race.gate} of ${course.gates.length} — next: ${course.gates[race.gate].name}`);
    } else if (race.timeLeft <= 0) {
      state.race = null;
      showBanner(state, 'Race lost', 'The marshal shrugs. Talk to them in town to run it again.');
      sfx.fail();
    }
  }
}

function ringBell(state, world, quest, bell) {
  bell.rung = true;
  state.bellsRung += 1;
  sfx.bell();
  burst(state, bell.x, bell.y - 30, 'spark', 60);
  completeQuest(state, quest, `${state.bellsRung} of 9 bells ringing.`);
  if (state.bellsRung >= 9) {
    state.screen = 'victory';
    sfx.victory();
  }
}

export function completeQuest(state, quest, note = '') {
  if (state.questState.get(quest.id) === 'done') return;
  if ((quest.type === 'delivery' || quest.type === 'collect') && quest.item) removeItem(state, quest.item);
  state.questState.set(quest.id, 'done');
  state.stats.questsDone += 1;
  const charm = state.ownedBuffs.has('lucky-charm') ? 1.15 : 1;
  const gold = Math.round(quest.gold * charm);
  state.player.gold += gold;
  gainRenown(state, quest.renown);
  showBanner(state, `Quest complete — ${quest.title}`, `+${gold} gold · +${quest.renown} renown. ${note}`.trim());
  sfx.quest();
  // Auto-track the next main quest so the route line always leads somewhere.
  if (quest.type === 'main' && quest.id + 1 < COUNTS.mainQuests) state.trackedQuest = quest.id + 1;
}

export function trackedTarget(state, world) {
  if (state.race) {
    const gate = world.races[state.race.courseId].gates[state.race.gate];
    if (gate) return { x: gate.x, y: gate.y, label: `Race gate — ${gate.name}` };
  }
  const quest = world.quests[state.trackedQuest];
  if (quest && state.questState.get(quest.id) !== 'done') return { x: quest.x, y: quest.y, label: quest.title };
  if (state.waypoint) return state.waypoint;
  return null;
}

export function hurtPlayer(state, amount, reason) {
  const p = state.player;
  if (p.dead || state.screen !== 'play') return;
  p.health -= amount;
  p.hurtTimer = 0.35;
  if (amount >= 3) { sfx.hurt(); showToast(state, reason); }
  if (p.health <= 0) {
    p.health = 0;
    p.dead = true;
    state.stats.deaths += 1;
    state.screen = 'dead';
    sfx.fail();
  }
}

export function respawn(state, world) {
  const p = state.player;
  let nearest = world.towns[0], best = Infinity;
  for (const town of world.towns) {
    const d = dist(p.x, p.y, town.x, town.y);
    if (d < best) { best = d; nearest = town; }
  }
  if (p.vehicle) { p.vehicle.rider = null; p.vehicle = null; }
  p.x = nearest.x; p.y = nearest.y + 40;
  p.vx = p.vy = 0; p.health = Math.round(p.maxHealth * 0.7); p.energy = p.maxEnergy;
  p.dead = false;
  p.gold = Math.max(0, p.gold - 15);
  state.screen = 'play';
  showBanner(state, `You wake in ${nearest.name}`, 'A kind stranger dragged you in. The innkeeper kept 15 gold for the trouble.');
}

function regenPlayer(state, dt) {
  const p = state.player;
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  if (!sprinting(state) && !p.swimming) p.energy = Math.min(p.maxEnergy, p.energy + dt * 7);
  const nearTown = state.visitedTowns.size > 0 && p.speed < 20;
  if (nearTown) p.health = Math.min(p.maxHealth, p.health + dt * 1.6);
}

// ---- Interaction (E key / click): vehicles, NPCs, shops, race marshals ----
export function nearestInteractable(state, world) {
  const p = state.player;
  if (p.vehicle) return { kind: 'dismount', label: `E — Leave the ${p.vehicle.name}` };
  let best = null, bestD = 92;
  for (const v of world.vehicles) {
    const d = dist(p.x, p.y, v.x, v.y);
    if (d < bestD) { best = { kind: 'vehicle', vehicle: v, label: `E — Ride the ${v.name} (${v.mode})` }; bestD = d; }
  }
  for (const npc of world.npcs) {
    const d = dist(p.x, p.y, npc.x, npc.y);
    if (d < bestD) { best = { kind: 'npc', npc, label: `E — Talk to ${npc.name}, ${npc.role}` }; bestD = d; }
  }
  for (const town of world.towns) {
    if (dist(p.x, p.y, town.x, town.y) < 120) {
      const raceQuest = world.quests.find((q) => q.type === 'race' && world.races[q.race].town === town.id && state.questState.get(q.id) !== 'done');
      if (raceQuest && !state.race && 70 < bestD) best = { kind: 'race', quest: raceQuest, town, label: `E — Start the ${town.name} Checkpoint Race` };
      if (60 < bestD) best = best && bestD < 60 ? best : { kind: 'shop', town, label: `E — Browse the ${town.name} market` };
    }
  }
  for (const lm of world.landmarks) {
    if (lm.fastTravel && state.discovered.has(lm.id) && dist(p.x, p.y, lm.x, lm.y) < 80 && 80 < bestD) {
      best = { kind: 'shrine', landmark: lm, label: `E — Rest at ${lm.name} (heal + atlas)` };
    }
  }
  return best;
}

export function doInteract(state, world) {
  const target = nearestInteractable(state, world);
  if (!target) return false;
  const p = state.player;
  if (target.kind === 'dismount') {
    const v = p.vehicle;
    v.rider = null; v.speed = 0; p.vehicle = null;
    p.x = v.x + Math.cos(v.angle + Math.PI / 2) * 34;
    p.y = v.y + Math.sin(v.angle + Math.PI / 2) * 34;
    showToast(state, `You leave the ${v.name} here. It will wait.`);
    sfx.click();
  } else if (target.kind === 'vehicle') {
    p.vehicle = target.vehicle;
    target.vehicle.rider = 'player';
    showBanner(state, target.vehicle.name, 'W/S throttle · A/D steer · Shift boost · E to leave.');
    sfx.mount();
  } else if (target.kind === 'npc') {
    const line = NPC_LINES[Math.floor(fxRng() * NPC_LINES.length)];
    state.dialogue = { name: target.npc.name, role: target.npc.role, line, until: state.time + 4.5 };
    sfx.click();
  } else if (target.kind === 'shop') {
    state.shopTown = target.town;
    state.screen = 'shop';
    sfx.click();
  } else if (target.kind === 'race') {
    const course = world.races[target.quest.race];
    state.race = { questId: target.quest.id, courseId: course.id, gate: 0, timeLeft: course.par };
    state.trackedQuest = target.quest.id;
    showBanner(state, target.quest.title, `${course.gates.length} gates · ${course.par} seconds · first gate: ${course.gates[0].name}`);
    sfx.quest();
  } else if (target.kind === 'shrine') {
    p.health = p.maxHealth; p.energy = p.maxEnergy;
    showBanner(state, target.landmark.name, 'Rested and mended. Open the atlas (M) and click any discovered shrine to travel.');
    sfx.discover();
  }
  return true;
}

export function buyItem(state, itemId) {
  const item = itemById(itemId);
  if (!item || state.player.gold < item.price) { showToast(state, 'Not enough gold.'); return false; }
  if (item.use === 'buff' && state.ownedBuffs.has(itemId)) { showToast(state, 'You already own that.'); return false; }
  state.player.gold -= item.price;
  if (item.use === 'buff') { state.ownedBuffs.add(itemId); showToast(state, `${item.name} equipped — ${item.text}`); }
  else { addItem(state, itemId); showToast(state, `Bought ${item.name} for ${item.price} gold.`); }
  sfx.coin();
  return true;
}

export function sellItem(state, itemId) {
  const item = itemById(itemId);
  if (!item || item.use === 'quest' || itemCount(state, itemId) < 1) return false;
  removeItem(state, itemId);
  const price = Math.max(1, Math.floor(item.price * 0.6));
  state.player.gold += price;
  showToast(state, `Sold ${item.name} for ${price} gold.`);
  sfx.coin();
  return true;
}

export function useItem(state, itemId) {
  const item = itemById(itemId);
  if (!item || itemCount(state, itemId) < 1) return false;
  if (item.use === 'heal') {
    if (state.player.health >= state.player.maxHealth) { showToast(state, 'Already at full health.'); return false; }
    state.player.health = Math.min(state.player.maxHealth, state.player.health + item.power);
  } else if (item.use === 'energy') {
    state.player.energy = Math.min(state.player.maxEnergy, state.player.energy + item.power);
  } else { showToast(state, item.text); return false; }
  removeItem(state, itemId);
  showToast(state, `${item.name} — ${item.text}`);
  sfx.eat();
  return true;
}

// Fast travel: from the atlas, clicking a discovered shrine.
export function fastTravelTo(state, world, landmark) {
  if (!landmark.fastTravel || !state.discovered.has(landmark.id)) return false;
  const p = state.player;
  if (p.vehicle) { p.vehicle.rider = null; p.vehicle = null; }
  p.x = landmark.x; p.y = landmark.y + 30; p.vx = p.vy = 0;
  state.camera.x = p.x; state.camera.y = p.y;
  state.clock = (state.clock + 1.5) % 24;
  state.screen = 'play';
  showBanner(state, landmark.name, 'The shrine road folds the realm politely. An hour and a half passes.');
  sfx.discover();
  return true;
}

export { completionPercent, itemById };
