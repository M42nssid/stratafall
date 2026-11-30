// STRATAFALL's tuning in one place: the floating island's size, its block kinds and art tiles,
// the walker's body and reach, and the timings of the two forces that take the island apart:
// mining collapses and the periodic shedding of its edge.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;
/** The voxel grid, in blocks. */
export const GRID = { x: 40, y: 28, z: 40 };
/** The island's middle column, where the shrine sits and the rock is deepest. */
export const CENTER = { x: 20, z: 20 };
/** The island's radius at its widest, in blocks. */
export const RADIUS = 13;
/** The height of the room under the shrine. */
export const PEAK = 21;
/** How many sky-crystals the island hides, and that must reach the shrine. */
export const CRYSTALS = 6;

export const AIR = 0;
export const GRASS = 1;
export const LOAM = 2;
export const BASALT = 3;
export const ORE = 4;
export const CLOUDSTONE = 5;
export const SHRINE = 6;
export const CORE = 7;

/** Art tiles in the generated 4x4 atlas. */
export const TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  LOAM: 2,
  BASALT: 3,
  ORE: 4,
  CLOUDSTONE: 5,
  SHRINE: 6,
  CORE: 7,
  CLOUD: 8,
};

/**
 * Every block kind: what it is called, whether it stops the walker, whether a swing can take it,
 * which atlas tile each face uses, and the flat colour the HUD shows for it.
 */
export const BLOCKS = [
  { name: 'Air', solid: false, mineable: false, tiles: null, swatch: 'transparent' },
  { name: 'Skygrass', solid: true, mineable: true, tiles: { top: TILE.GRASS_TOP, side: TILE.GRASS_SIDE, bottom: TILE.LOAM }, swatch: '#5f9e6f' },
  { name: 'Loam', solid: true, mineable: true, tiles: { top: TILE.LOAM, side: TILE.LOAM, bottom: TILE.LOAM }, swatch: '#7a5a3e' },
  { name: 'Basalt', solid: true, mineable: true, tiles: { top: TILE.BASALT, side: TILE.BASALT, bottom: TILE.BASALT }, swatch: '#5a6272' },
  { name: 'Crystal ore', solid: true, mineable: true, tiles: { top: TILE.ORE, side: TILE.ORE, bottom: TILE.ORE }, swatch: '#6de6d6' },
  { name: 'Cloudstone', solid: true, mineable: true, tiles: { top: TILE.CLOUDSTONE, side: TILE.CLOUDSTONE, bottom: TILE.CLOUDSTONE }, swatch: '#c9d3e0' },
  { name: 'Shrine', solid: true, mineable: true, tiles: { top: TILE.SHRINE, side: TILE.SHRINE, bottom: TILE.SHRINE }, swatch: '#d8b25e' },
  { name: 'Heartrock', solid: true, mineable: false, tiles: { top: TILE.CORE, side: TILE.CORE, bottom: TILE.CORE }, swatch: '#4a3d6b' },
];

/** The blocks the walker can carry, in hotbar order (keys 1 to 4). */
export const HOTBAR = [LOAM, BASALT, CLOUDSTONE, GRASS];

/** What the walker starts with, before the first swing. */
export const STOCK = { [LOAM]: 14, [BASALT]: 9, [CLOUDSTONE]: 7, [GRASS]: 5 };

export const PLAYER = {
  half: 0.3,
  height: 1.8,
  eye: 1.62,
  walk: 4.6,
  sprint: 7.4,
  jump: 8.4,
  gravity: 24,
  reach: 6.2,
  sensitivity: 0.0022,
};

/** The edge shedding: a warning, then a bite out of the rim. Later bites come sooner. */
export const WEATHER = { first: 24, min: 11, decline: 1.1, warn: 3, peel: 80 };

/** Falling rock: how often unsupported blocks let go, and how many per tick. */
export const COLLAPSE = { tick: 0.3, batch: 45 };

/** The sky's haze and the distance it starts at. */
export const FOG = { near: 46, far: 120 };
export const SKY = { color: [0.604, 0.729, 0.827] };

/** Where the camera can be shaken by a collapse or a warning. */
export const SHAKE = 0.32;

export const TITLE = 'STRATAFALL';
export const TAGLINE = 'A floating island. Six buried crystals. A world that will not hold still.';
