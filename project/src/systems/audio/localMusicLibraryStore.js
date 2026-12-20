/**
 * Persistent IndexedDB Local Music Library Store for THE M5 EXPERIENCE.
 * Stores real MP3/audio binary Blobs, extracted artwork Blobs, ID3 metadata,
 * category/playlist assignments, upload timestamps, and custom user playlists.
 * Never uses localStorage for large audio payloads.
 */

export const MUSIC_IDB_NAME = 'M5ExperienceMusicLibraryDB';
export const MUSIC_IDB_VERSION = 1;
export const TRACKS_STORE = 'tracks';
export const PLAYLISTS_STORE = 'playlists';

function openMusicDb() {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve({ ok: false, db: null, error: 'IndexedDB is unavailable in this environment.' });
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(MUSIC_IDB_NAME, MUSIC_IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TRACKS_STORE)) {
          db.createObjectStore(TRACKS_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PLAYLISTS_STORE)) {
          db.createObjectStore(PLAYLISTS_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve({ ok: true, db: req.result });
      req.onerror = () =>
        resolve({
          ok: false,
          db: null,
          error: req.error?.message || 'Failed to open persistent IndexedDB music storage.',
        });
    } catch (err) {
      resolve({
        ok: false,
        db: null,
        error: err?.message || 'Unable to access browser IndexedDB storage.',
      });
    }
  });
}

export function normalizePlaylistIds(record) {
  const list = Array.isArray(record?.playlistIds) ? record.playlistIds.filter(Boolean) : [];
  if (record?.playlistId && record.playlistId !== 'all' && record.playlistId !== 'synth-demos') {
    if (!list.includes(record.playlistId)) list.unshift(record.playlistId);
  }
  return list.length ? Array.from(new Set(list)) : ['bollywood-hits'];
}

/**
 * Hydrates a stored IndexedDB track record into a runtime playable track with fresh Object URLs.
 */
export function hydrateStoredTrack(rec) {
  if (!rec || !rec.id) return null;
  const audioBlob =
    rec.audioBlob instanceof Blob
      ? rec.audioBlob
      : rec.audioBuffer
        ? new Blob([rec.audioBuffer], { type: rec.mimeType || 'audio/mpeg' })
        : null;

  let localUrl = null;
  if (audioBlob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      localUrl = URL.createObjectURL(audioBlob);
    } catch {
      localUrl = null;
    }
  }

  let artworkUrl = null;
  if (
    rec.artworkBlob instanceof Blob &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    try {
      artworkUrl = URL.createObjectURL(rec.artworkBlob);
    } catch {
      artworkUrl = null;
    }
  }

  const playlistIds = normalizePlaylistIds(rec);

  return {
    id: rec.id,
    title: rec.title || rec.fileName || 'Untitled Audio',
    artist: rec.artist || 'Local Audio File',
    album: rec.album || 'Local Audio Library',
    artworkUrl,
    hasArtworkBlob: Boolean(rec.artworkBlob),
    playlistId: playlistIds[0],
    playlistIds,
    duration: Number.isFinite(rec.duration) && rec.duration > 0 ? rec.duration : 180,
    mimeType: rec.mimeType || audioBlob?.type || 'audio/mpeg',
    fileName: rec.fileName || `${rec.title || 'track'}.mp3`,
    fileSize: rec.fileSize || audioBlob?.size || 0,
    uploadedAt: Number(rec.uploadedAt) || Date.now(),
    accentHex: rec.accentHex || '#ff6a2b',
    secondaryHex: rec.secondaryHex || '#3b1106',
    localUrl,
    isPersistedIdb: true,
    isSynthDemo: false,
  };
}

/**
 * Revokes temporary Object URLs owned by a hydrated track when deleting or tearing down.
 */
