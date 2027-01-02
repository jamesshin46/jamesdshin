// Liner notes (#/org/{id}, #/about, #/contact): the case lies open on the left with its CD in
// the tray; the right side is the printed booklet. Every section is optional and only appears
// when James has filled in that data.

import { store, getOrg, coversFor, viewCount, hasLiveViews } from './data.js';
import { ranked, loadLeaflet, num, hasScore, hasPin, tier, fmtScore, mapsUrl } from './places-map.js';
import { noteWall } from './board.js';
import { el, present, reducedMotion, daysUntil, formatCompact, toast, listenUrl } from './utils.js';
import { icon } from './icons.js';
import { openVideo } from './player.js';
import { heartButton } from './likes.js';
import {
  roleSpan, nowYM, roleDatesLabel, roleMonths, durationLabel, orgDatesLabel, orgTenure, ymIndex,
  isPreRelease, releaseDate
} from './orgs.js';
import { byKey, neighbors, catalog } from './catalog.js';
import { takeHandoff, T, openedFrom, setReturn, cameFrom } from './handoff.js';
import { sfx } from './sound.js';
import { setAlbumTint } from './fx.js';
import { coverArt, disc, noDash, splitTitle } from './cover-art.js';

const sec = (title, ...body) => el('section', { class: 'ln-sec' },
  el('h2', { class: 'ln-h' }, el('span', {}, title)), ...body);

/* ---------- The open case (left) ---------- */

/* The case is also the way back: click it (or press Esc) and it shuts and goes home to the crate. */
function openCase(item) {
  return el('div', { class: 'oc', style: { '--c': item.color }, role: 'button', tabindex: '0', 'aria-label': `Close ${item.title} and put it back in the crate` },
    el('div', { class: 'oc-tilt', 'aria-hidden': 'true' },
      el('div', { class: 'oc-tray' },
        el('span', { class: 'oc-tray-floor' }),
        el('span', { class: 'oc-hub' }),
        disc(item)),
      el('div', { class: 'oc-lid' },
        el('span', { class: 'oc-lid-in' }, coverArt(item)),
        el('span', { class: 'oc-lid-out' }, coverArt(item), el('span', { class: 'oc-lid-plastic' }))),
      el('span', { class: 'oc-shadow' })));
}

/* ---------- Org sections ---------- */

function tracklist(org) {
  if (isPreRelease(org)) return preRelease(org);
  if (!org.chapters.length) return null;
  const list = el('ol', { class: 'tl' }, org.chapters.map((ch, i) => {
    const panel = el('div', { class: 'tl-panel', id: `tl-${ch.id}`, hidden: true },
      present(ch.metric) && el('p', { class: 'tl-metric mono' }, ch.metric),
      el('p', {}, noDash(ch.summary)),
      ch.story.map(s => el('p', {}, noDash(s))),
      ch.skills.length > 0 && el('ul', { class: 'tags' }, ch.skills.map(s => el('li', {}, s))),
      ticket(ch.link));
    const row = el('button', { class: 'tl-row', type: 'button', 'aria-expanded': 'false', 'aria-controls': `tl-${ch.id}` },
      el('span', { class: 'tl-n mono' }, String(i + 1).padStart(2, '0')),
      el('span', { class: 'tl-t' }, ch.title, present(ch.subtitle) && el('small', {}, ch.subtitle)),
      el('span', { class: 'tl-m mono' }, ch.metric ?? (present(ch.link?.url) ? el('span', { class: 'tl-chip' }, 'Link ↗') : '')),
      el('span', { class: 'tl-x', html: icon('chevronDown', { size: 18 }) }));
    row.addEventListener('click', () => {
      const open = row.getAttribute('aria-expanded') !== 'true';
      row.setAttribute('aria-expanded', String(open));
      panel.hidden = !open;
      row.parentElement.classList.toggle('is-open', open);
    });
    return el('li', {}, row, panel);
  }));
  return sec('Tracklist', list);
}

/* A link inside a chapter, printed like a ticket stub: "Admit one". */
function ticket(link) {
  if (!present(link?.url)) return null;
  const host = link.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
  return el('a', { class: 'tk', href: link.url, target: '_blank', rel: 'noopener' },
    el('span', { class: 'tk-stub mono' }, el('span', {}, 'Admit'), el('b', {}, 'One')),
    el('span', { class: 'tk-body' },
      el('span', { class: 'tk-k mono' }, host),
      el('span', { class: 'tk-t' }, link.label ?? 'Learn more')),
    el('span', { class: 'tk-go', html: icon('external', { size: 16 }) }));
}

