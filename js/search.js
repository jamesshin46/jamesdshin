// Search: finds experiences, clubs, schools, chapters, places, videos, and interests related to a query.
// e.g. "product" → every page whose roles, skills, description, or chapters mention product.

import { navigate } from './router.js';
import { store, allOrgs } from './data.js';
import { el, debounce, present, normalizeText } from './utils.js';
import { icon as svg } from './icons.js';
import { logoOrb, orgDatesLabel } from './orgs.js';
import { playChapter, openVideo } from './player.js';
import { setPendingPlace } from './places-map.js';

const KIND = { experience: 'Experience', club: 'Club & community', education: 'Education' };
const BROWSE = [
  { q: 'product', label: 'Product', color: '#4F7CFF' },
  { q: 'strategy', label: 'Strategy', color: '#E2563B' },
  { q: 'data', label: 'Data', color: '#2FB6C9' },
  { q: 'finance', label: 'Finance', color: '#C9A227' },
  { q: 'leadership', label: 'Leadership', color: '#8E6CCB' },
  { q: 'partnerships', label: 'Partnerships', color: '#3DDC97' },
  { q: 'dance', label: 'Dance', color: '#E0457B' },
  { q: 'sustainability', label: 'Sustainability', color: '#4CAF7A' },
  { q: 'matcha', label: 'Cafés', color: '#B07A4F' },
  { q: 'korean', label: 'Asian cuisine', color: '#D9534F' }
];

/* ---------- Index ---------- */

let index = null;
const norm = s => normalizeText(String(s ?? ''));
const join = arr => (arr ?? []).filter(present).join(' · ');

function buildIndex() {
  const docs = [];
  allOrgs().forEach(o => {
    docs.push({
      type: 'org', org: o, title: o.name,
      fields: [
        [o.name, 10], [join(o.roles.map(r => r.title)), 6], [join(o.skills), 6], [o.tagline, 4], [o.blurb, 4], [o.phrase, 4],
        [o.about, 3], [join(o.chapters.map(c => c.title)), 3], [join(o.chapters.map(c => c.summary)), 2],
        [join((o.collabs ?? []).map(c => c.name)), 3], [o.campaign?.title, 3], [o.location, 1]
      ]
    });
    o.chapters.forEach(c => docs.push({
      type: 'chapter', org: o, chapter: c, title: c.title,
      fields: [[c.title, 8], [c.subtitle, 4], [join(c.skills), 5], [c.summary, 3], [join(c.story), 1], [o.name, 2]]
    }));
  });
  (store.places?.places ?? []).forEach(p => {
    const cat = store.places.categories.find(c => c.id === p.category);
    docs.push({ type: 'place', place: p, cat, title: p.name,
      fields: [[p.name, 10], [p.cuisine, 5], [p.neighborhood, 3], [cat?.label, 2], [p.note, 2]] });
  });
  (store.covers ?? []).forEach(c => docs.push({ type: 'video', cover: c, title: c.title,
    fields: [[c.title, 8], [c.subtitle, 3], [c.channel ?? c.crew, 4], ['dance cover k-pop choreography', 2]] }));
  (store.interests ?? []).forEach(i => docs.push({ type: 'interest', interest: i, title: i.label,
    fields: [[i.label, 8], [i.caption, 3], [i.detail, 2]] }));
  return docs.map(d => ({ ...d, normFields: d.fields.filter(([t]) => present(t)).map(([t, w]) => [t, norm(t), w]) }));
}

function search(q) {
  index ??= buildIndex();
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  // Short terms match as prefixes (typing "da" finds "data"); full words also match common
  // endings ("dance" → "dancer", "product" → "products") but not unrelated words ("production").
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = terms.map(t => t.length < 4
    ? new RegExp(`(^|[^a-z0-9])${esc(t)}`)
    : new RegExp(`(^|[^a-z0-9])${esc(t)}(s|es|r|rs|er|ers|d|ed|ing|ment|ments)?(?![a-z0-9])`));
  const hits = [];
  for (const d of index) {
    let score = 0, ok = true, snippet = null;
    for (const [ti] of terms.entries()) {
      let best = 0;
      for (const [raw, n, w] of d.normFields) {
        if (!re[ti].test(n)) continue;
        if (w > best) best = w;
        if (!snippet && raw !== d.title) snippet = raw;
      }
      if (!best) { ok = false; break; }
      score += best;
    }
    if (ok) hits.push({ ...d, score, snippet });
  }
  return hits.sort((a, b) => b.score - a.score);
}