export function revokeTrackObjectUrls(track) {
  if (!track || typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
  try {
    if (track.localUrl && track.localUrl.startsWith('blob:')) {
      URL.revokeObjectURL(track.localUrl);
    }
    if (track.artworkUrl && track.artworkUrl.startsWith('blob:')) {
      URL.revokeObjectURL(track.artworkUrl);
    }
  } catch {
    // Ignore revoke failures on detached blobs
  }
}

export async function saveLocalTrackToIdb(trackRecord) {
  const { ok, db, error } = await openMusicDb();
  if (!ok || !db) return { ok: false, error: error || 'IndexedDB unavailable.' };

  return new Promise((resolve) => {
    try {
      const playlistIds = normalizePlaylistIds(trackRecord);
      const storable = {
        id: trackRecord.id,
        audioBlob: trackRecord.audioBlob,
        artworkBlob: trackRecord.artworkBlob || null,
        mimeType: trackRecord.mimeType || 'audio/mpeg',
        fileName: trackRecord.fileName || 'track.mp3',
        fileSize: trackRecord.fileSize || trackRecord.audioBlob?.size || 0,
        title: trackRecord.title || 'Untitled Audio',
        artist: trackRecord.artist || 'Local Audio File',
        album: trackRecord.album || 'Local Audio Library',
        duration: Number(trackRecord.duration) || 180,
        playlistId: playlistIds[0],
        playlistIds,
        accentHex: trackRecord.accentHex || '#ff6a2b',
        secondaryHex: trackRecord.secondaryHex || '#3b1106',
        uploadedAt: Number(trackRecord.uploadedAt) || Date.now(),
      };
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      tx.objectStore(TRACKS_STORE).put(storable);
      tx.oncomplete = () => resolve({ ok: true });
      tx.onerror = () =>
        resolve({
          ok: false,
          error: tx.error?.message || 'Storage quota exceeded while saving audio file.',
        });
    } catch (err) {
      resolve({
        ok: false,
        error: err?.message || 'Failed to persist audio file into IndexedDB.',
      });
    }
  });
}

export async function updateTrackMetadataInIdb(trackId, patch) {
  const { ok, db, error } = await openMusicDb();
  if (!ok || !db) return { ok: false, error };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      const store = tx.objectStore(TRACKS_STORE);
      const getReq = store.get(trackId);
      getReq.onsuccess = () => {
        const existing = getReq.result;
        if (!existing) {
          resolve({ ok: false, error: 'Track not found in storage.' });
          return;
        }
        const merged = { ...existing, ...patch };
        if (patch.playlistIds || patch.playlistId) {
          const normIds = normalizePlaylistIds(merged);
          merged.playlistIds = normIds;
          merged.playlistId = normIds[0];
        }
        store.put(merged);
      };
      tx.oncomplete = () => resolve({ ok: true });
      tx.onerror = () => resolve({ ok: false, error: tx.error?.message || 'Failed to update track.' });
    } catch (err) {
      resolve({ ok: false, error: err?.message || 'Failed to update stored track.' });
    }
  });
}

export async function deleteLocalTrackFromIdb(trackId) {
  const { ok, db, error } = await openMusicDb();
  if (!ok || !db) return { ok: false, error };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      tx.objectStore(TRACKS_STORE).delete(trackId);
      tx.oncomplete = () => resolve({ ok: true });
      tx.onerror = () =>
        resolve({ ok: false, error: tx.error?.message || 'Failed to delete track from IndexedDB.' });
    } catch (err) {
      resolve({ ok: false, error: err?.message || 'Failed to delete track from storage.' });
    }
  });
}

export async function saveCustomPlaylistToIdb(playlist) {
  const { ok, db, error } = await openMusicDb();
  if (!ok || !db) return { ok: false, error };

  return new Promise((resolve) => {
    try {
      const clean = {
        id: playlist.id,
        label: String(playlist.label || 'Custom Playlist').trim(),
        accentHex: playlist.accentHex || '#1c69d4',
        secondaryHex: playlist.secondaryHex || '#081736',
        createdAt: Number(playlist.createdAt) || Date.now(),
        isCustom: true,
      };
      const tx = db.transaction(PLAYLISTS_STORE, 'readwrite');
      tx.objectStore(PLAYLISTS_STORE).put(clean);
      tx.oncomplete = () => resolve({ ok: true, playlist: clean });
      tx.onerror = () =>
        resolve({ ok: false, error: tx.error?.message || 'Failed to save custom playlist.' });
    } catch (err) {
      resolve({ ok: false, error: err?.message || 'Failed to save playlist.' });
    }
  });
}

export async function deleteCustomPlaylistFromIdb(playlistId) {
  const { ok, db, error } = await openMusicDb();
  if (!ok || !db) return { ok: false, error };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PLAYLISTS_STORE, 'readwrite');
      tx.objectStore(PLAYLISTS_STORE).delete(playlistId);
      tx.oncomplete = () => resolve({ ok: true });
      tx.onerror = () =>
        resolve({ ok: false, error: tx.error?.message || 'Failed to delete custom playlist.' });
    } catch (err) {
      resolve({ ok: false, error: err?.message || 'Failed to delete playlist.' });
    }
  });
}

export async function loadMusicLibraryIdb() {
  const { ok, db, error } = await openMusicDb();
  if (!ok || !db) return { ok: false, tracks: [], customPlaylists: [], error };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([TRACKS_STORE, PLAYLISTS_STORE], 'readonly');
      const tracksReq = tx.objectStore(TRACKS_STORE).getAll();
      const playlistsReq = tx.objectStore(PLAYLISTS_STORE).getAll();

      tx.oncomplete = () => {
        const rawTracks = Array.isArray(tracksReq.result) ? tracksReq.result : [];
        const rawPlaylists = Array.isArray(playlistsReq.result) ? playlistsReq.result : [];
        const tracks = rawTracks
          .sort((a, b) => (b.uploadedAt || 0) - (a.uploadedAt || 0))
          .map(hydrateStoredTrack)
          .filter(Boolean);
        const customPlaylists = rawPlaylists
          .filter((p) => p && p.id && p.label)
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        resolve({ ok: true, tracks, customPlaylists, error: null });
      };
      tx.onerror = () =>
        resolve({
          ok: false,
          tracks: [],
          customPlaylists: [],
          error: tx.error?.message || 'Failed to restore music library from IndexedDB.',
        });
    } catch (err) {
      resolve({
        ok: false,
        tracks: [],
        customPlaylists: [],
        error: err?.message || 'Failed to read stored music library.',
      });
    }
  });
}
