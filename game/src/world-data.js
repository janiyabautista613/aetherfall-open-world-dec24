// world-data.js — the authored catalogs of Aetherfall: regions, towns,
// landmark kinds, the 40 items, the 16 vehicles and the name banks the
// generator draws from. Counts here are the counts the title screen shows.

export const WORLD = {
  seed: 20261224,
  width: 5200,          // world units, east-west
  height: 3900,         // world units, north-south
  tile: 26,             // terrain tile size in world units
};

export const COUNTS = {
  regions: 9,
  towns: 12,
  landmarks: 120,
  quests: 80,
  mainQuests: 9,
  items: 40,
  vehicles: 16,
  shards: 60,
  races: 12,
};

// The nine regions, laid out as a 3x3 atlas. temp/moist steer the biome
// painter; tint colours the map so the atlas reads at a glance.
export const REGIONS = [
  { name: 'Frostmere Peaks',   biome: 'snow',   temp: 0.08, moist: 0.45, tint: '#cfe4f2', blurb: 'Blue ice, pine wind, and bells that ring through fog.' },
  { name: 'Mistwood',          biome: 'forest', temp: 0.45, moist: 0.9,  tint: '#7fae7a', blurb: 'Old-growth canopy where the road forgets itself.' },
  { name: 'Starfall Highlands',biome: 'highland',temp: 0.4, moist: 0.4,  tint: '#b7a6d9', blurb: 'Fallen stars glitter in violet heather.' },
  { name: 'Verdant Vale',      biome: 'meadow', temp: 0.62, moist: 0.65, tint: '#9ccc65', blurb: 'The breadbasket of the realm, all hedgerows and bees.' },
  { name: 'Heartlands',        biome: 'plains', temp: 0.58, moist: 0.5,  tint: '#c9c27a', blurb: 'Crossroads country; every road remembers a cart.' },
  { name: 'Sunscar Desert',    biome: 'desert', temp: 0.95, moist: 0.08, tint: '#e6c47c', blurb: 'Dunes over buried kings, oases like held breath.' },
  { name: 'Coral Shallows',    biome: 'coast',  temp: 0.72, moist: 0.85, tint: '#7fc8bc', blurb: 'Warm lagoons, stilt villages, sailcloth everywhere.' },
  { name: 'Ember Coast',       biome: 'volcanic',temp: 0.85, moist: 0.3, tint: '#c98a6b', blurb: 'Black sand and slow rivers of firelight.' },
  { name: 'Ashen Wastes',      biome: 'ash',    temp: 0.5,  moist: 0.15, tint: '#a8a29e', blurb: 'Grey fields where the ninth bell fell silent.' },
];

// Twelve towns, each anchored inside a region (region index into REGIONS).
export const TOWNS = [
  { name: 'Bellhaven',    region: 4, kind: 'capital',  houses: 34 },
  { name: 'Frostmere Port', region: 0, kind: 'port',   houses: 18 },
  { name: 'Pinehollow',   region: 1, kind: 'village',  houses: 16 },
  { name: 'Starfall Town', region: 2, kind: 'town',    houses: 20 },
  { name: 'Verdant Cross', region: 3, kind: 'market',  houses: 22 },
  { name: 'Dunewatch',    region: 5, kind: 'outpost',  houses: 14 },
  { name: 'Coral Landing', region: 6, kind: 'port',    houses: 20 },
  { name: 'Emberford',    region: 7, kind: 'forge',    houses: 18 },
  { name: 'Ashgate',      region: 8, kind: 'outpost',  houses: 12 },
  { name: 'Millbrook',    region: 3, kind: 'village',  houses: 15 },
  { name: 'Highwatch',    region: 2, kind: 'fort',     houses: 13 },
  { name: 'Saltmarsh',    region: 6, kind: 'village',  houses: 14 },
];

