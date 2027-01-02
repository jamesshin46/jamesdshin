// Hands the position of the case being opened from the crate to the liner-notes page, so the
// open case can start exactly where the crate left it (one continuous motion across the route change).

let pending = null;

let lastOpen = null;   // where the crate left each opened case (so closing can fly back to it)
let returning = null;  // the crate should play the case back into its slot

export function setHandoff(key, rect) {
  pending = { key, rect, at: performance.now() };
  lastOpen = { key, rect };
}

/** The crate-side rect this item opened from, if this visit opened it from the crate. */
export const openedFrom = key => (lastOpen?.key === key ? lastOpen.rect : null);

/** Liner → crate: ask the crate to play the case back into its slot. */
export function setReturn(key) { returning = { key, at: performance.now() }; }
export function takeReturn() {
  const r = returning;
  returning = null;
  return r && performance.now() - r.at < 4000 ? r : null;
}
export const hasReturn = () => !!returning;

/* Which home view ('crate' | 'index') the liner page showing now was opened from, or null (deep
   link, Up next). Closing the album steps back in history to it, so Back never reopens the album. */
let from = null;
export const setCameFrom = v => (from = v);
export const cameFrom = () => from;

/** The handoff for this item, if it was set in the last couple of seconds (else null). Consumed once. */
export function takeHandoff(key) {
  const h = pending;
  pending = null;
  return h && h.key === key && performance.now() - h.at < 2000 ? h : null;
}

/* Dev aid: add ?slowmo=8 to the URL to play the opening at 1/8 speed and check it frame by frame. */
const SLOW = Math.max(1, Number(new URLSearchParams(location.search).get('slowmo')) || 1);
export const T = ms => ms * SLOW;
