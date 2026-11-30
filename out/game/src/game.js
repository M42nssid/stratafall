// The rules of a run. The island grows, the walker mines and builds, six crystals hide in the
// rock, and the shrine at the peak wants them. Two forces work against the player: any block
// cut off from the Heartrock falls at once, and the rim is weathered away every so often. The
// run is lost by falling into the void or by letting the shrine's stones go; it is won when the
// sixth crystal is set on the shrine.

import {
  AIR, BLOCKS, CENTER, COLLAPSE, CRYSTALS, HOTBAR, ORE, PLAYER, SHAKE, SHRINE, STEP, STOCK,
  WEATHER,
} from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createParticles } from './particles.js';
import { raycast } from './raycast.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const SOCKET_RING = 0.62;

export function createGame(random, audio) {
  const world = createWorld(random);
  const player = createPlayer(world);
  const particles = createParticles();

  const run = {
    mode: MODE_TITLE,
    time: 0,
    crystals: 0,
    placed: 0,
    stock: { ...STOCK },
    slot: 0,
    mined: 0,
    built: 0,
    integrity: 100,
    message: '',
    messageTime: 0,
    reason: '',
    shake: 0,
    target: null,
    weatherTimer: WEATHER.first,
    weatherPeriod: WEATHER.first,
    warned: false,
    collapseTimer: 0,
    pendingCollapse: false,
    digCooldown: 0,
    placeCooldown: 0,
    viewOverride: null,
    phase: 0,
  };

  let phase = random() * Math.PI * 2;

  function message(text, seconds = 2.6) {
    run.message = text;
    run.messageTime = seconds;
  }

  function refreshIntegrity() {
    run.integrity = world.integrity();
  }

  function reset() {
    phase += 0.9;
    world.generate(phase);
    player.spawn(CENTER.x + 2.5, CENTER.z + 2.5);
    player.yaw = 0.35;
    player.pitch = -0.2;
    particles.clear();
    Object.assign(run, {
      mode: MODE_TITLE,
      time: 0,
      crystals: 0,
      placed: 0,
      stock: { ...STOCK },
      slot: 0,
      mined: 0,
      built: 0,
      message: '',
      messageTime: 0,
      reason: '',
      shake: 0,
      target: null,
      weatherTimer: WEATHER.first,
      weatherPeriod: WEATHER.first,
      warned: false,
      collapseTimer: 0,
      pendingCollapse: false,
      digCooldown: 0,
      placeCooldown: 0,
      viewOverride: null,
      phase,
    });
    refreshIntegrity();
    run.dirty = true;
    run.resetId = (run.resetId ?? 0) + 1;
  }

  function start() {
    reset();
    run.mode = MODE_PLAY;
    message('Mine the six sky-crystals and set them on the shrine.', 4.2);
  }

  function finish(mode, reason) {
    if (run.mode === MODE_WON || run.mode === MODE_LOST) return;
    run.mode = mode;
    run.reason = reason;
    if (mode === MODE_WON) audio.win();
    else audio.lose();
  }

  function lose(reason) {
    finish(MODE_LOST, reason);
  }

  function win() {
    finish(MODE_WON, 'The shrine is lit.');
  }

  function updateTarget() {
    const eye = player.eye();
    const dir = player.forward();
    run.target = raycast(world, eye, dir, PLAYER.reach);
  }

  /** Break the block at a cell. Returns true when something came away. */
  function mineCell(cx, cy, cz) {
    const id = world.get(cx, cy, cz);
    if (id === AIR) return false;
    if (!BLOCKS[id].mineable) {
      message('The Heartrock shrugs off the blow.');
      return false;
    }
    world.set(cx, cy, cz, AIR);
    run.mined += 1;
    run.dirty = true;
    particles.spawnBurst({ x: cx, y: cy, z: cz, id }, 9);
    audio.mine(id);
    if (id === ORE) {
      run.crystals += 1;
      message(`Sky-crystal found (${run.crystals} of ${CRYSTALS})`, 3);
      audio.crystal();
    }
    if (id === SHRINE) {
      lose('The shrine stones came apart in your hands.');
    } else if (id === SHRINE) {
      // unreachable, kept for clarity
    }
    run.pendingCollapse = true;
    run.collapseTimer = Math.min(run.collapseTimer, 0.12);
    refreshIntegrity();
    return true;
  }

  /** Put the carried block on the face the crosshair is aiming at. */
  function placeCell(cx, cy, cz) {
    if (world.get(cx, cy, cz) !== AIR) return false;
    if (player.overlaps(cx, cy, cz)) {
      message('No room to build there.');
      return false;
    }
    const id = HOTBAR[run.slot];
    if ((run.stock[id] ?? 0) <= 0) {
      message(`No ${BLOCKS[id].name.toLowerCase()} left. Mine some.`, 2.2);
      return false;
    }
    world.set(cx, cy, cz, id);
    run.stock[id] -= 1;
    run.built += 1;
    run.dirty = true;
    run.pendingCollapse = true;
    refreshIntegrity();
    audio.place();
    return true;
  }

  /** Set a carried crystal on the shrine. */
  function setCrystal() {
    if (run.placed >= CRYSTALS) {
      message('The shrine is already full.');
      return false;
    }
    if (run.crystals <= 0) {
      message('You carry no sky-crystal yet.');
      return false;
    }
    run.crystals -= 1;
    run.placed += 1;
    const seat = run.placed - 1;
    const angle = (seat / CRYSTALS) * Math.PI * 2 - Math.PI / 2;
    const center = world.shrineCenter();
    const sx = center.x + Math.cos(angle) * SOCKET_RING;
    const sz = center.z + Math.sin(angle) * SOCKET_RING;
    for (let i = 0; i < 14; i += 1) particles.spawnShard(sx, center.y + 0.15 + i * 0.05, sz, 0.16 + (i % 3) * 0.04);
    audio.crystal();
    message(run.placed === CRYSTALS ? 'The sixth crystal settles. The shrine wakes.' : `Crystal set (${run.placed} of ${CRYSTALS})`, 3);
    if (run.placed === CRYSTALS) win();
    return true;
  }

  function spawnFalling(cells) {
    for (const cell of cells) particles.spawnFalling(cell);
  }

  function shedNow() {
    const cells = world.peelRim(WEATHER.peel);
    if (cells.length === 0) return 0;
    spawnFalling(cells);
    run.dirty = true;
    run.pendingCollapse = true;
    run.collapseTimer = Math.min(run.collapseTimer, 0.18);
    run.shake = 1;
    refreshIntegrity();
    audio.collapse();
    return cells.length;
  }

  function stepTimers(dt) {
    run.time += dt;
    if (run.messageTime > 0) run.messageTime = Math.max(0, run.messageTime - dt);
    run.shake = Math.max(0, run.shake - dt * 1.7);

    run.weatherTimer -= dt;
    if (!run.warned && run.weatherTimer <= WEATHER.warn) {
      run.warned = true;
      message('The rim of the island is groaning…', 3);
      run.shake = Math.max(run.shake, 0.45);
      audio.warn();
    }
    if (run.weatherTimer <= 0) {
      const count = shedNow();
      if (count > 0) message(`The rim gave way: ${count} blocks gone.`, 3);
      run.weatherPeriod = Math.max(WEATHER.min, run.weatherPeriod - WEATHER.decline);
      run.weatherTimer = run.weatherPeriod;
      run.warned = false;
    }

    if (run.pendingCollapse) {
      run.collapseTimer -= dt;
      if (run.collapseTimer <= 0) {
        const cells = world.collapseBatch(COLLAPSE.batch);
        if (cells.length === 0) {
          run.pendingCollapse = false;
        } else {
          spawnFalling(cells);
          run.dirty = true;
          run.shake = Math.max(run.shake, 0.85);
          audio.collapse();
          refreshIntegrity();
          run.collapseTimer = COLLAPSE.tick;
        }
      }
    }
  }

  function checkEnd() {
    if (run.placed >= CRYSTALS) {
      win();
      return;
    }
    if (player.inVoid()) {
      lose('You fell into the void.');
      return;
    }
    for (const cell of world.shrineCells) {
      if (world.get(cell.x, cell.y, cell.z) !== SHRINE) {
        lose('The shrine lost its footing and fell with the rock.');
        return;
      }
    }
  }

  /**
   * One fixed step. `controls` is {wish, sprint, jump, dig, place, slot, placeEdge}.
   * Mouse look is applied to the player by the caller, once a frame.
   */
  function step(dt, controls) {
    particles.update(dt);
    if (run.mode !== MODE_PLAY) return;
    run.digCooldown = Math.max(0, run.digCooldown - dt);
    run.placeCooldown = Math.max(0, run.placeCooldown - dt);

    player.update(dt, controls.wish, controls.sprint, controls.jump);
    if (controls.slot >= 0 && controls.slot < HOTBAR.length) run.slot = controls.slot;
    updateTarget();

    if (run.weatherTimer < 7) {
      const center = world.shrineCenter();
      particles.spawnBeacon(center.x, center.y + 1.5, center.z);
    }

    if (controls.dig && run.digCooldown <= 0 && run.target) {
      if (mineCell(run.target.x, run.target.y, run.target.z)) run.digCooldown = 0.2;
      else run.digCooldown = 0.12;
      updateTarget();
    }
    if (run.placeCooldown <= 0 && ((controls.placeEdge && run.target) || controls.place)) {
      const hit = run.target;
      if (hit && hit.id === SHRINE) {
        if (controls.placeEdge) setCrystal();
        run.placeCooldown = 0.3;
      } else if (hit) {
        if (placeCell(hit.x + hit.nx, hit.y + hit.ny, hit.z + hit.nz)) run.placeCooldown = 0.22;
        else run.placeCooldown = 0.14;
        updateTarget();
      }
    }

    stepTimers(dt);
    checkEnd();
  }

  /** The camera for this frame: the walker's head, shaken by whatever is coming apart. */
  function view() {
    if (run.viewOverride) return run.viewOverride;
    const eye = player.eye();
    const amount = run.shake * SHAKE;
    const t = run.time * 43;
    const shakeX = Math.sin(t * 1.7) * amount;
    const shakeY = Math.cos(t * 2.3) * amount;
    return {
      eye: [eye[0] + shakeX, eye[1] + shakeY, eye[2] + Math.sin(t * 1.1) * amount],
      yaw: player.yaw,
      pitch: player.pitch,
      roll: Math.sin(t * 0.9) * amount * 0.06,
    };
  }

  reset();
  return {
    world,
    player,
    particles,
    run,
    reset,
    start,
    step,
    view,
    mineCell,
    placeCell,
    setCrystal,
    shedNow,
    lose,
    win,
    message,
    refreshIntegrity,
    updateTarget,
    get dirty() {
      return run.dirty === true;
    },
    clearDirty() {
      run.dirty = false;
    },
    stepSeconds: STEP,
  };
}
