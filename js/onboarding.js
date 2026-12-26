// First-visit walkthrough: four cards like flipping through an album insert, then the
// "Request line" song card. Copy lives in content/profile.json → onboarding. Shown once per
// browser; the "?" pill in the header reopens it.

import { store } from './data.js';
import { el, present, reducedMotion } from './utils.js';
import { openOverlay } from './modal.js';
import { catalog } from './catalog.js';
import { openWelcome, visitor } from './welcome.js';

const KEY = 'jds-onboarded';
const touch = () => matchMedia('(pointer: coarse)').matches;

export const hasOnboarded = () => { try { return !!localStorage.getItem(KEY); } catch { return true; } };
const markOnboarded = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* private mode */ } };

/* "**bold** words" → text with <b> nodes (never parses HTML). */
function rich(text) {
  return String(text ?? '').split(/(\*\*[^*]+\*\*)/g).filter(Boolean)
    .map(part => (/^\*\*.+\*\*$/.test(part) ? el('b', {}, part.slice(2, -2)) : part));
}

/* ---------- Little illustrations, built from the site's own pieces ---------- */

function art(kind) {
  const photos = catalog().items.filter(i => present(i.photo)).slice(0, 5);
  if (kind === 'covers') {
    return el('div', { class: 'ob-art ob-art--covers', 'aria-hidden': 'true' },
      photos.slice(0, 4).map((it, i) => el('span', { class: 'ob-cov', style: { '--i': i } }, el('img', { src: it.photo, alt: '' }))));
  }
  if (kind === 'flip') {
    return el('div', { class: 'ob-art ob-art--flip', 'aria-hidden': 'true' },
      el('span', { class: 'ob-row' }, photos.slice(0, 5).map((it, i) => el('span', { class: 'ob-case', style: { '--i': i } }, el('img', { src: it.photo, alt: '' })))),
      el('span', { class: 'ob-cursor' }));
  }
  if (kind === 'shortcuts') {
    return el('div', { class: 'ob-art ob-art--short', 'aria-hidden': 'true' },
      el('span', { class: 'ob-tabs' }, ['Experience', 'Clubs', 'Education'].map((t, i) => el('span', { class: 'ob-tab', style: { '--i': i } }, t))),
      el('span', { class: 'ob-pills' }, el('span', { class: 'pill' }, 'Crate'), el('span', { class: 'pill pill--on' }, 'Index'), el('span', { class: 'pill' }, 'Recap')));
  }
  return el('div', { class: 'ob-art ob-art--sound', 'aria-hidden': 'true' },
    el('span', { class: 'ob-vol' },
      el('span', { class: 'ob-vol-row' }, el('i', { class: 'mono' }, 'Effects'), el('span', { class: 'ob-bar', style: { '--to': '55%' } })),
      el('span', { class: 'ob-vol-row' }, el('i', { class: 'mono' }, 'Music'), el('span', { class: 'ob-bar', style: { '--to': '70%' } }))),
    el('span', { class: 'ob-talker' }, el('span', { class: 'st-hand' }, 'James recommends')));
}

/* ---------- Walkthrough ---------- */

