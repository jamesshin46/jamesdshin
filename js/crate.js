// Home (#/ and #/index): the crate.
//   Crate mode: every jewel case stands in one long isometric row. Scroll / drag / arrow keys
//   flip through it; the case in focus slides out of the row and its caption appears.
//   Click the case in focus (or press Enter) to open it.
//   Index mode: the same catalog as a searchable typographic tracklist (also the accessible view).
//   Filter pills (bottom right) and the divider cards narrow both views; the row closes the gaps.
//   Inside a section, click anywhere outside the albums (or its divider, or press Esc) to see everything.

import { store } from './data.js';
import { el, present, reducedMotion, normalizeText, debounce } from './utils.js';
import { icon } from './icons.js';
import { navigate } from './router.js';
import { openOverlay } from './modal.js';
import { openVideo } from './player.js';
import { catalog, GROUPS, counts } from './catalog.js';
import { jewelCase, coverArt, noDash } from './cover-art.js';
import { setHandoff, T, takeReturn } from './handoff.js';
import { sfx } from './sound.js';
import { setAlbumTint } from './fx.js';
import { noteBoard } from './board.js';

/* Remembered between visits to the home view (e.g. back from a liner page). */
const memory = { key: null, filter: 'all', q: '' };

/* Geometry (CSS px at scale 1; matches --jc-w / --jc-h / --jc-d in crate.css). */
const W = 250, H = 222;
const GAP = 66;          // spacing between cases along the row
const SPREAD = 150;      // extra air opened up around the case in focus
const PULL_X = 150, PULL_Z = 60, LIFT = 18, TURN = 14, DROP = 260;
const HOVER_LIFT = 14;   // a case under the pointer rises a little, so you can see which one you'll get
const CAM_X = -20, CAM_Y = -34;
// Screen-right in the crate's rotated world: x along cos(CAM_Y), z along sin(CAM_Y), so depth stays put.
const SHIFT_X = Math.cos(CAM_Y * Math.PI / 180), SHIFT_Z = Math.sin(-CAM_Y * Math.PI / 180);

let S = null; // live state of the mounted crate

/* ---------- Opening an item ---------- */

function openInfo(item) {
  const it = item.interest;
  const o = openOverlay({ label: it.label, className: 'overlay--card overlay--note' });
  o.root.append(el('div', { class: 'note-card', style: { '--c': item.color } },
    el('button', { class: 'note-close', type: 'button', 'aria-label': 'Close', html: icon('close', { size: 20 }), onClick: () => o.close() }),
    el('span', { class: 'note-emoji', 'aria-hidden': 'true' }, it.emoji ?? '✦'),
    el('p', { class: 'mono' }, `No. ${item.no} · Off the record`),
    el('h2', { class: 'note-title' }, it.label),
    el('p', { class: 'note-body' }, noDash(it.detail))));
}

/** Open the crate on a section next time it renders (used by Recap's "Explore my experience"). */
export function presetSection(group) {
  memory.key = null;
  if (S?.root?.isConnected && S.setFilter) S.setFilter(group);   // the crate is already on screen
  else memory.filter = group;
}

export function openItem(item) {
  memory.key = item.key;
  if (item.href) { location.hash = item.href; return; }
  if (item.kind === 'cover') { openVideo(item.cover); return; }
  if (item.kind === 'interest') {
    if (item.interest.type === 'map') navigate(`places/${encodeURIComponent(item.interest.placesCategory)}`);
    else openInfo(item);
  }
}

const actionLabel = item =>
  item.href ? 'Open the liner notes'
    : item.kind === 'cover' ? 'Play the cover'
    : item.interest?.type === 'map' ? 'Open the map'
    : 'Read the note';

/* ---------- View ---------- */

