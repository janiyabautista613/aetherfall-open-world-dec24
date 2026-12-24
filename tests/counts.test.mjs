// counts.test.mjs — verifies the realm really contains what the title
// screen and README claim: exact counts, unique names, valid quest targets,
// a connected road web, and deterministic generation. Run: node tests/counts.test.mjs

import assert from 'node:assert/strict';
import { generateWorld, routeBetweenTowns, terrainAt, isWater } from '../game/src/worldgen.js';
import { REGIONS, TOWNS, ITEMS, VEHICLES, COUNTS } from '../game/src/world-data.js';

const world = generateWorld();
let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`ok - ${name}`); };

check('catalog counts match COUNTS', () => {
  assert.equal(REGIONS.length, COUNTS.regions);
  assert.equal(TOWNS.length, COUNTS.towns);
  assert.equal(ITEMS.length, COUNTS.items);
  assert.equal(VEHICLES.length, COUNTS.vehicles);
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, COUNTS.items);
  assert.equal(new Set(VEHICLES.map((v) => v.id)).size, COUNTS.vehicles);
});

check('generated world counts are exact', () => {
  assert.equal(world.landmarks.length, COUNTS.landmarks);
  assert.equal(world.quests.length, COUNTS.quests);
  assert.equal(world.towns.length, COUNTS.towns);
  assert.equal(world.bells.length, COUNTS.mainQuests);
  assert.equal(world.shards.length, COUNTS.shards);
  assert.equal(world.races.length, COUNTS.races);
  assert.ok(world.vehicles.length >= COUNTS.vehicles * 2);
  assert.ok(world.npcs.length >= 60, `npcs ${world.npcs.length}`);
  assert.ok(world.trees.length > 500, `trees ${world.trees.length}`);
});

check('landmark names are unique and spread over all regions', () => {
  assert.equal(new Set(world.landmarks.map((l) => l.name)).size, COUNTS.landmarks);
  const perRegion = new Array(9).fill(0);
  world.landmarks.forEach((l) => { perRegion[l.region] += 1; });
  assert.ok(perRegion.every((n) => n >= 8), JSON.stringify(perRegion));
  const kinds = new Set(world.landmarks.map((l) => l.kind));
  assert.equal(kinds.size, 12);
});

check('quest mix is 9 main + 24 delivery + 18 collect + 12 race + 17 visit', () => {
  const by = {};
  world.quests.forEach((q) => { by[q.type] = (by[q.type] || 0) + 1; });
  assert.deepEqual(by, { main: 9, delivery: 24, collect: 18, race: 12, visit: 17 });
  for (const q of world.quests) {
    assert.ok(q.title && q.text && q.gold > 0 && q.renown > 0, q.title);
    assert.ok(q.x >= 0 && q.x <= world.width && q.y >= 0 && q.y <= world.height, q.title);
    if (q.item) assert.ok(ITEMS.some((i) => i.id === q.item), q.title);
  }
});

check('every town is reachable by road from the capital', () => {
  for (const town of world.towns) {
    const route = routeBetweenTowns(world, 0, town.id);
    assert.ok(Number.isFinite(route.distance), town.name);
    assert.equal(route.towns[route.towns.length - 1], town.id);
  }
  assert.ok(world.roads.length >= 16, `roads ${world.roads.length}`);
});

check('spawn and towns sit on dry land; boats float', () => {
  assert.ok(!isWater(terrainAt(world, world.spawn.x, world.spawn.y)));
  for (const town of world.towns) assert.ok(!isWater(terrainAt(world, town.x, town.y)), town.name);
  const boats = world.vehicles.filter((v) => v.mode === 'water');
  assert.ok(boats.length >= 10);
  const floating = boats.filter((v) => isWater(terrainAt(world, v.x, v.y))).length;
  assert.ok(floating >= boats.length - 2, `${floating}/${boats.length} boats on water`);
});

check('generation is deterministic for the shipped seed', () => {
  const again = generateWorld();
  assert.equal(again.landmarks[37].name, world.landmarks[37].name);
  assert.equal(again.towns[3].x, world.towns[3].x);
  assert.equal(again.quests[50].title, world.quests[50].title);
});

console.log(`\n${passed}/7 test groups passed`);
