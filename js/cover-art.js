// Jewel-case pieces shared by the crate (home) and the liner-notes pages:
//   coverArt(item)  → the printed insert behind the case's front (one of several templates)
//   jewelCase(item) → a 3D CSS jewel case (front, back, spine, edges) wrapping that art
//   disc(item)      → the CD that lives in the tray
// No images are generated: every cover is composed from James's own logos, banners, photos,
// and YouTube stills, plus type.

import { el, present } from './utils.js';

/** Visible copy never uses em dashes (James's preference). */
export const noDash = s => String(s ?? '').replace(/\s*—\s*/g, ', ');

/** "KATSEYE — Debut (MAMA ver.)" → { artist: "KATSEYE", song: "Debut (MAMA ver.)" } */
export function splitTitle(t) {
  const m = /^(.*?)\s+[—–-]\s+(.*)$/.exec(String(t ?? ''));
  return m ? { artist: m[1], song: m[2] } : { artist: '', song: String(t ?? '') };
}

const img = (src, cls = '', extra = {}) =>
  el('img', { class: cls, src, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false', ...extra });

const ytThumb = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;

/* Font size for a title that has to fit the cover: shorter names get bigger type. */
function fit(text, big = 15, small = 8.5) {
  const n = String(text ?? '').length;
  const v = n <= 6 ? big : n <= 10 ? big * 0.78 : n <= 16 ? big * 0.6 : n <= 26 ? big * 0.46 : small * 0.6;
  return `${Math.max(v, small * 0.55).toFixed(2)}cqw`;
}

/* ---------- Templates ---------- */

function orgCover(item) {
  const o = item.org;
  const b = o.banner ?? {};
  const bg = b.bg ?? `linear-gradient(140deg, color-mix(in srgb, ${item.color} 40%, #000), ${item.color})`;
  return el('div', { class: `ca ca--org pos-${b.position ?? 'center'}`, style: { '--bg': bg } },
    present(b.src) && img(b.src, `ca-banner fit-${b.fit ?? 'contain'}`),
    !present(b.src) && present(o.logo?.src) && img(o.logo.src, 'ca-watermark'),
    el('span', { class: 'ca-top' }, el('span', {}, 'James Shin'), el('span', {}, `No. ${item.no}`)),
    el('span', { class: 'ca-title', style: { fontSize: fit(o.name, 13) } }, o.name),
    present(item.sub) && el('span', { class: 'ca-sub' }, item.sub),
    item.upcoming && el('span', { class: 'ca-sticker' }, el('span', {}, 'Out'), el('b', {}, item.upcoming)));
}

function clubCover(item) {
  const o = item.org;
  const L = o.logo ?? {};
  return el('div', { class: 'ca ca--club', style: { '--logo-bg': L.bg ?? '#fff' } },
    el('span', { class: 'ca-rings', 'aria-hidden': 'true' }),
    present(L.src) && el('span', { class: `ca-logo ${L.fit === 'cover' ? 'is-cover' : ''}` }, img(L.src)),
    el('span', { class: 'ca-vert' }, o.name),
    el('span', { class: 'ca-foot' }, el('span', {}, `No. ${item.no}`), present(o.blurb) && el('span', {}, o.blurb)));
}

function eduCover(item) {
  const o = item.org;
  return el('div', { class: 'ca ca--edu' },
    el('span', { class: 'ca-frame', 'aria-hidden': 'true' }),
    el('span', { class: 'ca-kicker' }, 'The Education Sessions'),
    present(o.logo?.src) && el('span', { class: 'ca-seal' }, img(o.logo.src)),
    el('span', { class: 'ca-serif', style: { fontSize: fit(o.name, 12, 9) } }, o.name),
    el('span', { class: 'ca-sub' }, item.meta ?? ''));
}

function danceCover(item) {
  const c = item.cover;
  const { artist, song } = splitTitle(c.title);
  return el('div', { class: 'ca ca--dance' },
    img(ytThumb(c.youtubeId), 'ca-photo'),
    el('span', { class: 'ca-band' }, el('span', {}, 'Dance cover'), el('span', {}, c.crew ?? c.channel ?? '')),
    el('span', { class: 'ca-song', style: { fontSize: fit(song, 12) } }, song.replace(/\s*\(.*\)\s*$/, '')),
    present(artist) && el('span', { class: 'ca-artist' }, artist),
    present(item.views) && el('span', { class: 'ca-views' }, item.views));
}

/* The choreography discography: a contact sheet of the four most-viewed covers. */
function coversCover(item) {
  const top = item.covers.slice(0, 4);
  return el('div', { class: 'ca ca--covers' },
    el('span', { class: 'ca-grid' }, top.map(c => img(ytThumb(c.youtubeId)))),
    el('span', { class: 'ca-band' }, el('span', {}, 'Dance covers'), el('span', {}, `${item.covers.length} tracks`)),
    el('span', { class: 'ca-song', style: { fontSize: fit(item.title, 12) } }, item.title),
    el('span', { class: 'ca-artist' }, 'The discography'),
    present(item.views) && el('span', { class: 'ca-views' }, item.views));
}

function aboutCover(item) {
  const p = item.profile;
  const src = present(p.headshot) ? p.headshot : p.aboutImage;
  return el('div', { class: 'ca ca--about' },
    present(src) && img(src, 'ca-photo'),
    el('span', { class: 'ca-serif ca-name' }, p.name ?? 'James Shin'),
    el('span', { class: 'ca-sub' }, 'Self-titled'));
}

function contactCover(item) {
  return el('div', { class: 'ca ca--contact' },
    el('span', { class: 'ca-cdr', 'aria-hidden': 'true' }, el('span')),
    el('span', { class: 'ca-marker' }, 'Contact'),
    el('span', { class: 'ca-marker ca-marker--sm' }, 'say hi ↗'),
    el('span', { class: 'ca-lines', 'aria-hidden': 'true' }));
}

function interestCover(item) {
  const it = item.interest;
  return el('div', { class: 'ca ca--interest' },
    el('span', { class: 'ca-emoji', 'aria-hidden': 'true' }, it.emoji ?? '✦'),
    el('span', { class: 'ca-kicker' }, 'Off the record'),
    el('span', { class: 'ca-title', style: { fontSize: fit(it.label, 11) } }, it.label),
    present(item.category ? item.meta : it.caption) && el('span', { class: 'ca-sub' }, item.category ? item.meta : it.caption));
}

const TEMPLATES = {
  experience: orgCover, club: clubCover, education: eduCover,
  cover: danceCover, covers: coversCover, about: aboutCover, contact: contactCover, interest: interestCover
};

export function coverArt(item) {
  // Album art from content (a `cover` image) wins; otherwise the cover is composed from logos + type.
  if (present(item.photo)) {
    const box = el('div', { class: 'ca ca--photo' });
    const pic = img(item.photo, 'ca-photo');
    pic.addEventListener('error', () => box.replaceWith((TEMPLATES[item.kind] ?? orgCover)(item)), { once: true });
    box.append(pic);
    return box;
  }
  return (TEMPLATES[item.kind] ?? orgCover)(item);
}

/* ---------- The case ---------- */

/**
 * A 3D jewel case. tag/attrs let the crate render it as a link or button.
 * Faces: front (art under clear plastic + hinge), back, spine (+X), hinge edge (−X), top, bottom.
 */
export function jewelCase(item, { tag = 'div', attrs = {} } = {}) {
  return el(tag, { ...attrs, class: `jc ${attrs.class ?? ''}`.trim(), style: { '--c': item.color, ...(attrs.style ?? {}) } },
    el('span', { class: 'jc-box' },
      el('span', { class: 'jc-f jc-front' },
        el('span', { class: 'jc-art' }, coverArt(item)),
        el('span', { class: 'jc-hinge', 'aria-hidden': 'true' }),
        el('span', { class: 'jc-gloss', 'aria-hidden': 'true' })),
      el('span', { class: 'jc-f jc-back', 'aria-hidden': 'true' }),
      el('span', { class: 'jc-f jc-spine', 'aria-hidden': 'true' },
        el('span', { class: 'jc-spine-no' }, item.no),
        el('span', { class: 'jc-spine-t' }, item.title),
        el('span', { class: 'jc-spine-y' }, item.year ?? '')),
      el('span', { class: 'jc-f jc-edge', 'aria-hidden': 'true' }),
      el('span', { class: 'jc-f jc-top', 'aria-hidden': 'true' }),
      el('span', { class: 'jc-f jc-bottom', 'aria-hidden': 'true' })));
}

/** The CD: printed label = the entry's logo (or initials) on its color. */
export function disc(item) {
  // The CD is printed with the album art; older fallbacks (logo, photo, video still) if there's none.
  const logo = item.photo ?? item.org?.logo?.src ?? (item.kind === 'about' ? item.profile?.headshot : null)
    ?? (item.kind === 'cover' ? ytThumb(item.cover.youtubeId) : null)
    ?? (item.kind === 'covers' ? ytThumb(item.covers[0].youtubeId) : null);
  return el('span', { class: 'cd', style: { '--c': item.color }, 'aria-hidden': 'true' },
    el('span', { class: 'cd-print' },
      present(logo) ? img(logo, 'cd-logo') : el('span', { class: 'cd-mono' }, item.interest?.emoji ?? item.title.slice(0, 2)),
      el('span', { class: 'cd-ring' }),
      el('span', { class: 'cd-txt' }, `${item.title} · No. ${item.no}`)),
    el('span', { class: 'cd-hole' }),
    el('span', { class: 'cd-sheen' }));
}