// Landmark kinds: how they draw, what discovery pays, and their codex text.
export const LANDMARK_KINDS = [
  { kind: 'shrine',    label: 'Shrine',    icon: '◆', renown: 25, fastTravel: true,  lore: 'Travellers leave a ribbon and take a breath. The road feels shorter after.' },
  { kind: 'tower',     label: 'Tower',     icon: '▲', renown: 30, fastTravel: false, lore: 'Built to watch for storms, kept to watch for stories.' },
  { kind: 'ruin',      label: 'Ruin',      icon: '▦', renown: 35, fastTravel: false, lore: 'Someone grand lived here once. The swallows own it now.' },
  { kind: 'falls',     label: 'Waterfall', icon: '≋', renown: 30, fastTravel: false, lore: 'The river throws itself off the cliff and laughs about it.' },
  { kind: 'grove',     label: 'Grove',     icon: '♣', renown: 20, fastTravel: false, lore: 'The trees stand in a circle on purpose. Nobody admits whose.' },
  { kind: 'obelisk',   label: 'Obelisk',   icon: '†', renown: 40, fastTravel: false, lore: 'Carved with a map of a sky that no longer matches.' },
  { kind: 'cave',      label: 'Cave',      icon: '●', renown: 35, fastTravel: false, lore: 'Cool air breathes out. Something glitters politely inside.' },
  { kind: 'lighthouse',label: 'Lighthouse',icon: '✦', renown: 30, fastTravel: false, lore: 'Its keeper swears the light points at ships that need it most.' },
  { kind: 'statue',    label: 'Statue',    icon: '♟', renown: 25, fastTravel: false, lore: 'A hero, a pigeon, and a hundred years of weather.' },
  { kind: 'crystal',   label: 'Crystal',   icon: '✧', renown: 45, fastTravel: false, lore: 'It hums in a key only the bells seem to know.' },
  { kind: 'spring',    label: 'Spring',    icon: '◉', renown: 20, fastTravel: false, lore: 'Drink, and your boots feel forgiven.' },
  { kind: 'bridge',    label: 'Bridge',    icon: '⌒', renown: 25, fastTravel: false, lore: 'Every plank replaced twice; the crossing is the same crossing.' },
];

export const NAME_A = ['Ael', 'Bran', 'Cor', 'Dun', 'El', 'Fen', 'Gal', 'Hal', 'Ith', 'Kel', 'Lor', 'Mir', 'Nor', 'Ost', 'Pel', 'Rav', 'Sel', 'Tor', 'Ul', 'Vel', 'Wyn', 'Yar', 'Zel', 'Ash', 'Bri', 'Cal', 'Dor', 'Est', 'Fal', 'Gor'];
export const NAME_B = ['ara', 'borne', 'crest', 'dale', 'eth', 'fall', 'gard', 'helm', 'is', 'keep', 'lyn', 'mere', 'nor', 'ond', 'peak', 'quil', 'reach', 'spire', 'thorn', 'une', 'vale', 'wick', 'wyn', 'yard', 'zell', 'brook', 'cliff', 'drift', 'ember', 'frost'];
export const EPITHETS = ['the Patient', 'the Twice-Lit', 'of the Long Road', 'the Listening', 'of Nine Winds', 'the Unfinished', 'of the Last Cartographer', 'the Kind', 'of Deep Water', 'the Remembered', 'of the First Bell', 'the Wayward'];

