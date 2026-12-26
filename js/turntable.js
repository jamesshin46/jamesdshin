// Landing module: James's album, opened.
// Several stagings of the same album live here (content/turntable.json "design", or ?album= in the
// URL to compare): "gatefold" (the case opens; the CD goes on a player; the inclusions fly out), "pages" (glass pages slide out from behind the cover), "jewel" (a frosted jewel
// case unfolds into panels), "turntable" (a flat-lay: the record goes on a turntable and the
// inclusions drop onto the table), and "box" (a box whose lid opens and everything flies out).
// Whatever the staging, every piece stands for a section; clicking one bursts a ring in its color
// and flips the piece over into a page about that section.
// No WebGL (CLAUDE.md allows no 3D library): CSS 3D + the Web Animations API.

import { store } from './data.js';
import { el, present, reducedMotion, toast } from './utils.js';
import { icon } from './icons.js';
import { logoOrb, orgDatesLabel, orgLogo } from './orgs.js';

/* ---------- helpers ---------- */

const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeOutBack = t => { const c = 1.3; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = t => Math.min(1, Math.max(0, t));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, d) => clamp01((t - a) / d);
const wait = ms => new Promise(r => setTimeout(r, ms));
const f1 = v => v.toFixed(1), f2 = v => v.toFixed(2), f3 = v => v.toFixed(3);
const T3 = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) =>
  `translate3d(${f1(x)}px, ${f1(y)}px, ${f1(z)}px) rotateX(${f2(rx)}deg) rotateY(${f2(ry)}deg) rotateZ(${f2(rz)}deg) scale(${f3(s)})`;

const CONTENT_OF = { cover: 'about', record: 'experience', cards: 'clubs', booklet: 'education', stickers: 'interests', postcard: 'contact' };
const PART_IDS = Object.keys(CONTENT_OF);

/* ---------- album art (assets/album/, the "[NEW YORK MINUTE]" mini-album concept) ---------- */

const ART = {
  cover:    { src: 'assets/album/album_cover.jpg',    w: 300, h: 300, r: 3 },
  cd:       { src: 'assets/album/album_cd.jpg',       w: 284, h: 284, r: '50%' },
  booklet:  { src: 'assets/album/album_book.png',     w: 200, h: 224, r: 4 },
  stickers: { src: 'assets/album/album_stickers.png', w: 184, h: 128, r: 8 },
  postcard: { src: 'assets/album/album_postcard.png', w: 216, h: 140, r: 5 }
};
const CARD_ART = ['assets/album/album_pc_knesis.png', 'assets/album/album_pc_acu.png', 'assets/album/album_pc_bap.png'];
const CARD_FAN = [[-62, 8, -9], [0, 0, 0], [62, 8, 9]];

const img = (src, extra = {}) => el('img', { src, alt: '', decoding: 'async', draggable: 'false', ...extra });
const sheen = () => el('span', { class: 'al-sheen', 'aria-hidden': 'true' });
const centered = (w, h) => ({ width: `${w}px`, height: `${h}px`, left: `${-w / 2}px`, top: `${-h / 2}px` });

function artFace(a, extra = {}) {
  return el('div', { class: 'al-art', ...extra, style: { ...centered(a.w, a.h), borderRadius: typeof a.r === 'number' ? `${a.r}px` : a.r, ...(extra.style ?? {}) } },
    img(a.src, { width: a.w, height: a.h }), sheen());
}
const photocards = (scale = 1) => CARD_FAN.map((f, i) => artFace({ src: CARD_ART[i], w: 112 * scale, h: 164 * scale, r: 8 },
  { class: 'al-art al-pc', style: { transform: `translate(${f[0] * scale}px, ${f[1] * scale}px) rotate(${f[2]}deg)` } }));

/* ---------- section content, used on the glass/frosted panels ---------- */

const C = {
  about() {
    const prof = store.profile ?? {};
    const study = prof.heroStudy ?? {};
    const photo = present(prof.aboutImage) ? prof.aboutImage : prof.headshot;
    return [
      el('div', { class: 'pn-photo' }, present(photo) && img(photo)),
      el('p', { class: 'pn-hi' }, present(prof.aboutHeadline) ? prof.aboutHeadline : prof.name ?? ''),
      (study.majors?.length || present(study.school)) && el('p', { class: 'pn-study' },
        (study.majors ?? []).filter(present).join(' · '), present(study.school) && el('span', {}, study.school))
    ];
  },
  experience(n = 6) {
    return [el('p', { class: 'pn-kicker' }, 'Side A'), rows((store.experience ?? []).slice(0, n), o => o.roles?.[0]?.title)];
  },
  clubs(n = 6) {
    return [el('p', { class: 'pn-kicker' }, 'Featuring'), rows((store.clubs ?? []).slice(0, n), o => o.roles?.[0]?.title)];
  },
  education(n = 3) {
    return [el('p', { class: 'pn-kicker' }, 'Credits'), rows((store.education ?? []).slice(0, n), o => o.roles?.[0]?.title ?? o.tagline, false)];
  },
  interests(n = 8) {
    return [el('p', { class: 'pn-kicker' }, 'Bonus tracks'),
      el('ul', { class: 'pn-tags' }, (store.interests ?? []).slice(0, n).map(i => el('li', {}, el('span', { 'aria-hidden': 'true' }, i.emoji ?? '✦'), i.label)))];
  },
  contact() {
    const c = store.profile?.contact ?? {};
    return [
      present(c.headline) && el('p', { class: 'pn-hi pn-hi--sm' }, c.headline),
      el('ul', { class: 'pn-links' }, (c.links ?? []).map(l => el('li', {}, el('b', {}, l.label), el('span', {}, l.value ?? ''))))
    ];
  }
};
function rows(list, sub, numbered = true) {
  return el('ol', { class: `pn-rows${numbered ? '' : ' pn-rows--plain'}` }, list.map((o, i) => el('li', {},
    numbered && el('span', { class: 'pn-no num' }, String(i + 1).padStart(2, '0')),
    el('span', { class: 'pn-logo' }, orgLogo(o)),
    el('span', { class: 'pn-text' }, el('b', {}, o.name), el('span', {}, sub(o) ?? '')))));
}
const partOf = id => store.turntable?.parts?.find(p => p.id === id) ?? {};

/** A panel with a section's real content. skin: "glass" (dark frosted) or "frost" (light jewel-case plastic). */
function panel(id, w, h, skin = 'glass', { compact = false, tab = false } = {}) {
  const p = partOf(id);
  const kind = CONTENT_OF[id];
  const body = kind === 'experience' ? C.experience(compact ? 3 : 6) : kind === 'clubs' ? C.clubs(compact ? 3 : 6)
    : kind === 'education' ? C.education(compact ? 1 : 3) : kind === 'interests' ? C.interests(compact ? 4 : 8) : C[kind]();
  return el('div', { class: `pn pn--${skin} pn--${kind}${compact ? ' pn--compact' : ''}`, style: centered(w, h) },
    el('div', { class: 'pn-head' }, el('span', {}, `[${p.layer ?? kind}]`), el('span', { class: 'pn-dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'))),
    el('div', { class: 'pn-body' }, ...body),
    tab && el('span', { class: 'pn-tab', 'aria-hidden': 'true' }, el('span', { class: 'num' }, p.num ?? ''), p.layer ?? ''),
    sheen());
}

/* =====================================================================================
   Designs. Each one builds its scene and pieces, and poses everything for a given t
   (0 closed → 1 open). The shared code handles input, labels, pages and the frame loop.
   ===================================================================================== */

const SVG = 'http://www.w3.org/2000/svg';
function trail(cls) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', `ab-trail ${cls}`);
  svg.setAttribute('viewBox', '-640 -640 1280 1280');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '1280'); svg.setAttribute('height', '1280');
  const c = document.createElementNS(SVG, 'circle');
  c.setAttribute('r', '600'); c.setAttribute('pathLength', '100');
  svg.append(c);
  return svg;
}
const vizRing = () => el('div', { class: 'al-viz', 'aria-hidden': 'true' }, Array.from({ length: 64 }, (_, i) =>
  el('span', { class: 'al-viz-bar', style: { '--a': `${(i * 360) / 64}deg`, '--d': `${-((i * 137) % 100) / 100}s`, '--s': `${0.55 + ((i * 53) % 45) / 100}s` } })));

const DESIGNS = {};

