// Every sound is made here with oscillators and noise, so the game ships no audio files: a
// stone thud for a swing, a wooden knock for a placed block, a long groan for the rim giving way,
// a bright pair of notes for a crystal, and small fanfares for the win and the fall.

import { ORE } from './config.js';

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    ctx = new Ctx();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return true;
  }

  function tone(freq, duration, { type = 'sine', gain = 0.4, delay = 0, slide = 0 } = {}) {
    if (!ctx || muted) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), start + duration);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp);
    amp.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function hiss(duration, { gain = 0.25, freq = 900, delay = 0, q = 0.8, type = 'lowpass' } = {}) {
    if (!ctx || muted) return;
    const start = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.value = q;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    src.start(start);
    src.stop(start + duration + 0.05);
  }

  return {
    unlock() {
      ensure();
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    toggle() {
      muted = !muted;
      return muted;
    },
    mine(id) {
      if (!ensure()) return;
      const crystal = id === ORE;
      hiss(crystal ? 0.3 : 0.14, { gain: crystal ? 0.3 : 0.22, freq: crystal ? 2600 : 1100 });
      tone(crystal ? 880 : 128, crystal ? 0.3 : 0.1, { type: 'triangle', gain: 0.22, slide: crystal ? 420 : -60 });
      if (crystal) {
        tone(1320, 0.5, { type: 'sine', gain: 0.16, delay: 0.04 });
      }
    },
    place() {
      if (!ensure()) return;
      tone(190, 0.08, { type: 'square', gain: 0.14, slide: -60 });
      hiss(0.07, { gain: 0.12, freq: 2200 });
    },
    warn() {
      if (!ensure()) return;
      tone(54, 1.4, { type: 'sine', gain: 0.35 });
      hiss(1.2, { gain: 0.14, freq: 220 });
    },
    collapse() {
      if (!ensure()) return;
      tone(46, 0.9, { type: 'sine', gain: 0.3, slide: -12 });
      hiss(0.7, { gain: 0.2, freq: 380 });
    },
    crystal() {
      if (!ensure()) return;
      tone(784, 0.4, { type: 'sine', gain: 0.24 });
      tone(1175, 0.6, { type: 'sine', gain: 0.2, delay: 0.07 });
      tone(1568, 0.7, { type: 'sine', gain: 0.12, delay: 0.15 });
    },
    win() {
      if (!ensure()) return;
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.6, { type: 'triangle', gain: 0.2, delay: i * 0.12 }));
    },
    lose() {
      if (!ensure()) return;
      [392, 311, 233, 155].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.2, delay: i * 0.13, slide: -10 }));
      hiss(0.8, { gain: 0.12, freq: 300 });
    },
  };
}
