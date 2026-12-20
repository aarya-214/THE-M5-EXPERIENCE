import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearPlaylistRefusalCache,
  fetchAvailableDevices,
  fetchPlaylistTracks,
  fetchRecentlyPlayedTracks,
  fetchSavedLikedTracks,
  fetchSpotifyProfile,
  fetchUserPlaylists,
  isPlaylistOwnedOrCollaborative,
  searchSpotifyTracksAndPlaylists,
  setSpotifyRepeatMode,
  setSpotifyShuffleState,
  startPlaybackOnDevice,
  transferPlaybackToDevice,
} from './spotifyApiClient.js';
import {
  buildLoopbackUrlFromCurrent,
  disconnectSpotifyAuth,
  getConfiguredRedirectUri,
  getConfiguredSpotifyClientId,
  getGrantedSpotifyScopes,
  getMissingRequiredScopes,
  isLocalhostOriginMismatch,
  loadSpotifyUiPrefs,
  reauthorizeSpotifyWithDialog,
  restoreSpotifySessionOnStartup,
  savePublicSpotifyClientId,
  saveSpotifyUiPrefs,
  startSpotifyPkceLogin,
} from './spotifyAuthClient.js';
import { BMW_SPOTIFY_DEVICE_NAME, spotifyWebPlayer } from './spotifyWebPlayer.js';

const EMPTY_PLAYBACK = {
  isPlaying: false,
  positionMs: 0,
  durationMs: 0,
  shuffle: false,
  repeatMode: 'off',
  currentTrack: null,
};