function preRelease(org) {
  const release = releaseDate(org);
  const label = release?.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) ?? 'soon';
  const units = [['days', 'Days'], ['hours', 'Hrs'], ['minutes', 'Min'], ['seconds', 'Sec']];
  const cells = Object.fromEntries(units.map(([k]) => [k, el('b', { class: 'mono' }, '00')]));
  const box = el('div', { class: 'pre-count', role: 'timer', 'aria-label': `Out ${label}` },
    units.map(([k, l]) => el('span', {}, cells[k], el('small', { class: 'mono' }, l))));
  let timer = 0;
  const tick = () => {
    if (!box.isConnected && timer) { clearInterval(timer); return; }
    const ms = Math.max(0, (release?.getTime() ?? 0) - Date.now());
    const v = { days: Math.floor(ms / 864e5), hours: Math.floor(ms / 36e5) % 24, minutes: Math.floor(ms / 6e4) % 60, seconds: Math.floor(ms / 1e3) % 60 };
    units.forEach(([k]) => (cells[k].textContent = String(v[k]).padStart(2, '0')));
  };
  tick();
  timer = setInterval(tick, 1000);
  const rows = org.chapters.length ? org.chapters.map(c => c.title) : Array.from({ length: org.preReleaseTracks ?? 3 }, () => 'Untitled');
  return sec('Tracklist',
    el('div', { class: 'pre' },
      el('p', { class: 'pre-copy' }, el('span', { class: 'mono' }, 'Pre-release'), `Out ${label}. The tracklist unlocks on release day.`),
      box),
    el('ol', { class: 'tl is-locked' }, rows.map((t, i) => el('li', {},
      el('div', { class: 'tl-row', 'aria-disabled': 'true' },
        el('span', { class: 'tl-n mono' }, String(i + 1).padStart(2, '0')),
        el('span', { class: 'tl-t' }, t),
        el('span', { class: 'tl-m mono' }, ''),
        el('span', { class: 'tl-x', html: icon('lock', { size: 16 }) }))))));
}

function credits(org) {
  const roles = org.roles;
  if (!roles.length) return null;
  const lanes = roles.map(r => ({ r, ...roleSpan(r) }));
  const dated = lanes.filter(l => l.start);
  let bars = null;
  if (dated.length > 1) {
    const min = Math.min(...dated.map(l => ymIndex(l.start)));
    const max = Math.max(...dated.map(l => ymIndex(l.end ?? l.start)));
    const span = Math.max(1, max - min + 1);
    const now = ymIndex(nowYM());
    bars = lanes.map(l => {
      if (!l.start) return null;
      const s = ymIndex(l.start), e = ymIndex(l.end ?? l.start);
      const at = Math.min(1, Math.max(0, (now - s + 1) / (e - s + 1)));
      return el('span', { class: `cr-bar${l.current ? ' is-now' : ''}${l.upcoming ? ' is-next' : ''}`, style: { '--l': `${((s - min) / span) * 100}%`, '--w': `${((e - s + 1) / span) * 100}%`, '--now': `${(at * 100).toFixed(1)}%` } });
    });
  }
  return sec(roles.length > 1 ? 'Credits' : 'Credit',
    el('ol', { class: 'credits' }, lanes.map((l, i) => {
      const meta = [roleDatesLabel(l.r), org.hideDuration ? null : (l.r.length ?? durationLabel(roleMonths(l.r)))].filter(Boolean).join(' · ');
      return el('li', { class: l.current ? 'is-now' : '' },
        el('span', { class: 'cd-role' }, l.r.title, l.current && el('em', { class: 'mono' }, 'Now')),
        el('span', { class: 'cd-dots', 'aria-hidden': 'true' }),
        el('span', { class: 'cd-when mono' }, meta || orgDatesLabel(org) || ''),
        present(l.r.team) && el('span', { class: 'cd-team' }, l.r.team),
        bars?.[i] && el('span', { class: 'cd-track', 'aria-hidden': 'true' }, bars[i]));
    })));
}

function notes(org) {
  const facts = [
    present(org.location) && ['Recorded in', org.location],
    present(orgDatesLabel(org)) && ['Dates', [orgDatesLabel(org), orgTenure(org)].filter(present).join(' · ')],
    present(org.website) && ['Website', el('a', { href: org.website, target: '_blank', rel: 'noopener' }, org.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))]
  ].filter(Boolean);
  if (!present(org.about) && !facts.length) return null;
  return sec('Liner notes',
    present(org.about) && el('p', { class: 'ln-lede' }, noDash(org.about)),
    facts.length > 0 && el('dl', { class: 'ln-facts' }, facts.map(([k, v]) => el('div', {}, el('dt', { class: 'mono' }, k), el('dd', {}, v)))));
}