// 40 items. use: heal / energy / buff / quest / sell. icon is drawn in HUD.
export const ITEMS = [
  { id: 'trail-bread',   name: 'Trail Bread',      icon: '🍞', price: 6,   use: 'heal',   power: 18, text: 'Crusty, honest, faintly of woodsmoke.' },
  { id: 'berry-tart',    name: 'Berry Tart',       icon: '🥧', price: 9,   use: 'heal',   power: 26, text: 'Mistwood berries under a lattice lid.' },
  { id: 'smoked-fish',   name: 'Smoked Fish',      icon: '🐟', price: 11,  use: 'heal',   power: 32, text: 'Coral Landing recipe, three days of patience.' },
  { id: 'hearty-stew',   name: 'Hearty Stew',      icon: '🍲', price: 16,  use: 'heal',   power: 55, text: 'Tastes like a innkeeper who likes you.' },
  { id: 'honey-cake',    name: 'Honey Cake',       icon: '🍯', price: 8,   use: 'energy', power: 40, text: 'Verdant Vale bees, paid in compliments.' },
  { id: 'mint-tea',      name: 'Mint Tea',         icon: '🍵', price: 5,   use: 'energy', power: 30, text: 'Clears the head and the road ahead.' },
  { id: 'plum-cordial',  name: 'Plum Cordial',     icon: '🍶', price: 14,  use: 'energy', power: 65, text: 'One sip for the hill, one for the view.' },
  { id: 'dawn-tonic',    name: 'Dawn Tonic',       icon: '🧪', price: 22,  use: 'heal',   power: 80, text: 'Bottled first light. Shake before heroics.' },
  { id: 'ember-salve',   name: 'Ember Salve',      icon: '🩹', price: 18,  use: 'heal',   power: 60, text: 'Warm as a hearth, twice as forgiving.' },
  { id: 'frostmint',     name: 'Frostmint Leaves', icon: '🌿', price: 7,   use: 'energy', power: 35, text: 'Chew on the climb; the cold steps aside.' },
  { id: 'swift-boots',   name: 'Swift Boots',      icon: '🥾', price: 120, use: 'buff',   power: 1,  text: 'Permanently +12% pace on foot.' },
  { id: 'sturdy-pack',   name: 'Sturdy Pack',      icon: '🎒', price: 90,  use: 'buff',   power: 1,  text: 'Carry more; grumble less.' },
  { id: 'lantern',       name: 'Way Lantern',      icon: '🏮', price: 45,  use: 'buff',   power: 1,  text: 'A wider circle of light after dark.' },
  { id: 'compass',       name: 'Bell Compass',     icon: '🧭', price: 75,  use: 'buff',   power: 1,  text: 'Its needle trembles near undiscovered places.' },
  { id: 'climbing-kit',  name: 'Climbing Kit',     icon: '🧗', price: 85,  use: 'buff',   power: 1,  text: 'Rock faces become suggestions.' },
  { id: 'swim-fins',     name: 'Swim Fins',        icon: '🩱', price: 60,  use: 'buff',   power: 1,  text: 'Cross lagoons like you mean it.' },
  { id: 'rain-cloak',    name: 'Rain Cloak',       icon: '🧥', price: 55,  use: 'buff',   power: 1,  text: 'Weather becomes scenery again.' },
  { id: 'star-chart',    name: 'Star Chart',       icon: '🗺️', price: 65,  use: 'buff',   power: 1,  text: 'Marks every shrine on your atlas.' },
  { id: 'lucky-charm',   name: 'Lucky Charm',      icon: '🍀', price: 50,  use: 'buff',   power: 1,  text: 'Finds a little more gold, somehow.' },
  { id: 'bell-hammer',   name: 'Bell Hammer',      icon: '🔨', price: 0,   use: 'quest',  power: 1,  text: 'The only hammer the Nine Bells answer to.' },
  { id: 'sealed-letter', name: 'Sealed Letter',    icon: '✉️', price: 0,   use: 'quest',  power: 1,  text: 'Wax, ribbon, and somebody’s whole week.' },
  { id: 'glass-orchid',  name: 'Glass Orchid',     icon: '🌸', price: 140, use: 'sell',   power: 1,  text: 'Blooms once, rings faintly forever.' },
  { id: 'star-shard',    name: 'Star Shard',       icon: '⭐', price: 30,  use: 'sell',   power: 1,  text: 'Warm to the touch, cold to explain.' },
  { id: 'amber-bead',    name: 'Amber Bead',       icon: '🟠', price: 24,  use: 'sell',   power: 1,  text: 'A whole summer, kept.' },
  { id: 'pearl',         name: 'Lagoon Pearl',     icon: '🦪', price: 48,  use: 'sell',   power: 1,  text: 'The shallows give these up grudgingly.' },
  { id: 'obsidian',      name: 'Obsidian Chip',    icon: '⬛', price: 36,  use: 'sell',   power: 1,  text: 'Ember Coast glass, edge like a rumour.' },
  { id: 'frost-opal',    name: 'Frost Opal',       icon: '💎', price: 95,  use: 'sell',   power: 1,  text: 'Winter, cut and polished.' },
  { id: 'sun-coin',      name: 'Old Sun Coin',     icon: '🪙', price: 70,  use: 'sell',   power: 1,  text: 'From when Dunewatch had a king.' },
  { id: 'herb-bundle',   name: 'Herb Bundle',      icon: '🌱', price: 12,  use: 'sell',   power: 1,  text: 'Smells like every good kitchen at once.' },
  { id: 'iron-ingot',    name: 'Iron Ingot',       icon: '🧱', price: 28,  use: 'sell',   power: 1,  text: 'Emberford stamp still warm.' },
  { id: 'silk-bolt',     name: 'Silk Bolt',        icon: '🧵', price: 52,  use: 'sell',   power: 1,  text: 'Coral Landing weave, light as gossip.' },
  { id: 'spice-pouch',   name: 'Spice Pouch',      icon: '🧂', price: 33,  use: 'sell',   power: 1,  text: 'Sunscar heat in a drawstring bag.' },
  { id: 'map-fragment',  name: 'Map Fragment',     icon: '🧩', price: 40,  use: 'sell',   power: 1,  text: 'The missing corner of somewhere.' },
  { id: 'wisp-lantern',  name: 'Wisp Lantern',     icon: '🔦', price: 110, use: 'buff',   power: 1,  text: 'Wild wisps keep a respectful distance.' },
  { id: 'feather-quill', name: 'Feather Quill',    icon: '🪶', price: 15,  use: 'sell',   power: 1,  text: 'Writes letters that arrive early.' },
  { id: 'river-stone',   name: 'Singing Stone',    icon: '🪨', price: 19,  use: 'sell',   power: 1,  text: 'Hum a note; it hums the harmony.' },
  { id: 'acorn-crown',   name: 'Acorn Crown',      icon: '👑', price: 88,  use: 'sell',   power: 1,  text: 'Mistwood royalty, briefly.' },
  { id: 'tide-shell',    name: 'Tide Shell',       icon: '🐚', price: 21,  use: 'sell',   power: 1,  text: 'Hold it close; the lagoon answers.' },
  { id: 'cinder-rose',   name: 'Cinder Rose',      icon: '🌹', price: 64,  use: 'sell',   power: 1,  text: 'Blooms where the lava cooled kindly.' },
  { id: 'moon-moth',     name: 'Moon Moth Wing',   icon: '🦋', price: 44,  use: 'sell',   power: 1,  text: 'Silver dust that never quite settles.' },
];

