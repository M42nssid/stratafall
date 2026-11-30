// The island: a seeded column of voxels shaped like a floating lens, deepest under its peak,
// hollowed by a few caves and hung with stone spurs. It also holds the rule the game is built
// around. Every block must reach the island's Heartrock through other blocks; when a swing
// cuts that chain, the orphaned rock lets go. The rim is also weathered: every so often the
// outermost tips drop away, so the island shrinks whether the walker touches it or not.

import {
  AIR, BASALT, BLOCKS, CENTER, CLOUDSTONE, CORE, GRID, GRASS, LOAM, ORE, PEAK, RADIUS, SHRINE,
} from './config.js';
import { hash3 } from './random.js';

const NEIGHBORS = [
  [1, 0, 0], [-1, 0, 0],
  [0, 1, 0], [0, -1, 0],
  [0, 0, 1], [0, 0, -1],
];

export function createWorld(random) {
  const { x: sx, y: sy, z: sz } = GRID;
  const cells = new Uint8Array(sx * sy * sz);
  const visited = new Uint8Array(sx * sy * sz);
  const index = (x, y, z) => (y * sz + z) * sx + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz;

  const world = {
    size: { x: sx, y: sy, z: sz },
    cells,
    solidCount: 0,
    initialSolid: 0,
    shrineCells: [],
    crystalCells: [],
    coreCells: [],
    seedPhase: 0,
  };

  function get(x, y, z) {
    return inside(x, y, z) ? cells[index(x, y, z)] : AIR;
  }

  function solid(x, y, z) {
    return BLOCKS[get(x, y, z)].solid;
  }

  function set(x, y, z, id) {
    if (!inside(x, y, z)) return;
    const i = index(x, y, z);
    const old = cells[i];
    if (old === id) return;
    if (BLOCKS[old].solid) world.solidCount -= 1;
    if (BLOCKS[id].solid) world.solidCount += 1;
    cells[i] = id;
  }

  /** The highest solid block in a column, or -1 when the column is sky. */
  function topAt(x, z) {
    for (let y = sy - 1; y >= 0; y -= 1) if (solid(x, y, z)) return y;
    return -1;
  }

  /** How full the island still is, in per cent, against the day it was grown. */
  function integrity() {
    return world.initialSolid === 0 ? 0 : (world.solidCount / world.initialSolid) * 100;
  }

  function clearArea(x0, y0, z0, x1, y1, z1) {
    for (let y = y0; y <= y1; y += 1) for (let z = z0; z <= z1; z += 1) for (let x = x0; x <= x1; x += 1) set(x, y, z, AIR);
  }

  /** Grow a fresh island. `phase` drifts its outline so every seed is a different coast. */
  function generate(phase = 0) {
    world.seedPhase = phase;
    cells.fill(AIR);
    world.solidCount = 0;
    world.shrineCells = [];
    world.crystalCells = [];
    world.coreCells = [];

    const cx = CENTER.x;
    const cz = CENTER.z;

    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        const dx = x - cx;
        const dz = z - cz;
        const dist = Math.hypot(dx, dz);
        const angle = Math.atan2(dz, dx);
        const wobble = 1
          + 0.10 * Math.sin(angle * 3 + phase)
          + 0.055 * Math.sin(angle * 7 - phase * 2)
          + 0.03 * Math.sin(angle * 11 + 1.7);
        const edge = RADIUS * wobble;
        if (dist > edge) continue;

        const t = dist / edge;
        const top = Math.round(PEAK - 3.0 * Math.pow(t, 1.6));
        const thickness = Math.round(2 + 13 * Math.pow(1 - t, 1.5));
        const bottom = top - thickness;

        for (let y = bottom; y <= top; y += 1) {
          const depth = top - y;
          let id = BASALT;
          if (depth === 0) id = GRASS;
          else if (depth < 3) id = LOAM;
          else if (hash3(x, y, z) > 0.945) id = CLOUDSTONE;
          set(x, y, z, id);
        }
      }
    }

    // Stone spurs hanging from the underside: places where a swing can send a whole finger of
    // rock down into the sky.
    for (let spur = 0; spur < 11; spur += 1) {
      const angle = random() * Math.PI * 2;
      const dist = 4 + random() * 7;
      const x = Math.round(cx + Math.cos(angle) * dist);
      const z = Math.round(cz + Math.sin(angle) * dist);
      const bottom = lowestAt(x, z);
      if (bottom < 4) continue;
      const length = 2 + Math.floor(random() * 4);
      for (let y = bottom; y > bottom - length; y -= 1) set(x, y, z, BASALT);
    }

    // Caves in the deep rock, kept away from the peak and the heart.
    for (let cave = 0; cave < 5; cave += 1) {
      const angle = random() * Math.PI * 2;
      const dist = 5.5 + random() * 5.5;
      const cxx = cx + Math.cos(angle) * dist;
      const czz = cz + Math.sin(angle) * dist;
      const top = topAt(Math.round(cxx), Math.round(czz));
      if (top < 8) continue;
      const cy = top - 3 - random() * 4;
      const r = 1.4 + random() * 1.5;
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
        for (let z = Math.floor(czz - r); z <= Math.ceil(czz + r); z += 1) {
          for (let x = Math.floor(cxx - r); x <= Math.ceil(cxx + r); x += 1) {
            const d = Math.hypot(x - cxx, (y - cy) * 1.25, z - czz);
            if (d <= r && Math.hypot(x - cx, z - cz) > 4.5) set(x, y, z, AIR);
          }
        }
      }
    }

    // The plateau: the top of the hill planed flat, with the shrine set into it.
    for (let dz = -3; dz <= 3; dz += 1) {
      for (let dx = -3; dx <= 3; dx += 1) {
        const x = cx + dx;
        const z = cz + dz;
        const top = topAt(x, z);
        for (let y = top + 1; y <= PEAK; y += 1) set(x, y, z, y === PEAK ? LOAM : LOAM);
        for (let y = PEAK + 1; y < sy; y += 1) set(x, y, z, AIR);
      }
    }
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const x = cx + dx;
        const z = cz + dz;
        set(x, PEAK, z, SHRINE);
        world.shrineCells.push({ x, y: PEAK, z });
      }
    }

    // Heartrock: the island's anchor, an unbreakable knot under the shrine. Every other block
    // hangs off it, which is why cutting a channel clean through the island drops what is above.
    const coreBottom = lowestAt(cx, cz);
    for (let y = coreBottom; y <= coreBottom + 2; y += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const x = cx + dx;
          const z = cz + dz;
          if (get(x, y, z) !== AIR) {
            set(x, y, z, CORE);
            world.coreCells.push({ x, y, z });
          }
        }
      }
    }

    // Six crystal pockets, spread around the deep rock.
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + (random() - 0.5) * 0.55 + phase;
      const dist = 4.2 + random() * 5.6;
      const x = Math.round(cx + Math.cos(angle) * dist);
      const z = Math.round(cz + Math.sin(angle) * dist);
      const top = topAt(x, z);
      let y = Math.round(top - 3 - random() * Math.max(1, top - 12));
      let placed = false;
      for (let tries = 0; tries < 40 && !placed; tries += 1) {
        const px = x + Math.round((random() - 0.5) * 4);
        const pz = z + Math.round((random() - 0.5) * 4);
        const py = y + Math.round((random() - 0.5) * 4);
        if (get(px, py, pz) === BASALT && get(px, py + 1, pz) !== AIR) {
          if (Math.hypot(px - cx, pz - cz) < 3.5) continue;
          set(px, py, pz, ORE);
          world.crystalCells.push({ x: px, y: py, z: pz });
          placed = true;
        }
      }
      if (!placed) {
        // A fallback hole straight under the crystal's column, so six are always findable.
        for (let py = top - 2; py > 2; py -= 1) {
          if (get(x, py, z) === BASALT) {
            set(x, py, z, ORE);
            world.crystalCells.push({ x, y: py, z });
            break;
          }
        }
      }
    }

    world.initialSolid = world.solidCount;
    return world;
  }

  function lowestAt(x, z) {
    for (let y = 0; y < sy; y += 1) if (solid(x, y, z)) return y;
    return -1;
  }

  function neighborsSolid(x, y, z) {
    let n = 0;
    for (const [dx, dy, dz] of NEIGHBORS) if (solid(x + dx, y + dy, z + dz)) n += 1;
    return n;
  }

  /** Every solid block, in a stable row order. */
  function forEachSolid(fn) {
    for (let y = 0; y < sy; y += 1) {
      for (let z = 0; z < sz; z += 1) {
        for (let x = 0; x < sx; x += 1) {
          if (cells[index(x, y, z)] !== AIR) fn(x, y, z, cells[index(x, y, z)]);
        }
      }
    }
  }

  /**
   * Mark every block that can still reach the Heartrock through solid neighbours. Anything
   * solid left unmarked has nothing holding it up. Crystal pockets are skipped: a crystal
   * hums and hangs where it is, so a collapse never buries the only way to win.
   */
  function supportMap() {
    visited.fill(0);
    const queue = [];
    for (const c of world.coreCells) {
      const i = index(c.x, c.y, c.z);
      if (!visited[i]) {
        visited[i] = 1;
        queue.push(c.x, c.y, c.z);
      }
    }
    let head = 0;
    while (head < queue.length) {
      const x = queue[head];
      const y = queue[head + 1];
      const z = queue[head + 2];
      head += 3;
      for (const [dx, dy, dz] of NEIGHBORS) {
        const nx = x + dx;
        const ny = y + dy;
        const nz = z + dz;
        if (nx < 0 || ny < 0 || nz < 0 || nx >= sx || ny >= sy || nz >= sz) continue;
        const i = index(nx, ny, nz);
        if (visited[i] || !BLOCKS[cells[i]].solid) continue;
        visited[i] = 1;
        queue.push(nx, ny, nz);
      }
    }
    const loose = [];
    for (let y = 0; y < sy; y += 1) {
      for (let z = 0; z < sz; z += 1) {
        for (let x = 0; x < sx; x += 1) {
          const i = index(x, y, z);
          const id = cells[i];
          if (id === AIR || visited[i] || id === ORE) continue;
          loose.push({ x, y, z, id });
        }
      }
    }
    return loose;
  }

  /** Let up to `limit` unsupported blocks go, highest first, and say which fell. */
  function collapseBatch(limit) {
    const loose = supportMap();
    if (loose.length === 0) return [];
    loose.sort((a, b) => b.y - a.y || a.x - b.x || a.z - b.z);
    const taken = loose.slice(0, limit);
    for (const cell of taken) set(cell.x, cell.y, cell.z, AIR);
    return taken;
  }

  /**
   * Weather the rim: break off the outermost tips of the island, the blocks with one solid
   * neighbour (or two when the rim has grown smooth). Later bites are bigger in effect because
   * the island around them is thinner. Returns the blocks that came away.
   */
  function peelRim(max) {
    const cx = CENTER.x;
    const cz = CENTER.z;
    const tips = [];
    const shoulder = [];
    forEachSolid((x, y, z, id) => {
      if (id === CORE || id === ORE || id === SHRINE) return;
      if (Math.hypot(x - cx, z - cz) < 4.2) return;
      const n = neighborsSolid(x, y, z);
      const hd = Math.hypot(x - cx, z - cz);
      if (n <= 1) tips.push({ x, y, z, id, hd });
      else if (n === 2) shoulder.push({ x, y, z, id, hd });
    });
    const pool = tips.length >= Math.min(max, 24) ? tips : tips.concat(shoulder);
    pool.sort((a, b) => b.hd - a.hd || a.y - b.y);
    const taken = pool.slice(0, max);
    for (const cell of taken) set(cell.x, cell.y, cell.z, AIR);
    return taken;
  }

  /** The cell the peak's shrine occupies nearest a column, for the beacon and hints. */
  function shrineCenter() {
    const c = world.shrineCells[Math.floor(world.shrineCells.length / 2)] ?? { x: CENTER.x, y: PEAK, z: CENTER.z };
    return { x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5 };
  }

  // Attach the methods to the live world object. A spread copy here would freeze the cell
  // lists at creation time, so a regenerated island's shrine and crystal cells would go stale.
  return Object.assign(world, {
    get,
    solid,
    set,
    generate,
    topAt,
    lowestAt,
    integrity,
    collapseBatch,
    peelRim,
    supportMap,
    shrineCenter,
    clearArea,
  });
}
