// Recap: a full-screen, story-style year-in-review (segmented progress, tap/keys/hold to pause).
// Slides come from content/recap.json; slides with a `source` are filled from the rest of the site's data.

import { store, allOrgs, youtubeTotal } from './data.js';
import { openOverlay } from './modal.js';
import { el, present, reducedMotion, formatCompact } from './utils.js';
import { icon } from './icons.js';
import { roleSpan, ymIndex, nowYM, isPreRelease, logoOrb, orgDatesLabel } from './orgs.js';
import { navigate } from './router.js';
import { presetSection } from './crate.js';

let current = null;

/* ---------- Data sources ---------- */

const isPast = org => !isPreRelease(org);
const latestStart = org => Math.max(...org.roles.map(r => { const s = roleSpan(r); return s ? ymIndex(s.start) : -1; }), -1);
const topRole = org => org.roles.find(r => { const s = roleSpan(r); return s && !s.upcoming; }) ?? org.roles[0];

function rolesTotal() {
  const now = ymIndex(nowYM());
  return allOrgs().filter(o => o.kind !== 'education')
    .flatMap(o => o.roles)
    .filter(r => { const s = roleSpan(r); return s && ymIndex(s.start) <= now; }).length;
}

function orgList(kind, n = 5) {
  return allOrgs().filter(o => o.kind === kind && isPast(o) && o.roles.length)
    .sort((a, b) => latestStart(b) - latestStart(a))
    .slice(0, n)
    .map(o => ({ org: o, title: o.name, subtitle: topRole(o)?.title ?? '' }));
}

/** Every experience, newest first (upcoming ones included and marked), with role + dates. */
function allExperience() {
  return allOrgs().filter(o => o.kind === 'experience' && o.roles.length)
    .sort((a, b) => latestStart(b) - latestStart(a))
    .map(o => ({ org: o, title: o.name, subtitle: [isPreRelease(o) ? 'Incoming' : null, topRole(o)?.title, isPreRelease(o) ? null : orgDatesLabel(o)].filter(present).join(' · ') }));
}

function topSkills(n = 8) {
  const counts = new Map();
  allOrgs().filter(isPast).forEach(o => {
    const skills = new Set([...(o.skills ?? []), ...o.chapters.flatMap(c => c.skills ?? [])]);
    skills.forEach(s => counts.set(s, (counts.get(s) ?? 0) + 1));
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([s, c]) => ({ title: s, count: c }));
}

function fillTemplate(text) {
  if (!present(text)) return text;
  const counts = {
    experiences: allOrgs().filter(o => o.kind === 'experience' && isPast(o)).length,
    communities: allOrgs().filter(o => o.kind === 'club').length
  };
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in counts ? String(counts[k]) : m));
}

/** Resolves a slide's live data; returns null for slides that have nothing to show. */
function resolve(slide) {
  const s = { ...slide, headline: fillTemplate(slide.headline), body: fillTemplate(slide.body) };
  switch (slide.source) {
    case 'rolesTotal': s.value = rolesTotal(); break;
    case 'youtubeTotal': { const t = youtubeTotal(); if (Number.isFinite(t) && t > 0) s.value = t; break; }
    case 'topExperience': s.list = orgList('experience'); break;
    case 'allExperience': s.list = allExperience(); break;
    case 'topClubs': s.list = orgList('club'); break;
    case 'topSkills': s.list = topSkills(); break;
    default: break;
  }
  if (Array.isArray(s.list)) s.list = s.list.map(it => {
    if (it?.source !== 'youtubeTotal') return it;
    const t = youtubeTotal();
    return Number.isFinite(t) && t > 0 ? { ...it, title: `${(Math.floor(t / 1e5) / 10).toFixed(1).replace(/\.0$/, '')}M+` } : it;
  });
  if ((s.layout === 'list' || s.layout === 'chips' || s.layout === 'grid') && !(s.list ?? []).length) return null;
  if (s.layout === 'stat' && s.value == null && !present(s.stat)) return null;
  return s;
}

/* ---------- Slide rendering ---------- */

