// Sound: a small volume panel in the header with two channels.
//   Effects: a soft tick as each case passes, and a mellow two-note phrase when an album opens
//            (a low tone as the case comes out, a fifth above as the lid swings), through a warm
//            low-pass and a short echo.
//   Music:   soft lofi in the background (two CC0 tracks back to back) with a quiet vinyl crackle.
// Both start at zero; nothing plays until the visitor raises a slider (that gesture also unlocks
// audio, which browsers require). Levels are remembered. Files + credits: assets/sound/CREDITS.txt.

import { el } from './utils.js';

const KEY = 'jds-volume';
const FX = { tick: 'assets/sound/tick.wav', open: 'assets/sound/open.wav', lid: 'assets/sound/lid.wav' };
const TRACKS = [
  { src: 'assets/sound/lofi-chill.m4a', title: 'Chill Lofi Inspired', artist: 'omfgdude' },
  { src: 'assets/sound/lofi-again.m4a', title: 'Lofi again', artist: 'omfgdude' }
];
const CRACKLE = 'assets/sound/crackle.m4a';
const BASE = { tick: 0.2, open: 0.42, lid: 0.3, music: 0.5, crackle: 0.05 };

const vol = { fx: 0, music: 0 };
let ctx = null, fxBus = null, musicBus = null;
const buffers = {};
let audio = null, track = 0, bed = null, lastTick = 0;
let ui = null;

const load = () => { try { Object.assign(vol, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* ignore */ } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(vol)); } catch { /* private mode */ } };
const curve = v => v * v;   // sliders feel linear to the ear

/* ---------- Audio graph ---------- */

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();

  // Effects: warm low-pass + a short, soft echo so every sound has a gentle tail.
  fxBus = ctx.createGain();
  const warm = ctx.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 2600; warm.Q.value = 0.4;
  const delay = ctx.createDelay(1); delay.delayTime.value = 0.19;
  const fb = ctx.createGain(); fb.gain.value = 0.28;
  const wet = ctx.createGain(); wet.gain.value = 0.22;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 1800;
  fxBus.connect(warm);
  warm.connect(ctx.destination);
  warm.connect(delay); delay.connect(tone); tone.connect(fb); fb.connect(delay); tone.connect(wet); wet.connect(ctx.destination);

  musicBus = ctx.createGain();
  musicBus.connect(ctx.destination);
  applyLevels(true);

  Object.entries(FX).forEach(([name, url]) => fetch(url).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(buf => (buffers[name] = buf)).catch(() => {}));
  return ctx;
}

function applyLevels(instant = false) {
  if (!ctx) return;
  const t = ctx.currentTime, ramp = instant ? 0.01 : 0.25;
  fxBus.gain.cancelScheduledValues(t); fxBus.gain.setTargetAtTime(curve(vol.fx), t, ramp / 3);
  musicBus.gain.cancelScheduledValues(t); musicBus.gain.setTargetAtTime(curve(vol.music), t, ramp / 3);
}

function play(name, { rate = 1, delayS = 0 } = {}) {
  if (!ctx || vol.fx <= 0 || !buffers[name]) return;
  const src = ctx.createBufferSource();
  src.buffer = buffers[name];
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = BASE[name];
  src.connect(g).connect(fxBus);
  src.start(ctx.currentTime + delayS);
}

/* ---------- Music ---------- */

function startMusic() {
  if (!ctx || vol.music <= 0) return;
  if (!audio) {
    audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    const node = ctx.createMediaElementSource(audio);
    const g = ctx.createGain(); g.gain.value = BASE.music;
    node.connect(g).connect(musicBus);
    audio.addEventListener('ended', () => { track = (track + 1) % TRACKS.length; loadTrack(true); });
    loadTrack(false);
  }
  audio.play().catch(() => {});
  startBed();
  renderTrack();
}

function loadTrack(autoplay) {
  audio.src = TRACKS[track].src;
  if (autoplay) audio.play().catch(() => {});
  renderTrack();
}

function pauseMusic() {
  audio?.pause();
  stopBed();
  renderTrack();
}

async function startBed() {
  if (bed || !ctx) return;
  bed = 'loading';
  try {
    const buf = await fetch(CRACKLE).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b));
    if (bed !== 'loading') return;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    src.loopStart = 0.1; src.loopEnd = buf.duration - 0.1;   // skip the encoder lead-in: no gap at the loop
    const g = ctx.createGain(); g.gain.value = BASE.crackle;
    src.connect(g).connect(musicBus);
    src.start(0, 0.1);
    bed = src;
  } catch { bed = null; }
}

function stopBed() {
  if (bed && bed !== 'loading') bed.stop();
  bed = null;
}

