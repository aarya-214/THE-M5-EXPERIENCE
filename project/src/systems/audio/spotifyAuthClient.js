/**
 * Official Spotify OAuth 2.0 Authorization Code with PKCE client for browser SPAs.
 * Security & Compliance invariants:
 * - Never embeds or requests a Spotify Client Secret in frontend code.
 * - Never embeds hardcoded access tokens or credentials.
 * - Keeps temporary `access_token` strictly in memory (never written to `localStorage`).
 * - Stores ephemeral PKCE `code_verifier` & `state` in `sessionStorage` during redirect only.
 * - Persists non-localStorage IndexedDB refresh metadata + UI preferences (`lastSource`,
 *   `selectedPlaylistId`, `recentPlaylistIds`) so returning sessions can refresh cleanly.
 */

export const SPOTIFY_AUTH_ENDPOINT = 'https://accounts.spotify.com/authorize';
export const SPOTIFY_TOKEN_ENDPOINT = 'https://accounts.spotify.com/api/token';

export const CORE_REQUIRED_SCOPES = [
  'user-read-private',
  'user-read-email',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'streaming',
];

export const SPOTIFY_REQUIRED_SCOPES = [
  ...CORE_REQUIRED_SCOPES,
  'user-read-recently-played',
  'user-library-read',
];

const PKCE_SESSION_KEY = 'm5_spotify_pkce_pending_v1';
const PREF_STORAGE_KEY = 'm5_spotify_ui_prefs_v1';
const CLIENT_ID_STORAGE_KEY = 'm5_spotify_public_client_id_v1';
const LEGACY_TOKEN_STORAGE_KEYS = [
  'spotify_access_token',
  'spotify_refresh_token',
  'spotify_token',
  'spotify_auth_state',
  'm5_spotify_token',
  'm5_spotify_access_token',
  'm5_spotify_refresh_token',
];
const AUTH_IDB_NAME = 'M5ExperienceSpotifySessionDB';
const AUTH_IDB_STORE = 'session';
const AUTH_IDB_KEY = 'spotify_auth_v1';

function purgeLegacyTokenStorageKeys() {
  if (typeof window === 'undefined') return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    if (!store) continue;
    for (const key of LEGACY_TOKEN_STORAGE_KEYS) {
      try {
        store.removeItem(key);
      } catch {
        // Ignore storage errors
      }
    }
  }
}

// Strictly in-memory temporary access token (zero localStorage token leakage)
let memoryToken = {
  accessToken: null,
  expiresAt: 0,
  scope: '',
};
let memoryRefreshToken = null;
let inFlightRefresh = null;
let inFlightCallback = null;
let settledCallbackResult = null;

export function getConfiguredSpotifyClientId() {
  const envId =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_SPOTIFY_CLIENT_ID
      ? String(import.meta.env.VITE_SPOTIFY_CLIENT_ID).trim()
      : '';
  if (envId) return envId;

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const saved = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
      if (saved && /^[a-zA-Z0-9]{20,40}$/.test(saved.trim())) {
        return saved.trim();
      }
    } catch {
      // Ignore storage access failures
    }
  }
  return '';
}

export function savePublicSpotifyClientId(clientId) {
  const cleaned = String(clientId || '').trim();
  if (typeof window === 'undefined' || !window.localStorage) return false;
  if (!cleaned) {
    window.localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
    return true;
  }
  if (!/^[a-zA-Z0-9]{20,40}$/.test(cleaned)) {
    return false;
  }
  window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, cleaned);
  return true;
}

export function normalizeRedirectUri(rawUri) {
  const trimmed = String(rawUri || '').trim();
  if (!trimmed) return 'http://127.0.0.1:5173/';
  try {
    const parsed = new URL(trimmed);
    const safeHost = parsed.hostname === 'localhost' ? '127.0.0.1' : parsed.hostname;
    const portSuffix = parsed.port ? `:${parsed.port}` : '';
    const pathname = parsed.pathname || '/';
    return `${parsed.protocol}//${safeHost}${portSuffix}${pathname}`;
  } catch {
    return trimmed;
  }
}

