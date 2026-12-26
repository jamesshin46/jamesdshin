// Shelf talkers: the little handwritten cards record stores clip to their crates.
//   "James recommends": James's own pick (Supabase owner_pick, or profile.json myPick as a fallback)
//   "From the request line": the visitor song James featured (Supabase featured_song)
// They never play audio (the lofi keeps going); each card opens the song on Spotify.
// Secret: click the profile picture (top right) 7 times quickly to open the editor (owner password required).

import { store } from './data.js';
import { el, present, listenUrl, toast } from './utils.js';
import { icon } from './icons.js';
import { navigate } from './router.js';
import { openOverlay } from './modal.js';
import * as api from './backend.js';
import { openLogin } from './owner.js';
import { songPicker } from './welcome.js';

const EVENT = 'jds:shelf';
const songUrl = s => (present(s.track_url) ? s.track_url : listenUrl(s.song, s.artist));

function card(kind, s) {
  const james = kind === 'james';
  return el('a', {
    class: `st st--${kind}`, href: songUrl(s), target: '_blank', rel: 'noopener',
    'aria-label': `${james ? 'James recommends' : 'From the request line'}: ${s.song}${s.artist ? ` by ${s.artist}` : ''}. Opens ${present(s.track_url) ? 'Spotify' : 'a search'} in a new tab`
  },
    el('span', { class: 'st-clip', 'aria-hidden': 'true' }),
    el('span', { class: 'st-hand' }, james ? 'James recommends' : 'From the request line'),
    present(s.cover_url) && el('img', { class: 'st-art', src: s.cover_url, alt: '', loading: 'lazy' }),
    el('span', { class: 'st-song' }, s.song),
    present(s.artist) && el('span', { class: 'st-artist' }, s.artist),
    present(s.note) && el('span', { class: 'st-note' }, `“${s.note}”`),
    el('span', { class: 'st-foot mono' },
      el('span', {}, james ? 'Staff pick' : (present(s.visitor_name) ? `Picked by ${s.visitor_name}` : 'Listener pick')),
      el('span', { class: 'st-go' }, present(s.track_url) ? 'Spotify ↗' : 'Listen ↗')));
}

/** A row of the two cards. Fills in when the data arrives; hides itself if there's nothing to show. */
export function shelfTalkers({ className = '' } = {}) {
  const row = el('div', { class: `st-row ${className}`.trim(), hidden: true });
  const fill = async () => {
    const [mine, theirs] = await Promise.all([api.fetchOwnerPick().catch(() => null), api.fetchFeatured().catch(() => null)]);
    const pick = mine ?? fallbackPick();
    const cards = [present(pick?.song) && card('james', pick), present(theirs?.song) && card('visitor', theirs)].filter(Boolean);
    row.replaceChildren(...cards);
    row.hidden = !cards.length;
  };
  fill();
  const onChange = () => { if (!row.isConnected) { window.removeEventListener(EVENT, onChange); return; } fill(); };
  window.addEventListener(EVENT, onChange);
  return row;
}