function countTo(node, value, format) {
  if (reducedMotion()) { node.textContent = format(value); return; }
  const start = performance.now(), dur = 1300;
  const step = t => {
    if (!node.isConnected) return;
    const p = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - p, 3);
    node.textContent = format(Math.round(value * e));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const compactUp = n => formatCompact(n).replace(/(\d)([KMB])$/, '$1$2');

function slideBody(s) {
  const eyebrow = present(s.eyebrow) && el('p', { class: 'rc-eyebrow' }, s.eyebrow);
  const headline = (cls = 'rc-headline') => present(s.headline) && el('h2', { class: cls }, s.headline);
  const body = present(s.body) && el('p', { class: 'rc-body' }, s.body);

  switch (s.layout) {
    case 'intro':
      return [eyebrow, el('h2', { class: 'rc-title' }, s.headline ?? ''), body];
    case 'stat': {
      const n = el('p', { class: 'rc-stat num' });
      if (Number.isFinite(s.value)) countTo(n, s.value, s.source === 'youtubeTotal' ? compactUp : String);
      else n.textContent = s.stat;
      return [eyebrow, n, headline(), body];
    }
    case 'duo':
      return [eyebrow, headline(), el('div', { class: 'rc-duo' }, (s.pairs ?? []).filter(p => present(p?.stat)).map((p, i) =>
        el('div', { class: 'rc-duo-item', style: { '--i': i } }, el('p', { class: 'rc-duo-stat num' }, p.stat), present(p.label) && el('p', { class: 'rc-duo-label' }, p.label)))), body];
    case 'list':
      return [eyebrow, headline(), el('ol', { class: 'rc-list' }, s.list.map((it, i) =>
        el('li', { class: 'rc-list-item', style: { '--i': i } },
          el('span', { class: 'rc-list-num num' }, String(i + 1)),
          it.org ? (present(it.org.cover)
            ? el('span', { class: 'rc-thumb' }, el('img', { src: it.org.cover, alt: '', loading: 'lazy' }))
            : logoOrb(it.org, { shape: it.org.kind === 'club' ? 'circle' : 'square', size: 'node' })) : null,
          el('span', { class: 'rc-list-text' }, el('span', { class: 'rc-list-title' }, it.title), present(it.subtitle) && el('span', { class: 'rc-list-sub' }, it.subtitle)))))];
    case 'grid':
      return [eyebrow, headline(), el('ul', { class: 'rc-grid' }, s.list.map((it, i) =>
        el('li', { class: 'rc-grid-item', style: { '--i': i } }, el('span', { class: 'rc-grid-title num' }, it.title), present(it.subtitle) && el('span', { class: 'rc-grid-sub' }, it.subtitle))))];
    case 'chips':
      return [eyebrow, headline(), el('ul', { class: 'rc-chips' }, s.list.map((it, i) =>
        el('li', { class: `rc-chip${i === 0 ? ' is-top' : ''}`, style: { '--i': i } }, i === 0 && el('span', { class: 'rc-chip-crown', 'aria-hidden': 'true' }, '#1 '), it.title)))];
    case 'statement':
      return [eyebrow, headline('rc-statement'), body];
    case 'outro':
      return [eyebrow, headline('rc-title rc-title--sm'), body];
    default:
      return [eyebrow, headline(), body];
  }
}

/* ---------- Player ---------- */

export function openRecap({ onClose } = {}) {
  if (current) return;
  const slides = store.recap.slides.map(resolve).filter(Boolean);
  if (!slides.length) return;
  const per = Math.max(3, Number(store.recap.secondsPerSlide) || 6) * 1000;
  const auto = !reducedMotion();

  const overlay = openOverlay({ label: 'Recap', className: 'overlay--recap', scrimClose: false, onClose: () => { stop(); current = null; onClose?.(); } });
  current = overlay;

  const bars = el('div', { class: 'rc-bars', 'aria-hidden': 'true' }, slides.map(() => el('span', { class: 'rc-bar' }, el('span', { class: 'rc-bar-fill' }))));
  const stage = el('div', { class: 'rc-stage', 'aria-live': 'polite' });
  const pauseBtn = el('button', { class: 'icon-btn rc-pause', type: 'button', 'aria-label': 'Pause', html: icon('pause', { size: 20 }) });
  const card = el('div', { class: 'rc-card', tabindex: '-1', autofocus: true },
    bars,
    el('div', { class: 'rc-top' },
      el('span', { class: 'rc-brand' }, store.recap.title ?? 'Recap'),
      el('span', { class: 'rc-controls' }, auto && pauseBtn,
        el('button', { class: 'icon-btn rc-close', type: 'button', 'aria-label': 'Close recap', html: icon('close', { size: 20 }), onClick: () => overlay.close() }))),
    stage,
    el('button', { class: 'rc-zone rc-zone--prev', type: 'button', 'aria-label': 'Previous slide', onClick: () => go(i - 1) }),
    el('button', { class: 'rc-zone rc-zone--next', type: 'button', 'aria-label': 'Next slide', onClick: () => go(i + 1) }));
  overlay.root.append(card);

  let i = 0, timer = null, started = 0, elapsed = 0, paused = false;

  function show(n) {
    i = n;
    const s = slides[i];
    const [c1, c2] = Array.isArray(s.bg) && s.bg.length >= 2 ? s.bg : ['#4F7CFF', '#0B0B0F'];
    card.style.setProperty('--c1', c1);
    card.style.setProperty('--c2', c2);
    card.dataset.layout = s.layout;
    // A page from the booklet: the track number, a CD printed in this slide's color, then the content.
    const content = el('div', { class: `rc-slide rc-slide--${s.layout}` },
      el('span', { class: 'rc-disc', 'aria-hidden': 'true' }, el('span', { class: 'rc-disc-label' })),
      el('span', { class: 'rc-track', 'aria-hidden': 'true' }, `Track ${String(i + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`),
      el('div', { class: 'rc-content' }, slideBody(s)));
    if (s.layout === 'outro') content.querySelector('.rc-content').append(outroActions());
    stage.replaceChildren(content);
    [...bars.children].forEach((b, k) => b.classList.toggle('is-done', k < i));
    [...bars.children].forEach((b, k) => b.classList.toggle('is-on', k === i));
    elapsed = 0;
    restart();
  }

  function outroActions() {
    const p = store.profile;
    const linkedIn = (p.contact?.links ?? []).find(l => l.type === 'linkedin');
    const email = (p.contact?.links ?? []).find(l => l.type === 'email');
    return el('div', { class: 'rc-actions' },
      email && el('a', { class: 'pill-btn pill-btn--solid', href: email.url }, 'Email James'),
      el('button', { class: 'pill-btn', type: 'button', onClick: () => { presetSection('experience'); overlay.close(); navigate(''); } }, 'Explore my experience'),
      linkedIn && el('a', { class: 'pill-btn', href: linkedIn.url, target: '_blank', rel: 'noopener' }, 'LinkedIn'),
      el('button', { class: 'pill-btn', type: 'button', onClick: () => show(0) }, 'Replay'));
  }

  function setFill(p) {
    const fill = bars.children[i]?.firstElementChild;
    if (fill) fill.style.transform = `scaleX(${p})`;
  }
  function tick() {
    if (!overlay.root.isConnected) return stop();
    const p = Math.min(1, (elapsed + (paused ? 0 : performance.now() - started)) / per);
    setFill(p);
    if (p >= 1) { if (i < slides.length - 1) go(i + 1); else { setFill(1); stop(); } return; }
    timer = requestAnimationFrame(tick);
  }
  function restart() {
    stop();
    setFill(0);
    if (!auto || paused || i === slides.length - 1) { if (i === slides.length - 1 || !auto) setFill(auto ? 0 : 1); return; }
    started = performance.now();
    timer = requestAnimationFrame(tick);
  }
  function stop() { if (timer) cancelAnimationFrame(timer); timer = null; }
  function go(n) { if (n < 0) n = 0; if (n >= slides.length) return overlay.close(); show(n); }
  function setPaused(v) {
    if (!auto || v === paused) return;
    if (v) { elapsed += performance.now() - started; stop(); }
    else if (i < slides.length - 1) { started = performance.now(); timer = requestAnimationFrame(tick); }
    paused = v;
    card.classList.toggle('is-paused', v);
    pauseBtn.innerHTML = icon(v ? 'play' : 'pause', { size: 20 });
    pauseBtn.setAttribute('aria-label', v ? 'Resume' : 'Pause');
  }
  pauseBtn.addEventListener('click', e => { e.stopPropagation(); setPaused(!paused); });

  // Press and hold anywhere on the slide pauses (like stories); release resumes.
  let holdTimer = null, held = false;
  card.addEventListener('pointerdown', e => {
    if (e.target.closest('.rc-top, .rc-actions')) return;
    held = false;
    holdTimer = setTimeout(() => { held = true; setPaused(true); }, 220);
  });
  const release = () => { clearTimeout(holdTimer); if (held) setPaused(false); };
  card.addEventListener('pointerup', release);
  card.addEventListener('pointercancel', release);
  card.addEventListener('click', e => { if (held && e.target.closest('.rc-zone')) { e.stopPropagation(); e.preventDefault(); held = false; } }, true);

  overlay.root.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
    else if (e.key === ' ' && !e.target.closest('a, button:not(.rc-zone)')) { e.preventDefault(); setPaused(!paused); }
  });

  show(0);

}

export function closeRecap(opts = { silent: true }) {
  if (!current) return;
  const c = current;
  current = null;
  c.close(opts);
}

export const isRecapOpen = () => !!current;