const skills = org => org.skills.length ? sec('Skills', el('ul', { class: 'tags' }, org.skills.map(s => el('li', {}, s)))) : null;

function collabs(org) {
  const list = (Array.isArray(org.collabs) ? org.collabs : []).filter(x => present(x?.name) && present(x?.logo));
  if (!list.length) return null;
  return sec('Collaborations', el('ul', { class: 'collabs' }, list.map(x => {
    const inner = [
      el('span', { class: `co-logo${present(x.logoBg) ? ' has-bg' : ''}`, style: present(x.logoBg) ? { '--logo-bg': x.logoBg } : null }, el('img', { src: x.logo, alt: `${x.name} logo`, loading: 'lazy' })),
      el('span', { class: 'co-name' }, `${org.name} × ${x.name}`),
      present(x.category) && el('span', { class: 'co-cat mono' }, x.category)];
    return el('li', {}, present(x.url) ? el('a', { class: 'co', href: x.url, target: '_blank', rel: 'noopener' }, inner) : el('div', { class: 'co' }, inner));
  })));
}

function campaign(org) {
  const c = org.campaign && typeof org.campaign === 'object' ? org.campaign : null;
  const posts = (Array.isArray(c?.posts) ? c.posts : []).filter(p => present(p?.image));
  if (!c || !present(c.title) || !posts.length) return null;
  const total = posts.reduce((s, p) => s + (Number.isFinite(p.views) ? p.views : 0), 0);
  const tilt = [-6, 3.5, -2, 5];
  // A scrapbook spread: the three reels as taped polaroids, then views → sign-ups as one bold line.
  return sec('Campaign',
    el('div', { class: 'cmp' },
      el('div', { class: 'cmp-head' },
        present(c.kicker) && el('p', { class: 'mono' }, c.kicker),
        el('h3', { class: 'cmp-t' }, noDash(c.title)),
        present(c.subtitle) && el('p', { class: 'cmp-s mono' }, noDash(c.subtitle)),
        present(c.summary) && el('p', { class: 'cmp-sum' }, noDash(c.summary))),
      el('ol', { class: 'cmp-board' }, posts.map((p, i) => el('li', { style: { '--r': `${tilt[i % tilt.length]}deg`, '--i': i } },
        el('a', { class: 'cmp-pol', href: p.url || '#', target: '_blank', rel: 'noopener', 'aria-label': `${p.label ?? `Reel ${i + 1}`}${Number.isFinite(p.views) ? `, ${formatCompact(p.views)} views` : ''} (opens Instagram)` },
          el('span', { class: 'cmp-tape', 'aria-hidden': 'true' }),
          el('span', { class: 'cmp-img' }, el('img', { src: p.image, alt: '', loading: 'lazy' })),
          el('span', { class: 'cmp-cap' },
            el('span', { class: 'cmp-label' }, p.label ?? `Reel ${i + 1}`),
            Number.isFinite(p.views) && el('span', { class: 'cmp-views mono' }, `${formatCompact(p.views)} views`)),
          el('span', { class: 'cmp-no mono', 'aria-hidden': 'true' }, `A${i + 1}`))))),
      (total > 0 || present(c.signups)) && el('div', { class: 'cmp-stats' },
        total > 0 && el('div', { class: 'cmp-stat' }, el('b', {}, formatCompact(total)), el('span', { class: 'mono' }, `views across ${posts.length} reels`)),
        total > 0 && present(c.signups) && el('span', { class: 'cmp-arrow', 'aria-hidden': 'true', html: '<svg viewBox="0 0 120 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 26 C 30 6, 70 36, 108 16"/><path d="M96 10 l13 6 -9 11"/></svg>' }),
        present(c.signups) && el('div', { class: 'cmp-stat cmp-stat--goal' }, el('b', {}, c.signups), el('span', { class: 'mono' }, c.signupsLabel ?? 'sign-ups')))));
}

const PLACE = { 1: '1st', 2: '2nd', 3: '3rd' };
function seasons(org) {
  const list = (Array.isArray(org.seasons) ? org.seasons : []).filter(x => present(x?.name));
  if (!list.length) return null;
  return sec('Discography', el('ol', { class: 'seasons' }, list.map(x => {
    const a = x.award && present(x.award.event) ? x.award : null;
    return el('li', { class: a ? `has-award p${a.place}` : '' },
      el('span', { class: 'se-no' }, x.name),
      el('span', { class: 'se-t' }, `Season ${x.name}`, present(x.term) && el('small', {}, x.term)),
      a && el('span', { class: 'se-award mono' }, `${PLACE[a.place] ?? a.place} place · ${[a.event, a.year].filter(present).join(' ')}`));
  })));
}