/* ---------- box: the lid opens and everything flies out of the light (GIFs 1-3) ---------- */
{
  const BOX_H = 64;
  const SLOTS = {
    wide: { box: [0, 190], cd: [0, 60, 170],
      cover: [-455, -185, 30, -6, 16, 1], record: [0, -262, 270, 2, 0, 0.9], cards: [455, -175, 40, 6, -16, 1.05],
      booklet: [-490, 195, 60, -8, 14, 1], stickers: [500, 95, 70, 7, -14, 1.2], postcard: [290, 290, 110, 4, -8, 1.05] },
    narrow: { box: [0, 250], cd: [0, 120, 150],
      cover: [-250, -620, 30, -5, 12, 1], record: [0, -230, 270, 2, 0, 0.95], cards: [250, -620, 40, 6, -12, 1.05],
      booklet: [-335, 330, 60, -7, 14, 1.05], stickers: [335, 330, 70, 6, -14, 1.2], postcard: [0, 590, 110, 3, 0, 1.15] }
  };
  const LAUNCH = { record: 0.42, cover: 0.47, cards: 0.52, booklet: 0.565, stickers: 0.6, postcard: 0.63 };
  const SIZE = { cover: [240, 300], record: [280, 340], cards: [236, 180], booklet: [200, 224], stickers: [184, 128], postcard: [216, 140] };
  DESIGNS.box = {
    dims: { wide: [1360, 920], narrow: [940, 1600] }, openMs: 2900, closeMs: 950,
    size: id => SIZE[id],
    piece(id) {
      if (id === 'cover') return panel('cover', 240, 300);
      if (id === 'record') return panel('record', 280, 340);
      if (id === 'cards') return photocards();
      return artFace(ART[id]);
    },
    scene() {
      const name = store.profile?.name ?? '';
      const wall = side => el('span', { class: `ab-wall ab-wall--${side}` },
        side === 'front' && el('span', { class: 'ab-spine' }, el('b', {}, name), el('span', {}, 'The 1st Mini Album'), el('span', {}, '[New York Minute]')));
      const orgs = [...(store.experience ?? []), ...(store.clubs ?? [])].slice(0, 9);
      return [
        el('div', { class: 'ab-glow', 'aria-hidden': 'true' }),
        trail('ab-trail--a'), trail('ab-trail--b'),
        el('div', { class: 'ab-box', 'aria-hidden': 'true' },
          el('span', { class: 'ab-floor' }), wall('back'), wall('left'), wall('right'), wall('front'),
          el('div', { class: 'ab-lid' },
            el('div', { class: 'ab-lid-out' }, img(ART.cover.src), sheen()),
            el('div', { class: 'ab-lid-in' }, el('span', { class: 'ab-liner-kicker' }, 'Thank you for listening'),
              el('span', { class: 'ab-liner-title' }, '[New York Minute]'), el('span', { class: 'ab-liner-sub' }, name)))),
        el('div', { class: 'ab-cd', dataset: { part: 'record' } }, vizRing(), artFace(ART.cd)),
        orgs.map(o => el('div', { class: 'ab-badge', 'aria-hidden': 'true' }, logoOrb(o, { shape: 'circle' })))
      ];
    },
    frame(c) {
      const { t, opening, time, rm, narrow } = c;
      const L = SLOTS[narrow ? 'narrow' : 'wide'];
      const q = c.q ??= { box: c.$('.ab-box'), lid: c.$('.ab-lid'), cd: c.$('.ab-cd'), glow: c.$('.ab-glow'), badges: c.$$('.ab-badge') };
      const cam = easeInOut(seg(t, 0, 0.42));
      c.camera({ y: lerp((narrow ? -L.box[1] - 40 : -L.box[1] + 10), narrow ? -48 / c.scale : 0, cam), s: lerp(narrow ? 1.9 : 1.45, 1, cam), lean: lerp(0.35, 1, seg(t, 0.4, 0.6)) });
      c.classes({ 'is-lit': t > 0.12, 'is-viz': t > 0.55 && opening });
      q.box.style.transform = `translate3d(${L.box[0]}px, ${L.box[1]}px, 0px) rotateX(${f2(lerp(16, 58, cam))}deg) rotateZ(${f2(lerp(0, -20, cam))}deg)`;
      const lidQ = seg(t, 0.14, 0.3);
      const lidA = (opening ? easeOutBack(lidQ) : easeOut(lidQ)) * 108 + c.peek * 9 + (opening ? Math.sin(Math.PI * seg(t, 0.06, 0.1)) * 3 : 0);
      q.lid.style.transform = `translateZ(${BOX_H}px) rotateX(${f2(lidA)}deg)`;
      const light = Math.max(c.peek * 0.35, seg(t, 0.12, 0.2) * lerp(1, 0.55, seg(t, 0.6, 0.4)));
      q.box.style.setProperty('--light', f3(light));
      q.glow.style.transform = `translate3d(${L.box[0]}px, ${L.box[1] - 40}px, 20px) scale(${f3(0.5 + 0.7 * light)})`;
      q.glow.style.opacity = f3(light);
      const cq = seg(t, 0.3, 0.3), ce = opening ? easeOutBack(cq) : easeOut(cq);
      const cLift = c.f === 'record' ? 24 * Math.max(c.focusAmt, 0.4) : 0;
      q.cd.style.transform = T3(L.cd[0], lerp(L.box[1], L.cd[1], ce) + (rm ? 0 : Math.sin(time * 1.2) * 6 * cq), lerp(-10, L.cd[2], ce) + cLift, lerp(50, 14, ce), 0, lerp(-200, 0, ce), lerp(0.7, 0.88, ce));
      q.cd.style.opacity = String(clamp01(cq * 5));
      q.cd.classList.toggle('is-spinning', cq > 0.6);
      q.cd.classList.toggle('is-dim', !!c.f && c.f !== 'record');
      c.ids.forEach((id, i) => {
        const s = L[id]; if (!s) return;
        const local = seg(t, LAUNCH[id] ?? 0.5, 0.3);
        const k = opening ? easeOutBack(local) : easeOut(local);
        const arc = Math.sin(Math.PI * local) * (narrow ? 160 : 110);
        const bob = rm ? 0 : Math.sin(time * 1.1 + i * 1.7) * 7 * local;
        const lift = c.lift[id];
        c.place(id, T3(lerp(L.box[0], s[0], k), lerp(L.box[1] - 30, s[1], k) - arc + bob, lerp(-20, s[2], k) + lift * 50 + c.focusZ(id),
          0, s[4] * k, s[3] * k + (1 - k) * (i % 2 ? -40 : 40), lerp(0.3, s[5], k) * (1 + lift * 0.05)), clamp01(local * 6));
        if (opening && local >= 1) c.landed(id);
      });
      const bo = seg(t, 0.62, 0.3);
      q.badges.forEach((b, i) => {
        const a = (i / q.badges.length) * Math.PI * 2 + (rm ? 0 : time * 0.12);
        b.style.transform = `translate3d(${f1(Math.cos(a) * (narrow ? 430 : 610))}px, ${f1(30 + Math.sin(a) * (narrow ? 120 : 150))}px, ${f1(Math.sin(a) * 260)}px) scale(${f3(0.6 + 0.4 * bo)})`;
        b.style.opacity = f3(bo * (0.55 + 0.45 * (Math.sin(a) + 1) / 2));
      });
    }
  };
}

/* ---------- pages: glass pages slide out from behind the cover (GIF 6) ---------- */
{
  const ORDER = ['cover', 'record', 'cards', 'booklet', 'stickers', 'postcard'];
  const PW = 300, PH = 390;
  DESIGNS.pages = {
    dims: { wide: [1520, 900], narrow: [520, 1330] }, openMs: 2600, closeMs: 900, selfLabel: true,
    size: () => [PW, PH],
    piece: id => panel(id, PW, PH, 'glass', { tab: true }),
    pageArt: id => panel(id, PW, PH, 'glass'),
    scene: () => [
      el('div', { class: 'pg-floor', 'aria-hidden': 'true' }),
      el('div', { class: 'pg-cover', 'aria-hidden': 'true' },
        el('span', { class: 'pg-cover-edge' }), el('div', { class: 'pg-cover-face' }, img(ART.cover.src), sheen()))
    ],
    frame(c) {
      const { t, opening, time, rm, narrow } = c;
      const q = c.q ??= { cover: c.$('.pg-cover'), floor: c.$('.pg-floor') };
      const open = easeInOut(seg(t, 0.08, 0.42));
      c.camera({ y: narrow ? -20 : 0, s: lerp(narrow ? 1.25 : 1.3, 1, open), lean: lerp(0.4, 1, open) });
      c.classes({ 'is-lit': t > 0.1, 'is-viz': t > 0.6 && opening });
      // The cover pops toward you, then slides aside and turns to present the pages.
      const pop = Math.sin(Math.PI * seg(t, 0, 0.22)) * (opening ? 1 : 0);
      const cv = narrow
        ? [0, lerp(0, -590, open), lerp(0, -60, open), lerp(0, 16, open), 0, lerp(0, -3, open), lerp(1, 0.42, open)]
        : [lerp(0, -505, open), lerp(0, 10, open), lerp(0, 120, open), 0, lerp(-12, 22, open), 0, 1.05];
      const bob = rm ? 0 : Math.sin(time * 0.9) * 5 * open;
      q.cover.style.transform = T3(cv[0], cv[1] + bob, cv[2] + pop * 60, cv[3] - c.peek * 4, cv[4] + c.peek * 10, cv[5], cv[6] * (1 + pop * 0.04));
      q.floor.style.opacity = f3(open);
      // Pages are dealt out of the sleeve one after another into a receding, fanned stack.
      c.ids.forEach(id => {
        const i = ORDER.indexOf(id);
        const local = seg(t, 0.26 + i * 0.065, 0.42);
        const k = opening ? easeOutBack(local) : easeOut(local);
        const lift = c.lift[id];
        const slot = narrow
          ? [0, -345 + i * 150, -i * 45, 14, 0, 0, 1]
          : [-215 + i * 165, -6 - i * 8, -i * 62, 0, -22, 0, 1];
        const sway = rm ? 0 : Math.sin(time * 0.8 + i * 0.9) * 4 * local;
        // Hover pulls the page up and toward you, out of the stack, so it can be read whole.
        const pull = narrow ? [0, -70 * lift, 140 * lift] : [0, -46 * lift, 180 * lift];
        c.place(id, T3(lerp(cv[0], slot[0], k) + pull[0], lerp(cv[1], slot[1], k) + sway + pull[1], lerp(cv[2] - 14 - i * 3, slot[2], k) + pull[2] + c.focusZ(id),
          lerp(cv[3], slot[3], k) * (1 - lift * 0.8), lerp(cv[4], slot[4], k) * (1 - lift * 0.7), 0, lerp(0.92, slot[6], k) * (1 + lift * 0.04)), local > 0 ? 1 : 0);
        if (opening && local >= 1) c.landed(id);
      });
    }
  };
}