// 16 vehicles: land mounts/carts and watercraft. speed is world units/sec.
export const VEHICLES = [
  { id: 'pony',        name: 'Meadow Pony',     mode: 'land',  speed: 300, turn: 3.4, color: '#b08968', text: 'Small, sure-footed, opinions included.' },
  { id: 'courier-horse',name: 'Courier Horse',  mode: 'land',  speed: 385, turn: 3.0, color: '#7f5539', text: 'Bred for the Bellhaven post roads.' },
  { id: 'war-steed',   name: 'Highwatch Steed', mode: 'land',  speed: 420, turn: 2.7, color: '#4a4e69', text: 'Armour-polished and impatient.' },
  { id: 'donkey-cart', name: 'Donkey Cart',     mode: 'land',  speed: 215, turn: 2.2, color: '#a98467', text: 'Slow, stubborn, carries everything.' },
  { id: 'market-cart', name: 'Market Cart',     mode: 'land',  speed: 255, turn: 2.4, color: '#bc6c25', text: 'Smells of apples and canvas.' },
  { id: 'swift-carriage',name: 'Swift Carriage',mode: 'land',  speed: 360, turn: 2.6, color: '#606c38', text: 'Two horses, one schedule.' },
  { id: 'dune-sled',   name: 'Dune Sled',       mode: 'land',  speed: 340, turn: 2.9, color: '#dda15e', text: 'Sunscar runners hiss over sand.' },
  { id: 'snow-sled',   name: 'Snow Sled',       mode: 'land',  speed: 350, turn: 2.9, color: '#90e0ef', text: 'Frostmere dogs would approve.' },
  { id: 'steam-trike', name: 'Ember Trike',     mode: 'land',  speed: 445, turn: 3.1, color: '#9d4edd', text: 'Emberford engineering, mostly contained.' },
  { id: 'rowboat',     name: 'Rowboat',         mode: 'water', speed: 230, turn: 2.4, color: '#8d6e63', text: 'Two oars and a forgiving hull.' },
  { id: 'fishing-skiff',name: 'Fishing Skiff',  mode: 'water', speed: 285, turn: 2.6, color: '#457b9d', text: 'Nets, crates, and local knowledge.' },
  { id: 'sail-dinghy', name: 'Sail Dinghy',     mode: 'water', speed: 345, turn: 2.8, color: '#f1fa8c', text: 'Catches lagoon breezes by the handful.' },
  { id: 'coral-sloop', name: 'Coral Sloop',     mode: 'water', speed: 405, turn: 2.5, color: '#e63946', text: 'The fastest hull in the Shallows.' },
  { id: 'river-barge', name: 'River Barge',     mode: 'water', speed: 205, turn: 1.8, color: '#6d6875', text: 'A floating warehouse with manners.' },
  { id: 'ice-runner',  name: 'Ice Runner',      mode: 'water', speed: 330, turn: 2.7, color: '#caf0f8', text: 'Blades below, sail above.' },
  { id: 'sky-glider',  name: 'Cliff Glider',    mode: 'air',   speed: 470, turn: 2.3, color: '#ffafcc', text: 'Launch from high ground; land with grace or stories.' },
];

