# 05 — Build plan & acceptance checklist

Build in phases. After each phase, summarize what changed and what James should check in Live Server.

## Phase 1 — Skeleton & data
- `index.html` shell, CSS variables from the design system, fonts, sidebar / main / now-playing
  layout, responsive breakpoints, mobile tab bar.
- `js/data.js` loads all `content/*.json` + `data/views.json` (tolerant of missing files/fields).
- Hash router with placeholder views.

## Phase 2 — Artist page
- Greeting, header (with live total + LIVE badge + fallback), action row, Popular, Discography
  grid with filters and generated covers, Fans also like shelf, About, Contact, footer.

## Phase 3 — Albums, tracks, player, now-playing bar
- Album detail view + routing, track rows with live plays, YouTube modal, highlight drawer,
  now-playing bar (default state, playing state, prev/next, mobile expanded view).

## Phase 4 — Recap
- Full story experience with all layouts, navigation, live stat slide, outro actions.

## Phase 5 — Search
- Index, grouped results, highlighting, browse tiles, keyboard shortcut.

## Phase 6 — Places map
- Leaflet modal, category tabs, tag filters, list ↔ map syncing, Google Maps links.

## Phase 7 — Polish & QA
- Motion, reduced motion, focus states, meta/OG tags, favicon, noscript, performance pass, run checklist.

---

## Acceptance checklist (QA pass: Nov 30, 2026)
- [x] Relative paths only (no root-absolute `/…` paths); works on Live Server and GitHub Pages.
- [x] No console errors on any route at 375 / 768 / 1440 px, with and without reduced motion.
      TODO content is hidden and listed once via `console.info`.
- [x] Greeting changes for morning / afternoon / evening / late night.
- [x] Home header (name, study line, marquee) and live YouTube totals in Choreography + Recap, with LIVE badge / fallback.
- [x] Experience, club, and school pages render (album-style, roles timeline, chapters); upcoming org shows the countdown.
- [x] Chapters play in the now-playing bar; prev/next and "up next" work.
- [x] Recap opens from ▶ Play Recap and `#/recap`; tap zones, ← →, hold / Space to pause, Esc, outro buttons.
- [x] Search finds related experiences/clubs/schools, chapters, places, covers, interests ("product", "data",
      "dance", "matcha", "korean"); `/` focuses search; Browse tiles when empty.
- [x] Cafés & Asian Cuisine open the map with ranked score pins, podium, and Google Maps links; opens on NYC.
- [x] Back/forward work for pages, search, recap, places.
- [x] Keyboard: modals trap focus, Esc closes, focus returns; visible focus rings.
- [x] `prefers-reduced-motion` disables drifting/auto-advance/count-ups.
- [x] No horizontal overflow at 375 / 768 / 1440 px.
- [x] No phone number or home address in the repo. No résumé is hosted or linked on the site.
- [x] No Spotify logo/green/font; only the "Results from Spotify" / "Play on Spotify" song-search attribution.
- [x] SEO & sharing: description, Open Graph + Twitter tags, `assets/og-image.jpg` (1200×630), favicon, `<noscript>`.
- [x] Images under ~300 KB (only the ACU banner video is larger, 380 KB).
- [ ] Lighthouse (Performance ≥ 90, Accessibility ≥ 95): run in Chrome DevTools → Lighthouse on the live site.