/* ---------- Rendering helpers ---------- */

function highlight(text, q) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  const src = String(text ?? '');
  const n = norm(src);
  if (n.length !== src.length || !terms.length) return [src];
  const marks = [];
  terms.forEach(t => {
    const rx = new RegExp(`(^|[^a-z0-9])(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${t.length < 4 ? '' : '(?:s|es|r|rs|er|ers|d|ed|ing|ment|ments)?(?![a-z0-9])'})`, 'g');
    let m; while ((m = rx.exec(n))) { const a = m.index + m[1].length; marks.push([a, a + m[2].length]); rx.lastIndex = a + Math.max(1, m[2].length); }
  });
  marks.sort((a, b) => a[0] - b[0]);
  const out = []; let pos = 0;
  for (const [a, b] of marks) { if (a < pos) continue; out.push(src.slice(pos, a), el('mark', {}, src.slice(a, b))); pos = b; }
  out.push(src.slice(pos));
  return out;
}

/** A short piece of the matched text, centered on the first hit. */
function snippetOf(text, q) {
  if (!present(text)) return null;
  const t = norm(q).split(/\s+/)[0];
  const at = norm(text).indexOf(t);
  if (text.length <= 110 || at < 0) return text.length > 140 ? text.slice(0, 137) + '…' : text;
  const start = Math.max(0, at - 40);
  return (start ? '…' : '') + text.slice(start, start + 120).trim() + '…';
}

function openHit(h) {
  switch (h.type) {
    case 'org': return navigate(`org/${encodeURIComponent(h.org.id)}`);
    case 'chapter': return playChapter(h.org.id, h.chapter.id);
    case 'place': setPendingPlace(h.place.id); return navigate(`places/${encodeURIComponent(h.place.category)}`);
    case 'video': return openVideo(h.cover);
    case 'interest':
      if (h.interest.type === 'map') return navigate(`places/${encodeURIComponent(h.interest.placesCategory)}`);
      navigate('');
      return requestAnimationFrame(() => document.querySelector('.fans')?.scrollIntoView({ behavior: 'smooth' }));
    default: return null;
  }
}

function art(h) {
  if (h.org) return logoOrb(h.org, { shape: h.org.kind === 'club' ? 'circle' : 'square', size: 'node' });
  if (h.type === 'video') return el('span', { class: 'sr-thumb' }, el('img', { src: `https://i.ytimg.com/vi/${encodeURIComponent(h.cover.youtubeId)}/mqdefault.jpg`, alt: '', loading: 'lazy' }));
  const emoji = h.type === 'place' ? (h.cat?.emoji ?? '📍') : (h.interest?.emoji ?? '✦');
  return el('span', { class: 'sr-emoji', 'aria-hidden': 'true' }, emoji);
}

function sub(h) {
  switch (h.type) {
    case 'org': return [KIND[h.org.kind], h.org.roles[0]?.title, orgDatesLabel(h.org)].filter(present).join(' · ');
    case 'chapter': return `Chapter · ${h.org.name}`;
    case 'place': return [h.cat?.label, Number.isFinite(h.place.score) ? `${h.place.score.toFixed(1)}/10` : null, h.place.neighborhood].filter(present).join(' · ');
    case 'video': return `Dance cover · ${h.cover.channel ?? h.cover.crew ?? ''}`;
    case 'interest': return 'Interest';
    default: return '';
  }
}

function row(h, q) {
  const snip = h.type === 'org' || h.type === 'chapter' ? snippetOf(h.type === 'chapter' ? h.chapter.summary : h.snippet, q) : null;
  return el('li', {},
    el('button', { class: 'sr-row', type: 'button', onClick: () => openHit(h) },
      art(h),
      el('span', { class: 'sr-text' },
        el('span', { class: 'sr-title' }, highlight(h.title, q)),
        el('span', { class: 'sr-sub' }, sub(h)),
        snip && el('span', { class: 'sr-snip' }, highlight(snip, q))),
      h.type === 'chapter' && el('span', { class: 'sr-go', html: svg('play', { size: 16 }) })));
}

