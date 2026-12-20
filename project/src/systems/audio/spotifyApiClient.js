/**
 * Official Spotify Web API client for THE M5 EXPERIENCE.
 * Retrieves authenticated user profile, created/saved/followed/private playlists,
 * tracklists, Liked Songs, Recently Played, search results, and Spotify Connect playback.
 */

import { getMissingRequiredScopes, getValidSpotifyAccessToken } from './spotifyAuthClient.js';

export const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';

// Prevent repeatedly retrying 403-refused playlists within the same session
const refusedPlaylistIds = new Set();

export function clearPlaylistRefusalCache() {
  refusedPlaylistIds.clear();
}

export function isPlaylistOwnedOrCollaborative(playlist, currentUserId) {
  if (!playlist) return false;
  if (playlist.isCollaborative) return true;
  if (currentUserId && playlist.ownerId) {
    return playlist.ownerId === currentUserId;
  }
  return false;
}

export function formatSpotifyApiError(status, payload, context = 'Spotify API', rawText = '') {
  const reason = payload?.error?.reason || '';
  const rawMsg = (payload?.error?.message || rawText || '').trim();

  if (status === 401) {
    return {
      code: 'TOKEN_EXPIRED',
      message: 'Spotify session token expired. Click Reauthorize Spotify to refresh permissions.',
    };
  }
  if (status === 403) {
    if (reason === 'PREMIUM_REQUIRED' || /premium/i.test(rawMsg)) {
      return {
        code: 'PREMIUM_REQUIRED',
        rawMessage: rawMsg,
        message: rawMsg
          ? `Spotify rejected playback (${rawMsg}). Confirm the authorized account has an active Spotify Premium subscription.`
          : 'Spotify returned PREMIUM_REQUIRED for playback. Confirm the authorized account has an active Spotify Premium subscription.',
      };
    }
    if (/not registered|allowlist|developer\.spotify\.com\/dashboard|development mode/i.test(rawMsg)) {
      return {
        code: 'DEV_MODE_ALLOWLIST',
        message:
          `${context}: Spotify Development Mode rejected this account ("${rawMsg}"). Add your Spotify account email under Users & Access in Spotify Developer Dashboard, then click Reauthorize Spotify.`,
      };
    }
    const missing = getMissingRequiredScopes();
    if (missing.length > 0) {
      return {
        code: 'MISSING_SCOPES',
        missingScopes: missing,
        message: `${context}: Missing Spotify permission(s): ${missing.join(', ')}. Click Reauthorize Spotify to approve them.`,
      };
    }
    if (/insufficient client scope|scope/i.test(rawMsg)) {
      return {
        code: 'MISSING_SCOPES',
        missingScopes: missing,
        message: `${context}: Spotify reported insufficient client scope ("${rawMsg}"). Click Reauthorize Spotify to refresh permissions.`,
      };
    }
    return {
      code: 'FORBIDDEN',
      message: rawMsg
        ? `${context}: Spotify API 403 Forbidden (${rawMsg}). Check Developer Dashboard User Allowlist or click Reauthorize Spotify.`
        : `${context}: Spotify API permission denied (HTTP 403). Check Developer Dashboard Users & Access or click Reauthorize Spotify.`,
    };
  }
  if (status === 404) {
    if (reason === 'NO_ACTIVE_DEVICE' || /device/i.test(rawMsg)) {
      return {
        code: 'DEVICE_NOT_READY',
        message:
          'Playback device "THE M5 EXPERIENCE – BMW MEDIA PLAYER" is not active yet. Wait a moment or press Play again.',
      };
    }
    return {
      code: 'NOT_FOUND',
      message: rawMsg || `${context}: Requested playlist or track could not be found.`,
    };
  }
  if (status === 429) {
    return {
      code: 'RATE_LIMITED',
      message: 'Spotify API rate limit reached. Wait a few seconds and retry.',
    };
  }
  return {
    code: 'API_ERROR',
    message: rawMsg || `${context} failed (HTTP ${status}).`,
  };
}