export function getConfiguredRedirectUri() {
  const envUri =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_SPOTIFY_REDIRECT_URI
      ? String(import.meta.env.VITE_SPOTIFY_REDIRECT_URI).trim()
      : '';
  if (envUri) return normalizeRedirectUri(envUri);

  if (typeof window !== 'undefined' && window.location) {
    const { protocol, hostname, port, pathname } = window.location;
    // Spotify Developer Dashboard prohibits `localhost`; use exact loopback URI with trailing slash
    const safeHost = hostname === 'localhost' ? '127.0.0.1' : hostname;
    const portSuffix = port ? `:${port}` : '';
    const cleanPath = pathname && pathname !== '/' ? pathname : '/';
    return `${protocol}//${safeHost}${portSuffix}${cleanPath}`;
  }
  return 'http://127.0.0.1:5173/';
}

export function isLocalhostOriginMismatch() {
  if (typeof window === 'undefined' || !window.location) return false;
  return window.location.hostname === 'localhost';
}

export function buildLoopbackUrlFromCurrent() {
  if (typeof window === 'undefined' || !window.location) return 'http://127.0.0.1:5173/';
  const { protocol, port, pathname, search, hash } = window.location;
  const portSuffix = port ? `:${port}` : '';
  return `${protocol}//127.0.0.1${portSuffix}${pathname}${search}${hash}`;
}

function randomCodeVerifier(length = 64) {
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += charset[bytes[i] % charset.length];
  }
  return out;
}

