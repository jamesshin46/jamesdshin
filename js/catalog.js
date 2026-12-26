// The crate's catalog: every jewel case on the site, in shelf order, built from content/*.json.
//   About · Experience (chronological, as listed) · Clubs · Education · Dance covers · Off the record · Contact
// Each item knows its number, filter group, cover template, and what opening it does.

import { store, viewCount, youtubeTotal } from './data.js';
import { present, formatCompact } from './utils.js';
import { orgDatesLabel, orgRange, isPreRelease, releaseDate } from './orgs.js';
import { noDash } from './cover-art.js';

export const GROUPS = [
  { id: 'all', label: 'All' },
  { id: 'experience', label: 'Experience' },
  { id: 'club', label: 'Clubs' },
  { id: 'education', label: 'Education' },
  { id: 'extra', label: 'Off the record' }
];

const KIND_LABEL = {
  about: 'About', contact: 'Contact', experience: 'Experience', club: 'Club',
  education: 'Education', covers: 'Discography', interest: 'Off the record'
};
export const kindLabel = k => KIND_LABEL[k] ?? '';

const PALETTE = ['#E0457B', '#C98A3D', '#2FB6C9', '#8A6BFF', '#E2563B', '#3D8BFF', '#2E9E6E', '#7B4FD6'];
const short = d => new Date(d).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

let cache = null;

export function catalog() {
  if (cache) return cache;
  const p = store.profile;
  const items = [];
  const push = it => items.push({ ...it, no: String(items.length + 1).padStart(2, '0') });

  push({
    key: 'about', kind: 'about', group: 'extra', title: p.name ?? 'James Shin',
    sub: present(p.heroStudy?.majors) ? p.heroStudy.majors.join(' + ') : 'About',
    meta: p.heroStudy?.school ?? null, color: '#1A1A1A', profile: p, href: '#/about', year: 'Now', photo: p.aboutCover
  });

  const orgItem = o => {
    const r = orgRange(o);
    const pre = isPreRelease(o);
    return {
      key: `org:${o.id}`, kind: o.kind, group: o.kind, org: o, title: o.name, photo: o.cover,
      sub: o.roles[0]?.title ?? o.tagline ?? null,
      meta: orgDatesLabel(o), color: o.color || '#4F7CFF',
      year: r ? String(r.present || r.current ? 'Now' : r.max.y) : '',
      upcoming: pre && releaseDate(o) ? short(releaseDate(o)) : null,
      href: `#/org/${encodeURIComponent(o.id)}`,
      search: [o.name, o.tagline, o.about, o.phrase, o.location, ...o.roles.map(x => x.title), ...o.skills, ...o.chapters.map(c => c.title)]
    };
  };
  store.experience.forEach(o => push(orgItem(o)));
  store.clubs.forEach(o => push(orgItem(o)));
  store.education.forEach(o => push(orgItem(o)));

  // Dance covers: one case for the whole choreography discography (most-viewed first inside).
  const covers = store.covers
    .map(c => ({ ...c, views: viewCount(c.youtubeId) }))
    .sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
  if (covers.length) {
    const dance = store.interests.find(it => it.type === 'videos') ?? {};
    const total = youtubeTotal();
    push({
      key: 'covers', kind: 'covers', group: 'extra', covers, interest: dance, photo: dance.cover,
      title: dance.label ?? 'Choreography',
      sub: 'Dance cover discography',
      meta: total ? `${formatCompact(total)} views · ${covers.length} featured` : `${covers.length} covers`,
      views: total ? `${formatCompact(total)} views` : null,
      color: '#E0457B', year: '', href: '#/covers',
      search: ['dance', 'kpop', 'k-pop', 'cover', dance.detail, ...covers.flatMap(c => [c.title, c.subtitle, c.crew, c.channel])]
    });
  }

  // Interests: each gets its own case + liner page (maps list the ranked spots).
  store.interests.filter(it => it.type !== 'videos').forEach((it, i) => {
    const cat = it.type === 'map' ? store.places.categories.find(c => c.id === it.placesCategory) : null;
    const spots = cat ? store.places.places.filter(pl => pl.category === cat.id).length : 0;
    push({
      key: `interest:${it.id}`, kind: 'interest', group: 'extra', interest: it, category: cat, photo: it.cover,
      title: cat?.label ?? it.label, sub: cat?.intro ?? it.caption ?? null,
      meta: cat ? `${spots} spots, ranked` : (it.caption ?? null),
      color: PALETTE[i % PALETTE.length], year: '', href: `#/taste/${encodeURIComponent(it.id)}`,
      search: [it.label, it.caption, it.detail, cat?.intro, ...(cat ? store.places.places.filter(pl => pl.category === cat.id).flatMap(pl => [pl.name, pl.neighborhood, pl.cuisine]) : [])]
    });
  });

  if (p.contact?.links?.length || present(p.contact?.headline)) {
    push({
      key: 'contact', kind: 'contact', group: 'extra', title: 'Contact', photo: p.contactCover,
      sub: p.contact.headline ?? null, meta: p.contact.links.map(l => l.label).join(' · '),
      color: '#F2F1ED', href: '#/contact', year: '', search: ['contact', 'email', ...p.contact.links.map(l => l.label)]
    });
  }

  const total = youtubeTotal();
  items.forEach(it => {
    it.kindLabel = kindLabel(it.kind);
    it.haystack = [it.title, it.sub, it.meta, it.kindLabel, ...(it.search ?? [])].filter(present).join(' ');
  });
  cache = { items, total };
  return cache;
}

export const byKey = key => catalog().items.find(i => i.key === key) ?? null;

/** Items with their own liner-notes page, in shelf order (for prev / next). */
export const pages = () => catalog().items.filter(i => i.href);

export function neighbors(key) {
  const list = pages();
  const i = list.findIndex(x => x.key === key);
  if (i < 0 || list.length < 2) return { prev: null, next: null };
  return { prev: list[(i - 1 + list.length) % list.length], next: list[(i + 1) % list.length] };
}

export const counts = () => {
  const { items } = catalog();
  return Object.fromEntries(GROUPS.map(g => [g.id, g.id === 'all' ? items.length : items.filter(i => i.group === g.id).length]));
};
