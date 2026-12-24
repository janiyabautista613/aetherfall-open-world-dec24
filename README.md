# Aetherfall — Realm of the Nine Bells

![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)
![rank](https://make.fun/badge/best-open-world-game-20261224-0000/janiyabautista613/aetherfall-open-world-dec24/rank.svg)
![reward](https://make.fun/badge/best-open-world-game-20261224-0000/janiyabautista613/aetherfall-open-world-dec24/reward.svg)

An entry for the make.fun bounty [Make the best open world game](https://make.fun/bounty/best-open-world-game-20261224-0000).

**9 regions · 12 towns · 120 landmarks · 80 quests · 40 items · 16 vehicles · 60 star shards · 9 bells**

A complete open-world game that runs offline in a desktop browser from static
files. Cross a procedurally generated realm on foot, hoof, hull and wing; ring
the Nine Bells (one per region), fill the codex, run checkpoint races, carry
deliveries, trade in town markets, and leave ribbons at every shrine.

![Bellhaven, capital of the Heartlands](screenshots/1-bellhaven-city.jpg)
![Atlas of Aetherfall with route to the Bell of Hot Wind](screenshots/2-atlas-map.jpg)
![Codex of landmarks, quests, items and vehicles](screenshots/3-codex.jpg)
![Sailing the Coral Sloop through the Coral Shallows](screenshots/4-sailing-shallows.jpg)

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). No network, no build step, no dependencies.

| Input | Action |
| --- | --- |
| WASD / arrows | Move on foot; throttle, brake and steer in a vehicle |
| Shift | Sprint / vehicle boost |
| E | Talk, shop, start a race, mount or leave a vehicle, rest at a shrine |
| M | Atlas map — click to set a waypoint, click a discovered shrine to fast-travel |
| Tab / C | Codex of all 120 landmarks, 80 quests, 40 items, 16 vehicles |
| J | Quest journal — click a quest to track its gold route |
| Space / mouse click | Cast a spark bolt toward the cursor (scatters night wisps) |
| 1–6 | Eat or drink from the hotbar |
| Mouse wheel | Camera zoom (scrolls menus when open) |
| Esc / P | Pause · H help · 0 mute |

## The world

| Contents | Count | Notes |
| --- | ---: | --- |
| Regions | 9 | Frostmere Peaks, Mistwood, Starfall Highlands, Verdant Vale, Heartlands, Sunscar Desert, Coral Shallows, Ember Coast, Ashen Wastes |
| Towns | 12 | Bellhaven the capital, ports, markets, a forge, a fort — each with houses, a plaza, townsfolk and a market |
| Landmarks | 120 | 12 kinds × 10: shrines, towers, ruins, waterfalls, groves, obelisks, caves, lighthouses, statues, crystals, springs, bridges — all named, all in the codex |
| Quests | 80 | 9 main bell quests + 24 deliveries + 18 gathering + 12 checkpoint races + 17 surveys |
| Items | 40 | Food, tonics, gear that changes how you travel, relics to sell |
| Vehicles | 16 | Ponies, courier horses, carts, a carriage, dune/snow sleds, an ember trike, rowboats, skiffs, sloops, a barge, an ice runner, a cliff glider |
| Star shards | 60 | Collectibles scattered off the roads |
| Modes | 5 | Story bells, checkpoint races, deliveries, collection codex, free exploration with day/night cycle and weather |

Systems include health/energy, swimming, hazards (lava, night wisps), gold and
renown levelling, shops with rotating stock, fast travel between discovered
shrines, traffic carts on the road web, wildlife, dynamic weather (rain, fog,
storm), a full day cycle with lamp-lit nights, and synthesised WebAudio music
and effects. Win by ringing all nine bells; keep going for 100% completion.
Death wakes you in the nearest town, poorer but wiser.

## Layout

- `game/index.html` + `game/src/` — the game, split by job: `world-data.js`
  (catalogs), `worldgen.js` (seeded realm generation), `state.js`,
  `systems.js` (simulation), `render-world.js`, `render-ui.js`, `input.js`,
  `audio.js`, `rng.js`, `main.js` (boot, loop, screenshot staging)
- `main.ts` — Node 22 hand-in program; copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — 4 real renders of the game (1280×720)
- `tests/counts.test.mjs` — verifies every claimed count (`node tests/counts.test.mjs`)

Hand in locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`

MIT licensed. Original idea, art, names and sounds; no external assets.
