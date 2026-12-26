// "Taste map": James's ranked cafés and Asian restaurants (scores out of 10, copied from his
// Beli lists into content/places.json) as a ranked chart beside a dark Leaflet map of score pins.
// Leaflet loads from a CDN only when the map is first opened.

import { store } from './data.js';
import { openOverlay } from './modal.js';
import { el, present, reducedMotion } from './utils.js';
import { icon } from './icons.js';

const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const NYC = [40.7306, -73.9866];

let current = null;
let leafletPromise = null;
let pendingPlace = null;

/** Search results call this before opening the map, so it opens focused on that place. */
export const setPendingPlace = id => { pendingPlace = id; };

export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    document.head.append(el('link', { rel: 'stylesheet', href: LEAFLET_CSS, crossorigin: '' }));
    const s = el('script', { src: LEAFLET_JS, crossorigin: '' });
    s.onload = () => resolve(window.L);
    s.onerror = () => { leafletPromise = null; reject(new Error('Leaflet failed to load')); };
    document.head.append(s);
  });
  return leafletPromise;
}

/* ---------- Data helpers ---------- */

export const num = v => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
export const hasScore = p => Number.isFinite(num(p.score));
export const hasPin = p => Number.isFinite(num(p.lat)) && Number.isFinite(num(p.lng));

/** Places in a category, best score first (unscored at the end, in file order). */
export function ranked(catId) {
  return store.places.places
    .filter(p => p.category === catId)
    .map((p, i) => ({ ...p, _i: i }))
    .sort((a, b) => (hasScore(b) - hasScore(a)) || (num(b.score) - num(a.score)) || (a._i - b._i));
}

/** Score tier → color band used by pins and rings. */
export function tier(score) {
  if (!Number.isFinite(score)) return 'none';
  if (score >= 9) return 'top';
  if (score >= 8) return 'high';
  if (score >= 6.5) return 'mid';
  return 'low';
}
export const fmtScore = s => (Number.isFinite(s) ? s.toFixed(1) : '–');

