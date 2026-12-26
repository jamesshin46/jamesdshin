// Hash router: #/ (crate)  #/index  #/org/{id}  #/about  #/contact  #/covers  #/taste/{interestId}  #/recap  #/places/{categoryId}  #/owner

const listeners = new Set();

export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#\/?/, '');
  const [pathPart, query = ''] = raw.split('?');
  const segs = pathPart.split('/').filter(Boolean).map(s => {
    try { return decodeURIComponent(s); } catch { return s; }
  });
  const params = new URLSearchParams(query);

  switch (segs[0]) {
    case undefined: return { name: 'home', mode: 'crate', key: 'home' };
    case 'index': return { name: 'home', mode: 'index', key: 'home' };
    case 'about': return { name: 'liner', id: 'about', key: 'about' };
    case 'contact': return { name: 'liner', id: 'contact', key: 'contact' };
    case 'covers': return { name: 'liner', id: 'covers', key: 'covers' };
    case 'taste': return segs[1] ? { name: 'liner', id: `interest:${segs[1]}`, key: `taste/${segs[1]}` } : { name: 'home', mode: 'crate', key: 'home' };
    // Old album links now point at the album page for that experience / club.
    case 'album': return segs[1] ? { name: 'liner', id: `org:${segs[1]}`, key: `org/${segs[1]}` } : { name: 'home', mode: 'crate', key: 'home' };
    // Search lives in the index now.
    case 'search': return { name: 'home', mode: 'index', q: params.get('q') ?? '', key: 'home' };
    case 'recap': return { name: 'recap', modal: true, key: 'recap' };
    case 'owner': return { name: 'owner', key: 'owner' };
    case 'org': return segs[1] ? { name: 'liner', id: `org:${segs[1]}`, key: `org/${segs[1]}` } : { name: 'home', mode: 'crate', key: 'home' };
    case 'places': return { name: 'places', category: segs[1] ?? null, modal: true, key: 'places' };
    default: return { name: 'notfound', key: `notfound/${segs.join('/')}` };
  }
}

/** Navigate to a path like "album/knesis" or "search?q=dance". */
export function navigate(path = '', { replace = false } = {}) {
  const hash = `#/${path.replace(/^#?\/?/, '')}`;
  if (replace) {
    history.replaceState(history.state, '', hash);
    emit();
  } else if (location.hash === hash) {
    emit();
  } else {
    location.hash = hash;
  }
}

export function onRoute(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  const route = parseHash();
  listeners.forEach(fn => fn(route));
}

export function startRouter() {
  window.addEventListener('hashchange', emit);
  emit();
}