function localClubs(org) {
  const clubs = (Array.isArray(org.localClubs) ? org.localClubs : []).filter(c => present(c?.name));
  if (!clubs.length) return null;
  return sec(`Clubs at ${org.name.replace(/ University$/, '')}`, el('ul', { class: 'locals' }, clubs.map(c => el('li', { style: { '--c': c.color || '#888' } },
    present(c.logo) && el('img', { class: 'lc-logo', src: c.logo, alt: '', loading: 'lazy' }),
    el('div', {},
      el('p', { class: 'lc-name' }, present(c.nameKo) && el('span', { lang: 'ko' }, `${c.nameKo} `), c.name),
      present(c.kind) && el('p', { class: 'mono' }, c.kind),
      present(c.role) && el('p', {}, el('b', {}, 'My role: '), c.role),
      present(c.about) && el('p', { class: 'lc-about' }, noDash(c.about)),
      present(c.link) && el('a', { class: 'ln-link', href: c.link, target: '_blank', rel: 'noopener' }, 'Watch on YouTube', el('span', { html: icon('external', { size: 14 }) })))))));
}

function performances(org) {
  const list = coversFor(org.id);
  if (!list.length) return null;
  return sec('Performances', el('ul', { class: 'perfs' }, list.map(c => {
    const { artist, song } = splitTitle(c.title);
    const v = viewCount(c.youtubeId);
    return el('li', {}, el('button', { class: 'perf', type: 'button', onClick: () => openVideo(c), 'aria-label': `Play ${noDash(c.title)}` },
      el('span', { class: 'perf-img' },
        el('img', { src: `https://i.ytimg.com/vi/${encodeURIComponent(c.youtubeId)}/hqdefault.jpg`, alt: '', loading: 'lazy' }),
        el('span', { class: 'perf-play', html: icon('play', { size: 18 }) })),
      el('span', { class: 'perf-t' }, song),
      el('span', { class: 'perf-s mono' }, [artist, v != null ? `${formatCompact(v)} views` : null].filter(present).join(' · '))));
  })));
}

/* ---------- About + contact ---------- */

function aboutBody(p) {
  return [
    sec('Liner notes', p.bio.map((t, i) => el('p', { class: i === 0 ? 'ln-lede' : '' }, noDash(t)))),
    p.quickFacts.length > 0 && sec('Credits', el('dl', { class: 'ln-facts ln-facts--wide' },
      p.quickFacts.map(f => el('div', {}, el('dt', { class: 'mono' }, f.label), el('dd', {}, noDash(f.value)))))),
    noteWall({ className: 'nb-wall--about' })
  ];
}