export async function spotifyFetch(path, { method = 'GET', body = null, context = 'Spotify API' } = {}) {
  let token = await getValidSpotifyAccessToken(false);
  if (!token) {
    return {
      ok: false,
      status: 401,
      code: 'NOT_AUTHORIZED',
      error: 'Spotify account is not authorized. Click Connect Spotify to sign in.',
    };
  }

  const doRequest = async (bearer) => {
    const headers = { Authorization: `Bearer ${bearer}` };
    if (body !== null) {
      headers['Content-Type'] = 'application/json';
    }
    return fetch(`${SPOTIFY_API_BASE}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });
  };

  let resp;
  try {
    resp = await doRequest(token);
    if (resp.status === 401) {
      token = await getValidSpotifyAccessToken(true);
      if (token) {
        resp = await doRequest(token);
      }
    }
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'No internet connection or Spotify API is currently unreachable.',
    };
  }

  if (resp.status === 204 || resp.status === 202) {
    return { ok: true, status: resp.status, data: null };
  }

  const rawText = await resp.text().catch(() => '');
  let data = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }
  }
  if (!resp.ok) {
    const formatted = formatSpotifyApiError(resp.status, data, context, rawText);
    return {
      ok: false,
      status: resp.status,
      code: formatted.code,
      missingScopes: formatted.missingScopes || [],
      error: formatted.message,
    };
  }

  return { ok: true, status: resp.status, data };
}

export function normalizeSpotifyTrack(raw, index = 0) {
  // `/v1/playlists/{id}/items` nests track objects under `item` (or legacy `track`)
  const t = raw?.item || raw?.track || raw;
  if (!t || !t.id || t.is_local || t.type === 'episode') return null;
  const artists = Array.isArray(t.artists) ? t.artists.map((a) => a.name).filter(Boolean).join(', ') : '';
  const images = t.album?.images || [];
  const artworkUrl = images[1]?.url || images[0]?.url || images[images.length - 1]?.url || null;
  const unavailableReason =
    t.is_playable === false
      ? t.restrictions?.reason === 'market'
        ? 'Track unavailable in your region.'
        : `Track unavailable (${t.restrictions?.reason || 'restricted'}).`
      : null;

  return {
    id: t.id,
    uri: t.uri || `spotify:track:${t.id}`,
    title: t.name || 'Untitled Track',
    artist: artists || 'Spotify Artist',
    album: t.album?.name || 'Spotify',
    artworkUrl,
    durationSec: Math.max(1, Math.round((t.duration_ms || 0) / 1000)),
    durationMs: t.duration_ms || 0,
    trackOrder: index,
    isPlayable: t.is_playable !== false,
    unavailableReason,
    addedAt: raw?.added_at || null,
  };
}

export function normalizeSpotifyPlaylist(p, currentUserId = null) {
  if (!p || !p.id) return null;
  const images = p.images || [];
  const ownerId = p.owner?.id || '';
  const isCollaborative = Boolean(p.collaborative);
  const isOwned = Boolean(currentUserId) && Boolean(ownerId) && ownerId === currentUserId;
  return {
    id: p.id,
    uri: p.uri || `spotify:playlist:${p.id}`,
    name: p.name || 'Untitled Playlist',
    ownerId,
    ownerName: p.owner?.display_name || ownerId || 'Spotify',
    artworkUrl: images[0]?.url || null,
    trackCount: p.items?.total ?? p.tracks?.total ?? 0,
    isPrivate: p.public === false,
    isCollaborative,
    isOwned,
    externalUrl: p.external_urls?.spotify || `https://open.spotify.com/playlist/${p.id}`,
  };
}

export async function fetchSpotifyProfile() {
  const res = await spotifyFetch('/me', { context: 'Profile lookup' });
  if (!res.ok) return res;
  const u = res.data || {};
  // Spotify 2026 Personal tier / Development Mode /v1/me payloads omit `product`, `email`, and `country`.
  // Never infer "Free tier" from a missing `product` field — only treat explicit "free"/"open" as non-Premium.
  const rawProduct = typeof u.product === 'string' && u.product.trim() ? u.product.trim().toLowerCase() : null;
  const subscriptionTier =
    rawProduct === 'premium'
      ? 'premium'
      : rawProduct === 'free' || rawProduct === 'open'
        ? 'free'
        : 'unknown';

  return {
    ok: true,
    profile: {
      id: u.id || '',
      displayName: u.display_name || u.id || 'Spotify User',
      email: u.email || '',
      product: rawProduct || 'unknown',
      subscriptionTier,
      isKnownFree: subscriptionTier === 'free',
      isPremium: subscriptionTier === 'premium' ? true : subscriptionTier === 'free' ? false : null,
      country: u.country || '',
      avatarUrl: u.images?.[0]?.url || null,
    },
  };
}

export async function fetchUserPlaylists(maxItems = 100, currentUserId = null) {
  const playlists = [];
  let offset = 0;
  const limit = 50;

  while (playlists.length < maxItems) {
    const res = await spotifyFetch(`/me/playlists?limit=${limit}&offset=${offset}`, {
      context: 'Load user playlists',
    });
    if (!res.ok) {
      if (playlists.length > 0) break;
      return res;
    }
    const items = Array.isArray(res.data?.items) ? res.data.items : [];
    for (const raw of items) {
      const norm = normalizeSpotifyPlaylist(raw, currentUserId);
      if (norm) playlists.push(norm);
    }
    if (!res.data?.next || items.length < limit) break;
    offset += limit;
  }

  return { ok: true, playlists };
}

function buildPlaylist403Message(playlistMeta, currentUserId) {
  if (playlistMeta && currentUserId && !isPlaylistOwnedOrCollaborative(playlistMeta, currentUserId)) {
    return `Spotify Development Mode allows reading items only for playlists you own or collaborate on. "${playlistMeta.name}" is owned by ${playlistMeta.ownerName}, so Spotify blocked /playlists/{id}/items (403).`;
  }
  const missing = getMissingRequiredScopes();
  if (missing.includes('playlist-read-private')) {
    return 'Missing Spotify permission "playlist-read-private". Click Reauthorize Spotify to grant access.';
  }
  return `Spotify returned 403 Forbidden for "${playlistMeta?.name || 'playlist'}" (/v1/playlists/{id}/items). In Development Mode, confirm this playlist is owned/collaborative and your Spotify account email is in Developer Dashboard Users & Access.`;
}

/**
 * Fetches tracks from `/v1/playlists/{playlist_id}/items` (official replacement for deprecated `/tracks`)
 * with full pagination and Development Mode ownership / no-retry guards.
 */
export async function fetchPlaylistTracks(
  playlistId,
  { playlistMeta = null, currentUserId = null, maxItems = 250 } = {}
) {
  if (!playlistId) {
    return { ok: false, error: 'Missing Spotify playlist ID.' };
  }

  if (refusedPlaylistIds.has(playlistId)) {
    return {
      ok: false,
      status: 403,
      code: 'PLAYLIST_ACCESS_RESTRICTED',
      error: buildPlaylist403Message(playlistMeta, currentUserId),
    };
  }

  // Proactive check when profile & owner are known so we never claim external public playlists are accessible
  if (playlistMeta && currentUserId && !isPlaylistOwnedOrCollaborative(playlistMeta, currentUserId)) {
    refusedPlaylistIds.add(playlistId);
    return {
      ok: false,
      status: 403,
      code: 'PLAYLIST_ACCESS_RESTRICTED',
      error: buildPlaylist403Message(playlistMeta, currentUserId),
    };
  }

  const tracks = [];
  let offset = 0;
  const limit = 50;

  while (tracks.length < maxItems) {
    const res = await spotifyFetch(
      `/playlists/${encodeURIComponent(playlistId)}/items?limit=${limit}&offset=${offset}&market=from_token`,
      { context: 'Load playlist items' }
    );

    if (!res.ok) {
      if (tracks.length > 0) break;
      if (res.status === 403 || res.status === 404) {
        refusedPlaylistIds.add(playlistId);
        return {
          ...res,
          code: res.status === 403 ? 'PLAYLIST_ACCESS_RESTRICTED' : res.code,
          error:
            res.status === 403
              ? buildPlaylist403Message(playlistMeta, currentUserId)
              : `Spotify playlist "${playlistMeta?.name || playlistId}" unavailable (HTTP 404 — Spotify editorial playlists cannot be read via API in Development Mode).`,
        };
      }
      return res;
    }

    const items = Array.isArray(res.data?.items) ? res.data.items : [];
    for (let i = 0; i < items.length; i++) {
      const norm = normalizeSpotifyTrack(items[i], tracks.length);
      if (norm) tracks.push(norm);
    }

    if (!res.data?.next || items.length < limit) break;
    offset += limit;
  }

  return { ok: true, tracks };
}

export async function fetchSavedLikedTracks() {
  const res = await spotifyFetch('/me/tracks?limit=50&market=from_token', {
    context: 'Load Liked Songs',
  });
  if (!res.ok) return res;
  const items = Array.isArray(res.data?.items) ? res.data.items : [];
  const tracks = items.map((item, idx) => normalizeSpotifyTrack(item, idx)).filter(Boolean);
  return { ok: true, tracks };
}

export async function fetchRecentlyPlayedTracks() {
  const res = await spotifyFetch('/me/player/recently-played?limit=25', {
    context: 'Load Recently Played',
  });
  if (!res.ok) return res;
  const items = Array.isArray(res.data?.items) ? res.data.items : [];
  const seen = new Set();
  const tracks = [];
  items.forEach((item, idx) => {
    const t = normalizeSpotifyTrack(item, idx);
    if (t && !seen.has(t.id)) {
      seen.add(t.id);
      tracks.push(t);
    }
  });
  return { ok: true, tracks };
}

export async function searchSpotifyTracksAndPlaylists(query) {
  const q = String(query || '').trim();
  if (!q) return { ok: true, tracks: [], playlists: [] };
  const res = await spotifyFetch(
    `/search?q=${encodeURIComponent(q)}&type=track,playlist&limit=15&market=from_token`,
    { context: 'Spotify Search' }
  );
  if (!res.ok) return res;
  const tracks = (res.data?.tracks?.items || []).map((t, i) => normalizeSpotifyTrack(t, i)).filter(Boolean);
  const playlists = (res.data?.playlists?.items || []).map(normalizeSpotifyPlaylist).filter(Boolean);
  return { ok: true, tracks, playlists };
}

export async function fetchAvailableDevices() {
  const res = await spotifyFetch('/me/player/devices', { context: 'Detect Spotify devices' });
  if (!res.ok) return res;
  const devices = Array.isArray(res.data?.devices)
    ? res.data.devices.map((d) => ({
        id: d.id,
        name: d.name || 'Spotify Device',
        type: d.type || 'Speaker',
        isActive: Boolean(d.is_active),
        volumePercent: d.volume_percent ?? null,
        isRestricted: Boolean(d.is_restricted),
      }))
    : [];
  return { ok: true, devices };
}

export async function transferPlaybackToDevice(deviceId, play = false) {
  if (!deviceId) {
    return { ok: false, code: 'DEVICE_NOT_READY', error: 'BMW Spotify Connect device is not ready yet.' };
  }
  return spotifyFetch('/me/player', {
    method: 'PUT',
    body: { device_ids: [deviceId], play: Boolean(play) },
    context: 'Transfer playback to BMW Media Player',
  });
}

export async function startPlaybackOnDevice({
  deviceId,
  contextUri = null,
  uris = null,
  offsetPosition = 0,
  positionMs = 0,
}) {
  if (!deviceId) {
    return {
      ok: false,
      code: 'DEVICE_NOT_READY',
      error: 'Spotify Web Playback device "THE M5 EXPERIENCE – BMW MEDIA PLAYER" is not ready.',
    };
  }
  const payload = { position_ms: Math.max(0, Math.round(positionMs || 0)) };
  if (contextUri) {
    payload.context_uri = contextUri;
    payload.offset = { position: Math.max(0, Number(offsetPosition) || 0) };
  } else if (Array.isArray(uris) && uris.length) {
    payload.uris = uris;
    if (offsetPosition > 0) {
      payload.offset = { position: offsetPosition };
    }
  }
  return spotifyFetch(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
    method: 'PUT',
    body: payload,
    context: 'Start Spotify playback',
  });
}

export async function setSpotifyShuffleState(shuffleOn, deviceId) {
  const q = deviceId ? `&device_id=${encodeURIComponent(deviceId)}` : '';
  return spotifyFetch(`/me/player/shuffle?state=${Boolean(shuffleOn)}${q}`, {
    method: 'PUT',
    context: 'Toggle shuffle',
  });
}

export async function setSpotifyRepeatMode(repeatMode, deviceId) {
  // repeatMode: 'off' | 'context' | 'track'
  const q = deviceId ? `&device_id=${encodeURIComponent(deviceId)}` : '';
  return spotifyFetch(`/me/player/repeat?state=${encodeURIComponent(repeatMode)}${q}`, {
    method: 'PUT',
    context: 'Set repeat mode',
  });
}
