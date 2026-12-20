/**
 * Official Spotify Web Playback SDK controller for THE M5 EXPERIENCE.
 * Registers browser Spotify Connect device: "THE M5 EXPERIENCE – BMW MEDIA PLAYER".
 * Protected Spotify audio plays strictly inside Spotify's official EME/SDK engine
 * and is never extracted, altered, filtered, or re-streamed through custom Web Audio nodes.
 */

import { getValidSpotifyAccessToken } from './spotifyAuthClient.js';

export const SPOTIFY_SDK_SRC = 'https://sdk.scdn.co/spotify-player.js';
export const BMW_SPOTIFY_DEVICE_NAME = 'THE M5 EXPERIENCE – BMW MEDIA PLAYER';

let sdkLoadPromise = null;

export function loadSpotifyWebPlaybackSdk() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Spotify Web Playback SDK requires a browser environment.'));
  }
  if (window.Spotify?.Player) {
    return Promise.resolve(window.Spotify);
  }
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise((resolve, reject) => {
    const prevReady = window.onSpotifyWebPlaybackSDKReady;
    const timeout = setTimeout(() => {
      sdkLoadPromise = null;
      reject(new Error('Timed out loading Spotify Web Playback SDK (check internet or ad-blocker).'));
    }, 15000);

    window.onSpotifyWebPlaybackSDKReady = () => {
      clearTimeout(timeout);
      if (typeof prevReady === 'function') {
        try {
          prevReady();
        } catch {
          // ignore
        }
      }
      resolve(window.Spotify);
    };

    if (!document.querySelector(`script[src="${SPOTIFY_SDK_SRC}"]`)) {
      const script = document.createElement('script');
      script.src = SPOTIFY_SDK_SRC;
      script.async = true;
      script.onerror = () => {
        clearTimeout(timeout);
        sdkLoadPromise = null;
        reject(new Error('Failed to load Spotify Web Playback SDK script.'));
      };
      document.body.appendChild(script);
    }
  });

  return sdkLoadPromise;
}

class BmwSpotifyWebPlayerController {
  constructor() {
    this.player = null;
    this.deviceId = null;
    this.isReady = false;
    this.connecting = false;
    this.lastError = null;
    this.userVolume = 0.72;
    this.spatialScale = 1.0;
    this.volume = 0.72;
    this.lastAppliedVolume = -1;
    this.lastVolumeSyncMs = 0;
    this.listeners = {
      onReady: null,
      onNotReady: null,
      onStateChange: null,
      onError: null,
    };
  }

  getEffectiveVolume() {
    return Math.max(0, Math.min(1, this.userVolume * this.spatialScale));
  }

  setCallbacks(callbacks) {
    this.listeners = { ...this.listeners, ...callbacks };
  }

