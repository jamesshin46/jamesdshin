// Entry point: load content, render the header, and route between views.
//   #/ · #/index → the crate (js/crate.js)
//   #/org/{id} · #/about · #/contact → liner notes (js/liner.js)
//   #/recap · #/places/{id} → modals over the crate
//   #/owner → hidden owner view

import { loadAll, store, getOrg } from './data.js';
import { startRouter, onRoute, navigate, parseHash } from './router.js';
import { el, clear, present } from './utils.js';
import { renderCrate, setMode } from './crate.js';
import { renderLiner } from './liner.js';
import { initOwnerGesture, renderOwnerView } from './owner.js';
import { maybeShowWelcome } from './welcome.js';
import { isOwner, fetchFeatured } from './backend.js';
import { openRecap, closeRecap } from './recap.js';
import { openPlaces, closePlaces } from './places-map.js';
import { initSound } from './sound.js';
import { initShelfCode } from './shelf.js';
import { setReturn, hasReturn, setCameFrom } from './handoff.js';
import { maybeOnboard, openOnboarding } from './onboarding.js';

const view = document.getElementById('view');
const main = document.getElementById('main');

let currentPageKey = null;
let modalFromPage = false;

/* ---------- Header ---------- */

function renderHeader() {
  const p = store.profile;
  const brand = document.getElementById('brand-name');
  if (brand) brand.textContent = p.name ?? 'James Shin';

  // Top right: what James is up to now (content/now-playing.json) + the latest listener pick.
  const np = store.nowPlaying?.default ?? {};
  const slot = clear(document.getElementById('hdr-now'));
  if (present(np.title)) {
    const org = getOrg(np.orgId);
    slot.append(el(org ? 'a' : 'span', { class: 'now', ...(org ? { href: `#/org/${encodeURIComponent(org.id)}` } : {}) },
      el('span', { class: 'now-dot', 'aria-hidden': 'true' }),
      el('span', { class: 'now-txt' }, el('span', { class: 'mono' }, np.label ?? 'Now playing'), el('span', {}, np.title))));
  }
  fetchFeatured().then(f => {
    if (!f || !present(f.song)) return;
    slot.append(el('a', { class: 'now now--pick', href: '#/about' },
      el('span', { class: 'now-txt' }, el('span', { class: 'mono' }, 'Listener pick'), el('span', {}, [f.song, f.artist].filter(present).join(', ')))));
  }).catch(() => {});

  const thumb = document.getElementById('hdr-thumb');
  if (thumb && present(p.headshot)) thumb.append(el('img', { src: p.headshot, alt: '', loading: 'lazy' }));

  document.getElementById('skip-link')?.addEventListener('click', () => main.focus());
}

function markNav(name) {
  document.querySelectorAll('[data-nav]').forEach(n => {
    if (n.dataset.nav === name) n.setAttribute('aria-current', 'page');
    else n.removeAttribute('aria-current');
  });
}
function setActiveNav(route) {
  markNav(route.name === 'liner' ? route.id : route.name === 'home' ? 'home' : route.name);
  document.documentElement.dataset.view = route.name === 'home' ? 'crate' : route.name;
}

/* ---------- Routing ---------- */

let lastLiner = null;   // the album whose liner page is showing (so leaving it can close the case)

function renderPage(route) {
  // Leaving a liner page for the crate by any route (Back button, brand pill): the crate plays the case home.
  if (route.name === 'home' && lastLiner && !hasReturn()) setReturn(lastLiner);
  if (route.name === 'liner') setCameFrom(currentPageKey === 'home' ? (document.querySelector('.cr')?.dataset.mode ?? 'crate') : null);
  lastLiner = route.name === 'liner' ? route.id : null;
  clear(view);
  view.dataset.view = route.name;
  if (route.name === 'owner') renderOwnerView(view);
  else if (route.name === 'liner') renderLiner(view, route.id);
  else renderCrate(view, { mode: route.mode ?? 'crate', q: route.q ?? null });
  currentPageKey = route.key;
}

function leaveModal() {
  if (modalFromPage) history.back();
  else navigate('', { replace: true });
}

function handleRoute(route) {
  if (route.name === 'notfound') { navigate('', { replace: true }); return; }

  if (route.modal) {
    modalFromPage = currentPageKey !== null;
    if (!currentPageKey) renderPage({ name: 'home', mode: 'crate', key: 'home' });
    if (route.name === 'recap') { closePlaces(); openRecap({ onClose: leaveModal }); markNav('recap'); }   // the page behind keeps its view
    else { closeRecap(); openPlaces(route.category, { onClose: leaveModal }); }
    return;
  }

  closeRecap();
  closePlaces();

  // Crate ↔ index share one page, so the crate keeps its place.
  if (route.key === currentPageKey && route.name === 'home' && setMode(route.mode, route.q ?? null)) {
    setActiveNav(route);
    return;
  }
  if (route.key !== currentPageKey) {
    renderPage(route);
    main.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }
  setActiveNav(route);
}

/* ---------- Boot ---------- */

async function boot() {
  await loadAll();

  if (!store.loaded) {
    view.append(el('section', { class: 'ln-missing' },
      el('h1', {}, 'Couldn’t load the site content'),
      el('p', {}, 'If you opened index.html directly from your files, open it with VS Code Live Server instead (right-click index.html → Open with Live Server).')));
    return;
  }

  renderHeader();
  initSound(document.getElementById('hdr-snd'));
  initShelfCode(document.getElementById('hdr-thumb'));
  document.getElementById('hdr-help')?.addEventListener('click', () => openOnboarding());
  initOwnerGesture();
  onRoute(handleRoute);
  startRouter();

  // First visit: welcome popup (not on top of Recap/map deep links, and not for the owner).
  setTimeout(() => {
    if (parseHash().modal || isOwner()) return;
    if (!maybeOnboard()) maybeShowWelcome({ onDone: () => {} });
  }, 900);
}

boot();