/** profile.json → "myPick": { song, artist, note, url } (used until a pick is saved from the site). */
function fallbackPick() {
  const m = store.profile?.myPick;
  if (!m || !present(m.song)) return null;
  return { song: m.song, artist: m.artist ?? null, note: m.note ?? null, track_url: /^https:\/\/open\.spotify\.com\//.test(m.url ?? '') ? m.url : null, cover_url: null };
}

/* ---------- The secret: 7 quick clicks on the profile picture ---------- */

export function initShelfCode(thumb) {
  if (!thumb) return;
  let count = 0, last = 0, timer = 0;
  thumb.addEventListener('click', e => {
    e.preventDefault();
    const now = performance.now();
    count = now - last < 650 ? count + 1 : 1;
    last = now;
    clearTimeout(timer);
    if (count >= 7) { count = 0; openShelfEditor(); return; }
    // An ordinary click still goes to About, once it's clear it wasn't the start of the code.
    timer = setTimeout(() => { if (count <= 2) navigate('about'); count = 0; }, 680);
  });
}

export function openShelfEditor() {
  if (!api.isOwner()) { openLogin({ onSuccess: openShelfEditor }); return; }
  const o = openOverlay({ label: 'Shelf talkers', className: 'overlay--card overlay--shelf' });

  /* James recommends */
  let chosen = null, current = null;
  const picker = songPicker({ onChange: t => (chosen = t) });
  picker.input.placeholder = 'Change the song (optional)';
  const artist = el('input', { class: 'w-input', type: 'text', placeholder: 'Artist (if you typed the song yourself)', maxlength: '120', 'aria-label': 'Artist' });
  const note = el('textarea', { class: 'w-input w-textarea', rows: '2', maxlength: '280', placeholder: 'Your note: shows in italics on the card', 'aria-label': 'Your note, shown in italics on the card' });
  const now = el('div', { class: 'se-now', hidden: true });
  const err = el('p', { class: 'w-error', role: 'alert' });
  const save = el('button', { class: 'w-submit', type: 'submit' }, 'Clip it to the crate');
  const mine = el('form', { class: 'se-sec', novalidate: true },
    el('p', { class: 'se-h' }, el('span', { class: 'st-hand' }, 'James recommends')),
    now, picker.node, artist,
    el('label', { class: 'se-label mono' }, 'Your note'), note, err, save);
  // Show what's on the crate right now, and prefill the note so it can be edited on its own.
  api.fetchOwnerPick().then(p => {
    if (!p?.song) return;
    current = p;
    if (!note.value) note.value = p.note ?? '';
    now.hidden = false;
    now.replaceChildren(
      present(p.cover_url) ? el('img', { src: p.cover_url, alt: '' }) : el('span', { class: 'se-blank' }),
      el('span', { class: 'se-txt' }, el('small', { class: 'mono' }, 'On the crate now'), el('b', {}, p.song), el('small', {}, p.artist ?? '')));
  }).catch(() => {});
  mine.addEventListener('submit', async e => {
    e.preventDefault();
    err.textContent = '';
    const typed = picker.input.value.trim();
    const track = chosen
      ?? (typed ? { name: typed, artists: artist.value.trim() }
        : current ? { name: current.song, artists: current.artist, id: current.spotify_id, album: current.album, image: current.cover_url, url: current.track_url } : { name: '' });
    save.disabled = true;
    try {
      await api.setOwnerPick(track, note.value);
      toast(note.value.trim() ? 'Your pick and note are on the crate' : 'Your pick is on the crate');
      window.dispatchEvent(new Event(EVENT));
    } catch (ex) {
      err.textContent = ex.message;
      if (ex instanceof api.AuthError) { o.close({ silent: true }); openLogin({ onSuccess: openShelfEditor }); }
    } finally { save.disabled = false; }
  });

  /* From the request line */
  const list = el('ol', { class: 'se-list' }, el('li', { class: 'muted' }, 'Loading visitors’ songs…'));
  const vnote = el('input', { class: 'w-input', type: 'text', maxlength: '280', placeholder: 'Why you liked it (optional)', 'aria-label': 'Note for the featured song' });
  const theirs = el('section', { class: 'se-sec' },
    el('p', { class: 'se-h' }, el('span', { class: 'st-hand' }, 'From the request line')),
    el('p', { class: 'se-hint' }, 'Feature one visitor’s song. Their first name shows on the card.'),
    vnote, list);

  Promise.all([api.listSubmissions(), api.fetchFeatured()]).then(([subs, featured]) => {
    list.replaceChildren(...(subs.length ? subs.slice(0, 30) : []).map(s => {
      const on = featured && featured.song === s.song && featured.visitor_name === s.visitor_name;
      return el('li', { class: on ? 'is-on' : '' },
        present(s.cover_url) ? el('img', { src: s.cover_url, alt: '', loading: 'lazy' }) : el('span', { class: 'se-blank' }),
        el('span', { class: 'se-txt' }, el('b', {}, s.song), el('small', {}, [s.artist, `from ${s.visitor_name}`].filter(present).join(' · '))),
        el('button', {
          class: 'pill', type: 'button', onClick: async ev => {
            ev.currentTarget.disabled = true;
            try { await api.setFeatured(s, vnote.value); toast(`Featured ${s.visitor_name}’s song`); window.dispatchEvent(new Event(EVENT)); o.close(); }
            catch (ex) { toast(ex.message || 'Couldn’t feature it'); ev.currentTarget.disabled = false; }
          }
        }, on ? 'Featured' : 'Feature'));
    }));
    if (!subs.length) list.replaceChildren(el('li', { class: 'muted' }, 'No visitor songs yet.'));
  }).catch(ex => {
    list.replaceChildren(el('li', { class: 'muted' }, ex instanceof api.AuthError ? 'Unlock again to see visitors’ songs.' : 'Couldn’t load visitors’ songs.'));
  });

  o.root.append(el('div', { class: 'info-card se-card' },
    el('button', { class: 'icon-btn info-close', type: 'button', 'aria-label': 'Close', html: icon('close'), onClick: () => o.close() }),
    el('p', { class: 'mono se-eyebrow' }, 'Shelf talkers · only you can see this'),
    el('h2', { class: 'se-title' }, 'What’s on the crate'),
    mine, theirs));
}