  async connect(initialVolume = 0.72) {
    this.userVolume = Math.max(0, Math.min(1, Number.isFinite(initialVolume) ? initialVolume : 0.72));
    this.volume = this.getEffectiveVolume();
    if (this.player && this.isReady && this.deviceId) {
      return { ok: true, deviceId: this.deviceId };
    }
    if (this.connecting) {
      return { ok: true, pending: true };
    }

    this.lastError = null;
    this.connecting = true;
    try {
      const Spotify = await loadSpotifyWebPlaybackSdk();
      if (!Spotify?.Player) {
        throw new Error('Spotify Web Playback SDK is unavailable in this browser.');
      }

      if (this.player) {
        try {
          this.player.disconnect();
        } catch {
          // ignore
        }
      }

      const player = new Spotify.Player({
        name: BMW_SPOTIFY_DEVICE_NAME,
        getOAuthToken: async (cb) => {
          try {
            const token = await getValidSpotifyAccessToken();
            if (token) {
              cb(token);
              return;
            }
            const errObj = {
              code: 'AUTH_ERROR',
              rawMessage: 'No valid OAuth access token returned by refresh/session handler.',
              message:
                'Spotify OAuth access token expired or unavailable while connecting BMW Media Player. Click Reauthorize Spotify.',
            };
            this.lastError = errObj;
            this.connecting = false;
            this.isReady = false;
            this.listeners.onError?.(errObj);
          } catch (err) {
            const errObj = {
              code: 'AUTH_ERROR',
              rawMessage: err?.message || '',
              message: `Failed to retrieve Spotify token for Web Playback SDK${err?.message ? `: ${err.message}` : '.'}`,
            };
            this.lastError = errObj;
            this.connecting = false;
            this.isReady = false;
            this.listeners.onError?.(errObj);
          }
        },
        volume: this.volume,
      });

      player.addListener('ready', ({ device_id }) => {
        this.deviceId = device_id;
        this.isReady = true;
        this.connecting = false;
        this.lastError = null;
        const effective = this.getEffectiveVolume();
        this.lastAppliedVolume = effective;
        this.lastVolumeSyncMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        player.setVolume?.(effective).catch(() => {});
        this.listeners.onReady?.(device_id);
      });

      player.addListener('not_ready', ({ device_id }) => {
        if (this.deviceId === device_id) {
          this.isReady = false;
        }
        const errObj = {
          code: 'DEVICE_NOT_READY',
          rawMessage: `Device ${device_id} went offline`,
          message: `Spotify Connect device "${BMW_SPOTIFY_DEVICE_NAME}" went offline (not_ready).`,
        };
        this.lastError = errObj;
        this.listeners.onNotReady?.(device_id);
      });

      player.addListener('initialization_error', ({ message }) => {
        this.connecting = false;
        this.isReady = false;
        const errObj = {
          code: 'INIT_ERROR',
          rawMessage: message || '',
          message: message
            ? `Spotify Web Playback initialization_error: ${message}`
            : 'Spotify Web Playback initialization failed (browser Widevine/EME DRM required).',
        };
        this.lastError = errObj;
        this.listeners.onError?.(errObj);
      });

      player.addListener('authentication_error', ({ message }) => {
        this.connecting = false;
        this.isReady = false;
        const errObj = {
          code: 'AUTH_ERROR',
          rawMessage: message || '',
          message: message
            ? `Spotify Web Playback authentication_error: ${message}`
            : 'Spotify playback token expired, invalid, or missing "streaming" scope. Click Reauthorize Spotify.',
        };
        this.lastError = errObj;
        this.listeners.onError?.(errObj);
      });

      player.addListener('account_error', ({ message }) => {
        this.connecting = false;
        this.isReady = false;
        const detail = message ? `: ${message}` : '';
        const errObj = {
          code: 'ACCOUNT_ERROR',
          isNonPremium: true,
          rawMessage: message || '',
          message: `Spotify Web Playback account_error${detail} (Spotify Premium account required for in-browser SDK playback).`,
        };
        this.lastError = errObj;
        this.listeners.onError?.(errObj);
      });

      player.addListener('playback_error', ({ message }) => {
        const errObj = {
          code: 'PLAYBACK_ERROR',
          rawMessage: message || '',
          message: message
            ? `Spotify Web Playback playback_error: ${message}`
            : 'Spotify track playback_error (track unavailable in region or DRM failure).',
        };
        this.lastError = errObj;
        this.listeners.onError?.(errObj);
      });

      player.addListener('player_state_changed', (state) => {
        if (!state) return;
        const t = state.track_window?.current_track;
        const images = t?.album?.images || [];
        const normalized = {
          isPlaying: !state.paused,
          positionMs: state.position || 0,
          durationMs: state.duration || t?.duration_ms || 0,
          shuffle: Boolean(state.shuffle),
          repeatMode: state.repeat_mode === 2 ? 'track' : state.repeat_mode === 1 ? 'context' : 'off',
          currentTrack: t
            ? {
                id: t.id,
                uri: t.uri,
                name: t.name || 'Spotify Track',
                artist: Array.isArray(t.artists) ? t.artists.map((a) => a.name).join(', ') : 'Spotify',
                album: t.album?.name || 'Spotify',
                artworkUrl: images[1]?.url || images[0]?.url || null,
                durationMs: state.duration || t.duration_ms || 0,
                durationSec: Math.max(1, Math.round((state.duration || t.duration_ms || 0) / 1000)),
              }
            : null,
        };
        this.listeners.onStateChange?.(normalized);
      });

      this.player = player;
      const connected = await player.connect();
      if (!connected) {
        this.connecting = false;
        const msg =
          this.lastError?.message ||
          'Spotify.Player.connect() returned false (SDK could not establish playback connection).';
        const errObj = this.lastError || { code: 'INIT_ERROR', rawMessage: msg, message: msg };
        this.lastError = errObj;
        this.listeners.onError?.(errObj);
        return {
          ok: false,
          error: msg,
        };
      }
      return { ok: true };
    } catch (err) {
      this.connecting = false;
      this.isReady = false;
      const msg = err?.message || 'Failed to initialize Spotify Web Playback SDK.';
      const errObj = { code: 'INIT_ERROR', rawMessage: msg, message: msg };
      this.lastError = errObj;
      this.listeners.onError?.(errObj);
      return { ok: false, error: msg };
    }
  }