export function openOnboarding({ onDone } = {}) {
  const cfg = store.profile.onboarding;
  const cards = (cfg?.cards ?? []).filter(c => present(c?.title));
  if (!cards.length) { onDone?.(); return; }
  const t = touch();
  const rm = reducedMotion();
  let i = 0, finished = false;

  const o = openOverlay({
    label: 'How this site works', className: 'overlay--onboard', scrimClose: false,
    onClose: () => { markOnboarded(); if (!finished) onDone?.({ skipped: true }); }
  });

  const slides = cards.map((c, n) => el('section', { class: 'ob-slide', 'aria-roledescription': 'slide', 'aria-label': `${n + 1} of ${cards.length}` },
    art(c.art),
    el('div', { class: 'ob-text' },
      present(c.eyebrow) && el('p', { class: 'mono ob-eyebrow' }, c.eyebrow),
      el('h2', { class: 'ob-title' }, c.title),
      present(t && c.bodyTouch != null ? c.bodyTouch : c.body) && el('p', { class: 'ob-body' }, rich(t && c.bodyTouch != null ? c.bodyTouch : c.body)),
      Array.isArray(c.items) && el('ul', { class: 'ob-list' }, c.items.filter(present).map(x => el('li', {}, rich(x)))),
      present(t && c.noteTouch != null ? c.noteTouch : c.note) && el('p', { class: 'ob-note' }, rich(t && c.noteTouch != null ? c.noteTouch : c.note)))));

  const track = el('div', { class: 'ob-track' }, slides);
  const dots = el('div', { class: 'ob-dots', 'aria-hidden': 'true' }, cards.map(() => el('i')));
  const back = el('button', { class: 'ob-back', type: 'button' }, cfg.backLabel ?? 'Back');
  const next = el('button', { class: 'w-submit ob-next', type: 'button' });
  const skip = el('button', { class: 'ob-skip', type: 'button', onClick: () => o.close() }, cfg.skipLabel ?? 'Skip');
  const live = el('p', { class: 'sr-only', 'aria-live': 'polite' });

  const finishLabel = () => (visitor() ? (cfg.finishLabelDone ?? 'Start browsing') : (cfg.finishLabel ?? 'Next'));
  const go = n => {
    i = Math.max(0, Math.min(cards.length - 1, n));
    track.style.transform = `translateX(${-i * 100}%)`;
    slides.forEach((s, k) => { s.classList.toggle('is-on', k === i); s.inert = k !== i; });
    [...dots.children].forEach((d, k) => d.classList.toggle('is-on', k === i));
    back.classList.toggle('is-gone', i === 0);
    back.tabIndex = i === 0 ? -1 : 0;
    if (i === 0 && document.activeElement === back) next.focus({ preventScroll: true });   // never strand focus on a hidden button
    next.textContent = i === cards.length - 1 ? finishLabel() : (cfg.nextLabel ?? 'Next');
    live.textContent = `${i + 1} of ${cards.length}: ${cards[i].title}`;
  };
  const finish = () => {
    finished = true;
    o.close({ silent: true });
    markOnboarded();
    onDone?.({ skipped: false });
  };
  next.addEventListener('click', () => (i === cards.length - 1 ? finish() : go(i + 1)));
  back.addEventListener('click', () => go(i - 1));

  const card = el('div', { class: `ob${rm ? ' is-still' : ''}` },
    el('div', { class: 'ob-top' }, el('span', { class: 'mono' }, 'Liner notes'), skip),
    el('div', { class: 'ob-view' }, track),
    el('div', { class: 'ob-nav' }, back, dots, next),
    live);
  o.root.append(card);

  // Arrow keys work wherever focus is while the walkthrough is open.
  const onKey = e => {
    if (!card.isConnected) { window.removeEventListener('keydown', onKey); return; }
    if (e.target.closest?.('input, textarea')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); i === cards.length - 1 ? finish() : go(i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
  };
  window.addEventListener('keydown', onKey);
  // Swipe between cards on touch screens.
  let sx = null;
  card.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') sx = e.clientX; });
  card.addEventListener('pointerup', e => {
    if (sx == null) return;
    const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 50) dx < 0 ? (i === cards.length - 1 ? finish() : go(i + 1)) : go(i - 1);
  });

  go(0);
  requestAnimationFrame(() => next.focus({ preventScroll: true }));
}

/** First visit: the walkthrough, then the request-line card (unless it was already answered). */
export function maybeOnboard({ onDone } = {}) {
  if (hasOnboarded()) return false;
  openOnboarding({
    onDone: ({ skipped } = {}) => {
      if (!visitor()) setTimeout(() => openWelcome({ onDone }), skipped ? 350 : 280);
      else onDone?.();
    }
  });
  return true;
}