export function mapsUrl(p) {
  const q = [p.name, p.address || p.neighborhood || 'New York, NY'].filter(present).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

/* ---------- Overlay ---------- */

export function openPlaces(categoryId, { onClose } = {}) {
  if (current) closePlaces();
  const cats = store.places.categories;
  let cat = cats.find(c => c.id === categoryId) ?? cats[0];
  if (!cat) return;

  const overlay = openOverlay({ label: 'Taste map', className: 'overlay--card overlay--taste', onClose: () => { current = null; onClose?.(); } });
  current = overlay;

  const mapNode = el('div', { class: 'taste-map', role: 'region', 'aria-label': 'Map of ranked places' });
  const mapStatus = el('p', { class: 'taste-map-status' }, 'Loading map…');
  const title = el('h2', { class: 'taste-title' });
  const intro = el('p', { class: 'taste-intro' });
  const filterBar = el('div', { class: 'taste-filters', role: 'group', 'aria-label': 'Filter by type' });
  const chart = el('ol', { class: 'taste-chart' });
  const podium = el('ol', { class: 'taste-podium', 'aria-label': 'Top 3' });

  const tabs = el('div', { class: 'taste-tabs', role: 'tablist', 'aria-label': 'Category' }, cats.map(c =>
    el('button', { class: 'taste-tab', type: 'button', role: 'tab', dataset: { id: c.id }, onClick: () => switchTo(c.id) },
      el('span', { 'aria-hidden': 'true' }, c.emoji ?? ''), c.label)));

  overlay.root.append(el('div', { class: 'info-card taste-card' },
    el('button', { class: 'icon-btn info-close', type: 'button', 'aria-label': 'Close map', html: icon('close'), onClick: () => overlay.close() }),
    el('header', { class: 'taste-head' },
      el('p', { class: 'micro taste-kicker' }, 'Taste map'),
      tabs),
    el('div', { class: 'taste-body' },
      el('div', { class: 'taste-map-wrap' }, mapNode, mapStatus),
      el('div', { class: 'taste-side' },
        title, intro, filterBar,
        el('div', { class: 'taste-scroll' }, podium, chart),
        present(store.places.sourceNote) && el('p', { class: 'taste-source' }, store.places.sourceNote)))));

  let L = null, map = null, layer = null;
  const markers = new Map();
  let activeId = null;
  let filter = null;

  loadLeaflet().then(lib => {
    if (!mapNode.isConnected) return;
    L = lib;
    map = L.map(mapNode, { zoomControl: false, scrollWheelZoom: true, attributionControl: true }).setView(NYC, 13);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    // Esri light-gray canvas (matches the studio-grey site) (free, no key) + its label layer on top.
    const esri = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas';
    L.tileLayer(`${esri}/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, {
      maxZoom: 16, attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ'
    }).addTo(map);
    L.tileLayer(`${esri}/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 16 }).addTo(map);
    layer = L.layerGroup().addTo(map);
    const sizePins = () => mapNode.classList.toggle('is-far', map.getZoom() < 13);
    map.on('zoomend', sizePins);
    mapStatus.remove();
    drawPins(true);
    sizePins();
    if (pendingPlace) {
      const p = ranked(cat.id).find(x => x.id === pendingPlace);
      pendingPlace = null;
      if (p) setTimeout(() => focusPlace(p, { fromList: true }), 150);
    }
    requestAnimationFrame(() => map.invalidateSize());
  }).catch(() => { mapStatus.textContent = 'The map couldn’t load. The rankings are still listed here.'; });

  function visible() {
    const list = ranked(cat.id);
    return filter ? list.filter(p => p.tags.includes(filter)) : list;
  }

  function render() {
    tabs.querySelectorAll('.taste-tab').forEach(t => {
      const on = t.dataset.id === cat.id;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', String(on));
    });
    title.textContent = `${cat.label}, ranked`;
    intro.textContent = present(cat.intro) ? cat.intro : '';
    intro.hidden = !present(cat.intro);

    // Filter chips from the tags actually used in this category.
    const all = ranked(cat.id);
    const tags = [...new Set(all.flatMap(p => p.tags))];
    filterBar.replaceChildren();
    filterBar.hidden = tags.length < 2;
    if (tags.length >= 2) {
      const chip = (label, value) => el('button', {
        class: `taste-chip${filter === value ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(filter === value),
        onClick: () => { filter = value; render(); drawPins(true); }
      }, label);
      filterBar.append(chip('All', null), ...tags.map(t => chip(t, t)));
    }

    const list = visible();
    const scores = list.map(p => num(p.score)).filter(Number.isFinite);

    chart.replaceChildren();
    if (!list.length) {
      chart.append(el('li', { class: 'taste-empty' },
        el('span', { class: 'taste-empty-icon', 'aria-hidden': 'true' }, cat.emoji ?? '📍'),
        el('p', {}, 'Rankings coming soon.')));
      return;
    }
    const best = Math.max(...scores, 10);
    // Top 3 on a podium (2nd · 1st · 3rd), the rest as a ranked chart.
    podium.replaceChildren();
    const top = list.length >= 3 ? list.slice(0, 3) : [];
    podium.hidden = !top.length;
    [1, 0, 2].forEach(k => {
      const p = top[k];
      if (!p) return;
      const s = num(p.score);
      podium.append(el('li', { class: `taste-step step-${k + 1} tier-${tier(s)}`, dataset: { id: p.id } },
        el('button', { class: 'taste-step-btn', type: 'button', onClick: () => focusPlace(p, { fromList: true }) },
          el('span', { class: 'taste-step-rank num' }, String(k + 1)),
          el('span', { class: 'taste-step-score num', 'aria-label': `Score ${fmtScore(s)} out of 10` }, fmtScore(s)),
          el('span', { class: 'taste-step-name' }, p.name),
          present(p.neighborhood) && el('span', { class: 'taste-step-sub' }, p.neighborhood.split(',')[0]))));
    });
    list.forEach((p, i) => {
      if (i < top.length) return;
      const s = num(p.score);
      const row = el('li', { class: `taste-row tier-${tier(s)}${i < 3 ? ' is-podium' : ''}`, dataset: { id: p.id }, style: { '--i': i } },
        el('button', { class: 'taste-row-btn', type: 'button', onClick: () => focusPlace(p, { fromList: true }) },
          el('span', { class: 'taste-rank num' }, String(i + 1)),
          el('span', { class: 'taste-text' },
            el('span', { class: 'taste-name' }, p.name),
            el('span', { class: 'taste-sub' }, [p.neighborhood, ...p.tags].filter(present).join(' · '))),
          el('span', { class: 'taste-score', style: { '--pct': Number.isFinite(s) ? (s / best).toFixed(3) : 0 }, 'aria-label': Number.isFinite(s) ? `Score ${fmtScore(s)} out of 10` : 'Not scored' },
            el('span', { class: 'num' }, fmtScore(s)))));
      chart.append(row);
    });
    if (activeId) chart.querySelector(`[data-id="${CSS.escape(activeId)}"]`)?.classList.add('is-active');
  }

  function popupHtml(p) {
    const s = num(p.score);
    const box = el('div', { class: 'taste-pop' },
      el('div', { class: 'taste-pop-head' },
        el('span', { class: `taste-pop-score tier-${tier(s)} num` }, fmtScore(s)),
        el('div', {},
          el('p', { class: 'taste-pop-name' }, p.name),
          present(p.neighborhood) && el('p', { class: 'taste-pop-sub' }, p.neighborhood))),
      present(p.note) && el('p', { class: 'taste-pop-note' }, p.note),
      present(p.order) && el('p', { class: 'taste-pop-order' }, el('span', { class: 'micro' }, 'Order'), p.order),
      p.approxPin && el('p', { class: 'taste-pop-approx' }, 'Pin shows the neighborhood, not the exact spot.'),
      el('a', { class: 'taste-pop-link', href: mapsUrl(p), target: '_blank', rel: 'noopener' }, 'Open in Google Maps', el('span', { html: icon('external', { size: 13 }) })));
    return box;
  }

  function drawPins(fit) {
    if (!map) return;
    layer.clearLayers();
    markers.clear();
    const list = visible();
    list.forEach((p, i) => {
      if (!hasPin(p)) return;
      const s = num(p.score);
      const m = L.marker([num(p.lat), num(p.lng)], {
        title: p.name,
        riseOnHover: true,
        zIndexOffset: (list.length - i) * 10,
        icon: L.divIcon({
          className: 'taste-pin-wrap',
          html: `<span class="taste-pin tier-${tier(s)}${p.approxPin ? ' is-approx' : ''}"><b>${fmtScore(s)}</b></span>`,
          iconSize: [44, 52], iconAnchor: [22, 50], popupAnchor: [0, -46]
        })
      }).bindPopup(popupHtml(p), { className: 'taste-popup', closeButton: false, maxWidth: 260, autoPanPadding: [24, 24] });
      m.on('click', () => focusPlace(p, { fromMap: true }));
      m.addTo(layer);
      markers.set(p.id, m);
    });
    if (fit) {
      // Frame New York City: places elsewhere (Boston, NJ…) stay listed and pinned, just off-screen at first.
      const inNyc = ll => ll.lat > 40.49 && ll.lat < 40.92 && ll.lng > -74.27 && ll.lng < -73.68;
      const pts = [...markers.values()].map(m => m.getLatLng()).filter(inNyc);
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 15, animate: false });
      else if (pts.length === 1) map.setView(pts[0], 15, { animate: false });
      else map.setView(NYC, 13, { animate: false });
    }
  }

  function focusPlace(p, { fromList = false } = {}) {
    activeId = p.id;
    chart.parentNode.querySelectorAll('.taste-row, .taste-step').forEach(r => r.classList.toggle('is-active', r.dataset.id === p.id));
    document.querySelectorAll('.taste-pin.is-active').forEach(n => n.classList.remove('is-active'));
    const m = markers.get(p.id);
    if (!m) {
      if (fromList && !hasPin(p)) window.open(mapsUrl(p), '_blank', 'noopener');
      return;
    }
    m.getElement()?.querySelector('.taste-pin')?.classList.add('is-active');
    if (fromList) {
      const target = m.getLatLng();
      if (reducedMotion()) map.setView(target, Math.min(Math.max(map.getZoom(), 15), 16));
      else map.flyTo(target, Math.min(Math.max(map.getZoom(), 15), 16), { duration: 0.8 });
      m.openPopup();
      if (window.matchMedia('(max-width: 767px)').matches) mapNode.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    } else {
      chart.parentNode.querySelector(`[data-id="${CSS.escape(p.id)}"]`)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
    }
  }

  function switchTo(id) {
    const next = cats.find(c => c.id === id);
    if (!next || next.id === cat.id) return;
    cat = next;
    filter = null;
    activeId = null;
    map?.closePopup();
    history.replaceState(null, '', `#/places/${encodeURIComponent(cat.id)}`);
    render();
    drawPins(true);
  }

  render();
}

export function closePlaces(opts = { silent: true }) {
  if (!current) return;
  const c = current;
  current = null;
  c.close(opts);
}

export const isPlacesOpen = () => !!current;