function base64UrlEncode(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function generatePkceChallenge(codeVerifier) {
  const encoded = new TextEncoder().encode(codeVerifier);
  if (typeof crypto === 'undefined' || !crypto.subtle?.digest) {
    throw new Error('Web Crypto SubtleCrypto (SHA-256) is required for Spotify PKCE authentication.');
  }
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return base64UrlEncode(digest);
}

function openAuthDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(AUTH_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(AUTH_IDB_STORE)) {
          db.createObjectStore(AUTH_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveSessionRecordIdb(record) {
  const db = await openAuthDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUTH_IDB_STORE, 'readwrite');
      tx.objectStore(AUTH_IDB_STORE).put(record, AUTH_IDB_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function loadSessionRecordIdb() {
  const db = await openAuthDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUTH_IDB_STORE, 'readonly');
      const req = tx.objectStore(AUTH_IDB_STORE).get(AUTH_IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function clearSessionRecordIdb() {
  const db = await openAuthDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUTH_IDB_STORE, 'readwrite');
      tx.objectStore(AUTH_IDB_STORE).delete(AUTH_IDB_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export function loadSpotifyUiPrefs() {
  const fallback = {
    activeSource: 'local',
    selectedPlaylistId: 'liked-songs',
    recentPlaylistIds: [],
    wasConnected: false,
  };
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(PREF_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      activeSource: parsed.activeSource === 'spotify' ? 'spotify' : 'local',
      selectedPlaylistId:
        typeof parsed.selectedPlaylistId === 'string' && parsed.selectedPlaylistId
          ? parsed.selectedPlaylistId
          : 'liked-songs',
      recentPlaylistIds: Array.isArray(parsed.recentPlaylistIds)
        ? parsed.recentPlaylistIds.slice(0, 8)
        : [],
      wasConnected: Boolean(parsed.wasConnected),
    };
  } catch {
    return fallback;
  }
}

export function saveSpotifyUiPrefs(patch) {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const cur = loadSpotifyUiPrefs();
    const next = { ...cur, ...patch };
    window.localStorage.setItem(PREF_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/**
 * Initiates official Spotify OAuth 2.0 Authorization Code + PKCE redirect.
 */
export async function startSpotifyPkceLogin(overrideClientId = null, { forceDialog = false } = {}) {
  const clientId = String(overrideClientId || getConfiguredSpotifyClientId() || '').trim();
  if (!clientId) {
    return {
      ok: false,
      error:
        'Spotify Client ID is not configured. Set VITE_SPOTIFY_CLIENT_ID in .env or enter your Client ID in Spotify Setup.',
    };
  }

  const redirectUri = getConfiguredRedirectUri();

  // Clear stale cached tokens before initiating authorization so old missing-scope tokens are never reused
  await disconnectSpotifyAuth({ preserveUiSource: true });

  // Critical browser security check: sessionStorage is per-origin (`localhost` != `127.0.0.1`).
  // If started on `localhost`, hop onto exact loopback `127.0.0.1` BEFORE storing PKCE code_verifier
  // so the returning callback on `http://127.0.0.1:5173/` finds its verifier & state in sessionStorage.
  if (typeof window !== 'undefined' && window.location?.hostname === 'localhost') {
    try {
      const targetOriginUrl = new URL(redirectUri);
      if (targetOriginUrl.hostname === '127.0.0.1') {
        targetOriginUrl.searchParams.set('spotify_autoconnect', '1');
        if (forceDialog) {
          targetOriginUrl.searchParams.set('spotify_force_dialog', '1');
        }
        if (overrideClientId || !import.meta.env?.VITE_SPOTIFY_CLIENT_ID) {
          targetOriginUrl.hash = `spotify_cid=${encodeURIComponent(clientId)}`;
        }
        window.location.assign(targetOriginUrl.toString());
        return { ok: true, redirectingToLoopback: true, authUrl: targetOriginUrl.toString() };
      }
    } catch {
      // Continue below
    }
  }

  const codeVerifier = randomCodeVerifier(64);
  const state = randomCodeVerifier(24);
  const codeChallenge = await generatePkceChallenge(codeVerifier);
  settledCallbackResult = null;
  inFlightCallback = null;

  if (typeof window !== 'undefined' && window.sessionStorage) {
    window.sessionStorage.setItem(
      PKCE_SESSION_KEY,
      JSON.stringify({ codeVerifier, state, clientId, redirectUri, createdAt: Date.now() })
    );
  }

  const authUrl = new URL(SPOTIFY_AUTH_ENDPOINT);
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('scope', SPOTIFY_REQUIRED_SCOPES.join(' '));
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('show_dialog', forceDialog ? 'true' : 'false');

  if (typeof window !== 'undefined' && window.location) {
    window.location.assign(authUrl.toString());
  }

  return { ok: true, authUrl: authUrl.toString() };
}

export async function reauthorizeSpotifyWithDialog(overrideClientId = null) {
  return startSpotifyPkceLogin(overrideClientId, { forceDialog: true });
}

function cleanOAuthQueryParams() {
  if (typeof window === 'undefined' || !window.history?.replaceState || !window.location) return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('code');
    url.searchParams.delete('state');
    url.searchParams.delete('error');
    url.searchParams.delete('spotify_autoconnect');
    url.searchParams.delete('spotify_force_dialog');
    if (url.hash.startsWith('#spotify_cid=')) {
      url.hash = '';
    }
    window.history.replaceState({}, document.title || '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // Ignore history cleanup error
  }
}

export function getGrantedSpotifyScopes() {
  return String(memoryToken.scope || '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function getMissingRequiredScopes(grantedOverride = null) {
  const grantedSet = new Set(
    Array.isArray(grantedOverride)
      ? grantedOverride
      : typeof grantedOverride === 'string'
        ? grantedOverride.split(/\s+/).filter(Boolean)
        : getGrantedSpotifyScopes()
  );
  // If Spotify returned no scope string at all, report empty vs unverified carefully
  return CORE_REQUIRED_SCOPES.filter((s) => !grantedSet.has(s));
}

async function storeTokenPayload(tokenJson, clientId, previousScope = '') {
  const expiresInSec = Number(tokenJson.expires_in) || 3600;
  // Never assume requested scopes were granted; use exact returned scope string (or retained refresh scope)
  const exactScope =
    typeof tokenJson.scope === 'string' && tokenJson.scope.trim()
      ? tokenJson.scope.trim()
      : previousScope;
  memoryToken = {
    accessToken: tokenJson.access_token,
    expiresAt: Date.now() + expiresInSec * 1000,
    scope: exactScope,
  };

  if (tokenJson.refresh_token) {
    memoryRefreshToken = tokenJson.refresh_token;
  }

  if (memoryRefreshToken) {
    await saveSessionRecordIdb({
      refreshToken: memoryRefreshToken,
      clientId,
      scope: memoryToken.scope,
      updatedAt: Date.now(),
    });
  }
  saveSpotifyUiPrefs({ wasConnected: true });
}

/**
 * StrictMode-safe, idempotent OAuth 2.0 PKCE callback handler.
 * Ensures the one-time authorization code is exchanged AT MOST ONCE across React StrictMode
 * remounts, while returning the exact same resolved result to every mount/caller.
 */
export async function completeSpotifyPkceCallbackIfPresent() {
  if (settledCallbackResult) {
    return settledCallbackResult;
  }
  if (inFlightCallback) {
    return inFlightCallback;
  }
  if (typeof window === 'undefined' || !window.location?.search) {
    return { handled: false };
  }

  const params = new URLSearchParams(window.location.search);
  const autoConnect = params.get('spotify_autoconnect');
  const errorParam = params.get('error');
  const code = params.get('code');
  const returnedState = params.get('state');

  // Seamless localhost -> 127.0.0.1 loopback handoff before redirecting to Spotify
  if (autoConnect === '1' && !code && !errorParam) {
    const forceDialog = params.get('spotify_force_dialog') === '1';
    const hash = window.location.hash || '';
    let cid = '';
    if (hash.startsWith('#spotify_cid=')) {
      cid = decodeURIComponent(hash.slice('#spotify_cid='.length));
      if (cid) savePublicSpotifyClientId(cid);
    }
    cleanOAuthQueryParams();
    await startSpotifyPkceLogin(cid || null, { forceDialog });
    return { handled: true, ok: false, redirecting: true };
  }

  if (!code && !errorParam) {
    return { handled: false };
  }

  inFlightCallback = (async () => {
    let pending = null;
    try {
      const raw = window.sessionStorage?.getItem(PKCE_SESSION_KEY);
      if (raw) pending = JSON.parse(raw);
      window.sessionStorage?.removeItem(PKCE_SESSION_KEY);
    } catch {
      pending = null;
    }

    cleanOAuthQueryParams();

    if (errorParam) {
      settledCallbackResult = {
        handled: true,
        ok: false,
        code: 'OAUTH_ERROR',
        error:
          errorParam === 'access_denied'
            ? 'Spotify authorization was cancelled or denied by your account.'
            : `Spotify authorization returned error: ${errorParam}.`,
      };
      return settledCallbackResult;
    }

    if (!pending || !pending.codeVerifier) {
      settledCallbackResult = {
        handled: true,
        ok: false,
        code: 'MISSING_VERIFIER',
        error:
          'PKCE verification failed: missing code_verifier in browser session. Open http://127.0.0.1:5173/ directly and click Connect Spotify again.',
      };
      return settledCallbackResult;
    }

    if (!returnedState || !pending.state || pending.state !== returnedState) {
      settledCallbackResult = {
        handled: true,
        ok: false,
        code: 'INVALID_STATE',
        error: 'Spotify OAuth state validation failed (CSRF state mismatch). Please click Connect Spotify again.',
      };
      return settledCallbackResult;
    }

    const clientId = pending.clientId || getConfiguredSpotifyClientId();
    const redirectUri = normalizeRedirectUri(pending.redirectUri || getConfiguredRedirectUri());
    if (!clientId) {
      settledCallbackResult = {
        handled: true,
        ok: false,
        code: 'MISSING_CLIENT_ID',
        error: 'Spotify Client ID is missing during token exchange.',
      };
      return settledCallbackResult;
    }

    try {
      const body = new URLSearchParams({
        client_id: clientId,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        code_verifier: pending.codeVerifier,
      });

      const resp = await fetch(SPOTIFY_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.access_token) {
        const desc = data.error_description || data.error || `HTTP ${resp.status}`;
        const friendly = /redirect_uri/i.test(desc)
          ? `Spotify token exchange rejected Redirect URI (${redirectUri}). Register exact "${redirectUri}" in Spotify Developer Dashboard.`
          : /code_verifier|code/i.test(desc)
            ? `Spotify authorization code/verifier rejected (${desc}). Please click Connect Spotify again.`
            : `Spotify token exchange failed (${desc}).`;
        settledCallbackResult = {
          handled: true,
          ok: false,
          code: 'TOKEN_EXCHANGE_FAILED',
          error: friendly,
        };
        return settledCallbackResult;
      }

      // Verify exact granted scopes returned in token payload (never assume requested == granted)
      const grantedList = String(data.scope || '')
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const missingScopes = getMissingRequiredScopes(grantedList);

      await storeTokenPayload(data, clientId);

      if (!grantedList.length || missingScopes.length === CORE_REQUIRED_SCOPES.length) {
        settledCallbackResult = {
          handled: true,
          ok: false,
          code: 'INVALID_SCOPES',
          missingScopes,
          error:
            'Spotify token exchange did not include required playback/playlist permissions. Click Reauthorize Spotify to grant all permissions.',
        };
        return settledCallbackResult;
      }

      settledCallbackResult = {
        handled: true,
        ok: true,
        grantedScopes: grantedList,
        missingScopes,
      };
      return settledCallbackResult;
    } catch {
      settledCallbackResult = {
        handled: true,
        ok: false,
        code: 'NETWORK_ERROR',
        error: 'No internet connection or Spotify Accounts unreachable during authorization token exchange.',
      };
      return settledCallbackResult;
    } finally {
      inFlightCallback = null;
    }
  })();

  return inFlightCallback;
}

/**
 * Refreshes the in-memory access token using the stored PKCE refresh token.
 */
export async function refreshSpotifyAccessToken() {
  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async () => {
    const saved = await loadSessionRecordIdb();
    const refreshToken = memoryRefreshToken || saved?.refreshToken;
    const clientId = saved?.clientId || getConfiguredSpotifyClientId();

    if (!refreshToken || !clientId) {
      return { ok: false, error: 'Spotify session unavailable. Click Connect Spotify to sign in.' };
    }

    try {
      const body = new URLSearchParams({
        client_id: clientId,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      });

      const resp = await fetch(SPOTIFY_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });
      const data = await resp.json().catch(() => ({}));

      if (!resp.ok || !data.access_token) {
        if (resp.status === 400 || resp.status === 401) {
          await disconnectSpotifyAuth();
          return {
            ok: false,
            expired: true,
            error: 'Spotify authorization expired or was revoked. Please click Connect Spotify again.',
          };
        }
        return {
          ok: false,
          error: data.error_description || `Spotify token refresh failed (HTTP ${resp.status}).`,
        };
      }

      memoryRefreshToken = data.refresh_token || refreshToken;
      await storeTokenPayload(data, clientId, saved?.scope || '');
      return { ok: true, accessToken: memoryToken.accessToken };
    } catch {
      return {
        ok: false,
        offline: true,
        error: 'Unable to reach Spotify to refresh session (check internet connection).',
      };
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

/**
 * Returns a valid in-memory access token, silently refreshing via PKCE refresh_token if near expiry.
 */
export async function getValidSpotifyAccessToken(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && memoryToken.accessToken && memoryToken.expiresAt - now > 45_000) {
    return memoryToken.accessToken;
  }
  const refreshed = await refreshSpotifyAccessToken();
  return refreshed.ok ? refreshed.accessToken : null;
}

export async function restoreSpotifySessionOnStartup() {
  // Scrub any legacy plaintext localStorage/sessionStorage token keys while keeping IndexedDB PKCE session intact
  purgeLegacyTokenStorageKeys();
  const cb = await completeSpotifyPkceCallbackIfPresent();
  if (cb.handled) {
    return cb;
  }

  // If an in-memory access token was already acquired in an earlier StrictMode pass
  if (memoryToken.accessToken && memoryToken.expiresAt - Date.now() > 45_000) {
    return { restored: true, ok: true };
  }

  const saved = await loadSessionRecordIdb();
  if (!saved?.refreshToken) {
    return { restored: false, ok: false };
  }
  const res = await refreshSpotifyAccessToken();
  return { restored: true, ...res };
}

export async function disconnectSpotifyAuth({ preserveUiSource = false } = {}) {
  memoryToken = { accessToken: null, expiresAt: 0, scope: '' };
  memoryRefreshToken = null;
  inFlightCallback = null;
  settledCallbackResult = null;
  inFlightRefresh = null;
  purgeLegacyTokenStorageKeys();
  if (typeof window !== 'undefined' && window.sessionStorage) {
    window.sessionStorage.removeItem(PKCE_SESSION_KEY);
  }
  await clearSessionRecordIdb();
  saveSpotifyUiPrefs({
    wasConnected: false,
    ...(preserveUiSource ? {} : { activeSource: 'local' }),
  });
}

export function resetCallbackTestState() {
  inFlightCallback = null;
  settledCallbackResult = null;
  inFlightRefresh = null;
}

export function getAuthDiagnostics() {
  return {
    hasMemoryToken: Boolean(memoryToken.accessToken),
    expiresAt: memoryToken.expiresAt,
    grantedScopes: getGrantedSpotifyScopes(),
    missingScopes: getMissingRequiredScopes(),
    clientIdConfigured: Boolean(getConfiguredSpotifyClientId()),
    redirectUri: getConfiguredRedirectUri(),
  };
}
