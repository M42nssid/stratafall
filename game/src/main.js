// Boot and the one loop: pointer-lock mouse look, fixed 1/60 s simulation steps, and a WebGL
// repaint of the island. Title, play, paused, won and lost screens are driven by the game's mode.
//
// ?seed=N fixes the island. ?shot=title|island|shrine|win stages that scene instead of running the
// loop, paints it twice and sets window.__shotReady for the screenshot tool.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createInput } from './input.js';
import { createRenderer } from './renderer.js';
import { createCanvasRenderer } from './canvasRenderer.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.2;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const forceCanvas = params.get('renderer') === 'canvas';
// Screenshot scenes are staged without sound so a headless browser never opens an AudioContext.
const silentAudio = {
  unlock() {}, mine() {}, place() {}, crystal() {}, collapse() {}, warn() {}, win() {}, lose() {},
  toggleMute() { return false; },
};
const audio = shot ? silentAudio : createAudio();
const game = createGame(createRandom(seed), audio);
let renderer = null;

function boot(attempt = 0) {
  try {
    renderer = forceCanvas ? createCanvasRenderer(canvas) : createRenderer(canvas);
  } catch (error) {
    // A browser without a usable WebGL context still gets the island, drawn in 2D.
    if (!forceCanvas) {
      try {
        renderer = createCanvasRenderer(canvas);
      } catch (canvasError) {
        renderer = null;
      }
    }
    if (renderer) {
      renderer.setWorld(game.world);
      if (shot) runShot(shot);
      else runGame();
      return;
    }
    // A software GPU can refuse or lose its first context while the browser is still starting.
    if (attempt < 30) {
      setTimeout(() => boot(attempt + 1), 120);
      return;
    }
    document.body.innerHTML = `<p style="color:#eef4fb;font:16px system-ui;padding:24px">This browser could not start WebGL, so STRATAFALL cannot draw the island.</p>`;
    return;
  }
  renderer.setWorld(game.world);
  if (shot) runShot(shot);
  else runGame();
}

function runShot(name) {
  const ui = createUI({ onStart() {}, onRestart() {}, onResume() {} });
  stageShot(name, game);
  renderer.setWorld(game.world);
  let painted = 0;
  function paint() {
    ui.update(game);
    renderer.render(game.view(), game.particles, game.run.target);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let input = null;
  let endHandled = false;

  function startNew() {
    audio.unlock();
    game.start();
    renderer.setWorld(game.world);
    endHandled = false;
    if (input && !input.locked) input.lock();
  }

  const ui = createUI({
    onStart: () => startNew(),
    onRestart: () => startNew(),
    onResume: () => {
      game.run.mode = MODE_PLAY;
      input?.lock();
    },
  });

  input = createInput(canvas, (locked) => {
    if (!locked && game.run.mode === MODE_PLAY) {
      game.run.mode = MODE_PAUSED;
      game.message('Paused. Click Resume to take the mouse back.', 3);
    }
  });

  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const { run } = game;

    if (input.takeMute()) {
      const muted = audio.toggleMute();
      game.message(muted ? 'Sound off.' : 'Sound on.', 1.6);
    }

    if (input.takeRestart()) {
      startNew();
      accumulator = 0;
    }

    if (run.mode === MODE_PLAY) {
      const look = input.look();
      game.player.look(look.dx, look.dy);
    }

    const digClicks = input.takeDigClicks();
    const placeClicks = input.takePlaceClicks();
    const slot = input.takeSlot();
    const controls = {
      wish: input.wish(),
      sprint: input.sprint(),
      jump: input.jump(),
      dig: digClicks > 0 || input.digHeld(),
      place: placeClicks > 0 || input.placeHeld(),
      placeEdge: true,
      slot,
    };

    while (accumulator >= STEP) {
      const before = run.mode;
      game.step(STEP, controls);
      if (before === MODE_PLAY && run.mode !== MODE_PLAY) {
        if (run.mode === MODE_WON || run.mode === MODE_LOST) {
          if (!endHandled) {
            endHandled = true;
            input.release();
          }
        }
      }
      accumulator -= STEP;
    }

    if (game.dirty) {
      renderer.rebuild();
      game.clearDirty();
    }

    if (run.mode === MODE_TITLE && input.locked) input.release();

    ui.update(game);
    renderer.render(game.view(), game.particles, run.target);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) {
      game.run.mode = MODE_PAUSED;
      input.release();
    }
  });

  requestAnimationFrame(frame);
}

window.addEventListener('load', () => boot());
