// Fetches live YouTube stats for every video in content/covers.json, plus every video in its
// countedPlaylists (views counted in the total, videos not shown), and writes data/views.json. Runs hourly via .github/workflows/update-views.yml.
// Requires env var YT_API_KEY. No dependencies (Node 20+ built-in fetch).

import { readFile, writeFile, mkdir } from 'node:fs/promises';

const COVERS_PATH = 'content/covers.json';
const OUT_PATH = 'data/views.json';
const API = 'https://www.googleapis.com/youtube/v3/videos';
const PLAYLIST_API = 'https://www.googleapis.com/youtube/v3/playlistItems';

const key = process.env.YT_API_KEY;
if (!key) {
  console.error('Missing YT_API_KEY environment variable.');
  process.exit(1);
}

const coversJson = JSON.parse(await readFile(COVERS_PATH, 'utf8'));
const covers = coversJson.covers ?? [];
const valid = id => typeof id === 'string' && id && !id.startsWith('TODO');
const ids = [...new Set(covers.map(c => c.youtubeId).filter(valid))];

// Video IDs from countedPlaylists (skipping any already listed as covers).
const playlistIds = (coversJson.countedPlaylists ?? []).map(p => p?.id).filter(valid);
const extraIds = new Set();
for (const pl of playlistIds) {
  let pageToken = '';
  do {
    const url = `${PLAYLIST_API}?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(pl)}${pageToken ? `&pageToken=${pageToken}` : ''}&key=${encodeURIComponent(key)}`;
    const res = await fetch(url);
    if (!res.ok) { console.error(`Playlist ${pl}: YouTube API error ${res.status}: ${await res.text()}`); break; }
    const json = await res.json();
    for (const it of json.items ?? []) {
      const vid = it.contentDetails?.videoId;
      if (valid(vid) && !ids.includes(vid)) extraIds.add(vid);
    }
    pageToken = json.nextPageToken ?? '';
  } while (pageToken);
}

if (ids.length === 0 && extraIds.size === 0) {
  console.log('No YouTube IDs found in covers.json; nothing to do.');
  process.exit(0);
}

async function fetchStats(list, target) {
  for (let i = 0; i < list.length; i += 50) {
    const batch = list.slice(i, i + 50);
    const url = `${API}?part=snippet,statistics&id=${batch.join(',')}&key=${encodeURIComponent(key)}`;
    const res = await fetch(url);
    if (!res.ok) {
      console.error(`YouTube API error ${res.status}: ${await res.text()}`);
      process.exit(1);
    }
    const json = await res.json();
    for (const item of json.items ?? []) {
      const s = item.statistics ?? {};
      const sn = item.snippet ?? {};
      target[item.id] = {
        title: sn.title ?? null,
        channel: sn.channelTitle ?? null,
        publishedAt: sn.publishedAt ?? null,
        viewCount: s.viewCount != null ? Number(s.viewCount) : null,
        likeCount: s.likeCount != null ? Number(s.likeCount) : null,
        thumbnail: sn.thumbnails?.high?.url ?? `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`
      };
    }
  }

}

const videos = {};
const extraVideos = {};
await fetchStats(ids, videos);
await fetchStats([...extraIds], extraVideos);

const missing = ids.filter(id => !videos[id]);
if (missing.length) console.warn(`Not returned by API (private/deleted?): ${missing.join(', ')}`);

const sum = obj => Object.values(obj).reduce((t, v) => t + (v.viewCount ?? 0), 0);
const extraTotal = sum(extraVideos);
const totalViews = sum(videos) + extraTotal;
// extraVideos: counted in totalViews but never shown on the site.
const out = { updatedAt: new Date().toISOString(), totalViews, extraTotal, extraCount: Object.keys(extraVideos).length, videos, extraVideos };

await mkdir('data', { recursive: true });
await writeFile(OUT_PATH, JSON.stringify(out, null, 2) + '\n');
console.log(`Wrote ${OUT_PATH}: ${Object.keys(videos).length} shown + ${Object.keys(extraVideos).length} playlist videos, ${totalViews.toLocaleString('en-US')} total views.`);