  async activateAudioElement() {
    if (this.player && typeof this.player.activateElement === 'function') {
      try {
        await this.player.activateElement();
      } catch {
        // Ignore if not required
      }
    }
  }

  async togglePlay() {
    if (!this.player) return;
    await this.activateAudioElement();
    await this.player.togglePlay();
  }

  async pause() {
    if (!this.player || !this.isReady) return;
    try {
      await this.player.pause();
    } catch {
      // Ignore if already paused
    }
  }

  async resume() {
    if (!this.player || !this.isReady) return;
    await this.activateAudioElement();
    await this.player.resume();
  }

  async nextTrack() {
    if (!this.player || !this.isReady) return;
    await this.activateAudioElement();
    await this.player.nextTrack();
  }

  async previousTrack() {
    if (!this.player || !this.isReady) return;
    await this.activateAudioElement();
    await this.player.previousTrack();
  }

  async seek(positionMs) {
    if (!this.player || !this.isReady) return;
    await this.player.seek(Math.max(0, Math.round(positionMs || 0)));
  }

  async setVolume(vol) {
    this.userVolume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.72));
    const effective = this.getEffectiveVolume();
    this.volume = effective;
    if (this.player && this.isReady) {
      this.lastAppliedVolume = effective;
      this.lastVolumeSyncMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      try {
        await this.player.setVolume(effective);
      } catch {
        // Ignore
      }
    }
  }

  setSpatialVolumeScale(scale) {
    const cleanScale = Math.max(0.04, Math.min(1, Number.isFinite(scale) ? scale : 1));
    this.spatialScale = cleanScale;
    const effective = this.getEffectiveVolume();
    this.volume = effective;
    if (!this.player || !this.isReady) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const delta = Math.abs(effective - this.lastAppliedVolume);
    const settlingInside = cleanScale >= 0.995 && this.lastAppliedVolume < this.userVolume - 0.005;
    if ((delta >= 0.015 && nowMs - this.lastVolumeSyncMs >= 75) || settlingInside) {
      this.lastAppliedVolume = effective;
      this.lastVolumeSyncMs = nowMs;
      this.player.setVolume(effective).catch(() => {});
    }
  }

  disconnect() {
    this.connecting = false;
    this.isReady = false;
    this.deviceId = null;
    this.lastError = null;
    this.lastAppliedVolume = -1;
    this.lastVolumeSyncMs = 0;
    if (this.player) {
      try {
        this.player.disconnect();
      } catch {
        // Ignore
      }
      this.player = null;
    }
  }
}

export const spotifyWebPlayer = new BmwSpotifyWebPlayerController();
