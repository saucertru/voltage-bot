import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Where GIFs come from, in order:
//   1. Your own list in gifs.json (full control over what shows up)
//   2. GIPHY search, if GIPHY_API_KEY is set in .env (filtered to PG-rated)
const GIFS_FILE = fileURLToPath(new URL('../../gifs.json', import.meta.url));
const CACHE_MS = 6 * 60 * 60 * 1000;
const cache = new Map();

function loadCustom() {
  if (!existsSync(GIFS_FILE)) return {};
  try {
    return JSON.parse(readFileSync(GIFS_FILE, 'utf8'));
  } catch (err) {
    console.error(`gifs.json has a mistake in it (${err.message}). Ignoring it until it's fixed.`);
    return {};
  }
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];

async function searchGiphy(term) {
  const key = process.env.GIPHY_API_KEY?.trim();
  if (!key) return [];
  const hit = cache.get(term);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.urls;

  const url = new URL('https://api.giphy.com/v1/gifs/search');
  url.search = new URLSearchParams({ api_key: key, q: term, limit: '30', rating: 'pg', lang: 'en' });
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) {
      const why = {
        401: 'your GIPHY_API_KEY is wrong or was regenerated. Copy the current API key (not SDK) from developers.giphy.com into .env and restart',
        403: 'your GIPHY_API_KEY is wrong, disabled, or an SDK key. Use an API key from developers.giphy.com and restart',
        429: 'you hit GIPHY\'s hourly limit (beta keys are small). Wait an hour, or add your own GIFs to gifs.json',
      }[res.status];
      throw new Error(why ? `${res.status}: ${why}` : `GIPHY returned ${res.status}`);
    }
    const { data } = await res.json();
    const urls = (data ?? []).map((g) => g.images?.original?.url).filter(Boolean);
    cache.set(term, { urls, at: Date.now() });
    return urls;
  } catch (err) {
    console.error(`[gifs] search for "${term}" failed:`, err.message);
    return hit?.urls ?? [];
  }
}

export async function getGif(term) {
  // Re-read each time so you can edit gifs.json without restarting the bot.
  const custom = loadCustom()[term];
  if (Array.isArray(custom) && custom.length) return pick(custom);
  const found = await searchGiphy(term);
  return found.length ? pick(found) : null;
}