/* ---------- Public: effect hooks ---------- */

export const sfx = {
  /** A case passes the focus point. Throttled, with a little pitch variation so fast scrolls don't buzz. */
  tick() {
    const now = performance.now();
    if (now - lastTick < 55) return;
    lastTick = now;
    play('tick', { rate: 0.92 + Math.random() * 0.16 });
  },
  /** The case is pulled out of the crate: a soft low tone. */
  open() { play('open', { rate: 0.9 }); },
  /** The lid swings open: a fifth above the opening tone, so the two read as one phrase. */
  lid() { play('lid', { rate: 0.945 * 0.9 }); },
  /** Closing: the same phrase, descending (lid shuts, then the low tone as the case goes home). */
  close() { play('lid', { rate: 0.945 * 0.8 }); play('open', { rate: 0.8, delayS: 0.42 }); }
};

/* ---------- Panel ---------- */

function renderTrack() {
  if (!ui) return;
  const t = TRACKS[track];
  ui.track.textContent = `${t.title} · ${t.artist}`;
  ui.root.classList.toggle('is-playing', vol.music > 0 && !!audio && !audio.paused);
  ui.toggle.classList.toggle('is-live', vol.fx > 0 || vol.music > 0);
}

function slider(label, key, id) {
  const input = el('input', { class: 'vol-range', type: 'range', min: '0', max: '100', step: '1', id, value: String(Math.round(vol[key] * 100)), 'aria-label': `${label} volume` });
  const value = el('span', { class: 'vol-val mono' }, `${Math.round(vol[key] * 100)}`);
  const paint = () => input.style.setProperty('--fill', `${input.value}%`);
  paint();
  input.addEventListener('input', () => {
    const before = vol[key];
    vol[key] = Number(input.value) / 100;
    value.textContent = input.value;
    paint();
    save();
    ensureContext();
    ctx?.resume?.();
    applyLevels();
    if (key === 'music') {
      if (vol.music > 0 && before === 0) startMusic();
      if (vol.music === 0) pauseMusic();
    }
    if (key === 'fx' && before === 0 && vol.fx > 0) setTimeout(() => sfx.tick(), 60);
    renderTrack();
  });
  return el('div', { class: 'vol-row' }, el('label', { class: 'vol-label mono', for: id }, label), input, value);
}

/** Renders the header control and restores saved levels (audio still waits for a gesture). */
export function initSound(slot) {
  if (!slot) return;
  load();
  const toggle = el('button', { class: 'pill snd', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'vol-panel' },
    el('span', { class: 'snd-bars', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('i')),
    el('span', { class: 'snd-label' }, 'Sound'));
  const trackEl = el('span', { class: 'vol-track' });
  const skip = el('button', { class: 'vol-skip', type: 'button', 'aria-label': 'Next track', title: 'Next track' }, '↻');
  const panel = el('div', { class: 'vol', id: 'vol-panel', role: 'group', 'aria-label': 'Sound', hidden: true },
    el('p', { class: 'vol-h mono' }, 'Sound'),
    slider('Effects', 'fx', 'vol-fx'),
    slider('Music', 'music', 'vol-music'),
    el('div', { class: 'vol-now' }, el('span', { class: 'vol-eq', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), trackEl, skip),
    el('p', { class: 'vol-note' }, 'Lofi by omfgdude (CC0). Effects by Kenney (CC0).'));
  const root = el('div', { class: 'snd-wrap' }, toggle, panel);
  slot.replaceChildren(root);
  ui = { root, toggle, track: trackEl };
  renderTrack();

  const setOpen = open => {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) panel.querySelector('.vol-range')?.focus({ preventScroll: true });
  };
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  document.addEventListener('pointerdown', e => { if (!panel.hidden && !root.contains(e.target)) setOpen(false); });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { e.preventDefault(); setOpen(false); toggle.focus(); } });
  skip.addEventListener('click', () => {
    track = (track + 1) % TRACKS.length;
    if (audio) loadTrack(vol.music > 0); else renderTrack();
  });

  // Saved levels resume on the visitor's first interaction (browsers block audio until then).
  if (vol.fx > 0 || vol.music > 0) {
    const resume = () => {
      window.removeEventListener('pointerdown', resume, true);
      window.removeEventListener('keydown', resume, true);
      ensureContext();
      ctx?.resume?.();
      if (vol.music > 0) startMusic();
    };
    window.addEventListener('pointerdown', resume, true);
    window.addEventListener('keydown', resume, true);
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { ctx.suspend?.(); audio?.pause(); }
    else { ctx.resume?.(); if (vol.music > 0) audio?.play().catch(() => {}); }
  });
}
