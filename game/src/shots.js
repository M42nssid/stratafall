// The scenes behind ?shot=island|title|shrine|win. Each one starts a fresh island from the
// page's seed and then plays the real rules forward — mining, setting crystals, weathering a
// rim — so the same seed always gives the same frame. `main.js` paints them twice and sets
// window.__shotReady for the screenshot tool.

import { CENTER, STEP } from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const IDLE = { wish: { forward: 0, strafe: 0 }, sprint: false, jump: false, dig: false, place: false, placeEdge: false, slot: -1 };

function advance(game, seconds) {
  const steps = Math.max(1, Math.round(seconds / STEP));
  for (let i = 0; i < steps; i += 1) game.step(STEP, IDLE);
}

/** Aim a camera that is not the walker's: used for the island-wide scenes. */
function lookFrom(eye, target) {
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  const flat = Math.hypot(dx, dz) || 1;
  return {
    eye,
    yaw: Math.atan2(dx, -dz),
    pitch: Math.atan2(dy, flat),
    roll: 0,
  };
}

/** Mine the nearest crystal pockets with no fuss about reach, then set them on the shrine. */
function takeCrystals(game, count) {
  const cells = game.world.crystalCells.slice();
  let taken = 0;
  for (let i = 0; i < cells.length && taken < count; i += 1) {
    const cell = cells[i];
    if (game.world.get(cell.x, cell.y, cell.z) === 4) {
      game.mineCell(cell.x, cell.y, cell.z);
      taken += 1;
    }
  }
  for (let i = 0; i < taken; i += 1) game.setCrystal();
  return taken;
}

/** Stage one of the screenshot scenes on a freshly reset game. */
export function stageShot(name, game) {
  const run = game.run;
  game.reset();
  game.particles.clear();

  if (name === 'title') {
    run.mode = MODE_TITLE;
    run.viewOverride = lookFrom([CENTER.x + 34, 20, CENTER.z + 36], [CENTER.x - 1, 13, CENTER.z]);
    return;
  }

  run.mode = MODE_PLAY;
  run.weatherTimer = 14;
  run.weatherPeriod = 14;

  if (name === 'shrine') {
    takeCrystals(game, 3);
    game.player.spawn(CENTER.x + 2.5, CENTER.z + 3.5);
    game.player.yaw = -0.62;
    game.player.pitch = -0.46;
    game.updateTarget();
    run.time = 132;
    run.message = 'Crystal set (3 of 6)';
    run.messageTime = 3;
    run.shake = 0;
    advance(game, 0.1);
    return;
  }

  if (name === 'rim') {
    // First-person at the edge while it sheds: the cover shows the twist from the player's eyes.
    game.shedNow();
    advance(game, 0.4);
    game.shedNow();
    advance(game, 0.2);
    game.shedNow();
    advance(game, 0.12);
    game.shedNow();
    advance(game, 0.12);
    run.crystals = 2;
    game.setCrystal();
    game.setCrystal();
    game.player.spawn(CENTER.x + 2, CENTER.z + 9);
    game.player.yaw = Math.PI * 0.95;
    game.player.pitch = -0.5;
    game.updateTarget();
    run.time = 78;
    run.message = 'The rim is going.';
    run.messageTime = 3;
    run.weatherTimer = 11;
    run.shake = 0.35;
    advance(game, 0.03);
    return;
  }

  if (name === 'win') {
    takeCrystals(game, 6);
    run.viewOverride = lookFrom([CENTER.x + 30, 21, CENTER.z + 32], [CENTER.x, 15, CENTER.z]);
    run.time = 318;
    run.mode = MODE_WON;
    run.reason = 'The shrine is lit.';
    run.shake = 0;
    advance(game, 0.2);
    return;
  }

  // The island scene: weather the rim hard, let the collapse start, and hold the frame while
  // rock is still in the air.
  game.shedNow();
  advance(game, 0.55);
  game.shedNow();
  advance(game, 0.25);
  game.shedNow();
  advance(game, 0.12);
  game.shedNow();
  advance(game, 0.12);
  run.placed = 0;
  run.crystals = 2;
  game.setCrystal();
  game.setCrystal();
  run.time = 96;
  run.message = 'The rim gave way.';
  run.messageTime = 3;
  run.weatherTimer = 12;
  run.shake = 0.5;
  advance(game, 0.08);
  run.weatherTimer = 12;
  run.viewOverride = lookFrom([CENTER.x + 27, 19, CENTER.z + 29], [CENTER.x - 1, 13.5, CENTER.z]);
}