function linkButton(l) {
  if (l.type === 'email') {
    const addr = present(l.value) ? l.value : l.url.replace(/^mailto:/, '');
    return el('li', { class: 'lk' },
      el('span', { class: 'lk-k mono' }, l.label),
      el('a', { class: 'lk-v', href: l.url }, addr),
      el('button', {
        class: 'pill pill--ink', type: 'button', 'aria-label': `Copy ${addr}`,
        onClick: async () => { try { await navigator.clipboard.writeText(addr); toast('Email copied'); } catch { location.href = l.url; } }
      }, el('span', { html: icon('copy', { size: 16 }) }), 'Copy'));
  }
  return el('li', { class: 'lk' },
    el('span', { class: 'lk-k mono' }, l.label),
    el('a', { class: 'lk-v', href: l.url, target: '_blank', rel: 'noopener' }, l.value ?? l.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')),
    el('span', { class: 'lk-arrow', html: icon('external', { size: 16 }) }));
}

function contactBody(p) {
  return [
    sec('Get in touch', el('ul', { class: 'links' }, p.contact.links.map(linkButton))),
    present(p.footer) && el('p', { class: 'ln-foot mono' }, p.footer.replace('{year}', String(new Date().getFullYear())))
  ];
}

/* ---------- Choreography: every dance cover, ranked by live views ---------- */

function coversBody(item) {
  const covers = item.covers;
  const max = Math.max(1, ...covers.map(c => c.views ?? 0));
  const live = hasLiveViews();
  return [
    present(item.interest?.detail) && sec('Liner notes', el('p', { class: 'ln-lede' }, noDash(item.interest.detail))),
    sec(live ? 'Discography, ranked by views' : 'Discography',
      el('ol', { class: 'disco' }, covers.map((c, i) => {
        const { artist, song } = splitTitle(c.title);
        return el('li', {}, el('button', {
          class: 'dz', type: 'button', onClick: () => openVideo(c), 'aria-label': `Play ${noDash(c.title)}`,
          style: { '--fill': c.views != null ? (c.views / max).toFixed(3) : 0 }
        },
          el('span', { class: 'dz-n mono' }, String(i + 1).padStart(2, '0')),
          el('span', { class: 'dz-img' },
            el('img', { src: `https://i.ytimg.com/vi/${encodeURIComponent(c.youtubeId)}/hqdefault.jpg`, alt: '', loading: 'lazy' }),
            el('span', { class: 'dz-play', html: icon('play', { size: 14 }) })),
          el('span', { class: 'dz-t' }, song, el('small', {}, [artist, c.crew ?? c.channel].filter(present).join(' · '))),
          el('span', { class: 'dz-v mono' }, c.views != null ? `${formatCompact(c.views)} views` : ''),
          el('span', { class: 'dz-bar', 'aria-hidden': 'true' })));
      })),
      live && el('p', { class: 'ln-foot mono' }, 'View counts update hourly from YouTube.'))
  ];
}

/* ---------- Off the record: ranked map lists + notes ---------- */

function tasteBody(item) {
  const it = item.interest;
  if (!item.category) return [present(it.detail) && sec('Liner notes', el('p', { class: 'ln-lede' }, noDash(it.detail)))];
  const cat = item.category;
  const spots = ranked(cat.id);
  const mapNode = el('div', { class: 'tmap-canvas', role: 'region', 'aria-label': `Map of ${cat.label}` });
  const status = el('p', { class: 'tmap-status mono' }, 'Loading the map…');
  const focusSpot = { fn: null };
  embedMap(mapNode, status, spots, focusSpot);
  return [
    el('div', { class: 'tmap' }, mapNode, status),
    sec(`Tracklist, ${spots.length} spots`,
      el('ol', { class: 'tl tl--spots' }, spots.map((pl, i) => el('li', {},
        el('button', { class: 'tl-row', type: 'button', onClick: () => focusSpot.fn?.(pl.id), 'aria-label': `${pl.name}, show on the map` },
          el('span', { class: 'tl-n mono' }, String(i + 1).padStart(2, '0')),
          el('span', { class: 'tl-t' }, pl.name, el('small', {}, [pl.neighborhood, pl.cuisine].filter(present).join(' · '))),
          el('span', { class: 'tl-m mono' }, hasScore(pl) ? fmtScore(num(pl.score)) : (pl.price ?? '')),
          el('span', { class: 'tl-x', html: icon('pin', { size: 16 }) })))))),
    present(store.places.sourceNote) && el('p', { class: 'ln-foot mono' }, store.places.sourceNote)
  ];
}

/* The map sits right in the booklet: warm grey tiles, ink score pins (top three in the album color),
   paper pop-ups. Rows in the tracklist fly the map to their spot. */
function embedMap(node, status, spots, focusSpot) {
  loadLeaflet().then(L => {
    if (!node.isConnected) { requestAnimationFrame(() => embedMap(node, status, spots, focusSpot)); return; }
    const map = L.map(node, { zoomControl: false, scrollWheelZoom: false, attributionControl: true });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    const esri = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas';
    L.tileLayer(`${esri}/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 16, attribution: 'Tiles &copy; Esri' }).addTo(map);
    L.tileLayer(`${esri}/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 16 }).addTo(map);
    const markers = new Map();
    const pts = [];
    spots.forEach((p, i) => {
      if (!hasPin(p)) return;
      const ll = [num(p.lat), num(p.lng)];
      pts.push(ll);
      const esc = v => String(v ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
      const m = L.marker(ll, {
        title: p.name,
        riseOnHover: true,
        zIndexOffset: 1000 - i,
        icon: L.divIcon({ className: `tpin tpin--${tier(num(p.score))}${i < 3 ? ' is-top' : ''}`, html: `<span>${hasScore(p) ? fmtScore(num(p.score)) : i + 1}</span>`, iconSize: [34, 34], iconAnchor: [17, 17] })
      }).bindPopup(`<div class="tpop"><span class="tpop-no">No. ${String(i + 1).padStart(2, '0')}</span><b>${esc(p.name)}</b><span>${esc([p.neighborhood, p.cuisine].filter(Boolean).join(' · '))}</span>${hasScore(p) ? `<span class="tpop-score">${fmtScore(num(p.score))} / 10</span>` : ''}<a href="${mapsUrl(p)}" target="_blank" rel="noopener">Directions ↗</a></div>`,
        { className: 'tpop-wrap', closeButton: false, maxWidth: 240, autoPanPadding: [24, 24] }).addTo(map);
      markers.set(p.id, m);
    });
    // Frame the main cluster: spots far from the median (another city) stay on the map, reachable from the list.
    const med = k => pts.map(p => p[k]).sort((a, b) => a - b)[Math.floor(pts.length / 2)];
    const center = [med(0), med(1)];
    const near = pts.filter(p => Math.hypot(p[0] - center[0], (p[1] - center[1]) * 0.76) < 0.6);   // ~60 km
    const frame = near.length >= 2 ? near : pts;
    if (frame.length > 1) map.fitBounds(L.latLngBounds(frame), { padding: [36, 36], maxZoom: 14, animate: false });
    else map.setView(pts[0] ?? [40.7306, -73.9866], 13);
    status.remove();
    node.addEventListener('click', () => map.scrollWheelZoom.enable(), { once: true });   // page scroll stays page scroll until you engage
    focusSpot.fn = id => {
      const m = markers.get(id);
      if (!m) return;
      node.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' });
      map.flyTo(m.getLatLng(), Math.max(map.getZoom(), 15), { duration: reducedMotion() ? 0 : 0.8 });
      setTimeout(() => m.openPopup(), reducedMotion() ? 0 : 650);
    };
  }).catch(() => { status.textContent = 'The map couldn’t load right now.'; });
}

/* ---------- Page ---------- */

function upNext(item) {
  const { prev, next } = neighbors(item.key);
  if (!next) return null;
  const tile = (it, label, cls) => el('a', { class: `un ${cls}`, href: it.href, style: { '--c': it.color } },
    el('span', { class: 'un-art', 'aria-hidden': 'true' }, coverArt(it)),
    el('span', { class: 'un-txt' }, el('span', { class: 'mono' }, label), el('b', {}, it.title), el('small', {}, noDash(it.sub ?? it.kindLabel))));
  return el('nav', { class: 'ln-next', 'aria-label': 'More from the crate' },
    prev && tile(prev, 'Previous', 'un--prev'),
    tile(next, 'Up next', 'un--next'));
}

export function renderLiner(view, key) {
  const item = byKey(key);
  if (!item) {
    view.append(el('section', { class: 'ln-missing' }, el('h1', {}, 'Not in the crate'), el('a', { class: 'pill', href: '#/' }, 'Back to the crate')));
    return;
  }
  const { items } = catalog();
  const p = store.profile;
  const org = item.org ?? null;

  let title = item.title, kicker = item.kindLabel, sub = null, meta = [], body = [];
  if (org) {
    sub = org.tagline;
    meta = [org.location, orgDatesLabel(org), orgTenure(org)].filter(present);
    const days = org.status === 'upcoming' ? daysUntil(org.start) : null;
    if (days != null && days > 0) meta.push(`Starts in ${days} days`);
    body = [tracklist(org), credits(org), collabs(org), campaign(org), seasons(org), localClubs(org), performances(org), notes(org), skills(org)];
  } else if (item.kind === 'about') {
    title = p.aboutHeadline ?? p.name;
    kicker = 'About';
    sub = [p.heroStudy?.majors?.join(' + '), p.heroStudy?.school].filter(present).join(' · ');
    body = aboutBody(p);
  } else if (item.kind === 'covers') {
    kicker = 'Discography';
    sub = item.sub;
    meta = [item.meta].filter(present);
    body = coversBody(item);
  } else if (item.kind === 'interest') {
    kicker = 'Off the record';
    sub = item.sub;
    meta = [item.meta].filter(present);
    body = tasteBody(item);
  } else if (item.kind === 'contact') {
    title = p.contact.headline ?? 'Contact';
    kicker = 'Contact';
    body = contactBody(p);
  }

  const art = el('div', { class: 'ln-art' },
    openCase(item),
    el('p', { class: 'ln-art-cap mono' }, `No. ${item.no} / ${String(items.length).padStart(2, '0')} · ${item.title}`),
    el('p', { class: 'ln-art-hint mono', 'aria-hidden': 'true' },
      el('span', { class: 'ln-art-hint-k' }, '↩'), matchMedia('(pointer: coarse)').matches ? 'Tap the case to put it back' : 'Click the case to put it back'));

  const sheet = el('article', { class: 'ln-sheet' },
    el('header', { class: 'ln-head' },
      el('p', { class: 'mono ln-kicker' }, el('span', {}, `No. ${item.no}`), el('span', {}, kicker)),
      el('h1', { class: 'ln-title' }, noDash(title)),
      present(sub) && el('p', { class: 'ln-sub' }, noDash(sub)),
      meta.length > 0 && el('p', { class: 'ln-meta mono' }, meta.map(m => el('span', {}, m))),
      org && el('div', { class: 'ln-actions' }, heartButton(org.id, { size: 22, className: 'ln-heart' }))),
    body.flat().filter(Boolean),
    upNext(item));

  const ln = el('div', { class: 'ln', style: { '--c': item.color } }, art, sheet);
  setAlbumTint(item.color);
  const oc = ln.querySelector('.oc');
  oc?.addEventListener('click', () => closeOut(ln, item));
  oc?.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); closeOut(ln, item); } });
  const onEsc = e => {
    if (!ln.isConnected) { window.removeEventListener('keydown', onEsc); return; }
    if (e.key !== 'Escape' || e.defaultPrevented || document.documentElement.classList.contains('has-overlay')) return;
    if (e.target.closest?.('input, textarea')) return;
    closeOut(ln, item);
  };
  window.addEventListener('keydown', onEsc);
  view.append(ln);
  if (reducedMotion()) ln.classList.add('is-still');
  else flyIn(ln, takeHandoff(item.key));
}

