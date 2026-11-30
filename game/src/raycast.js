// Which block the crosshair is on: a voxel walk (Amanatides and Woo) from the eye along the
// look vector, one cell at a time, returning the first solid block, the face it was entered
// through, and the distance. Placement puts the neighbouring block on that face.

import { AIR } from './config.js';

export function raycast(world, origin, dir, maxDist) {
  const ox = origin[0];
  const oy = origin[1];
  const oz = origin[2];

  let x = Math.floor(ox);
  let y = Math.floor(oy);
  let z = Math.floor(oz);

  const stepX = dir[0] > 0 ? 1 : -1;
  const stepY = dir[1] > 0 ? 1 : -1;
  const stepZ = dir[2] > 0 ? 1 : -1;

  const invX = dir[0] === 0 ? Infinity : Math.abs(1 / dir[0]);
  const invY = dir[1] === 0 ? Infinity : Math.abs(1 / dir[1]);
  const invZ = dir[2] === 0 ? Infinity : Math.abs(1 / dir[2]);

  let tMaxX = dir[0] === 0 ? Infinity : (dir[0] > 0 ? x + 1 - ox : ox - x) / Math.abs(dir[0]);
  let tMaxY = dir[1] === 0 ? Infinity : (dir[1] > 0 ? y + 1 - oy : oy - y) / Math.abs(dir[1]);
  let tMaxZ = dir[2] === 0 ? Infinity : (dir[2] > 0 ? z + 1 - oz : oz - z) / Math.abs(dir[2]);

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;

  for (let step = 0; step < 256; step += 1) {
    const id = world.get(x, y, z);
    if (id !== AIR) return { x, y, z, nx, ny, nz, id, distance: t };

    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      t = tMaxX;
      tMaxX += invX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      t = tMaxY;
      tMaxY += invY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      t = tMaxZ;
      tMaxZ += invZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
    if (t > maxDist) return null;
    if (y < -1 || y > world.size.y + 1) return null;
    if (Math.abs(x - 20) > 60 || Math.abs(z - 20) > 60) return null;
  }
  return null;
}