/* ---------- jewel: a frosted jewel case unfolds like a cube net (GIF 7) ---------- */
{
  // Every panel is hinged on an edge of the tray (or of a panel that already unfolded) and starts
  // folded flat over the case. The cover is the About panel: its outside is the album art.
  const SZ = { cover: [300, 300], record: [300, 300], cards: [300, 200], postcard: [300, 200], booklet: [300, 200], stickers: [300, 200] };
  const WHEN = { cover: [0.16, 0.3], record: [0.34, 0.28], cards: [0.44, 0.28], postcard: [0.52, 0.28], booklet: [0.6, 0.26], stickers: [0.66, 0.26] };
  const H = { cover: 16, record: 10, cards: 8, postcard: 6 }; // stacking heights while folded
  const hingeY = (y, a, d, h = 1) => `translate3d(0px, ${y}px, ${h}px) rotateX(${f2(a)}deg) translate3d(0px, ${d}px, 0px)`;
  const hingeX = (x, a, d, h = 1) => `translate3d(${x}px, 0px, ${h}px) rotateY(${f2(a)}deg) translate3d(${d}px, 0px, 0px)`;
  DESIGNS.jewel = {
    dims: { wide: [1120, 860], narrow: [720, 1180] }, openMs: 3000, closeMs: 1000, selfLabel: true,
    size: id => SZ[id],
    piece(id) {
      const [w, h] = SZ[id];
      const back = id === 'cover'
        ? el('div', { class: 'jw-back jw-back--cover', style: centered(w, h) }, img(ART.cover.src), el('span', { class: 'jw-rim' }), sheen())
        : el('div', { class: 'jw-back', style: centered(w, h) }, el('span', { class: 'jw-ridges' }));
      const front = panel(id, w, h, 'frost', { compact: h < 300 });
      front.classList.add('jw-front');
      return [front, back];
    },
    pageArt: id => panel(id, ...SZ[id], 'frost'),
    scene: () => [
      el('div', { class: 'jw-shadow', 'aria-hidden': 'true' }),
      el('div', { class: 'jw-tray', 'aria-hidden': 'true' },
        el('span', { class: 'jw-well' }), el('span', { class: 'jw-tab jw-tab--a' }), el('span', { class: 'jw-tab jw-tab--b' }),
        el('div', { class: 'jw-cd', dataset: { part: 'record' } }, artFace(ART.cd)))
    ],
    frame(c) {
      const { t, opening, time, rm, narrow } = c;
      const q = c.q ??= { tray: c.$('.jw-tray'), cd: c.$('.jw-cd'), shadow: c.$('.jw-shadow') };
      const cam = easeInOut(seg(t, 0, 0.36));
      c.camera({ y: 0, s: lerp(narrow ? 1.5 : 1.3, 1, cam), rx: lerp(12, 4, cam), ry: lerp(-20, 0, cam), rz: lerp(-4, 0, cam), lean: lerp(0.5, 1, cam) });
      c.classes({ 'is-lit': t > 0.1, 'is-viz': t > 0.6 && opening });
      const T = narrow ? [-150, 150] : [0, 0]; // tray center
      q.tray.style.transform = `translate3d(${T[0]}px, ${T[1]}px, 0px)`;
      q.shadow.style.transform = `translate3d(${T[0]}px, ${T[1]}px, -2px) scale(${f3(lerp(0.5, narrow ? 1.6 : 1.9, seg(t, 0.15, 0.7)))})`;
      const spin = seg(t, 0.5, 0.2);
      q.cd.classList.toggle('is-spinning', spin > 0.5);
      q.cd.classList.toggle('is-dim', !!c.f);
      // Unfold angle per panel: 1 = folded over the case, 0 = flat in the net.
      const fold = id => {
        const [a, d] = WHEN[id]; const k = seg(t, a, d);
        const e = opening ? easeOutBack(k) : easeOut(k);
        return { k, u: 1 - e + (id === 'cover' ? c.peek * 0.06 : 0) };
      };
      const breathe = (id, i) => (rm ? 0 : Math.sin(time * 0.9 + i) * 2.5 * cam) + c.lift[id] * 26 + c.focusZ(id) * 0.5;
      const base = `translate3d(${T[0]}px, ${T[1]}px, 0px) `;
      const P = Object.fromEntries(c.ids.map(id => [id, fold(id)]));
      const chain = {};
      if (narrow) {
        chain.cover    = base + hingeY(-150, -180 * P.cover.u, -150, H.cover);
        chain.record   = base + hingeX(150, -180 * P.record.u, 150, H.record);
        chain.postcard = base + hingeY(150, 180 * P.postcard.u, 100, H.postcard);
        chain.cards    = chain.record + ' ' + hingeY(-150, -180 * P.cards.u, -100);
        chain.stickers = chain.record + ' ' + hingeY(150, 180 * P.stickers.u, 100);
        chain.booklet  = chain.cover + ' ' + hingeY(-150, -180 * P.booklet.u, -100);
      } else {
        chain.cover    = base + hingeX(-150, 180 * P.cover.u, -150, H.cover);
        chain.record   = base + hingeX(150, -180 * P.record.u, 150, H.record);
        chain.cards    = base + hingeY(-150, -180 * P.cards.u, -100, H.cards);
        chain.postcard = base + hingeY(150, 180 * P.postcard.u, 100, H.postcard);
        chain.booklet  = chain.cover + ' ' + hingeY(-150, -180 * P.booklet.u, -100);
        chain.stickers = chain.record + ' ' + hingeY(150, 180 * P.stickers.u, 100);
      }
      // Which side faces you: a panel chained onto another flips with it.
      const parent = { booklet: 'cover', stickers: narrow ? 'record' : 'record', cards: narrow ? 'record' : null };
      const flipped = id => (P[id].u > 0.5) !== (parent[id] ? flipped(parent[id]) : false);
      c.ids.forEach((id, i) => {
        c.place(id, `${chain[id]} translateZ(${f1(breathe(id, i))}px)`, 1);
        c.items[id].classList.toggle('is-flipped', flipped(id));
        if (opening && P[id].k >= 1) c.landed(id);
      });
    }
  };
}

