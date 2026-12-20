import { isValidSpotifyUrl, parseSpotifyPlaylistUrl } from './musicPlayerEngine.js';

export const SPOTIFY_STORAGE_KEY = 'm5_experience_spotify_links_v1';
const IDB_NAME = 'M5ExperienceSpotifyDB';
const IDB_STORE = 'playlists';
const IDB_RECORD_KEY = 'saved';

export function normalizeStoredPlaylist(item) {
  if (!item || !item.url) return null;
  const parsed = parseSpotifyPlaylistUrl(item.url);
  if (!parsed.ok && !isValidSpotifyUrl(item.url)) return null;

  const playlistId = item.playlistId || (parsed.ok ? parsed.playlistId : null);
  const canonicalUrl = parsed.ok ? parsed.canonicalUrl : String(item.url).trim();
  const safeTitle =
    String(item.title || '').trim() ||
    (playlistId ? `Spotify Playlist (${playlistId.slice(0, 8)}…)` : 'Saved Spotify Playlist');

  return {
    id: item.id || `sp-${playlistId || Date.now()}`,
    playlistId,
    title: safeTitle,
    customTitle: String(item.customTitle || '').trim(),
    oembedTitle: item.oembedTitle || null,
    url: canonicalUrl,
    categoryId: item.categoryId || 'bollywood-hits',
    thumbnailUrl: item.thumbnailUrl || null,
    providerName: item.providerName || 'Spotify',
    providerUrl: item.providerUrl || 'https://open.spotify.com',
    metadataStatus: item.metadataStatus === 'loading' ? 'unavailable' : item.metadataStatus || 'unavailable',
    metadataNote:
      item.metadataStatus === 'loading'
        ? 'External Spotify link restored · Click Refresh to fetch metadata when online'
        : item.metadataNote || 'External Spotify playlist · Opens in Spotify',
    addedAt: item.addedAt || Date.now(),
  };
}

/**
 * Synchronous load from localStorage so saved playlists restore immediately on app open.
 */
export function loadSpotifyPlaylistsSync(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SPOTIFY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeStoredPlaylist).filter(Boolean);
  } catch {
    return [];
  }
}

export function saveSpotifyPlaylistsSync(list, storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!storage) return false;
  try {
    const clean = (Array.isArray(list) ? list : []).map(normalizeStoredPlaylist).filter(Boolean);
    storage.setItem(SPOTIFY_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

function openPlaylistsDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadSpotifyPlaylistsIdb() {
  const db = await openPlaylistsDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_RECORD_KEY);
      req.onsuccess = () => {
        const val = Array.isArray(req.result) ? req.result : [];
        resolve(val.map(normalizeStoredPlaylist).filter(Boolean));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveSpotifyPlaylistsIdb(list) {
  const db = await openPlaylistsDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const clean = (Array.isArray(list) ? list : []).map(normalizeStoredPlaylist).filter(Boolean);
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(clean, IDB_RECORD_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export function persistSpotifyPlaylists(list, storage = typeof window !== 'undefined' ? window.localStorage : null) {
  saveSpotifyPlaylistsSync(list, storage);
  saveSpotifyPlaylistsIdb(list);
}
