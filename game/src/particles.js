// Loose things in the air: blocks that lost their support and are on their way to the clouds,
// chips of rock thrown off by a swing, and the sky-crystals' light drifting above the shrine.
// One pooled array of boxes, rebuilt into a vertex buffer each frame.

import { BLOCKS, ORE } from './config.js';
import { pushBox } from './mesher.js';

const MAX = 480;

export function createParticles() {
  const items = [];
  let capacity = MAX;

  function add(item) {
    if (items.length >= capacity) items.shift();
    items.push(item);
  }

  /** A whole block that has let go: it keeps its look and tumbles into the void. */
  function spawnFalling(cell) {
    add({
      kind: 'block',
      id: cell.id,
      x: cell.x + 0.5,
      y: cell.y + 0.5,
      z: cell.z + 0.5,
      vx: (Math.sin(cell.x * 12.9 + cell.z * 3.1) * 0.6),
      vy: 0.4,
      vz: (Math.cos(cell.z * 7.7 + cell.x * 4.3) * 0.6),
      size: 1,
      shade: 0.92,
      life: 5,
    });
  }

  /** Chips of a block just broken, thrown out from its cell. */
  function spawnBurst(cell, count = 9) {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + cell.x * 0.7;
      add({
        kind: 'dust',
        id: cell.id,
        x: cell.x + 0.5,
        y: cell.y + 0.5,
        z: cell.z + 0.5,
        vx: Math.cos(angle) * (1.4 + (i % 3) * 0.7),
        vy: 2.4 + (i % 4) * 0.9,
        vz: Math.sin(angle) * (1.4 + (i % 2) * 0.8),
        size: 0.13 + (i % 3) * 0.04,
        shade: 1.05,
        life: 0.55 + (i % 3) * 0.12,
      });
    }
  }

  /** A shard of sky-crystal, born at the shrine when one is set down. */
  function spawnShard(x, y, z, size = 0.22) {
    add({
      kind: 'crystal',
      id: ORE,
      x,
      y,
      z,
      vx: (Math.sin(x * 3.3) * 0.25),
      vy: 0.35,
      vz: (Math.cos(z * 2.7) * 0.25),
      size,
      shade: 1.7,
      life: 2.4,
    });
  }

  /** A thin mote of crystal light, used to mark the shrine from across the island. */
  function spawnBeacon(x, y, z) {
    add({
      kind: 'crystal',
      id: ORE,
      x: x + (Math.sin(y * 9.1) * 0.5),
      y,
      z: z + (Math.cos(y * 7.3) * 0.5),
      vx: 0,
      vy: 0.65,
      vz: 0,
      size: 0.11,
      shade: 1.5,
      life: 2.8,
    });
  }

  function update(dt) {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const p = items[i];
      p.life -= dt;
      if (p.life <= 0 || p.y < -22) {
        items.splice(i, 1);
        continue;
      }
      const gravity = p.kind === 'dust' ? 15 : p.kind === 'block' ? 21 : -0.6;
      p.vy -= gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'dust') {
        p.vx *= 0.94;
        p.vz *= 0.94;
      }
    }
  }

  /** Write every live particle as boxes. `out` is grown if it is too small. */
  function build(out) {
    let needed = items.length * 36 * 6;
    if (out.length < needed) out = new Float32Array(needed + 6 * 36 * 16);
    let at = 0;
    for (const p of items) {
      const tiles = BLOCKS[p.id].tiles;
      if (!tiles) continue;
      const fade = p.kind === 'block' ? 1 : Math.min(1, p.life * 3);
      at = pushBox(out, at, p.x - p.size / 2, p.y - p.size / 2, p.z - p.size / 2, p.size, tiles, p.shade * fade);
    }
    return out.subarray(0, at);
  }

  return {
    items,
    add,
    spawnFalling,
    spawnBurst,
    spawnShard,
    spawnBeacon,
    update,
    build,
    clear() {
      items.length = 0;
    },
  };
}
