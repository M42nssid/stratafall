// Turning blocks into triangles: every face that touches sky becomes two triangles, lit by the
// face's direction and darkened at its corners by the blocks around it (ambient occlusion).
// Only solid neighbours hide a face, so caves and freshly cut tunnels read as real holes.

import { AIR, BLOCKS } from './config.js';

/** Vertex layout: position (3), atlas uv (2), shade (1). */
export const FLOATS_PER_VERTEX = 6;

const TILE_UV = 0.25;

// Direction, the two in-plane axes, the four corners (in the winding that faces outward) and
// the base shade of each face.
const FACES = [
  {
    normal: [1, 0, 0],
    axes: [2, 1],
    corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]],
    uv: [[0, 1], [0, 0], [1, 0], [1, 1]],
    shade: 0.82,
    slot: 'side',
  },
  {
    normal: [-1, 0, 0],
    axes: [2, 1],
    corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]],
    uv: [[0, 1], [0, 0], [1, 0], [1, 1]],
    shade: 0.7,
    slot: 'side',
  },
  {
    normal: [0, 1, 0],
    axes: [0, 2],
    corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    uv: [[0, 1], [1, 1], [1, 0], [0, 0]],
    shade: 1,
    slot: 'top',
  },
  {
    normal: [0, -1, 0],
    axes: [0, 2],
    corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    uv: [[0, 1], [1, 1], [1, 0], [0, 0]],
    shade: 0.46,
    slot: 'bottom',
  },
  {
    normal: [0, 0, 1],
    axes: [0, 1],
    corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    uv: [[0, 1], [1, 1], [1, 0], [0, 0]],
    shade: 0.88,
    slot: 'side',
  },
  {
    normal: [0, 0, -1],
    axes: [0, 1],
    corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    uv: [[0, 1], [1, 1], [1, 0], [0, 0]],
    shade: 0.74,
    slot: 'side',
  },
];

const AO_STEPS = [0.58, 0.72, 0.87, 1];

let scratch = new Float32Array(2_400_000);

/** Grow the shared scratch buffer when an island needs more room. */
function ensure(capacity) {
  if (scratch.length < capacity) scratch = new Float32Array(Math.ceil(capacity * 1.5));
}

/**
 * Build the island's triangles into the shared buffer and return a view of them. `world` is the
 * voxel grid; the caller uploads the result to a vertex buffer.
 */
export function buildWorldMesh(world) {
  const { x: sx, y: sy, z: sz } = world.size;
  ensure(4096);
  let at = 0;

  for (let y = 0; y < sy; y += 1) {
    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const block = BLOCKS[id];
        for (let f = 0; f < 6; f += 1) {
          const face = FACES[f];
          const nx = x + face.normal[0];
          const ny = y + face.normal[1];
          const nz = z + face.normal[2];
          if (world.solid(nx, ny, nz)) continue;

          const tile = block.tiles[face.slot];
          const baseU = (tile % 4) * TILE_UV;
          const baseV = Math.floor(tile / 4) * TILE_UV;
          const axisA = face.axes[0];
          const axisB = face.axes[1];

          // Ambient occlusion per corner: the two edge neighbours and the diagonal one.
          const ao = [0, 0, 0, 0];
          for (let c = 0; c < 4; c += 1) {
            const corner = face.corners[c];
            const ia = corner[axisA] * 2 - 1;
            const ib = corner[axisB] * 2 - 1;
            const oa = [0, 0, 0];
            const ob = [0, 0, 0];
            const oc = [0, 0, 0];
            oa[axisA] = ia;
            ob[axisB] = ib;
            oc[axisA] = ia;
            oc[axisB] = ib;
            const s1 = world.solid(nx + oa[0], ny + oa[1], nz + oa[2]) ? 1 : 0;
            const s2 = world.solid(nx + ob[0], ny + ob[1], nz + ob[2]) ? 1 : 0;
            const sc = world.solid(nx + oc[0], ny + oc[1], nz + oc[2]) ? 1 : 0;
            ao[c] = s1 && s2 ? 0 : 3 - (s1 + s2 + sc);
          }

          for (const [a, b, d] of [[0, 1, 2], [0, 2, 3]]) {
            for (const cornerIndex of [a, b, d]) {
              if (at + FLOATS_PER_VERTEX > scratch.length) ensure(at + FLOATS_PER_VERTEX);
              const corner = face.corners[cornerIndex];
              const uv = face.uv[cornerIndex];
              scratch[at] = x + corner[0];
              scratch[at + 1] = y + corner[1];
              scratch[at + 2] = z + corner[2];
              scratch[at + 3] = baseU + uv[0] * TILE_UV;
              scratch[at + 4] = baseV + uv[1] * TILE_UV;
              scratch[at + 5] = face.shade * AO_STEPS[ao[cornerIndex]];
              at += FLOATS_PER_VERTEX;
            }
          }
        }
      }
    }
  }
  return scratch.subarray(0, at);
}

/**
 * A flat-shaded box mesh for a loose block or a floating crystal: 36 vertices of the block's
 * own atlas tiles, scaled to `size` and moved to (x, y, z).
 */
export function pushBox(out, at, x, y, z, size, tiles, shade) {
  for (let f = 0; f < 6; f += 1) {
    const face = FACES[f];
    const tile = tiles[face.slot];
    const baseU = (tile % 4) * TILE_UV;
    const baseV = Math.floor(tile / 4) * TILE_UV;
    for (const [a, b, d] of [[0, 1, 2], [0, 2, 3]]) {
      for (const cornerIndex of [a, b, d]) {
        const corner = face.corners[cornerIndex];
        const uv = face.uv[cornerIndex];
        out[at] = x + corner[0] * size;
        out[at + 1] = y + corner[1] * size;
        out[at + 2] = z + corner[2] * size;
        out[at + 3] = baseU + uv[0] * TILE_UV;
        out[at + 4] = baseV + uv[1] * TILE_UV;
        out[at + 5] = face.shade * shade;
        at += FLOATS_PER_VERTEX;
      }
    }
  }
  return at;
}