/* Leaving for the crate: the opening, played backwards. The lid shuts over the disc, the booklet
   slides away, then the closed case flattens and glides to where the crate will pick it up. */
function closeOut(ln, item) {
  // Back to where the album came from: a step back in history when that was the crate or the index
  // (so the browser's Back button doesn't reopen it), otherwise the crate.
  const go = () => { setReturn(item.key); if (cameFrom()) history.back(); else location.hash = '#/'; };
  if (reducedMotion() || ln.classList.contains('is-closing')) { go(); return; }
  const oc = ln.querySelector('.oc'), tilt = ln.querySelector('.oc-tilt'), tray = ln.querySelector('.oc-tray');
  const lid = ln.querySelector('.oc-lid'), sheet = ln.querySelector('.ln-sheet');
  if (!oc || !tilt || !tray || !lid) { go(); return; }
  // Closed while still opening: freeze the opening where it is, so the close starts from what's on
  // screen (no jump) and nothing from the opening fires halfway through the close.
  [oc, tilt, lid, sheet, ln.querySelector('.oc-tray .cd'), ln.querySelector('.oc-shadow'), ...ln.querySelectorAll('.ln-art-cap, .ln-art-hint')]
    .filter(Boolean).forEach(n => n.getAnimations().forEach(a => {
      if (a instanceof CSSAnimation || a instanceof CSSTransition) return;   // the disc's spin, the hover tip: left alone
      try { a.commitStyles(); } catch { /* not rendered */ }
      a.cancel();
    }));
  // The lid's angle on screen right now: its transform plus the little hover tip (CSS rotate).
  const lidAngle = (() => {
    const v = (getComputedStyle(lid).transform.match(/matrix3d\(([^)]+)\)/)?.[1] ?? '').split(',').map(Number);
    const base = v.length === 16 ? Math.atan2(-v[2], v[0]) * 180 / Math.PI : -172;
    const tip = parseFloat((getComputedStyle(lid).rotate.match(/(-?[\d.]+)deg/) ?? [])[1]) || 0;
    return base + tip;
  })();
  ln.classList.add('is-closing', 'is-handoff');   // (drops the hover tip; the angle above carries it)
  lid.style.rotate = '';
  document.documentElement.classList.add('ln-closing');
  sfx.close();
  const SHUT = T(560), GLIDE = T(620);
  const io = 'cubic-bezier(0.45, 0, 0.2, 1)';
  // Single keyframes start from wherever each piece is right now.
  lid.animate([{ transform: `translateZ(3px) rotateY(${lidAngle.toFixed(2)}deg)` }, { transform: 'translateZ(3px) rotateY(0deg)' }], { duration: SHUT, easing: io, fill: 'forwards' });
  ln.querySelector('.oc-tray .cd')?.animate([{ opacity: 0 }], { duration: SHUT * 0.6, delay: SHUT * 0.35, fill: 'forwards' });
  sheet?.animate([{ transform: 'translateX(48px)', opacity: 0 }], { duration: T(460), easing: 'cubic-bezier(0.55, 0, 0.75, 0.2)', fill: 'forwards' });
  ln.querySelectorAll('.ln-art-cap, .ln-art-hint').forEach(n => n.animate([{ opacity: 0 }], { duration: T(240), fill: 'forwards' }));
  // The soft shadow lies under the tilted case; once the case stands up it would trail off to the side.
  ln.querySelector('.oc-shadow')?.animate([{ opacity: 0 }], { duration: SHUT * 0.9, easing: 'ease-out', fill: 'forwards' });
  // Where the crate will pick the case up: the rect it opened from, or (after a deep link) roughly centre stage.
  const tiltNow = getComputedStyle(tilt).transform;
  const ocWas = oc.style.transform;
  tilt.style.transform = 'none'; oc.style.transform = 'none';
  const o = oc.getBoundingClientRect(), t = tray.getBoundingClientRect();
  tilt.style.transform = ''; oc.style.transform = ocWas;
  const to = openedFrom(item.key) ?? { left: innerWidth * 0.56 - 150, top: innerHeight * 0.5 - 133, width: 300 };
  const s = to.width / (t.width || 1);
  const dx = to.left - o.left - (t.left - o.left) * s;
  const dy = to.top - o.top - (t.top - o.top) * s;
  oc.style.transformOrigin = '0 0';
  oc.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${s})` }], { duration: GLIDE, delay: SHUT * 0.8, easing: io, fill: 'forwards' });
  tilt.animate([{ transform: tiltNow }, { transform: 'rotateX(0deg) rotateZ(0deg)' }], { duration: GLIDE, delay: SHUT * 0.8, easing: io, fill: 'forwards' });
  setTimeout(() => { go(); requestAnimationFrame(() => document.documentElement.classList.remove('ln-closing')); }, SHUT * 0.8 + GLIDE);
}

/* Arriving from the crate: the closed case starts exactly where the crate left it (flat, facing
   the viewer), glides into place while tilting back, then the lid swings open and the booklet
   slides in. Without a handoff (deep link, back button) the CSS entrance plays instead. */
function flyIn(ln, h) {
  if (!h) return;
  const oc = ln.querySelector('.oc'), tilt = ln.querySelector('.oc-tilt'), tray = ln.querySelector('.oc-tray');
  const lid = ln.querySelector('.oc-lid'), sheet = ln.querySelector('.ln-sheet');
  if (!oc || !tilt || !tray || !lid) return;
  ln.classList.add('is-handoff', 'is-arrived');   // is-arrived: JS owns the entrance (permanent)
  tilt.style.transform = 'none';
  const o = oc.getBoundingClientRect(), t = tray.getBoundingClientRect();
  tilt.style.transform = '';
  if (!t.width) return;
  const s = h.rect.width / t.width;
  const dx = h.rect.left - o.left - (t.left - o.left) * s;
  const dy = h.rect.top - o.top - (t.top - o.top) * s;

  // One timeline. The glide starts from rest (the crate ended at rest) and settles softly;
  // the lid starts opening just before the glide lands, on a gentle in-out curve.
  const glide = 'cubic-bezier(0.45, 0, 0.15, 1)';
  const GLIDE = T(950), LID_AT = T(700), LID = T(1150);
  oc.style.transformOrigin = '0 0';
  oc.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${s})` }, { transform: 'none' }], { duration: GLIDE, easing: glide });
  tilt.animate([{ transform: 'rotateX(0deg) rotateZ(0deg)' }, { transform: getComputedStyle(tilt).transform }], { duration: GLIDE, easing: glide });
  lid.animate([{ transform: 'translateZ(3px) rotateY(0deg)' }, { transform: 'translateZ(3px) rotateY(-172deg)' }],
    { duration: LID, delay: LID_AT, easing: 'cubic-bezier(0.42, 0, 0.2, 1)', fill: 'backwards' });
  // The disc stays hidden under the closed lid and fades up as the lid lifts (no sliver at the edge).
  ln.querySelector('.oc-tray .cd')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: LID * 0.45, delay: LID_AT + LID * 0.08, easing: 'ease-out', fill: 'backwards' });
  ln.querySelector('.oc-shadow')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T(800), delay: T(250), easing: 'ease-out', fill: 'backwards' });
  ln.querySelectorAll('.ln-art-cap, .ln-art-hint').forEach(n => n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T(500), delay: T(1300), fill: 'backwards' }));
  sheet?.animate([{ transform: 'translateX(48px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: T(850), delay: T(300), easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' });
  // (Skipped if the album is already closing: the close owns these by then.)
  setTimeout(() => { if (!ln.classList.contains('is-closing')) sfx.lid(); }, LID_AT + LID * 0.05);
  setTimeout(() => { if (!ln.classList.contains('is-closing')) ln.classList.remove('is-handoff'); }, LID_AT + LID + 100);
}
