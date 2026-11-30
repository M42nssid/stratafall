// The block atlas, painted at load time into a canvas: sixteen 32-pixel tiles of mottled rock,
// loom, grass, cloudstone, glowing crystal veins, a rune-cut shrine stone and the island's dark
// heartrock. Nothing is loaded from outside the game; every pixel is drawn here from a hash.

import { TILE } from './config.js';
import { hash3 } from './random.js';

const CELL = 32;
const COLS = 4;
const SIZE = CELL * COLS;

function speckle(ctx, x0, y0, base, specks, density, seed) {
  ctx.fillStyle = base;
  ctx.fillRect(x0, y0, CELL, CELL);
  for (let y = 0; y < CELL; y += 1) {
    for (let x = 0; x < CELL; x += 1) {
      const n = hash3(x + seed * 37, y + seed * 11, seed);
      if (n < density) {
        ctx.fillStyle = specks[Math.floor(n * 997) % specks.length];
        ctx.fillRect(x0 + x, y0 + y, 1, 1);
      }
    }
  }
}

function paintGrassTop(ctx, x0, y0) {
  speckle(ctx, x0, y0, '#4d8a63', ['#61a276', '#3f7655', '#6fb083', '#548f6b'], 0.5, 1);
  ctx.fillStyle = '#7cc08f';
  for (let i = 0; i < 14; i += 1) {
    const x = Math.floor(hash3(i, 3, 1) * CELL);
    const y = Math.floor(hash3(i, 7, 2) * CELL);
    ctx.fillRect(x0 + x, y0 + y, 2, 1);
  }
}

function paintGrassSide(ctx, x0, y0) {
  speckle(ctx, x0, y0, '#6b5138', ['#7a5d42', '#5c452f', '#84674a'], 0.45, 2);
  const lip = 9 + Math.floor(hash3(5, 5, 9) * 4);
  ctx.fillStyle = '#4d8a63';
  ctx.fillRect(x0, y0, CELL, lip);
  for (let x = 0; x < CELL; x += 1) {
    const d = 1 + Math.floor(hash3(x, 2, 4) * 3);
    ctx.fillStyle = x % 3 === 0 ? '#61a276' : '#4d8a63';
    ctx.fillRect(x0 + x, y0 + lip, 1, d);
  }
}

function paintLoam(ctx, x0, y0) {
  speckle(ctx, x0, y0, '#71553c', ['#816348', '#614832', '#8a6b4e', '#573f2b'], 0.5, 3);
  ctx.fillStyle = '#4f3a28';
  for (let i = 0; i < 6; i += 1) {
    const x = Math.floor(hash3(i, 11, 3) * 28);
    const y = Math.floor(hash3(i, 13, 5) * 28);
    ctx.fillRect(x0 + x, y0 + y, 3, 2);
  }
}

function paintBasalt(ctx, x0, y0) {
  speckle(ctx, x0, y0, '#525b6b', ['#5f6a7c', '#464e5c', '#6b7688', '#3e4552'], 0.45, 4);
  ctx.strokeStyle = '#3b424f';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const y = 3 + Math.floor(hash3(i, 21, 4) * 26);
    ctx.beginPath();
    ctx.moveTo(x0, y0 + y);
    ctx.lineTo(x0 + 10 + Math.floor(hash3(i, 23, 4) * 12), y0 + y + 2);
    ctx.stroke();
  }
}

function paintOre(ctx, x0, y0) {
  speckle(ctx, x0, y0, '#4a5364', ['#555f71', '#3e4654', '#5d6879'], 0.45, 5);
  const spots = [[7, 8], [20, 6], [12, 20], [24, 21], [16, 13]];
  for (const [cx, cy] of spots) {
    ctx.fillStyle = '#2b6f74';
    ctx.fillRect(x0 + cx - 3, y0 + cy - 2, 7, 5);
    ctx.fillStyle = '#48c7c2';
    ctx.fillRect(x0 + cx - 2, y0 + cy - 1, 4, 3);
    ctx.fillStyle = '#a8fff4';
    ctx.fillRect(x0 + cx, y0 + cy, 2, 1);
    ctx.fillRect(x0 + cx - 1, y0 + cy - 1, 1, 1);
  }
}

function paintCloudstone(ctx, x0, y0) {
  speckle(ctx, x0, y0, '#c3cedd', ['#d2dceb', '#b3bfd0', '#dde7f4', '#a8b4c6'], 0.5, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(x0 + 4, y0 + 6, 9, 3);
  ctx.fillRect(x0 + 18, y0 + 19, 10, 3);
  ctx.fillRect(x0 + 9, y0 + 25, 7, 2);
}

function paintShrine(ctx, x0, y0) {
  speckle(ctx, x0, y0, '#c8a45c', ['#d8b56c', '#b8914a', '#e3c37c', '#a98340'], 0.35, 7);
  ctx.strokeStyle = '#8a6a2f';
  ctx.lineWidth = 2;
  ctx.strokeRect(x0 + 3.5, y0 + 3.5, CELL - 7, CELL - 7);
  ctx.strokeStyle = '#f0d99a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0 + 16, y0 + 8);
  ctx.lineTo(x0 + 23, y0 + 16);
  ctx.lineTo(x0 + 16, y0 + 24);
  ctx.lineTo(x0 + 9, y0 + 16);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#f6e6b4';
  ctx.fillRect(x0 + 15, y0 + 15, 2, 2);
}

function paintCore(ctx, x0, y0) {
  speckle(ctx, x0, y0, '#2e2840', ['#3a3252', '#241f34', '#453a63'], 0.4, 8);
  ctx.strokeStyle = '#7d63c8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0 + 4, y0 + 27);
  ctx.lineTo(x0 + 11, y0 + 17);
  ctx.lineTo(x0 + 8, y0 + 8);
  ctx.moveTo(x0 + 16, y0 + 6);
  ctx.lineTo(x0 + 20, y0 + 15);
  ctx.lineTo(x0 + 28, y0 + 22);
  ctx.stroke();
  ctx.fillStyle = '#a58bf0';
  ctx.fillRect(x0 + 20, y0 + 14, 2, 2);
  ctx.fillRect(x0 + 9, y0 + 16, 2, 2);
}

function paintCloud(ctx, x0, y0) {
  speckle(ctx, x0, y0, '#eef4fb', ['#f7fbff', '#e2eaf4', '#ffffff'], 0.4, 9);
}

const PAINTERS = {
  [TILE.GRASS_TOP]: paintGrassTop,
  [TILE.GRASS_SIDE]: paintGrassSide,
  [TILE.LOAM]: paintLoam,
  [TILE.BASALT]: paintBasalt,
  [TILE.ORE]: paintOre,
  [TILE.CLOUDSTONE]: paintCloudstone,
  [TILE.SHRINE]: paintShrine,
  [TILE.CORE]: paintCore,
  [TILE.CLOUD]: paintCloud,
};

/** Paint the whole atlas and return its canvas. */
export function createAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2a2a33';
  ctx.fillRect(0, 0, SIZE, SIZE);
  for (let tile = 0; tile < 16; tile += 1) {
    const x0 = (tile % COLS) * CELL;
    const y0 = Math.floor(tile / COLS) * CELL;
    const painter = PAINTERS[tile];
    if (painter) painter(ctx, x0, y0);
    else speckle(ctx, x0, y0, '#2a2a33', ['#33333d'], 0.3, tile);
  }
  return canvas;
}
