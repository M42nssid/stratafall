// The browser chrome around the canvas: the crystal count and island integrity, the block
// hotbar, the crosshair toast, and the title, win, lose and pause cards. The 3D scene is drawn
// under all of it; this file only writes text and toggles classes.

import { BLOCKS, CRYSTALS, HOTBAR } from './config.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function createUI(handlers) {
  const byId = (id) => document.getElementById(id);
  const hud = byId('hud');
  const screens = {
    [MODE_TITLE]: byId('screen-title'),
    [MODE_WON]: byId('screen-win'),
    [MODE_LOST]: byId('screen-lose'),
    [MODE_PAUSED]: byId('screen-pause'),
  };

  const pips = byId('crystal-pips');
  const crystals = CRYSTALS;
  const pipEls = [];
  for (let i = 0; i < crystals; i += 1) {
    const pip = document.createElement('div');
    pip.className = 'pip';
    pips.appendChild(pip);
    pipEls.push(pip);
  }

  const hotbar = byId('hotbar');
  const slots = HOTBAR.map((id, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = String(index + 1);
    const swatch = document.createElement('div');
    swatch.className = 'swatch';
    swatch.style.background = BLOCKS[id].swatch;
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = '0';
    slot.append(key, swatch, count);
    hotbar.appendChild(slot);
    return { slot, count };
  });

  const toast = byId('toast');
  const countEl = byId('crystal-count');
  const integrityEl = byId('integrity-value');
  const integrityBar = byId('integrity-bar');

  byId('btn-start').addEventListener('click', () => handlers.onStart());
  byId('btn-restart-win').addEventListener('click', () => handlers.onRestart());
  byId('btn-restart-lose').addEventListener('click', () => handlers.onRestart());
  byId('btn-resume').addEventListener('click', () => handlers.onResume());

  let shown = null;
  let lastToast = '';
  let lastIntegrity = -1;
  let lastPlaced = -1;
  let lastSlot = -1;

  function show(mode, run) {
    if (shown === mode) return;
    shown = mode;
    for (const [name, el] of Object.entries(screens)) el.classList.toggle('hidden', name !== mode);
    hud.classList.toggle('hidden', mode !== MODE_PLAY && mode !== MODE_PAUSED);
    if (mode === MODE_WON) {
      byId('win-time').textContent = formatTime(run.time);
      byId('win-blocks').textContent = String(run.mined);
      byId('win-integrity').textContent = `${Math.round(run.integrity)}%`;
    }
    if (mode === MODE_LOST) {
      byId('lose-reason').textContent = run.reason || 'The island had the last word.';
      byId('lose-crystals').textContent = `${run.placed} / ${CRYSTALS}`;
      byId('lose-time').textContent = formatTime(run.time);
      byId('lose-integrity').textContent = `${Math.round(run.integrity)}%`;
    }
  }

  function update(game) {
    const { run } = game;
    show(run.mode, run);
    if (run.mode !== MODE_PLAY && run.mode !== MODE_PAUSED) return;

    const placed = Math.round(run.placed);
    if (placed !== lastPlaced) {
      lastPlaced = placed;
      countEl.textContent = `${placed} / ${CRYSTALS}`;
      pipEls.forEach((pip, i) => pip.classList.toggle('filled', i < placed));
    }

    const integrity = Math.round(run.integrity);
    if (integrity !== lastIntegrity) {
      lastIntegrity = integrity;
      integrityEl.textContent = `${integrity}%`;
      integrityBar.style.width = `${Math.max(0, Math.min(100, integrity))}%`;
      integrityBar.classList.toggle('warn', integrity < 55 && integrity >= 25);
      integrityBar.classList.toggle('critical', integrity < 25);
    }

    if (run.slot !== lastSlot) {
      lastSlot = run.slot;
      slots.forEach((entry, i) => entry.slot.classList.toggle('selected', i === run.slot));
    }
    slots.forEach((entry, i) => {
      const id = HOTBAR[i];
      const count = run.stock[id] ?? 0;
      entry.count.textContent = String(count);
      entry.slot.classList.toggle('empty', count === 0);
    });

    const text = run.messageTime > 0 ? run.message : '';
    if (text !== lastToast) {
      lastToast = text;
      toast.textContent = text;
      toast.classList.toggle('show', text !== '');
    }
  }

  return { show, update };
}