export const NPC_FIRST = ['Mira', 'Tomas', 'Wren', 'Bodhi', 'Sella', 'Fenwick', 'Odessa', 'Rurik', 'Alba', 'Cato', 'Ines', 'Jasper', 'Lio', 'Marisol', 'Nils', 'Opal', 'Perrin', 'Quilla', 'Rowan', 'Soren', 'Tilda', 'Umar', 'Vesna', 'Willem', 'Yara', 'Zeke', 'Anouk', 'Bram', 'Cressida', 'Dario'];
export const NPC_ROLES = ['baker', 'cartographer', 'ferry hand', 'herbalist', 'bell keeper', 'stablehand', 'fisher', 'blacksmith', 'bard', 'post rider', 'beekeeper', 'lighthouse keeper', 'miner', 'weaver', 'watch captain', 'gardener'];
export const NPC_LINES = [
  'The road east is kind today. The road west owes me money.',
  'Ring a bell and the whole valley behaves for a week.',
  'I saw star shards glittering past the old bridge.',
  'If you find a shrine, leave a ribbon. It helps. Somehow.',
  'Wisps bother travellers after dark. Carry light, walk tall.',
  'The cart races at Verdant Cross pay better than farming.',
  'Every landmark in the codex was somebody’s detour first.',
  'Boats are faster than pride, and cheaper than regret.',
  'The ninth bell is out in the Ashen Wastes. Everyone knows. Nobody goes.',
  'Buy bread before the desert. Thank me at the oasis.',
  'Rain makes the Mistwood smell like a library of pines.',
  'A route on the map is a promise you make to your feet.',
];

export const QUEST_VERBS = {
  delivery: ['Carry', 'Deliver', 'Ferry', 'Haul', 'Escort the parcel to'],
  collect: ['Gather', 'Recover', 'Collect', 'Find'],
  visit: ['Reach', 'Survey', 'Chart', 'Visit'],
  race: ['Race the', 'Beat the clock on the', 'Run the'],
};
