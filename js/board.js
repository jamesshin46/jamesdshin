// The board: notes pinned in the bottom-right corner of the crate page, out of the way of the albums.
//   · "James recommends": James's song pick (shelf editor, or profile.json → myPick)
//   · "From the request line": the visitor song James featured
//   · anything in profile.json → board: [{ label, text, url, color }]  (random notes)
// Big screens: a row of small post-its that open up on hover. Small screens (and overflow past
// two notes): a "Notes" pad that opens the whole board.

import { store } from './data.js';
import { el, present } from './utils.js';
import { icon } from './icons.js';
import { openOverlay } from './modal.js';
import { loadPicks, songUrl, EVENT } from './shelf.js';

const ROW = 2;                                  // post-its shown on the wall before "+N more" (more would reach the crate)
const TILT = [-2.4, 1.8, -1.1, 2.6, -1.9, 1.2];
const PAPER = ['yellow', 'pink', 'blue', 'green', 'white'];

/* Everything pinned, in order: James's pick, the visitor's, then James's own notes. */
async function collect() {
  const { james, visitor } = await loadPicks();
  const out = [];
  if (james) out.push(songNote('james', james));
  if (visitor) out.push(songNote('visitor', visitor));
  (Array.isArray(store.profile?.board) ? store.profile.board : []).forEach(n => {
    if (!n || !present(n.text)) return;
    const url = /^(https?:|mailto:|#\/)/.test(n.url ?? '') ? n.url : null;
    out.push({
      hand: present(n.label) ? n.label : null,
      main: n.text,
      href: url,
      external: !!url && !url.startsWith('#'),
      paper: PAPER.includes(n.color) ? n.color : 'yellow',
      aria: [n.label, n.text].filter(present).join(': ')
    });
  });
  return out;
}

function songNote(kind, s) {
  const james = kind === 'james';
  const spotify = present(s.track_url);
  return {
    hand: james ? 'James recommends' : 'From the request line',
    main: s.song,
    sub: present(s.artist) ? s.artist : null,
    quote: present(s.note) ? s.note : null,
    art: present(s.cover_url) ? s.cover_url : null,
    foot: [james ? 'Staff pick' : (present(s.visitor_name) ? `Picked by ${s.visitor_name}` : 'Listener pick'), spotify ? 'Spotify ↗' : 'Listen ↗'],
    href: songUrl(s),
    external: true,
    paper: james ? 'white' : 'cream',
    aria: `${james ? 'James recommends' : 'From the request line'}: ${s.song}${s.artist ? ` by ${s.artist}` : ''}. Opens ${spotify ? 'Spotify' : 'a search'} in a new tab`
  };
}

function note(n, i, { open = false } = {}) {
  const extra = [
    n.art && el('img', { class: 'nb-art', src: n.art, alt: '', loading: 'lazy' }),
    n.quote && el('span', { class: 'nb-quote' }, `“${n.quote}”`),
    n.foot && el('span', { class: 'nb-foot mono' }, el('span', {}, n.foot[0]), el('span', { class: 'nb-go' }, n.foot[1]))
  ].filter(Boolean);
  return el(n.href ? 'a' : 'div', {
    class: `nb-note nb-note--${n.paper}${open ? ' is-open' : ''}`,
    style: { '--r': `${TILT[i % TILT.length]}deg` },
    ...(n.href ? { href: n.href, 'aria-label': n.aria, ...(n.external ? { target: '_blank', rel: 'noopener' } : {}) } : { role: 'note' })
  },
    el('span', { class: 'nb-pin', 'aria-hidden': 'true' }),
    n.hand && el('span', { class: 'nb-hand' }, n.hand),
    el('span', { class: 'nb-main' }, n.main),
    n.sub && el('span', { class: 'nb-sub' }, n.sub),
    extra.length > 0 && el('span', { class: 'nb-more' }, el('span', { class: 'nb-more-in' }, extra)));
}

function openBoard(notes) {
  const o = openOverlay({ label: 'The board', className: 'overlay--card overlay--board' });
  o.root.append(el('div', { class: 'nb-sheet' },
    el('button', { class: 'icon-btn info-close', type: 'button', 'aria-label': 'Close', html: icon('close'), onClick: () => o.close() }),
    el('p', { class: 'mono nb-sheet-eyebrow' }, 'The board'),
    el('h2', { class: 'nb-sheet-title' }, 'Pinned by the register'),
    el('div', { class: 'nb-sheet-wall' }, notes.map((n, i) => note(n, i, { open: true })))));
}

/** The board for the home page. Hidden until there's at least one note. */
export function noteBoard() {
  const strip = el('div', { class: 'nb-strip' });
  const count = el('b', { class: 'nb-pad-n mono' });
  const pad = el('button', { class: 'nb-pad', type: 'button' },
    el('span', { class: 'nb-pin', 'aria-hidden': 'true' }),
    el('span', { class: 'nb-hand' }, 'Notes'), count);
  const root = el('aside', { class: 'nb', 'aria-label': 'Notes pinned to the board', hidden: true }, strip, pad);
  let notes = [];
  pad.addEventListener('click', () => openBoard(notes));

  const fill = async () => {
    notes = await collect();
    root.hidden = !notes.length;
    strip.replaceChildren(...notes.slice(0, ROW).map((n, i) => note(n, i)));
    if (notes.length > ROW) {
      strip.append(el('button', { class: 'nb-more-tag', type: 'button', onClick: () => openBoard(notes) },
        el('span', { class: 'nb-pin', 'aria-hidden': 'true' }), `+${notes.length - ROW} more`));
    }
    count.textContent = String(notes.length);
    pad.setAttribute('aria-label', `Open the board: ${notes.length} note${notes.length === 1 ? '' : 's'}`);
  };
  fill();
  const onChange = () => { if (!root.isConnected) { window.removeEventListener(EVENT, onChange); return; } fill(); };
  window.addEventListener(EVENT, onChange);
  return root;
}

/** The board laid out flat (About page): every note pinned and fully open. Hidden when empty. */
export function noteWall({ className = '' } = {}) {
  const wall = el('div', { class: `nb-wall ${className}`.trim(), hidden: true });
  const fill = async () => {
    const notes = await collect();
    wall.replaceChildren(...notes.map((n, i) => note(n, i, { open: true })));
    wall.hidden = !notes.length;
  };
  fill();
  const onChange = () => { if (!wall.isConnected) { window.removeEventListener(EVENT, onChange); return; } fill(); };
  window.addEventListener(EVENT, onChange);
  return wall;
}