export function useSpotifyIntegration({
  volume = 0.72,
  soundMuted = false,
  onSpotifyPlaybackWillStart,
} = {}) {
  const initialPrefs = useRef(loadSpotifyUiPrefs());
  const [clientId, setClientId] = useState(() => getConfiguredSpotifyClientId());
  const [activeSource, setActiveSourceState] = useState(initialPrefs.current.activeSource);
  const [authStatus, setAuthStatus] = useState('disconnected'); // 'disconnected' | 'connecting' | 'connected' | 'error'
  const [profile, setProfile] = useState(null);
  const [deviceStatus, setDeviceStatus] = useState('idle'); // 'idle' | 'initializing' | 'ready' | 'not_ready' | 'error'
  const [deviceId, setDeviceId] = useState(null);
  const [playlists, setPlaylists] = useState([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(
    initialPrefs.current.selectedPlaylistId
  );
  const [recentPlaylistIds, setRecentPlaylistIds] = useState(initialPrefs.current.recentPlaylistIds);
  const [tracks, setTracks] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState({ tracks: [], playlists: [] });
  const [playback, setPlayback] = useState(EMPTY_PLAYBACK);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [loadingTracks, setLoadingTracks] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState(null);
  const [sdkError, setSdkError] = useState(null);
  const [sdkNonPremiumConfirmed, setSdkNonPremiumConfirmed] = useState(false);
  const [profileWarning, setProfileWarning] = useState(null);
  const [grantedScopes, setGrantedScopes] = useState([]);
  const [missingScopes, setMissingScopes] = useState([]);
  const [availableDevices, setAvailableDevices] = useState([]);
  const [oauthDrawerTrigger, setOauthDrawerTrigger] = useState(0);

  const authStatusRef = useRef(authStatus);
  const deviceIdRef = useRef(deviceId);
  const deviceStatusRef = useRef(deviceStatus);
  const profileRef = useRef(profile);
  const sdkErrorRef = useRef(sdkError);
  const sdkNonPremiumRef = useRef(sdkNonPremiumConfirmed);
  const playlistsRef = useRef(playlists);
  const selectedPlaylistIdRef = useRef(selectedPlaylistId);
  const volumeRef = useRef(soundMuted ? 0 : volume);

  authStatusRef.current = authStatus;
  deviceIdRef.current = deviceId;
  deviceStatusRef.current = deviceStatus;
  profileRef.current = profile;
  sdkErrorRef.current = sdkError;
  sdkNonPremiumRef.current = sdkNonPremiumConfirmed;
  playlistsRef.current = playlists;
  selectedPlaylistIdRef.current = selectedPlaylistId;
  volumeRef.current = soundMuted ? 0 : volume;

  const setActiveSource = useCallback((nextSource) => {
    const clean = nextSource === 'spotify' ? 'spotify' : 'local';
    setActiveSourceState(clean);
    saveSpotifyUiPrefs({ activeSource: clean });
    if (clean === 'local') {
      spotifyWebPlayer.pause();
    }
  }, []);

  const loadCollectionTracks = useCallback(
    async (collectionId, { playlistsOverride = null, currentUserIdOverride = null } = {}) => {
      const id = collectionId || 'liked-songs';
      setSelectedPlaylistId(id);
      setLoadingTracks(true);
      setError(null);

      setRecentPlaylistIds((prev) => {
        const next = [id, ...prev.filter((x) => x !== id)].slice(0, 6);
        saveSpotifyUiPrefs({ selectedPlaylistId: id, recentPlaylistIds: next });
        return next;
      });

      let res;
      if (id === 'liked-songs') {
        res = await fetchSavedLikedTracks();
      } else if (id === 'recently-played') {
        res = await fetchRecentlyPlayedTracks();
      } else {
        const pool = playlistsOverride || playlistsRef.current;
        const playlistMeta = pool.find((p) => p.id === id) || null;
        const userId = currentUserIdOverride || profileRef.current?.id || null;
        res = await fetchPlaylistTracks(id, { playlistMeta, currentUserId: userId });
      }

      setLoadingTracks(false);
      if (!res.ok) {
        setError(res.error);
        setTracks([]);
        return res;
      }
      setTracks(res.tracks || []);
      return res;
    },
    []
  );

  const initializeSdkForUser = useCallback(async (userProfile) => {
    setSdkError(null);
    setSdkNonPremiumConfirmed(false);

    // Only pre-block SDK if /v1/me explicitly returned Free tier ('free'/'open').
    // Spotify 2026 Personal tier /v1/me omits `product` ('unknown'), so we MUST let the Web Playback SDK evaluate live.
    if (userProfile?.subscriptionTier === 'free') {
      const msg = `Authorized Spotify account "${userProfile.displayName}" (@${userProfile.id}) reports Free tier (${userProfile.product}). Spotify Premium is required for in-browser playback inside THE M5 EXPERIENCE – BMW MEDIA PLAYER.`;
      setDeviceStatus('error');
      setSdkNonPremiumConfirmed(true);
      setSdkError(msg);
      setError(msg);
      return;
    }

    setDeviceStatus('initializing');
    const conn = await spotifyWebPlayer.connect(volumeRef.current);
    if (!conn.ok && conn.error) {
      setDeviceStatus('error');
      setSdkError(conn.error);
      setError(conn.error);
    }
  }, []);

  const hydrateAuthenticatedAccount = useCallback(
    async (preferSpotifyTab = false) => {
      setLoadingLibrary(true);
      setError(null);
      setProfileWarning(null);

      const granted = getGrantedSpotifyScopes();
      const missing = getMissingRequiredScopes(granted);
      setGrantedScopes(granted);
      setMissingScopes(missing);

      if (preferSpotifyTab) {
        setActiveSource('spotify');
      }

      // Run Profile, Playlists, and Device lookup concurrently so unavailable /me never blocks playlists!
      const [profRes, plResRaw, devRes] = await Promise.all([
        fetchSpotifyProfile(),
        fetchUserPlaylists(100),
        fetchAvailableDevices(),
      ]);

      const currentUserId = profRes.ok ? profRes.profile.id : null;
      if (profRes.ok) {
        setProfile(profRes.profile);
      } else {
        setProfile(null);
        setProfileWarning(profRes.error);
      }

      if (devRes.ok) {
        setAvailableDevices(devRes.devices || []);
      }

      const anyAuthorizedApiWorked = profRes.ok || plResRaw.ok || devRes.ok;
      if (!anyAuthorizedApiWorked) {
        setLoadingLibrary(false);
        setAuthStatus('error');
        setError(
          plResRaw.error ||
            profRes.error ||
            'Spotify API permission denied. Click Reauthorize Spotify to grant required permissions.'
        );
        return { ok: false, error: plResRaw.error || profRes.error };
      }

      setAuthStatus('connected');

      await initializeSdkForUser(profRes.ok ? profRes.profile : null);

      if (plResRaw.ok) {
        // Re-annotate ownership using verified profile id and prioritize owned/collaborative playlists first
        const tagged = (plResRaw.playlists || []).map((p) => ({
          ...p,
          isOwned: Boolean(currentUserId) && Boolean(p.ownerId) && p.ownerId === currentUserId,
        }));
        tagged.sort((a, b) => {
          const aOk = isPlaylistOwnedOrCollaborative(a, currentUserId) ? 1 : 0;
          const bOk = isPlaylistOwnedOrCollaborative(b, currentUserId) ? 1 : 0;
          return bOk - aOk;
        });

        setPlaylists(tagged);
        const savedId = selectedPlaylistIdRef.current;
        const savedPl = tagged.find((p) => p.id === savedId);
        const preferredOwned = tagged.find((p) => isPlaylistOwnedOrCollaborative(p, currentUserId));

        let targetId = 'liked-songs';
        if (savedId === 'liked-songs' || savedId === 'recently-played') {
          targetId = savedId;
        } else if (savedPl && (!currentUserId || isPlaylistOwnedOrCollaborative(savedPl, currentUserId))) {
          targetId = savedPl.id;
        } else if (preferredOwned) {
          targetId = preferredOwned.id;
        } else if (!currentUserId && tagged[0]) {
          targetId = tagged[0].id;
        }

        await loadCollectionTracks(targetId, {
          playlistsOverride: tagged,
          currentUserIdOverride: currentUserId,
        });
      } else {
        setError(plResRaw.error);
      }

      setLoadingLibrary(false);
      return { ok: true };
    },
    [initializeSdkForUser, loadCollectionTracks, setActiveSource]
  );

  // Wire Web Playback SDK events once
  useEffect(() => {
    spotifyWebPlayer.setCallbacks({
      onReady: (id) => {
        setDeviceId(id);
        setDeviceStatus('ready');
        setSdkError(null);
        setSdkNonPremiumConfirmed(false);
        transferPlaybackToDevice(id, false)
          .then((tRes) => {
            if (tRes && !tRes.ok && tRes.code === 'PREMIUM_REQUIRED') {
              setSdkNonPremiumConfirmed(true);
              setSdkError(tRes.error);
              setError(tRes.error);
            }
          })
          .catch(() => {});
        fetchAvailableDevices().then((r) => {
          if (r.ok) setAvailableDevices(r.devices || []);
        });
      },
      onNotReady: (id) => {
        setDeviceStatus('not_ready');
        setSdkError(
          `BMW Media Player device (${id || BMW_SPOTIFY_DEVICE_NAME}) went offline (not_ready).`
        );
      },
      onStateChange: (state) => {
        setPlayback((prev) => ({
          ...prev,
          ...state,
        }));
      },
      onError: (err) => {
        const msg = err?.message || 'Spotify playback error.';
        setSdkError(msg);
        setError(msg);
        if (err?.code === 'ACCOUNT_ERROR' || err?.code === 'PREMIUM_REQUIRED' || err?.isNonPremium) {
          setSdkNonPremiumConfirmed(true);
          setDeviceStatus('error');
        } else if (err?.code === 'INIT_ERROR') {
          setDeviceStatus('error');
        } else if (err?.code === 'AUTH_ERROR') {
          setDeviceStatus('error');
          setAuthStatus('error');
        }
      },
    });
  }, []);

  // Restore PKCE redirect callback or silent refresh_token on app load (StrictMode safe!)
  useEffect(() => {
    let cancelled = false;
    const rawSearch = typeof window !== 'undefined' ? window.location?.search || '' : '';
    const hasOAuthParams = /[?&](code|error|spotify_autoconnect)=/.test(rawSearch);
    if (hasOAuthParams) {
      setAuthStatus('connecting');
      setActiveSource('spotify');
      setOauthDrawerTrigger((c) => c + 1);
    }

    restoreSpotifySessionOnStartup().then((res) => {
      if (cancelled || res.redirecting) return;
      if (res.handled) {
        setActiveSource('spotify');
        setOauthDrawerTrigger((c) => c + 1);
      }
      if (res.handled && !res.ok) {
        setAuthStatus('error');
        setError(res.error || 'Spotify authorization failed.');
        return;
      }
      if (res.ok) {
        hydrateAuthenticatedAccount(Boolean(res.handled));
      } else if (res.restored && !res.ok && res.expired) {
        setAuthStatus('error');
        setError(res.error || 'Spotify session expired. Click Connect Spotify.');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hydrateAuthenticatedAccount, setActiveSource]);

  // Smooth local progress interpolation while Spotify SDK is actively playing
  useEffect(() => {
    if (!playback.isPlaying) return undefined;
    const timer = setInterval(() => {
      setPlayback((prev) => {
        if (!prev.isPlaying) return prev;
        const nextPos = Math.min(prev.durationMs || prev.positionMs + 500, prev.positionMs + 500);
        return { ...prev, positionMs: nextPos };
      });
    }, 500);
    return () => clearInterval(timer);
  }, [playback.isPlaying]);

  // Sync SDK output volume when volume slider or master mute changes
  useEffect(() => {
    spotifyWebPlayer.setVolume(soundMuted ? 0 : volume);
  }, [volume, soundMuted]);

  const connectSpotify = useCallback(
    async (explicitClientId = null, { forceDialog = false } = {}) => {
      setError(null);
      setProfileWarning(null);
      if (explicitClientId !== null) {
        const clean = String(explicitClientId).trim();
        if (!savePublicSpotifyClientId(clean)) {
          setError('Invalid Spotify Client ID format. Copy the 32-character Client ID from Spotify Developer Dashboard.');
          return { ok: false };
        }
        setClientId(clean);
      }
      setAuthStatus('connecting');
      const res = await startSpotifyPkceLogin(explicitClientId || clientId, { forceDialog });
      if (!res.ok) {
        setAuthStatus('error');
        setError(res.error);
      }
      return res;
    },
    [clientId]
  );

  const reauthorizeSpotify = useCallback(
    async (explicitClientId = null) => {
      setError(null);
      setProfileWarning(null);
      if (explicitClientId !== null) {
        const clean = String(explicitClientId).trim();
        if (!savePublicSpotifyClientId(clean)) {
          setError('Invalid Spotify Client ID format. Copy the 32-character Client ID from Spotify Developer Dashboard.');
          return { ok: false };
        }
        setClientId(clean);
      }
      spotifyWebPlayer.disconnect();
      clearPlaylistRefusalCache();
      setAuthStatus('connecting');
      const res = await reauthorizeSpotifyWithDialog(explicitClientId || clientId);
      if (!res.ok) {
        setAuthStatus('error');
        setError(res.error);
      }
      return res;
    },
    [clientId]
  );

  const disconnectSpotify = useCallback(async () => {
    spotifyWebPlayer.disconnect();
    clearPlaylistRefusalCache();
    await disconnectSpotifyAuth();
    setAuthStatus('disconnected');
    setProfile(null);
    setProfileWarning(null);
    setGrantedScopes([]);
    setMissingScopes([]);
    setAvailableDevices([]);
    setDeviceStatus('idle');
    setDeviceId(null);
    setSdkError(null);
    setSdkNonPremiumConfirmed(false);
    setPlaylists([]);
    setTracks([]);
    setSearchResults({ tracks: [], playlists: [] });
    setPlayback(EMPTY_PLAYBACK);
    setError(null);
    setActiveSource('local');
  }, [setActiveSource]);

  const playTrackItem = useCallback(
    async (track, trackListOverride = null, indexInList = 0) => {
      setError(null);
      if (authStatusRef.current !== 'connected') {
        setError('Connect your Spotify account first.');
        return { ok: false };
      }
      if (profileRef.current?.subscriptionTier === 'free' || sdkNonPremiumRef.current) {
        const acctLabel = profileRef.current?.id
          ? `Account "${profileRef.current.displayName}" (@${profileRef.current.id})`
          : 'The currently authorized Spotify account';
        setError(
          sdkErrorRef.current ||
            `${acctLabel} is detected as non-Premium. Spotify Premium is required for in-browser playback inside THE M5 EXPERIENCE.`
        );
        return { ok: false };
      }
      if (track?.unavailableReason || track?.isPlayable === false) {
        setError(track.unavailableReason || `"${track.title}" is unavailable for playback in your region.`);
        return { ok: false };
      }
      if (deviceStatusRef.current === 'error') {
        setError(
          sdkErrorRef.current ||
            `Playback device "${BMW_SPOTIFY_DEVICE_NAME}" failed to initialize. Check browser DRM/EME, ad-blocker, or click Reauthorize Spotify.`
        );
        return { ok: false };
      }
      const readyDeviceId = deviceIdRef.current;
      if (!readyDeviceId || deviceStatusRef.current !== 'ready') {
        if (deviceStatusRef.current === 'idle') {
          initializeSdkForUser(profileRef.current);
        }
        setError(
          deviceStatusRef.current === 'not_ready'
            ? sdkErrorRef.current ||
                `Playback device "${BMW_SPOTIFY_DEVICE_NAME}" went offline (not_ready). Reconnect or refresh Spotify session.`
            : `Playback device "${BMW_SPOTIFY_DEVICE_NAME}" is initializing (${deviceStatusRef.current}). Wait a second and try again.`
        );
        return { ok: false };
      }

      onSpotifyPlaybackWillStart?.();
      setActiveSource('spotify');
      await spotifyWebPlayer.activateAudioElement();

      const selId = selectedPlaylistIdRef.current;
      const isPlaylistContext =
        !trackListOverride &&
        selId &&
        selId !== 'liked-songs' &&
        selId !== 'recently-played';

      const payload = isPlaylistContext
        ? {
            deviceId: readyDeviceId,
            contextUri: `spotify:playlist:${selId}`,
            offsetPosition: Math.max(0, Number(indexInList) || 0),
          }
        : {
            deviceId: readyDeviceId,
            uris: (trackListOverride || tracks)
              .filter((t) => t?.uri && t.isPlayable !== false)
              .slice(0, 50)
              .map((t) => t.uri),
            offsetPosition: 0,
          };

      if (!isPlaylistContext && track?.uri && payload.uris) {
        const idx = payload.uris.indexOf(track.uri);
        payload.offsetPosition = idx >= 0 ? idx : 0;
      }

      const res = await startPlaybackOnDevice(payload);
      if (!res.ok) {
        if (res.code === 'PREMIUM_REQUIRED') {
          setSdkNonPremiumConfirmed(true);
        }
        setError(res.error);
        return res;
      }
      return { ok: true };
    },
    [initializeSdkForUser, onSpotifyPlaybackWillStart, setActiveSource, tracks]
  );

  const playPlaylist = useCallback(
    async (playlistId, startIndex = 0) => {
      const res = await loadCollectionTracks(playlistId);
      if (!res.ok || !res.tracks?.length) return;
      await playTrackItem(res.tracks[startIndex] || res.tracks[0], null, startIndex);
    },
    [loadCollectionTracks, playTrackItem]
  );

  const togglePlay = useCallback(async () => {
    setError(null);
    if (!playback.currentTrack && tracks.length) {
      await playTrackItem(tracks[0], null, 0);
      return;
    }
    if (!deviceIdRef.current || deviceStatusRef.current !== 'ready') {
      setError(
        deviceStatusRef.current === 'error'
          ? sdkErrorRef.current || `Playback device "${BMW_SPOTIFY_DEVICE_NAME}" failed to initialize.`
          : `Playback device "${BMW_SPOTIFY_DEVICE_NAME}" is not ready yet (${deviceStatusRef.current}).`
      );
      return;
    }
    onSpotifyPlaybackWillStart?.();
    setActiveSource('spotify');
    await spotifyWebPlayer.togglePlay();
  }, [onSpotifyPlaybackWillStart, playback.currentTrack, playTrackItem, setActiveSource, tracks]);

  const skipTrack = useCallback(async (dir = 1) => {
    if (!deviceIdRef.current || deviceStatusRef.current !== 'ready') return;
    if (dir < 0) await spotifyWebPlayer.previousTrack();
    else await spotifyWebPlayer.nextTrack();
  }, []);

  const seekFraction = useCallback(
    async (frac) => {
      const dur = playback.durationMs || playback.currentTrack?.durationMs || 0;
      if (!dur || !deviceIdRef.current) return;
      const ms = Math.max(0, Math.min(1, Number(frac) || 0)) * dur;
      setPlayback((prev) => ({ ...prev, positionMs: ms }));
      await spotifyWebPlayer.seek(ms);
    },
    [playback.currentTrack?.durationMs, playback.durationMs]
  );

  const toggleShuffle = useCallback(async () => {
    const next = !playback.shuffle;
    const res = await setSpotifyShuffleState(next, deviceIdRef.current);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setPlayback((prev) => ({ ...prev, shuffle: next }));
  }, [playback.shuffle]);

  const cycleRepeat = useCallback(async () => {
    const order = ['off', 'context', 'track'];
    const next = order[(order.indexOf(playback.repeatMode) + 1) % order.length];
    const res = await setSpotifyRepeatMode(next, deviceIdRef.current);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setPlayback((prev) => ({ ...prev, repeatMode: next }));
  }, [playback.repeatMode]);

  const runSearch = useCallback(async (rawQuery) => {
    setSearchQuery(rawQuery);
    const trimmed = String(rawQuery || '').trim();
    if (!trimmed) {
      setSearchResults({ tracks: [], playlists: [] });
      return;
    }
    if (authStatusRef.current !== 'connected') return;
    setSearching(true);
    const res = await searchSpotifyTracksAndPlaylists(trimmed);
    setSearching(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSearchResults({ tracks: res.tracks || [], playlists: res.playlists || [] });
  }, []);

  const updatePublicClientId = useCallback((nextId) => {
    const cleaned = String(nextId || '').trim();
    if (!cleaned) {
      savePublicSpotifyClientId('');
      setClientId('');
      return true;
    }
    const ok = savePublicSpotifyClientId(cleaned);
    if (ok) setClientId(cleaned);
    return ok;
  }, []);

  return {
    clientId,
    updatePublicClientId,
    redirectUri: getConfiguredRedirectUri(),
    isLocalhostMismatch: isLocalhostOriginMismatch(),
    loopbackUrl: buildLoopbackUrlFromCurrent(),
    deviceName: BMW_SPOTIFY_DEVICE_NAME,
    activeSource,
    setActiveSource,
    authStatus,
    profile,
    deviceStatus,
    deviceId,
    playlists,
    selectedPlaylistId,
    recentPlaylistIds,
    tracks,
    searchQuery,
    searchResults,
    playback,
    loadingLibrary,
    loadingTracks,
    searching,
    error,
    sdkError,
    sdkNonPremiumConfirmed,
    profileWarning,
    grantedScopes,
    missingScopes,
    availableDevices,
    oauthDrawerTrigger,
    clearError: () => setError(null),
    connectSpotify,
    reauthorizeSpotify,
    disconnectSpotify,
    refreshLibrary: () => hydrateAuthenticatedAccount(false),
    selectPlaylist: loadCollectionTracks,
    playPlaylist,
    playTrackItem,
    togglePlay,
    skipTrack,
    seekFraction,
    toggleShuffle,
    cycleRepeat,
    runSearch,
  };
}