/* ---------- turntable: a flat-lay on a dark table (GIF 5) ---------- */
{
  const SLOTS = {
    wide: { deck: [-30, -40], sleeve: [-540, -300, -12, 0.82],
      cover: [440, -250, 8], record: [-480, 240, -8], cards: [560, 110, -6], booklet: [-575, -10, 6], stickers: [-40, 300, -4], postcard: [340, 310, 9] },
    narrow: { deck: [0, -230], sleeve: [-270, -650, -10, 0.7],
      cover: [260, -650, 8], record: [-235, 120, -7], cards: [250, 130, -6], booklet: [-250, 440, 6], stickers: [240, 420, -5], postcard: [-10, 610, 6] }
  };
  const SZ = { cover: [176, 250], record: [270, 170], cards: [236, 180], booklet: [200, 224], stickers: [221, 154], postcard: [250, 150] };
  const DROP = { cover: 0.5, record: 0.56, cards: 0.61, booklet: 0.66, stickers: 0.7, postcard: 0.74 };
  function badge() {
    const prof = store.profile ?? {};
    const photo = present(prof.aboutImage) ? prof.aboutImage : prof.headshot;
    return el('div', { class: 'tb-badge', style: centered(...SZ.cover) },
      el('span', { class: 'tb-strap' }), el('span', { class: 'tb-clip' }),
      el('div', { class: 'tb-badge-card' },
        el('span', { class: 'tb-badge-top' }, el('b', {}, 'ALL ACCESS'), el('span', {}, '[NYM] Tour')),
        el('div', { class: 'tb-badge-photo' }, present(photo) && img(photo)),
        el('b', { class: 'tb-badge-name' }, prof.name ?? ''),
        el('span', { class: 'tb-badge-role' }, 'About me'),
        el('span', { class: 'tb-code', 'aria-hidden': 'true' })), sheen());
  }
  function cassette() {
    const ex = (store.experience ?? []).slice(0, 3);
    return el('div', { class: 'tb-tape', style: centered(...SZ.record) },
      el('div', { class: 'tb-tape-label' },
        el('span', { class: 'tb-tape-side' }, 'A'),
        el('b', {}, 'Experience'),
        el('span', { class: 'tb-tape-list' }, ex.map(o => o.name).join(' · '))),
      el('div', { class: 'tb-tape-window' }, el('span', { class: 'tb-reel' }), el('span', { class: 'tb-reel' })),
      el('span', { class: 'tb-tape-foot' }), sheen());
  }
  function tickets() {
    const prof = store.profile ?? {};
    const email = prof.contact?.links?.find(l => l.type === 'email');
    const tix = i => el('div', { class: `tb-ticket tb-ticket--${i}` },
      el('div', { class: 'tb-ticket-main' }, el('span', { class: 'tb-ticket-kicker' }, 'Admit one'), el('b', {}, 'Get in touch'),
        el('span', {}, email?.value ?? prof.name ?? '')),
      el('div', { class: 'tb-ticket-stub' }, el('span', { class: 'tb-code' }), el('span', { class: 'num' }, `No. 00${i}`)));
    return el('div', { class: 'tb-tix', style: centered(...SZ.postcard) }, tix(2), tix(1), sheen());
  }
  DESIGNS.turntable = {
    dims: { wide: [1440, 900], narrow: [940, 1720] }, openMs: 3200, closeMs: 1000,
    size: id => SZ[id],
    piece(id) {
      if (id === 'cover') return badge();
      if (id === 'record') return cassette();
      if (id === 'postcard') return tickets();
      if (id === 'cards') return photocards();
      if (id === 'stickers') return artFace({ ...ART.stickers, w: 221, h: 154 });
      return artFace(ART[id]);
    },
    pageArt(id) { return this.piece(id); },
    scene: () => [
      el('div', { class: 'tb-table', 'aria-hidden': 'true' }),
      el('div', { class: 'tb-deck', 'aria-hidden': 'true' },
        el('span', { class: 'tb-platter' }),
        el('span', { class: 'tb-pitch' }, el('i')),
        el('span', { class: 'tb-knob tb-knob--a' }), el('span', { class: 'tb-knob tb-knob--b' }), el('span', { class: 'tb-led' }),
        el('div', { class: 'tb-arm' }, el('span', { class: 'tb-arm-base' }), el('span', { class: 'tb-arm-bar' }), el('span', { class: 'tb-arm-head' }))),
      el('div', { class: 'tb-vinyl', 'aria-hidden': 'true' }, vizRing(),
        el('div', { class: 'tb-disc' }, el('span', { class: 'tb-label' }, img(ART.cover.src)))),
      el('div', { class: 'tb-sleeve', 'aria-hidden': 'true' }, img(ART.cover.src), sheen())
    ],
    frame(c) {
      const { t, opening, time, rm, narrow } = c;
      const L = SLOTS[narrow ? 'narrow' : 'wide'];
      const q = c.q ??= { deck: c.$('.tb-deck'), arm: c.$('.tb-arm'), vinyl: c.$('.tb-vinyl'), sleeve: c.$('.tb-sleeve'), table: c.$('.tb-table') };
      const cam = easeInOut(seg(t, 0, 0.4));
      c.camera({ y: lerp(0, narrow ? -115 : 10, cam), s: lerp(narrow ? 1.5 : 1.3, 1, cam), rx: lerp(0, 40, cam), rz: lerp(0, -3, cam), lean: lerp(0.4, 0.8, cam) });
      c.classes({ 'is-lit': t > 0.1, 'is-viz': t > 0.66 && opening });
      q.table.style.opacity = f3(cam);
      // The deck rises into view as the sleeve slides off it.
      const dk = easeOut(seg(t, 0.12, 0.3));
      q.deck.style.transform = T3(L.deck[0], L.deck[1], lerp(-40, 0, dk), 0, 0, 0, lerp(0.92, 1, dk));
      q.deck.style.opacity = f3(dk);
      const sl = easeInOut(seg(t, 0.1, 0.36));
      const S = L.sleeve;
      const sleeveZ = lerp(40, 22, sl) - 18 * seg(t, 0.46, 0.2);
      q.sleeve.style.transform = T3(lerp(0, S[0], sl), lerp(0, S[1], sl), sleeveZ + c.peek * 14, 0, c.peek * -6, lerp(0, S[2], sl), lerp(1, S[3], sl));
      // The record slides out of the sleeve, floats over to the platter and drops onto it.
      const out = easeOut(seg(t, 0.2, 0.22)), over = easeInOut(seg(t, 0.34, 0.2)), drop = seg(t, 0.52, 0.1);
      const px = L.deck[0] - 70, py = L.deck[1];
      const sx = lerp(0, S[0], sl) + out * 150 * (1 - over), sy = lerp(0, S[1], sl);
      // It stays inside (under) the sleeve until it has slid clear, then lifts over to the platter.
      const vz = lerp(Math.max(10, sleeveZ - 10), 70, easeOut(over));
      q.vinyl.style.transform = T3(lerp(sx, px, over), lerp(sy, py, over), vz * (1 - drop) + 8 * drop + Math.sin(Math.PI * drop) * 6 * (1 - drop), 0, 0, 0, 1);
      q.vinyl.style.opacity = t > 0.18 ? '1' : '0';
      q.vinyl.classList.toggle('is-spinning', t > 0.62);
      q.arm.style.transform = `rotate(${f2(lerp(0, 24, easeInOut(seg(t, 0.6, 0.12))))}deg)`;
      // Inclusions drop onto the table one by one and land with a little bounce.
      c.ids.forEach(id => {
        const s = L[id]; if (!s) return;
        const k = seg(t, DROP[id], 0.24);
        const fall = opening ? easeOutBack(k) : easeOut(k);
        const lift = c.lift[id];
        c.place(id, T3(s[0], s[1] - (1 - fall) * 60, lerp(380, 2, fall) + lift * 46 + c.focusZ(id), lift * -6, 0, s[2] + (1 - fall) * 28, (1 + lift * 0.04)), clamp01(k * 5));
        c.items[id].style.setProperty('--lift', f3(Math.max(lift, 1 - fall)));
        if (opening && k >= 1) c.landed(id);
      });
    }
  };
}
/* ---------- gatefold: the case opens, the CD goes on a player, the inclusions fly out (GIF 4) ---------- */
{
  let uid = 0;
  const S = (tag, attrs = {}, ...kids) => {
    const n = document.createElementNS(SVG, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    n.append(...kids.filter(Boolean));
    return n;
  };
  const SZ = { cover: [176, 250], record: [320, 70], cards: [260, 170], booklet: [360, 250], stickers: [221, 154], postcard: [216, 140] };
  // [x, y, z, rotateX, rotateY, rotateZ, scale]
  const SLOTS = {
    wide: {
      case: [-130, -80, 0, 0, 10, 0, 1],
      cd: [210, 0, 70],
      cover:    [-450, -215, 60, 0, 12, 4, 1],
      record:   [220, 180, 90, 0, -4, 0, 1],
      cards:    [-575, -10, 40, 0, 18, -14, 0.95],
      booklet:  [-370, 250, 70, 0, 14, -3, 0.92],
      stickers: [420, 325, 40, 62, 0, 8, 1.5],
      postcard: [570, 60, 50, 0, -22, 7, 1.05]
    },
    narrow: {
      case: [-165, -600, 0, 0, 6, 0, 0.9],
      cd: [160, -385, 70],
      cover:    [-255, -165, 60, 0, 10, 4, 1.05],
      record:   [150, -220, 90, 0, -3, 0, 0.95],
      cards:    [240, 40, 40, 0, -10, 12, 1],
      booklet:  [-190, 290, 70, 0, 8, -2, 0.95],
      stickers: [255, 300, 40, 60, 0, -8, 1.3],
      postcard: [20, 535, 50, 0, 6, -5, 1.05]
    }
  };
  const FLY = { cover: 0.5, cards: 0.55, booklet: 0.6, stickers: 0.66, postcard: 0.7 };

  function idBadge() {
    const prof = store.profile ?? {};
    const photo = present(prof.aboutImage) ? prof.aboutImage : prof.headshot;
    return el('div', { class: 'tb-badge gf-badge', style: centered(...SZ.cover) },
      S('svg', { class: 'gf-cord', viewBox: '0 0 220 160', width: 220, height: 160, 'aria-hidden': 'true' },
        S('path', { d: 'M110 156 C 80 110, 30 80, 50 30 C 66 -6, 150 -8, 168 28 C 186 70, 140 110, 110 156', fill: 'none', stroke: '#5b49b8', 'stroke-width': 5, 'stroke-linecap': 'round' })),
      el('span', { class: 'tb-clip' }),
      el('div', { class: 'tb-badge-card' },
        el('span', { class: 'tb-badge-top' }, el('b', {}, 'ALL ACCESS'), el('span', {}, '[NYM]')),
        el('div', { class: 'tb-badge-photo' }, present(photo) && img(photo)),
        el('b', { class: 'tb-badge-name' }, prof.name ?? ''),
        el('span', { class: 'tb-badge-role gf-badge-role' }, 'About'),
        el('span', { class: 'tb-code', 'aria-hidden': 'true' })), sheen());
  }

  function wristband() {
    const id = `gf-band-${++uid}`;
    const clubs = (store.clubs ?? []).slice(0, 3).map(o => o.name).join('  ·  ');
    return el('div', { class: 'gf-band', style: centered(...SZ.cards) },
      S('svg', { viewBox: '-130 -85 260 170', width: SZ.cards[0], height: SZ.cards[1], 'aria-hidden': 'true' },
        S('defs', {},
          S('linearGradient', { id: `${id}-g`, x1: '0', x2: '1', y1: '0', y2: '0' },
            S('stop', { offset: '0', 'stop-color': '#b9a6ff' }), S('stop', { offset: '0.5', 'stop-color': '#7b5cf0' }), S('stop', { offset: '1', 'stop-color': '#c7b8ff' })),
          S('path', { id: `${id}-p`, d: 'M -112 -4 A 112 50 0 0 0 112 -4' })),
        S('path', { d: 'M -112 -4 A 112 50 0 0 1 112 -4', fill: 'none', stroke: '#4b3a9c', 'stroke-width': 24 }),
        S('path', { d: 'M -112 -4 A 112 50 0 0 0 112 -4', fill: 'none', stroke: `url(#${id}-g)`, 'stroke-width': 26 }),
        S('path', { d: 'M -112 -4 A 112 50 0 0 0 112 -4', fill: 'none', stroke: 'rgba(255,255,255,0.35)', 'stroke-width': 1.5, 'stroke-dasharray': '3 5', transform: 'translate(0 10)' }),
        S('text', { class: 'gf-band-text' }, S('textPath', { href: `#${id}-p`, startOffset: '50%', 'text-anchor': 'middle' }, 'CLUBS & COMMUNITIES')),
        S('rect', { x: -16, y: 36, width: 32, height: 18, rx: 4, fill: '#2b2160' }),
        S('path', { d: 'M -6 52 L -22 82 L -10 78 L -4 86 Z M 6 52 L 20 80 L 9 77 L 3 86 Z', fill: '#7b5cf0' })),
      el('span', { class: 'gf-band-tag' }, clubs));
  }

  function zine() {
    const edu = (store.education ?? []).slice(0, 3);
    const prof = store.profile ?? {};
    const photo = present(prof.headshot) ? prof.headshot : prof.aboutImage;
    return el('div', { class: 'gf-zine' },
      el('div', { class: 'gf-fold gf-fold--a' }, el('span', { class: 'gf-z-kicker' }, 'Liner notes'), el('b', { class: 'gf-z-title' }, 'EDU', el('br'), 'CATION'), el('span', { class: 'gf-z-p' }, 'P')),
      el('div', { class: 'gf-fold gf-fold--b' }, el('span', { class: 'gf-z-kicker' }, 'Credits'),
        edu.map(o => el('p', { class: 'gf-z-credit' }, el('b', {}, o.name), el('span', {}, o.roles?.[0]?.title ?? o.tagline ?? '')))),
      el('div', { class: 'gf-fold gf-fold--c' }, el('div', { class: 'gf-z-photo' }, present(photo) && img(photo)),
        el('span', { class: 'gf-z-kicker' }, 'Track 00'), el('span', { class: 'gf-z-cap' }, 'Foundation')));
  }

  function player() {
    return el('div', { class: 'gf-player', style: centered(...SZ.record) },
      el('div', { class: 'gf-viz', 'aria-hidden': 'true' }, Array.from({ length: 34 }, (_, i) =>
        el('i', { style: { '--d': `${-((i * 137) % 100) / 100}s`, '--s': `${0.5 + ((i * 53) % 50) / 100}s`, '--h': `${30 + Math.round(60 * Math.sin((i / 33) * Math.PI))}%` } }))),
      el('div', { class: 'gf-deck' },
        el('span', { class: 'gf-slot', 'aria-hidden': 'true' }),
        el('div', { class: 'gf-screen' }, el('span', { class: 'gf-now num' }, 'A1'), el('span', { class: 'gf-track' }, (store.experience ?? [])[0]?.name ?? '')),
        el('span', { class: 'gf-ctrl', html: icon('prev', { size: 14 }) }),
        el('span', { class: 'gf-ctrl gf-ctrl--play', html: icon('pause', { size: 14 }) }),
        el('span', { class: 'gf-ctrl', html: icon('next', { size: 14 }) }),
        el('span', { class: 'gf-knob' })));
  }

  DESIGNS.gatefold = {
    dims: { wide: [1480, 900], narrow: [900, 1640] }, openMs: 3300, closeMs: 1000,
    size: id => SZ[id],
    piece(id) {
      if (id === 'cover') return idBadge();
      if (id === 'record') return player();
      if (id === 'cards') return wristband();
      if (id === 'booklet') return zine();
      return artFace(ART[id]);
    },
    pageArt(id) { return id === 'record' ? artFace(ART.cd) : this.piece(id); },
    scene: () => [
      el('div', { class: 'gf-floor', 'aria-hidden': 'true' }),
      el('div', { class: 'gf-case', title: 'Close the album' },
        el('div', { class: 'gf-tray' },
          el('div', { class: 'gf-tray-front' },
            // The inside of the gatefold is a speaker: it starts thumping once the CD is in the player.
            el('span', { class: 'gf-spk' }, el('span', { class: 'gf-spk-pulse' }), el('span', { class: 'gf-cone' }, el('span', { class: 'gf-cap' }))),
            el('span', { class: 'gf-tweet' }, el('span', { class: 'gf-tweet-dome' })),
            el('span', { class: 'gf-ribbon' })),
          el('div', { class: 'gf-tray-back' })),
        el('div', { class: 'gf-cover' }, img(ART.cover.src), sheen())),
      el('div', { class: 'gf-cd', dataset: { part: 'record' } }, artFace(ART.cd), el('span', { class: 'gf-iri' }))
    ],
    frame(c) {
      const { t, opening, time, rm, narrow } = c;
      const L = SLOTS[narrow ? 'narrow' : 'wide'];
      const q = c.q ??= { kase: c.$('.gf-case'), tray: c.$('.gf-tray'), cd: c.$('.gf-cd'), floor: c.$('.gf-floor'), track: c.$('.gf-track'), now: c.$('.gf-now'), last: -1 };
      const cam = easeInOut(seg(t, 0.04, 0.4));
      const closedY = narrow ? L.case[1] : -40;
      c.camera({ y: lerp(-closedY, narrow ? 80 : 0, cam), s: lerp(narrow ? 1.45 : 1.3, 1, cam), rx: lerp(0, 6, cam), lean: lerp(0.45, 1, cam) });
      c.classes({ 'is-lit': t > 0.1, 'is-viz': t > 0.72 && opening });
      q.floor.style.opacity = f3(cam);
      // The case: closed it faces you; the cover slides left while the tray panel swings out on its hinge.
      const K = L.case;
      const slide = easeInOut(seg(t, 0.08, 0.34));
      const tip = opening ? Math.sin(Math.PI * seg(t, 0, 0.12)) * 6 : 0;
      const bob = rm ? 0 : Math.sin(time * 0.8) * 4 * cam;
      q.kase.style.transform = T3(lerp(0, K[0], slide), lerp(closedY, K[1], slide) + bob, K[2],
        c.peek * -3, lerp(-14, K[4], slide) + tip + c.peek * 8, 0, lerp(1, K[6], slide));
      const hinge = 180 * (1 - (opening ? easeOutBack(seg(t, 0.12, 0.34)) : easeOut(seg(t, 0.12, 0.34))));
      q.tray.style.transform = `translate3d(165px, 0px, -6px) rotateY(${f2(hinge)}deg) translate3d(165px, 0px, 0px)`;
      q.tray.classList.toggle('is-flipped', hinge > 90);
      // The CD slides down out of the cover sleeve (behind the cover until it clears the edge), arcs over
      // the player, lines up just behind its slot, and drops straight in: everything below the slot line is
      // clipped, so it never crosses the player. Once it's in, the speaker thumps and the visualizer runs.
      const P = L.record, CD_S = 0.8, R = 142 * CD_S;
      const slotY = P[1] - 35 * P[6];
      const sleeve = [lerp(0, K[0], slide), lerp(closedY, K[1], slide)];
      const out = easeOut(seg(t, 0.34, 0.12)), go = easeInOut(seg(t, 0.46, 0.18)), ins = easeInOut(seg(t, 0.64, 0.1));
      const pulled = [sleeve[0], sleeve[1] + 330 * K[6] * out, -8];
      const above = [P[0], slotY - R - 12, P[2] - 8];
      const cx = lerp(pulled[0], above[0], go);
      const cy = lerp(pulled[1], above[1], go) - Math.sin(Math.PI * go) * 150 + ins * (2 * R + 16);
      const cz = lerp(pulled[2], above[2], go);
      q.cd.style.transform = T3(cx, cy, cz, 0, 0, 360 * go, CD_S);
      q.cd.style.setProperty('--clip-b', `${f1(ins > 0 ? Math.max(0, cy + R - slotY) / CD_S : 0)}px`);
      q.cd.style.opacity = t > 0.33 && ins < 1 ? '1' : '0';
      q.cd.classList.toggle('is-spinning', go > 0 && ins < 1);
      // The player screen steps through the tracklist (every role).
      const ex = store.experience ?? [];
      if (ex.length) {
        const k = rm ? 0 : Math.floor(time / 2.6) % ex.length;
        if (k !== q.last) { q.last = k; q.now.textContent = `A${k + 1}`; q.track.textContent = `${ex[k].name} · ${ex[k].roles?.[0]?.title ?? ''}`; }
      }
      // Inclusions: thrown out from behind the album, arcing into place; the player rises into view.
      c.ids.forEach((id, i) => {
        const s = L[id]; if (!s) return;
        const lift = c.lift[id];
        if (id === 'record') {
          const k = seg(t, 0.3, 0.3), e = opening ? easeOutBack(k) : easeOut(k);
          c.place(id, T3(s[0], lerp(s[1] + 220, s[1], e), s[2] + lift * 30 + c.focusZ(id), 0, s[4], 0, s[6] * (1 + lift * 0.03)), clamp01(k * 4));
          if (opening && k >= 1) c.landed(id);
          return;
        }
        const k = seg(t, FLY[id], 0.32);
        const e = opening ? easeOutBack(k) : easeOut(k);
        const from = [lerp(0, K[0], slide), lerp(closedY, K[1], slide), -80];
        const arc = Math.sin(Math.PI * k) * 120;
        const sway = rm ? 0 : Math.sin(time * 1.1 + i * 1.3) * (id === 'cover' ? 2.5 : 1.5) * k;
        const fl = id === 'stickers' ? 0 : (rm ? 0 : Math.sin(time * 0.9 + i) * 6 * k);
        c.place(id, T3(lerp(from[0], s[0], e), lerp(from[1], s[1], e) - arc + fl, lerp(from[2], s[2], e) + lift * 50 + c.focusZ(id),
          s[3] * e * (1 - lift * 0.35), s[4] * e, s[5] * e + sway + (1 - e) * (i % 2 ? -50 : 50), lerp(0.4, s[6], e) * (1 + lift * 0.05)), clamp01(k * 5));
        if (opening && k >= 1) c.landed(id);
      });
    }
  };
}

/* ---------- Pages: the back of the album ---------- */

const KIND = { experience: 'Experience', club: 'Club & community', education: 'Education' };

function trackRow(o, i, side = 'A') {
  return el('li', {}, el('a', { class: 'bk-track', href: `#/org/${encodeURIComponent(o.id)}` },
    el('span', { class: 'bk-track-no num' }, `${side}${i + 1}`),
    logoOrb(o, { shape: o.kind === 'club' ? 'circle' : 'square', size: 'node' }),
    el('span', { class: 'bk-track-main' },
      el('span', { class: 'bk-track-name' }, o.name),
      el('span', { class: 'bk-track-sub' }, o.roles[0]?.title ?? '')),
    el('span', { class: 'bk-track-time num' }, orgDatesLabel(o) ?? '')));
}

function pageBody(section) {
  const prof = store.profile;
  switch (section) {
    case 'experience':
      return el('div', { class: 'bk-block' },
        el('p', { class: 'bk-label' }, 'Side A'),
        el('ol', { class: 'bk-tracks' }, store.experience.map((o, i) => trackRow(o, i, 'A'))));
    case 'clubs':
      return el('div', { class: 'bk-block' },
        el('p', { class: 'bk-label' }, 'Featured artists'),
        el('ul', { class: 'bk-cards' }, store.clubs.map(o => el('li', {},
          el('a', { class: 'bk-card', href: `#/org/${encodeURIComponent(o.id)}`, style: { '--cc': o.color || 'var(--accent)' } },
            el('span', { class: 'bk-card-logo' }, orgLogo(o)),
            el('span', { class: 'bk-card-name' }, o.name),
            el('span', { class: 'bk-card-role' }, o.roles[0]?.title ?? ''),
            present(o.blurb) && el('span', { class: 'bk-card-blurb' }, o.blurb))))));
    case 'education':
      return el('div', { class: 'bk-block' },
        el('p', { class: 'bk-label' }, 'Liner notes'),
        el('ol', { class: 'bk-tracks' }, store.education.map((o, i) => trackRow(o, i, 'B'))));
    case 'about':
      return el('div', { class: 'bk-block bk-bio' },
        el('p', { class: 'bk-label' }, 'Artist bio'),
        present(prof.aboutHeadline) && el('p', { class: 'bk-bio-head' }, prof.aboutHeadline),
        (prof.bio ?? []).map(t => el('p', { class: 'bk-bio-p' }, t)),
        prof.quickFacts?.length > 0 && el('div', { class: 'bk-credits' },
          el('p', { class: 'bk-label' }, 'Credits'),
          el('dl', {}, prof.quickFacts.map(f => el('div', {}, el('dt', {}, f.label), el('dd', {}, f.value))))));
    case 'interests':
      return el('div', { class: 'bk-block' },
        el('p', { class: 'bk-label' }, 'Bonus tracks'),
        el('ul', { class: 'bk-bonus' }, (store.interests ?? []).map((it, i) => el('li', { class: 'bk-bonus-item', style: { '--i': i } },
          el('span', { class: 'bk-bonus-emoji', 'aria-hidden': 'true' }, it.emoji ?? '✦'),
          el('span', { class: 'bk-bonus-name' }, it.label),
          present(it.caption) && el('span', { class: 'bk-bonus-cap' }, it.caption)))));
    case 'contact': {
      const links = prof.contact?.links ?? [];
      const email = links.find(l => l.type === 'email');
      return el('div', { class: 'bk-block' },
        el('p', { class: 'bk-label' }, 'Booking & contact'),
        el('div', { class: 'bk-post' },
          el('div', { class: 'bk-post-left' },
            present(prof.contact?.headline) && el('p', { class: 'bk-post-head' }, prof.contact.headline),
            email && el('button', { class: 'pill-btn pill-btn--solid', type: 'button', onClick: async () => {
              const addr = email.value ?? email.url.replace(/^mailto:/, '');
              try { await navigator.clipboard.writeText(addr); toast('Email copied'); } catch { location.href = email.url; }
            } }, el('span', { html: icon('copy', { size: 16 }) }), email.value ?? 'Copy email')),
          el('ul', { class: 'bk-post-links' }, links.map(l => el('li', {},
            el('a', { href: l.url, ...(l.type === 'email' ? {} : { target: '_blank', rel: 'noopener' }) },
              el('span', { html: icon({ email: 'mail', linkedin: 'linkedin', github: 'github' }[l.type] ?? 'external', { size: 18 }) }), l.label))))));
    }
    default: return null;
  }
}


/** Artwork for the page's left column: the piece itself, big. */
function pageArt(id) {
  const p = partOf(id);
  const art = el('div', { class: `al-item al-item--${id} bk-art-item`, style: { '--pc': p.color || 'var(--accent)' } });
  const made = (design.pageArt ?? design.piece).call(design, id, p);
  art.append(...[made].flat().filter(Boolean));
  return el('div', { class: `bk-art bk-art--${designName}`, 'aria-hidden': 'true' }, art);
}

function pageFor(p, { onClose, onGo }) {
  return el('div', { class: 'bk', style: { '--pc': p.color || 'var(--accent)' } },
    pageArt(p.id),
    el('div', { class: 'bk-content' },
      el('button', { class: 'bk-back', type: 'button', onClick: onClose },
        el('span', { html: icon('chevronLeft', { size: 18 }) }), 'Back to the album'),
      el('p', { class: 'bk-num num' }, p.num),
      el('h2', { class: 'bk-title', id: 'al-page-title', tabindex: '-1' }, p.layer),
      present(p.line) && el('p', { class: 'bk-line' }, p.line),
      pageBody(p.section),
      el('button', { class: 'bk-go', type: 'button', onClick: onGo }, `See ${p.layer} on the page`, el('span', { html: icon('chevronDown', { size: 16 }) }))));
}

/* ---------- Module ---------- */

let api = null; // { select(id) } for the chips on the sections further down the page
let designName = 'pages', design = DESIGNS.pages;

export function selectPart(id) { api?.select(id, { fromPage: true }); }

function pickDesign() {
  const want = new URLSearchParams(location.search).get('album') ?? store.turntable?.design;
  designName = DESIGNS[want] ? want : 'pages';
  design = DESIGNS[designName];
}

export function turntableModule() {
  const tt = store.turntable;
  const parts = (tt?.parts ?? []).filter(p => PART_IDS.includes(p.id));
  if (!parts.length) return null;
  pickDesign();

  const items = parts.map(p => {
    const item = el('div', { class: `al-item al-item--${p.id}`, dataset: { part: p.id }, style: { '--pc': p.color || 'var(--accent)' } });
    item.append(...[design.piece(p.id, p)].flat().filter(Boolean));
    const [, h] = design.size(p.id) ?? [0, 200];
    item.append(el('span', { class: 'tt-anchor', 'aria-hidden': 'true', style: { left: '0px', top: `${h / 2 + 26}px` } }));
    return item;
  });
  const world = el('div', { class: 'tt-world' }, design.scene(parts), items);
  const hotspots = el('div', { class: 'tt-hotspots' }, parts.map(p =>
    el('button', { class: 'tt-hot', type: 'button', tabindex: '-1', dataset: { part: p.id }, style: { '--pc': p.color } },
      el('span', { class: 'tt-hot-num num' }, p.num),
      el('span', { class: 'tt-hot-text' }, el('span', { class: 'tt-hot-layer' }, p.layer)))));

  return el('section', { class: `tt-act is-full ab al--${designName}${design.selfLabel ? ' is-selflabel' : ''}`, id: 'player', 'aria-label': 'The album' },
    el('div', { class: 'tt-pin' },
      el('div', { class: 'tt-glow', 'aria-hidden': 'true' }),
      el('div', { class: 'tt-stage' },
        el('div', { class: 'ab-stars', 'aria-hidden': 'true' }, Array.from({ length: 28 }, (_, i) =>
          el('i', { style: { left: `${(i * 37) % 100}%`, top: `${(i * 61) % 100}%`, '--d': `${(i % 7) * 0.6}s` } }))),
        el('div', { class: 'tt-camera', 'aria-hidden': 'true' }, el('div', { class: 'tt-orbit' }, world)),
        hotspots,
        el('div', { class: 'ab-pop', 'aria-hidden': 'true' }),
        el('button', { class: 'al-open-cue', type: 'button' }, el('span', { class: 'al-open-dot', 'aria-hidden': 'true' }), tt.explodeLabel ?? 'Open the album'),
        el('button', { class: 'al-close-cue', type: 'button' }, el('span', { html: icon('close', { size: 16 }) }), tt.assembleLabel ?? 'Close the album'),
        el('p', { class: 'tt-hint', 'aria-live': 'polite' }, '')),
      el('div', { class: 'al-burst', 'aria-hidden': 'true' }),
      el('div', { class: 'al-page', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'al-page-title', hidden: true })));
}

export function initTurntable(view, { onPlayRecap } = {}) {
  const act = view.querySelector('.tt-act');
  if (!act) return;
  const main = document.getElementById('main');
  const pin = act.querySelector('.tt-pin');
  const stage = act.querySelector('.tt-stage');
  const orbit = act.querySelector('.tt-orbit');
  const hint = act.querySelector('.tt-hint');
  const page = act.querySelector('.al-page');
  const burst = act.querySelector('.al-burst');
  const pop = act.querySelector('.ab-pop');
  const cue = act.querySelector('.al-open-cue');
  const items = Object.fromEntries([...act.querySelectorAll('.tt-world > .al-item')].map(n => [n.dataset.part, n]));
  const ids = Object.keys(items);
  const hots = [...act.querySelectorAll('.tt-hot')];
  const tt = store.turntable;
  const byId = Object.fromEntries(tt.parts.map(p => [p.id, p]));
  const ctrl = new AbortController();
  const rm = reducedMotion();
  const D = design;

  let t = 0, from = 0, to = 0, start = 0, dur = D.openMs;
  let hover = null, focus = null, focusAmt = 0, raf = 0, scale = 1, narrow = false, busy = false;
  let visible = true, peek = 0, peekTo = false;
  const lean = { x: 0, y: 0, tx: 0, ty: 0 };
  const lift = Object.fromEntries(ids.map(id => [id, 0]));
  const fired = {};

  const measure = () => {
    pin.style.height = window.innerWidth >= 900 ? `${main.clientHeight}px` : '';
    const r = stage.getBoundingClientRect();
    narrow = r.width < 640;
    act.classList.toggle('is-narrow', narrow);
    const [W, H] = D.dims[narrow ? 'narrow' : 'wide'];
    scale = Math.min(r.width / W, r.height / H, narrow ? 1 : 1.15);
    queue();
  };
  const isOpen = () => to > 0.5;

  /** Sparkles burst out of the button you pressed and stream up toward the album. */
  function popSparkles() {
    if (rm) return;
    const sr = stage.getBoundingClientRect(), cr = cue.getBoundingClientRect();
    pop.style.left = `${cr.left + cr.width / 2 - sr.left}px`; pop.style.top = `${cr.top + cr.height / 2 - sr.top}px`;
    pop.replaceChildren(...Array.from({ length: 26 }, (_, i) => {
      const s = el('i', { style: { '--h': `${260 + (i * 23) % 70}` } });
      const a = (i / 26) * Math.PI * 2, r = 40 + (i * 29) % 90;
      s.animate([
        { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 1 },
        { transform: `translate(calc(-50% + ${(Math.cos(a) * r).toFixed(0)}px), calc(-50% + ${(Math.sin(a) * r * 0.6 - 30).toFixed(0)}px)) scale(1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(calc(-50% + ${(Math.cos(a) * r * 0.4).toFixed(0)}px), calc(-50% - ${160 + (i * 17) % 120}px)) scale(0.2)`, opacity: 0 }
      ], { duration: 900 + (i % 5) * 110, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' });
      return s;
    }));
  }

  const setOpen = on => {
    if ((on ? 1 : 0) === to) return;
    from = t; to = on ? 1 : 0; start = performance.now();
    dur = on ? D.openMs : D.closeMs;
    if (on) { Object.keys(fired).forEach(k => delete fired[k]); popSparkles(); }
    if (rm) t = to;
    hover = null; focus = null;
    paint(); queue();
  };
  cue.addEventListener('click', e => { e.stopPropagation(); setOpen(true); }, { signal: ctrl.signal });
  act.querySelector('.al-close-cue').addEventListener('click', e => { e.stopPropagation(); setOpen(false); }, { signal: ctrl.signal });

  function paint() {
    const f = focus ?? hover;
    Object.entries(items).forEach(([id, n]) => { n.classList.toggle('is-active', id === f); n.classList.toggle('is-dim', !!f && id !== f); });
    hots.forEach(h => h.classList.toggle('is-active', h.dataset.part === f));
    queue();
  }

  /* ---------- select: burst, flip into a page ---------- */
  const pinRect = () => pin.getBoundingClientRect();
  const pieceRect = id => {
    const kids = [...(items[id]?.children ?? [])].filter(k => !k.classList.contains('tt-anchor') && !k.classList.contains('jw-back'));
    const rs = kids.map(k => k.getBoundingClientRect()).filter(r => r.width);
    if (!rs.length) return null;
    const pr = pinRect();
    const L = Math.min(...rs.map(x => x.left)) - pr.left, T = Math.min(...rs.map(x => x.top)) - pr.top;
    const Rr = Math.max(...rs.map(x => x.right)) - pr.left, B = Math.max(...rs.map(x => x.bottom)) - pr.top;
    return { x: L, y: T, w: Rr - L, h: B - T, W: pr.width, H: pr.height };
  };
  const flipFrames = r => {
    const s = Math.max(0.08, Math.min(r.w / r.W, r.h / r.H));
    const dx = r.x + r.w / 2 - r.W / 2, dy = r.y + r.h / 2 - r.H / 2;
    return [
      { transform: `translate(${dx}px, ${dy}px) scale(${s}) rotateY(0deg)`, borderRadius: '18px' },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35}px) scale(${(s + 1) / 2.3}) rotateY(95deg)`, offset: 0.5 },
      { transform: 'translate(0, 0) scale(1) rotateY(180deg)', borderRadius: '0px' }
    ];
  };

  async function select(id, { fromPage = false } = {}) {
    const p = byId[id];
    if (!p || busy || !items[id]) return;
    busy = true;
    if (fromPage) main.scrollTo({ top: 0, behavior: rm ? 'auto' : 'smooth' });
    if (!isOpen()) { setOpen(true); await wait(rm ? 0 : D.openMs + 100); }
    focus = id; paint();
    await wait(rm ? 0 : 300);
    const r = pieceRect(id);
    page.replaceChildren(el('div', { class: 'al-flip' },
      el('div', { class: 'al-flip-front', style: { '--pc': p.color } }, el('span', { class: 'num' }, p.num), el('span', {}, p.layer)),
      el('div', { class: 'al-flip-back' }, pageFor(p, { onClose: closePage, onGo: () => goTo(p) }))));
    page.hidden = false;
    page.style.setProperty('--pc', p.color);
    const flip = page.firstElementChild;
    if (!rm && r) {
      burst.style.setProperty('--pc', p.color);
      burst.style.left = `${r.x + r.w / 2}px`; burst.style.top = `${r.y + r.h / 2}px`;
      burst.animate([{ transform: 'translate(-50%, -50%) scale(0.2)', opacity: 0.9 }, { transform: 'translate(-50%, -50%) scale(9)', opacity: 0 }],
        { duration: 900, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      await flip.animate(flipFrames(r), { duration: 820, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'both' }).finished.catch(() => {});
      flip.querySelector('.bk-content')?.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }],
        { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'both' });
    } else flip.style.transform = 'rotateY(180deg)';
    page.querySelector('#al-page-title')?.focus({ preventScroll: true });
    busy = false;
  }
  api = { select };

  async function closePage({ instant = false } = {}) {
    if (page.hidden || busy) return;
    busy = true;
    const id = focus;
    const r = id && pieceRect(id);
    const flip = page.firstElementChild;
    if (!rm && !instant && r && flip) {
      flip.getAnimations().forEach(a => a.cancel());
      await flip.animate([...flipFrames(r)].reverse().map((f, i) => ({ ...f, offset: i === 1 ? 0.5 : undefined })),
        { duration: 640, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'both' }).finished.catch(() => {});
    }
    page.hidden = true;
    page.replaceChildren();
    focus = null; paint();
    busy = false;
    act.querySelector(`.tt-hot[data-part="${id}"]`)?.focus({ preventScroll: true });
  }
  function goTo(p) {
    busy = false;
    page.hidden = true; page.replaceChildren(); focus = null; paint();
    const sec = document.getElementById(`sec-${p.section}`) ?? document.getElementById(p.section);
    sec?.scrollIntoView({ behavior: rm ? 'auto' : 'smooth', block: 'start' });
  }
  act.addEventListener('keydown', e => { if (e.key === 'Escape' && !page.hidden) { e.stopPropagation(); closePage(); } }, { signal: ctrl.signal });

  /* ---------- input ---------- */
  const partAt = target => target.closest('.tt-world [data-part]')?.dataset.part ?? null;
  act.addEventListener('click', e => {
    if (e.target.closest('.al-page')) return;
    const hot = e.target.closest('.tt-hot');
    if (hot) { select(hot.dataset.part); return; }
    if (!e.target.closest('.tt-stage')) return;
    if (!isOpen()) { setOpen(true); return; }
    const id = partAt(e.target);
    if (id) { if (t === 1) select(id); }  // pieces open once they've landed
    else setOpen(false);                  // the album itself (or empty space) closes it, even mid-opening
  }, { signal: ctrl.signal });

  const hoverable = matchMedia('(hover: hover)');
  act.addEventListener('pointerover', e => {
    if (!hoverable.matches) return;
    if (!isOpen()) { const on = !!e.target.closest('.tt-stage'); if (on !== peekTo) { peekTo = on; queue(); } return; }
    if (focus) return;
    const id = e.target.closest('.tt-hot')?.dataset.part ?? partAt(e.target);
    if (id !== hover) { hover = id; paint(); }
  }, { signal: ctrl.signal });
  act.addEventListener('pointerleave', () => { peekTo = false; lean.tx = lean.ty = 0; if (!focus) { hover = null; paint(); } }, { signal: ctrl.signal });
  if (!rm && hoverable.matches) {
    stage.addEventListener('pointermove', e => {
      const r = stage.getBoundingClientRect();
      lean.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      lean.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      const it = e.target.closest('.al-item');
      if (it) {
        const f = it.getBoundingClientRect();
        it.style.setProperty('--mx', `${(clamp01((e.clientX - f.left) / f.width) * 100).toFixed(1)}%`);
        it.style.setProperty('--my', `${(clamp01((e.clientY - f.top) / f.height) * 100).toFixed(1)}%`);
      }
      queue();
    }, { signal: ctrl.signal });
  }

  act.addEventListener('tt:play', () => {
    if (rm) { onPlayRecap?.(); return; }
    act.classList.add('is-playing');
    setTimeout(() => { onPlayRecap?.(); setTimeout(() => act.classList.remove('is-playing'), 600); }, 450);
  }, { signal: ctrl.signal });

  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) queue(); }, { root: main }).observe(stage);

  /* ---------- frame ---------- */
  const ctx = {
    ids, items, lift, rm,
    $: s => act.querySelector(s), $$: s => [...act.querySelectorAll(s)],
    get scale() { return scale; },
    camera({ y = 0, s = 1, rx = 0, ry = 0, rz = 0, lean: la = 1 }) {
      const k = rm ? 0 : la, sc = scale * s;
      orbit.style.transform = `translateY(${f1(y * sc)}px) scale(${f3(sc)}) rotateX(${f2(rx - lean.y * 4 * k)}deg) rotateY(${f2(ry + lean.x * 7 * k)}deg) rotateZ(${f2(rz)}deg)`;
    },
    classes(map) { Object.entries(map).forEach(([k, v]) => act.classList.toggle(k, !!v)); },
    place(id, transform, opacity = 1) {
      const n = items[id];
      n.style.transform = transform;
      n.style.opacity = String(opacity);
      n.style.visibility = opacity > 0 ? '' : 'hidden';
    },
    focusZ: id => (id === focus ? 30 * focusAmt : 0),
    landed(id) {
      if (fired[id] || rm) return;
      fired[id] = true;
      items[id].animate([{ filter: 'brightness(1.6)' }, { filter: 'brightness(1)' }], { duration: 520, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    }
  };

  function frame(now) {
    raf = 0;
    if (!act.isConnected) { ctrl.abort(); api = null; return; }
    if (t !== to) t = rm ? to : from + (to - from) * clamp01((now - start) / dur);
    focusAmt += ((focus ? 1 : 0) - focusAmt) * (rm ? 1 : 0.14);
    peek += ((peekTo && t === 0 ? 1 : 0) - peek) * (rm ? 1 : 0.12);
    lean.x += (lean.tx - lean.x) * 0.06; lean.y += (lean.ty - lean.y) * 0.06;
    const f = focus ?? hover;
    ids.forEach(id => { lift[id] += ((id === f && t === 1 ? 1 : 0) - lift[id]) * (rm ? 1 : 0.16); });
    Object.assign(ctx, { t, opening: to === 1, time: now / 1000, narrow, peek, f, focusAmt });
    D.frame(ctx);
    act.classList.toggle('is-hot', !!f);

    // Labels hang under each piece once everything has landed.
    const sr = stage.getBoundingClientRect();
    hots.forEach(h => {
      const a = items[h.dataset.part]?.querySelector('.tt-anchor')?.getBoundingClientRect();
      if (a) h.style.transform = `translate(${f1(a.left - sr.left - h.offsetWidth / 2)}px, ${f1(a.top - sr.top)}px)`;
    });
    const showHot = t > 0.96 && to === 1;
    if (act.classList.contains('is-apart') !== showHot) hint.textContent = showHot ? (narrow ? (tt.hintApartTouch ?? '') : (tt.hintApart ?? '')) : '';
    act.classList.toggle('is-apart', showHot);
    act.classList.toggle('is-open', to === 1);
    act.classList.toggle('is-focused', !!focus);
    hots.forEach(h => (h.tabIndex = showHot ? 0 : -1));

    const settling = t !== to || Math.abs((focus ? 1 : 0) - focusAmt) > 0.003 || Math.abs((peekTo && t === 0 ? 1 : 0) - peek) > 0.003
      || Math.abs(lean.tx - lean.x) > 0.002 || Math.abs(lean.ty - lean.y) > 0.002 || ids.some(id => Math.abs((id === f && t === 1 ? 1 : 0) - lift[id]) > 0.003);
    if (settling || (isOpen() && visible && !rm)) raf = requestAnimationFrame(frame);
  }
  function queue() { if (!raf) raf = requestAnimationFrame(frame); }

  window.addEventListener('resize', measure, { signal: ctrl.signal });
  measure();
}