function group(title, hits, q, limit = 8) {
  if (!hits.length) return null;
  return el('section', { class: 'sr-group' },
    el('h2', { class: 'sr-group-title' }, title, el('span', { class: 'sr-count num' }, String(hits.length))),
    el('ul', { class: 'sr-list' }, hits.slice(0, limit).map(h => row(h, q))));
}

function topCard(h, q) {
  return el('section', { class: 'sr-top' },
    el('h2', { class: 'sr-group-title' }, 'Top result'),
    el('button', { class: 'sr-top-card', type: 'button', onClick: () => openHit(h), style: { '--c': h.org?.color || 'var(--accent)' } },
      art(h),
      el('span', { class: 'sr-top-title' }, highlight(h.title, q)),
      el('span', { class: 'sr-sub' }, sub(h)),
      h.org && h.org.skills.length > 0 && el('span', { class: 'sr-top-skills' }, h.org.skills.slice(0, 4).map(s => el('span', {}, highlight(s, q))))));
}

function renderResults(box, q) {
  box.replaceChildren();
  q = q.trim();
  if (!q) {
    box.append(el('section', { class: 'sr-browse' },
      el('h2', { class: 'sr-group-title' }, 'Browse all'),
      el('ul', { class: 'sr-tiles' }, BROWSE.map(b => el('li', {},
        el('button', { class: 'sr-tile', type: 'button', style: { '--c': b.color }, onClick: () => navigate(`search?q=${encodeURIComponent(b.q)}`, { replace: true }) }, b.label))))));
    return;
  }
  const hits = search(q);
  if (!hits.length) {
    box.append(el('div', { class: 'sr-empty' },
      el('p', { class: 'sr-empty-title' }, `No results for "${q}"`),
      el('p', { class: 'muted' }, 'Try "product", "data", "dance", or "matcha".')));
    return;
  }
  const LABEL = { org: 'Experiences, clubs & schools', chapter: 'Chapters', place: 'Places', video: 'Dance covers', interest: 'Interests' };
  const orgs = hits.filter(h => h.type === 'org');
  const top = orgs[0] ?? hits[0];
  // Beside the top result: more of the same kind (orgs first). Everything shown there is skipped below.
  const sideType = orgs.length ? 'org' : top.type;
  const side = hits.filter(h => h.type === sideType && h !== top).slice(0, sideType === 'org' ? 6 : 4);
  const shown = new Set([top, ...side]);
  const rest = t => hits.filter(h => h.type === t && !shown.has(h));
  const sections = [
    el('div', { class: 'sr-head' }, topCard(top, q), group(LABEL[sideType], side, q, side.length) || false),
    ...['org', 'chapter', 'place', 'video', 'interest'].map(t => group(t === sideType ? `More ${LABEL[t].toLowerCase()}` : LABEL[t], rest(t), q, t === 'place' ? 10 : 8))
  ].filter(Boolean);
  box.append(...sections);
}

/* ---------- View ---------- */

export function renderSearchView(view, q = '') {
  const input = el('input', {
    class: 'search-input', type: 'search', id: 'search-input', value: q,
    placeholder: 'Search skills, roles, clubs, places…', 'aria-label': 'Search the portfolio', autocomplete: 'off'
  });
  const results = el('div', { class: 'sr-results', id: 'search-results', 'aria-live': 'polite' });
  const sync = debounce(() => {
    const v = input.value.trim();
    navigate(v ? `search?q=${encodeURIComponent(v)}` : 'search', { replace: true });
  }, 100);
  input.addEventListener('input', sync);

  view.append(
    el('div', { class: 'search-bar' }, el('span', { class: 'search-icon', html: svg('search') }), input),
    results);
  renderResults(results, q);
  requestAnimationFrame(() => input.focus({ preventScroll: true }));
}

/** Keep an existing input + results in sync without re-rendering the page (replace-navigations). */
export function updateSearchView(q) {
  const input = document.getElementById('search-input');
  if (input && input.value.trim() !== q) input.value = q;
  const box = document.getElementById('search-results');
  if (box) renderResults(box, q);
}

/** "/" focuses search from anywhere (unless typing in a field). */
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target;
  if (t.closest?.('input, textarea, select, [contenteditable="true"]') || document.documentElement.classList.contains('has-overlay')) return;
  e.preventDefault();
  const input = document.getElementById('search-input');
  if (input) input.focus();
  else navigate('search');
});
