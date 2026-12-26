// Analog texture helper: tints the corner glow toward the focused album's color.
// Two stacked glows crossfade by opacity, so changing albums never repaints the page.

let tints = null, front = 0, current = null;

export function setAlbumTint(color) {
  if (!color || color === current) return;
  current = color;
  tints ??= [...document.querySelectorAll('.fx-tint')];
  if (tints.length < 2) return;
  const next = tints[1 - front];
  next.style.background = `radial-gradient(circle, ${color} 0%, transparent 66%)`;
  next.classList.add('is-on');
  tints[front].classList.remove('is-on');
  front = 1 - front;
}