export function renderCrate(view, { mode = 'crate', q = null } = {}) {
  const { items } = catalog();
  if (q != null) memory.q = q;
  const n = counts();

  const world = el('div', { class: 'cr-world' });
  const stage = el('div', { class: 'cr-stage', role: 'group', 'aria-roledescription': 'crate', 'aria-label': 'The crate: every project as a CD. Use the arrow keys to flip through, Enter to open.' }, world);

  const cases = items.map((item, i) => {
    const node = jewelCase(item, {
      tag: item.href ? 'a' : 'button',
      attrs: {
        class: 'cr-case',
        ...(item.href ? { href: item.href } : { type: 'button' }),
        tabindex: '-1',
        'aria-label': `${item.no}. ${item.title}${item.sub ? `, ${noDash(item.sub)}` : ''}. ${item.kindLabel}`,
        dataset: { i }
      }
    });
    world.append(node);
    return { item, node, i, cur: i, tgt: i, out: 0, outT: 0 };
  });

  /* Divider cards between the crate's sections, record-store style. Clicking one narrows the crate to
     that section; inside a section its divider stands at the front, and clicking it again lets go. */
  const SECTION = it => ({ about: 'About', experience: 'Experience', club: 'Clubs', education: 'Education' })[it.kind] ?? 'Off the record';
  const yearsOf = list => {
    const ys = list.flatMap(it => (it.org?.roles ?? []).flatMap(r => [r.start, r.end]).map(v => /present/i.test(v ?? '') ? new Date().getFullYear() : parseInt(v, 10)).filter(Number.isFinite));
    return ys.length ? (Math.min(...ys) === Math.max(...ys) ? String(Math.min(...ys)) : `${Math.min(...ys)}–${Math.max(...ys)}`) : '';
  };
  const dividers = [];
  {
    items.forEach((it, i) => {
      if (i === 0 || SECTION(it) === SECTION(items[i - 1])) return;   // the About case opens the crate on its own
      const label = SECTION(it);
      const members = items.filter(x => SECTION(x) === label);
      const n = dividers.length;
      const group = { Experience: 'experience', Clubs: 'club', Education: 'education' }[label] ?? 'extra';
      const node = el('span', { class: 'dv', 'aria-hidden': 'true', dataset: { group }, style: { '--tab': `${[5, 24, 44, 58][n % 4]}%`, '--c': members[0].color } },
        el('span', { class: 'dv-f dv-front' },
          el('span', { class: 'dv-tab' }, el('b', {}, label), el('i', {}, String(members.length).padStart(2, '0'))),
          el('span', { class: 'dv-band' },
            el('span', { class: 'dv-no' }, String(n + 1).padStart(2, '0')),
            el('span', { class: 'dv-years' }, yearsOf(members)))),
        el('span', { class: 'dv-f dv-back' }),
        el('span', { class: 'dv-f dv-edge' }));
      world.append(node);
      dividers.push({ node, i, group, home: i - 0.84, cur: i - 0.84, out: 0 });   // tucked just behind the previous case, like a real divider
    });
  }

  /* Caption */
  const cap = {
    no: el('span', { class: 'mono' }),
    kind: el('span', { class: 'mono cr-cap-kind' }),
    title: el('h2', { class: 'cr-cap-title' }),
    sub: el('p', { class: 'cr-cap-sub' }),
    meta: el('p', { class: 'mono cr-cap-meta' }),
    btn: el('button', { class: 'cr-open', type: 'button' })
  };
  const caption = el('div', { class: 'cr-caption', 'aria-live': 'polite' },
    el('div', { class: 'cr-cap-row' }, cap.no, cap.kind), cap.title, cap.sub, cap.meta, cap.btn);

  /* Index */
  const search = el('input', {
    class: 'ix-search', type: 'search', placeholder: 'Search the crate: a company, a skill, a song…',
    'aria-label': 'Search the crate', value: memory.q, autocomplete: 'off'
  });
  const list = el('ol', { class: 'ix-list' });
  const empty = el('p', { class: 'ix-empty', hidden: true }, 'Nothing in the crate matches that yet.');
  const rows = items.map(item => {
    const row = el('li', { class: 'ix-item', style: { '--c': item.color } },
      el(item.href ? 'a' : 'button', {
        class: 'ix-row', ...(item.href ? { href: item.href } : { type: 'button' }),
        onClick: e => { e.preventDefault(); openItem(item); }
      },
        el('span', { class: 'ix-no mono' }, item.no),
        el('span', { class: 'ix-thumb', 'aria-hidden': 'true' }, coverArt(item)),
        el('span', { class: 'ix-title' }, item.title),
        el('span', { class: 'ix-sub' }, noDash(item.sub ?? '')),
        el('span', { class: 'ix-kind mono' }, item.kindLabel),
        el('span', { class: 'ix-year mono' }, item.meta ?? item.year ?? '')));
    list.append(row);
    return { item, row };
  });
  const index = el('section', { class: 'cr-index', 'aria-label': 'Index' },
    el('div', { class: 'ix-head' },
      el('h2', { class: 'ix-h' }, 'Index'),
      el('label', { class: 'ix-search-wrap' }, el('span', { html: icon('search', { size: 18 }), 'aria-hidden': 'true' }), search)),
    el('div', { class: 'ix-cols mono', 'aria-hidden': 'true' },
      el('span', {}, 'No.'), el('span'), el('span', {}, 'Title'), el('span', {}, 'Role'), el('span', {}, 'Type'), el('span', {}, 'Dates')),
    empty, list);

  /* Filters + mode toggle */
  const filters = el('div', { class: 'cr-filters', role: 'group', 'aria-label': 'Filter the crate' },
    GROUPS.filter(g => g.id === 'all' || n[g.id] > 0).map(g => el('button', {
      class: 'pill cr-filter', type: 'button', dataset: { f: g.id }, 'aria-pressed': String(memory.filter === g.id),
      onClick: () => setFilter(g.id)
    }, g.label, el('sup', { class: 'mono' }, String(n[g.id])))));
  const modes = el('div', { class: 'cr-modes', role: 'group', 'aria-label': 'View' },
    el('a', { class: 'pill', href: '#/', dataset: { m: 'crate' } }, 'Crate'),
    el('a', { class: 'pill', href: '#/index', dataset: { m: 'index' } }, 'Index'));
  const coarse = matchMedia('(pointer: coarse)').matches;
  const hint = el('p', { class: 'cr-hint mono', 'aria-hidden': 'true' });
  const hintText = f => {
    if (f === 'all') return coarse ? 'Swipe to flip · Tap to open' : 'Scroll to flip · Click to open';
    const label = GROUPS.find(g => g.id === f)?.label ?? 'This section';
    return coarse ? `${label} only · Tap outside to see everything` : `${label} only · Click outside or press Esc to see everything`;
  };

  const root = el('section', { class: 'cr', dataset: { mode } },
    el('h1', { class: 'sr-only' }, `${store.profile.name ?? 'James Shin'}: the discography`),
    stage, caption, index, hint, modes, filters, noteBoard());
  view.append(root);

  /* ---------- State + engine ---------- */

  const rm = reducedMotion();
  const ret = takeReturn();
  if (ret && items.some(x => x.key === ret.key)) memory.key = ret.key;   // come back to the album you just closed
  const start = Math.max(0, items.findIndex(x => x.key === memory.key));
  S = { root, stage, world, cases, focus: start, target: start, raf: 0, last: 0, scale: 1, visible: [], opening: null, shown: null };

  const visible = () => cases.filter(c => c.outT === 0);
  const focusIdx = () => Math.round(S.target);
  const focusedCase = () => S.visible[Math.max(0, Math.min(S.visible.length - 1, focusIdx()))];

  function measure() {
    const r = stage.getBoundingClientRect();
    const narrow = r.width < 700;
    S.narrow = narrow;
    S.scale = narrow ? Math.min(0.78, r.width / 470) : r.width < 1100 ? Math.min(0.85, r.height / 1050) : Math.max(0.62, Math.min(1.15, Math.min(r.width / 1500, r.height / 820) * 1.05));
    S.cx = narrow ? r.width * 0.36 : r.width < 1100 ? r.width * 0.5 : r.width * 0.56;
    S.cy = narrow ? r.height * 0.56 : r.width < 1100 ? r.height * 0.56 : r.height * 0.5;
    // Phones: the crate sits left of centre, so the case facing the viewer would land half off the
    // left edge. Slide it sideways (in screen space) so it opens, and comes home, fully on screen.
    S.openShift = narrow ? (r.width / 2 - S.cx) / (S.scale * 1.07) + 147 : 0;
  }

  function relayout() {
    const f = memory.filter;
    let k = 0;
    cases.forEach(c => {
      const on = f === 'all' || c.item.group === f;
      c.outT = on ? 0 : 1;
      if (on) c.tgt = k++;
    });
    S.visible = visible();
    // keep the same case in focus when possible
    const keep = S.visible.findIndex(c => c.item.key === memory.key);
    S.target = keep >= 0 ? keep : 0;   // a new section starts at its first album
    if (S.target < 0) S.target = 0;
    rows.forEach(({ item, row }) => (row.hidden = !(f === 'all' || item.group === f) || !matches(item)));
    empty.hidden = rows.some(r => !r.row.hidden);
    filters.querySelectorAll('.cr-filter').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === f)));
    root.classList.toggle('is-filtered', f !== 'all');
    hint.textContent = hintText(f);
    kick();
  }

  function setFilter(f) {
    memory.filter = f;
    relayout();
  }
  S.setFilter = setFilter;

  const matches = item => {
    const q = normalizeText(memory.q).trim();
    if (!q) return true;
    const hay = normalizeText(item.haystack);
    return q.split(/\s+/).every(w => hay.includes(w));
  };
  search.addEventListener('input', debounce(() => { memory.q = search.value; relayout(); }, 80));

  function setTarget(v, { snap = true } = {}) {
    const max = Math.max(0, S.visible.length - 1);
    S.target = Math.max(0, Math.min(max, snap ? Math.round(v) : v));
    kick();
  }

  function updateCaption() {
    const c = focusedCase();
    if (!c) return;
    if (c === S.shown) return;
    if (S.shown) sfx.tick();
    S.shown = c;
    setAlbumTint(c.item.color);
    const it = c.item;
    memory.key = it.key;
    caption.style.setProperty('--c', it.color);
    cap.no.textContent = `No. ${it.no} / ${String(items.length).padStart(2, '0')}`;
    cap.kind.textContent = it.kindLabel;
    cap.title.textContent = it.title;
    cap.title.dataset.len = it.title.length > 22 ? 'xl' : it.title.length > 13 ? 'l' : '';
    cap.sub.textContent = noDash(it.sub ?? '');
    cap.sub.hidden = !present(it.sub);
    cap.meta.textContent = noDash(it.meta ?? '');
    cap.meta.hidden = !present(it.meta);
    cap.btn.replaceChildren(actionLabel(it), el('span', { class: 'cr-open-arrow', html: icon('chevronRight', { size: 16 }) }));
    caption.classList.remove('is-swap');
    void caption.offsetWidth;
    if (!rm) caption.classList.add('is-swap');
    // roving tabindex: only the case in focus is tabbable
    cases.forEach(x => x.node.setAttribute('tabindex', x === c ? '0' : '-1'));
    cases.forEach(x => x.node.classList.toggle('is-focus', x === c));
    if (stage.contains(document.activeElement) && document.activeElement !== c.node) c.node.focus({ preventScroll: true });
  }
  cap.btn.addEventListener('click', () => { const c = focusedCase(); if (c) open(c); });

  function frame(now) {
    S.raf = 0;
    if (!root.isConnected) return;
    const dt = Math.min(0.05, (now - (S.last || now)) / 1000) || 0.016;
    S.last = now;
    const kF = rm ? 1 : 1 - Math.exp(-dt * 11);
    const kS = rm ? 1 : 1 - Math.exp(-dt * 8);
    S.focus += (S.target - S.focus) * kF;
    let moving = Math.abs(S.target - S.focus) > 0.0005;

    world.style.transform = `translate3d(${S.cx}px, ${S.cy}px, 0) scale(${S.scale}) rotateX(${CAM_X}deg) rotateY(${CAM_Y}deg)`;

    for (const c of cases) {
      c.cur += (c.tgt - c.cur) * kS;
      c.out += (c.outT - c.out) * kS;
      const hovT = S.hover === c && !S.opening ? 1 : 0;
      c.hov = (c.hov ?? 0) + (hovT - (c.hov ?? 0)) * kF;
      if (Math.abs(c.tgt - c.cur) > 0.001 || Math.abs(c.outT - c.out) > 0.001 || Math.abs(hovT - c.hov) > 0.002) moving = true;
      const d = c.cur - S.focus;
      const spread = SPREAD * Math.tanh(d * 1.1);
      let p = Math.max(0, 1 - Math.abs(d));
      p = p * p * (3 - 2 * p);
      if (c.out > 0.5) p = 0;
      let x = p * PULL_X, y = -p * LIFT + c.out * DROP - c.hov * HOVER_LIFT * (1 - p), z = -(d * GAP + spread) + p * PULL_Z, ry = p * TURN, rx = 0, s = 1;
      if (S.opening && S.opening.c === c) {
        const o = S.opening.k;
        x = x * (1 - o); y = y * (1 - o) - o * 10; z = z * (1 - o) + o * 260;
        if (S.openShift) { x += o * S.openShift * SHIFT_X; z -= o * S.openShift * SHIFT_Z; }
        ry = ry * (1 - o) - CAM_Y * o; rx = -CAM_X * o; s = 1 + o * 0.15;
      }
      let fade = Math.max(0, Math.min(1, (Math.abs(d) - 15) / 4));
      // While a case comes out toward the viewer (or goes back), the cases standing in front of it
      // step aside: it would otherwise pass straight through them (a white wedge across its cover).
      if (S.opening && S.opening.c !== c && c.cur < S.opening.c.cur) {
        const g = Math.min(1, S.opening.k * 3);
        fade = Math.max(fade, g * g * (3 - 2 * g));
      }
      c.node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) scale(${s})`;
      c.node.style.opacity = String(Math.max(0, (1 - c.out) * (1 - fade)).toFixed(3));
      c.node.style.visibility = c.out > 0.98 || fade >= 1 ? 'hidden' : '';
    }
    // Dividers: in the whole crate each stands just before its section; inside a section only that
    // section's divider stays, at the front of the row (the way back out).
    const f = memory.filter;
    const active = f === 'all' ? null : dividers.find(dv => dv.group === f);
    for (const dv of dividers) {
      const tgt = active === dv ? -0.84 : dv.home;
      const outT = S.opening || (f !== 'all' && active !== dv) ? 1 : 0;
      dv.cur += (tgt - dv.cur) * kS;
      dv.out += (outT - dv.out) * kS;
      if (Math.abs(tgt - dv.cur) > 0.001 || Math.abs(outT - dv.out) > 0.001) moving = true;
      const d = dv.cur - S.focus;
      const z = -(d * GAP + SPREAD * Math.tanh(d * 1.1));
      dv.node.classList.toggle('is-off', outT === 1);
      dv.node.classList.toggle('is-active', active === dv);
      // The divider standing right in front of the album in focus would swallow clicks meant for
      // that album; only its tab stays clickable there.
      dv.node.classList.toggle('is-near', d > -1.5 && d < 0);
      dv.node.style.transform = `translate3d(0px, ${(dv.out * DROP).toFixed(1)}px, ${z.toFixed(1)}px)`;
      dv.node.style.opacity = String(Math.max(0, (1 - dv.out) * (1 - Math.max(0, Math.min(1, (Math.abs(d) - 15) / 4)))).toFixed(3));
    }
    updateCaption();
    if (moving || S.opening) kick();
  }
  function kick() { if (!S.raf) S.raf = requestAnimationFrame(frame); }
  S.kick = kick;

  function open(c) {
    if (S.opening) return;
    const it = c.item;
    if (!it.href || rm) { openItem(it); return; }
    memory.key = it.key;
    root.classList.add('is-opening');
    S.opening = { c, k: 0 };
    sfx.open();
    // Ease in-out: the case turns to face the viewer and comes to rest; the liner page starts
    // from rest at exactly that pose, so velocity is continuous (zero) across the route change.
    const t0 = performance.now(), dur = T(400);
    const step = now => {
      if (!root.isConnected) return;
      const t = Math.min(1, (now - t0) / dur);
      S.opening.k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      frame(now);
      if (t < 1) { requestAnimationFrame(step); return; }
      const front = c.node.querySelector('.jc-front');
      if (front) setHandoff(it.key, front.getBoundingClientRect());
      openItem(it);
    };
    requestAnimationFrame(step);
  }

  /* ---------- Input ---------- */

  let snapTimer = 0;
  stage.addEventListener('wheel', e => {
    if (root.dataset.mode !== 'crate' || S.opening) return;
    e.preventDefault();
    const dy = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    const unit = e.deltaMode === 1 ? 16 : 1;
    setTarget(S.target + (dy * unit) / 180, { snap: false });
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => setTarget(S.target), 140);
  }, { passive: false });

  // Drag along the row (down-left pulls the far end closer).
  let drag = null, suppressClick = false;
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0 || root.dataset.mode !== 'crate') return;
    drag = { x: e.clientX, y: e.clientY, t: S.target, moved: false, id: e.pointerId };
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 7) return;
    if (!drag.moved) { drag.moved = true; stage.setPointerCapture?.(e.pointerId); stage.classList.add('is-dragging'); }
    const along = (-dx * 0.75 + dy * 0.66);
    setTarget(drag.t + along / (GAP * 1.6 * S.scale), { snap: false });
  });
  const endDrag = e => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (drag.moved) { suppressClick = true; setTimeout(() => (suppressClick = false), 0); setTarget(S.target); }
    stage.classList.remove('is-dragging');
    drag = null;
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  // Hover: the case under the pointer lifts slightly (mouse only; touch has no hover).
  stage.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || drag?.moved) return;
    const n = e.target.closest?.('.cr-case');
    const h = n ? cases[+n.dataset.i] : null;
    if (h !== S.hover) { S.hover = h; kick(); }
  });
  stage.addEventListener('pointerleave', () => { if (S.hover) { S.hover = null; kick(); } });

  stage.addEventListener('click', e => {
    const dvNode = e.target.closest('.dv');
    if (dvNode) {
      if (suppressClick) return;
      if (dvNode.classList.contains('is-active')) { setFilter('all'); return; }   // the way back out
      const dv = dividers.find(d => d.node === dvNode);
      if (dv) memory.key = items[dv.i].key;   // open on the album standing right behind this divider
      setFilter(dv?.group ?? dvNode.dataset.group);
      return;
    }
    const node = e.target.closest('.cr-case');
    if (!node) return;   // empty space: handled below (leaves a section)
    e.preventDefault();
    if (suppressClick || S.opening) return;
    const c = cases[+node.dataset.i];
    const vi = S.visible.indexOf(c);
    if (vi < 0) return;
    if (vi === focusIdx()) open(c);
    else setTarget(vi);
  });

  // Inside a section, a click anywhere that isn't an album or a control steps back out to the whole crate.
  root.addEventListener('click', e => {
    if (memory.filter === 'all' || root.dataset.mode !== 'crate' || suppressClick || S.opening) return;
    if (e.target.closest('a, button, input, label, .cr-case, .dv, .nb, .cr-index')) return;
    setFilter('all');
  });
  const onEsc = e => {
    if (!root.isConnected) { window.removeEventListener('keydown', onEsc); return; }
    if (e.key !== 'Escape' || e.defaultPrevented || memory.filter === 'all' || root.dataset.mode !== 'crate') return;
    if (document.documentElement.classList.contains('has-overlay') || e.target.closest?.('input, textarea')) return;
    setFilter('all');
  };
  window.addEventListener('keydown', onEsc);

  stage.addEventListener('keydown', e => {
    if (S.opening) return;
    const k = e.key;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[k];
    if (step) { e.preventDefault(); setTarget(focusIdx() + step); }
    else if (k === 'Home') { e.preventDefault(); setTarget(0); }
    else if (k === 'End') { e.preventDefault(); setTarget(S.visible.length - 1); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); const c = focusedCase(); if (c) open(c); }
  });

  const onResize = debounce(() => { if (!root.isConnected) { window.removeEventListener('resize', onResize); return; } measure(); kick(); }, 60);
  window.addEventListener('resize', onResize);

  S.dividers = dividers;
  measure();
  relayout();
  S.focus = S.target;   // no fly-in on return; first paint lands in place
  // Dividers start where they belong too (no drifting in from the whole-crate layout).
  {
    const active = memory.filter === 'all' ? null : dividers.find(dv => dv.group === memory.filter);
    dividers.forEach(dv => { dv.cur = active === dv ? -0.84 : dv.home; dv.out = memory.filter !== 'all' && active !== dv ? 1 : 0; });
  }
  setMode(mode);
  if (ret && !rm && mode === 'crate') returnHome(ret.key);
  else if (!rm && !memory.key) intro();
}

/* Back from a liner page: the case starts facing the viewer (where the liner left it) and eases
   back into its slot while the rest of the crate fades in. The opening, reversed. */
function returnHome(key) {
  const c = S.cases.find(x => x.item.key === key && x.outT === 0);
  if (!c) return;
  S.root.classList.add('is-returning');
  S.opening = { c, k: 1 };
  S.dividers?.forEach(dv => (dv.out = 1));   // dividers stay down until the case is home
  const t0 = performance.now(), dur = T(560);
  const step = now => {
    if (!S?.root.isConnected) return;
    const t = Math.min(1, (now - t0) / dur);
    S.opening.k = 1 - (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    S.kick();
    if (t < 1) { requestAnimationFrame(step); return; }
    S.opening = null;
    S.kick();
    setTimeout(() => S?.root.classList.remove('is-returning'), T(500));
  };
  requestAnimationFrame(step);
}

/* First visit: the crate slides in from the far end. */
function intro() {
  S.focus = Math.min(S.visible.length - 1, 9);
  S.target = 0;
  S.root.classList.add('is-intro');
  setTimeout(() => S?.root.classList.remove('is-intro'), 900);
}

/** Switch crate ↔ index without re-rendering (keeps the crate's position). */
export function setMode(mode, q = null) {
  if (!S || !S.root.isConnected) return false;
  S.root.dataset.mode = mode;
  S.root.querySelectorAll('.cr-modes [data-m]').forEach(a => {
    if (a.dataset.m === mode) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const search = S.root.querySelector('.ix-search');
  if (q != null && search) { search.value = q; memory.q = q; search.dispatchEvent(new Event('input')); }
  S.root.querySelector('.cr-index').inert = mode !== 'index';
  S.stage.inert = mode !== 'crate';
  S.root.querySelector('.cr-caption').inert = mode !== 'crate';
  if (mode === 'crate') S.stage.querySelector('.cr-case[tabindex="0"]');
  return true;
}
