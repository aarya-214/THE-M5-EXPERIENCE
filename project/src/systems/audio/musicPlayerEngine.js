/**
 * In-car BMW OS 8.5 Audio & External Spotify Link Engine:
 * - Strict separation between the 2 built-in Offline Web Audio Synth Demos (`synth-demos`)
 *   and real user-imported local Bollywood MP3/audio tracks across 8 Bollywood categories.
 * - Zero fake Spotify playback or fake connected status: pasted Spotify playlist URLs are validated,
 *   canonicalized to Playlist ID + `https://open.spotify.com/playlist/<id>`, optionally enriched via
 *   Spotify's official unauthenticated oEmbed endpoint (`https://open.spotify.com/oembed`), and opened
 *   externally in the official Spotify app / Web Player (compliant with Spotify synchronization rules).
 * - Full HTML5 `<audio>` playback for local MP3/WAV/OGG/M4A/FLAC files with ID3v2 metadata/artwork
 *   extraction, `loadedmetadata` duration, `timeupdate` progress, Play/Pause/Prev/Next/Seek/Volume,
 *   and clear playback/loading error reporting.
 */

import { CabinSpatialAudioRouter } from './cabinSpatialAudio.js';

export const SPOTIFY_WEB_PLAYER_URL = 'https://open.spotify.com/';
export const SPOTIFY_OEMBED_ENDPOINT = 'https://open.spotify.com/oembed';

export const MUSIC_PLAYLISTS = [
  { id: 'all', label: 'All Local MP3s', accentHex: '#1c69d4', secondaryHex: '#0b2254', spotifyQuery: 'Bollywood Hits' },
  { id: 'bollywood-hits', label: 'Bollywood Hits', accentHex: '#ff6a2b', secondaryHex: '#3b1106', spotifyQuery: 'Bollywood Hits' },
  { id: 'romantic-hindi', label: 'Romantic Hindi Songs', accentHex: '#e24472', secondaryHex: '#3b081b', spotifyQuery: 'Romantic Hindi Songs' },
  { id: 'arijit-singh', label: 'Arijit Singh', accentHex: '#3b8aff', secondaryHex: '#091f4d', spotifyQuery: 'Arijit Singh' },
  { id: '90s-bollywood', label: '90s Bollywood', accentHex: '#d99b1e', secondaryHex: '#382304', spotifyQuery: '90s Bollywood Hits' },
  { id: 'old-hindi', label: 'Old Hindi Classics', accentHex: '#b38b59', secondaryHex: '#2e1e0f', spotifyQuery: 'Old Hindi Classics' },
  { id: 'party-dance', label: 'Party & Dance', accentHex: '#c928e2', secondaryHex: '#31063b', spotifyQuery: 'Bollywood Dance Party' },
  { id: 'punjabi-hits', label: 'Punjabi Hits', accentHex: '#e22718', secondaryHex: '#3b0704', spotifyQuery: 'Punjabi Hits' },
  { id: 'night-drive-bollywood', label: 'Night Drive Bollywood', accentHex: '#1c69d4', secondaryHex: '#071636', spotifyQuery: 'Bollywood Night Drive' },
  { id: 'synth-demos', label: 'Offline Demo Tracks (2)', accentHex: '#6c7689', secondaryHex: '#181c24', spotifyQuery: null },
];

// Strictly labeled built-in Offline Web Audio Synth Demo tracks (never shown under Bollywood categories)
export const BUILTIN_TRACKS = [
  {
    id: 'demo-munich',
    title: 'Offline Demo Track I (Synth)',
    artist: 'Built-in Web Audio Demo · Not a Bollywood Song',
    album: 'Offline Audio Test Only',
    playlistId: 'synth-demos',
    duration: 120,
    bpm: 112,
    rootMidi: 45,
    accentHex: '#4f627d',
    secondaryHex: '#131a26',
    scale: [0, 3, 7, 10, 12],
    isSynthDemo: true,
  },
  {
    id: 'demo-autobahn',
    title: 'Offline Demo Track II (Synth)',
    artist: 'Built-in Web Audio Demo · Not a Bollywood Song',
    album: 'Offline Audio Test Only',
    playlistId: 'synth-demos',
    duration: 132,
    bpm: 122,
    rootMidi: 48,
    accentHex: '#6a5b73',
    secondaryHex: '#1a1524',
    scale: [0, 4, 7, 11, 14],
    isSynthDemo: true,
  },
];

export function trackMatchesPlaylist(track, playlistId) {
  if (!track) return false;
  if (playlistId === 'all') {
    // Only display genuine user-imported local tracks — never fall back to demo synths!
    return !track.isSynthDemo;
  }
  if (playlistId === 'synth-demos') {
    return Boolean(track.isSynthDemo);
  }
  if (track.isSynthDemo) return false;
  if (Array.isArray(track.playlistIds) && track.playlistIds.length) {
    return track.playlistIds.includes(playlistId) || track.playlistId === playlistId;
  }
  return track.playlistId === playlistId;
}

export function getTrackAudioUrl(track) {
  if (!track) return null;
  return track.localUrl || track.audioUrl || track.src || null;
}

export function resolveAudioUrl(rawUrl) {
  if (!rawUrl) return '';
  if (typeof window === 'undefined' || !window.location?.href) return String(rawUrl);
  try {
    return new URL(rawUrl, window.location.href).href;
  } catch {
    return String(rawUrl);
  }
}

export function buildSpotifyCategoryUrl(categoryId) {
  const cat = MUSIC_PLAYLISTS.find((p) => p.id === categoryId);
  if (!cat || !cat.spotifyQuery) return SPOTIFY_WEB_PLAYER_URL;
  return `https://open.spotify.com/search/${encodeURIComponent(cat.spotifyQuery)}`;
}

/**
 * Parses and validates an official Spotify playlist URL or Spotify URI.
 * Supports:
 * - https://open.spotify.com/playlist/<22-char-id>?si=...
 * - https://open.spotify.com/intl-en/playlist/<22-char-id>
 * - spotify:playlist:<22-char-id>
 */
export function parseSpotifyPlaylistUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste an official Spotify playlist URL (https://open.spotify.com/playlist/...).' };
  }

  // Handle spotify:playlist:<id> URI format cleanly
  const uriMatch = /^spotify:playlist:([A-Za-z0-9]{10,40})$/i.exec(trimmed);
  if (uriMatch) {
    const playlistId = uriMatch[1];
    return {
      ok: true,
      playlistId,
      canonicalUrl: `https://open.spotify.com/playlist/${playlistId}`,
    };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format. Expected https://open.spotify.com/playlist/...' };
  }

  if (parsed.protocol !== 'https:' || (parsed.hostname !== 'open.spotify.com' && parsed.hostname !== 'play.spotify.com')) {
    return {
      ok: false,
      error: 'URL must use https://open.spotify.com/playlist/<id>.',
    };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  const plIdx = segments.findIndex((s) => s.toLowerCase() === 'playlist');
  const playlistId = plIdx >= 0 ? segments[plIdx + 1] : null;
  if (!playlistId || !/^[A-Za-z0-9]{10,40}$/.test(playlistId)) {
    return {
      ok: false,
      error: 'Could not extract a valid Spotify Playlist ID from this link.',
    };
  }

  return {
    ok: true,
    playlistId,
    canonicalUrl: `https://open.spotify.com/playlist/${playlistId}`,
  };
}

export function isValidSpotifyUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    return u.protocol === 'https:' && (u.hostname === 'open.spotify.com' || u.hostname === 'play.spotify.com');
  } catch {
    return parseSpotifyPlaylistUrl(rawUrl).ok;
  }
}

/**
 * Fetches publicly available Spotify playlist metadata (title, thumbnail artwork, provider attribution)
 * using Spotify's official unauthenticated oEmbed endpoint (`https://open.spotify.com/oembed`).
 * Individual tracklists require Spotify OAuth and are intentionally viewed inside the official Spotify app.
 */
export async function fetchSpotifyOEmbedMetadata(playlistUrl) {
  const parsed = parseSpotifyPlaylistUrl(playlistUrl);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  const endpoint = `${SPOTIFY_OEMBED_ENDPOINT}?url=${encodeURIComponent(parsed.canonicalUrl)}`;
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    const resp = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    if (timer) clearTimeout(timer);

    if (!resp.ok) {
      return {
        ok: false,
        playlistId: parsed.playlistId,
        canonicalUrl: parsed.canonicalUrl,
        error: `Spotify oEmbed returned HTTP ${resp.status}.`,
      };
    }

    const data = await resp.json();
    return {
      ok: true,
      playlistId: parsed.playlistId,
      canonicalUrl: parsed.canonicalUrl,
      title: data?.title ? String(data.title).trim() : `Spotify Playlist ${parsed.playlistId}`,
      thumbnailUrl: data?.thumbnail_url ? String(data.thumbnail_url) : null,
      providerName: data?.provider_name || 'Spotify',
      providerUrl: data?.provider_url || 'https://open.spotify.com',
    };
  } catch {
    return {
      ok: false,
      playlistId: parsed.playlistId,
      canonicalUrl: parsed.canonicalUrl,
      error: 'Could not reach Spotify oEmbed right now (offline or blocked). Link still opens in Spotify.',
    };
  }
}

export function openSpotifyExternal(url = SPOTIFY_WEB_PLAYER_URL) {
  if (typeof window === 'undefined') return false;
  const pl = parseSpotifyPlaylistUrl(url);
  const target = pl.ok ? pl.canonicalUrl : isValidSpotifyUrl(url) ? url : SPOTIFY_WEB_PLAYER_URL;
  window.open(target, '_blank', 'noopener,noreferrer');
  return true;
}

export function parseTitleArtistFromFilename(filename = '') {
  const clean = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const dashIdx = clean.indexOf(' - ');
  if (dashIdx > 0 && dashIdx < clean.length - 3) {
    return {
      title: clean.slice(0, dashIdx).trim(),
      artist: clean.slice(dashIdx + 3).trim(),
    };
  }
  return {
    title: clean || 'Untitled Audio',
    artist: 'Local Audio File',
  };
}

function decodeId3Text(bytes) {
  if (!bytes || bytes.length < 2) return '';
  const enc = bytes[0];
  const payload = bytes.slice(1);
  try {
    if (enc === 1 || enc === 2) {
      return new TextDecoder(enc === 2 ? 'utf-16be' : 'utf-16').decode(payload).replace(/\0+$/, '').trim();
    }
    return new TextDecoder('utf-8').decode(payload).replace(/\0+$/, '').trim();
  } catch {
    return '';
  }
}

/**
 * Lightweight client-side ID3v2 parser (TIT2 title, TPE1 artist, TALB album, APIC album artwork).
 */
export async function extractLocalAudioMetadata(file) {
  const fallback = parseTitleArtistFromFilename(file.name);
  const meta = {
    title: fallback.title,
    artist: fallback.artist,
    album: 'Local Audio Library',
    artworkUrl: null,
    artworkBlob: null,
    artworkMime: null,
    duration: null,
  };

  try {
    const slice = await file.slice(0, 524288).arrayBuffer();
    const view = new DataView(slice);
    const bytes = new Uint8Array(slice);
    if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
      const version = bytes[3];
      const tagSize =
        ((bytes[6] & 0x7f) << 21) |
        ((bytes[7] & 0x7f) << 14) |
        ((bytes[8] & 0x7f) << 7) |
        (bytes[9] & 0x7f);

      let offset = 10;
      const limit = Math.min(bytes.length, 10 + tagSize);

      while (offset + 10 <= limit && offset + 10 <= view.byteLength) {
        const frameId = String.fromCharCode(
          bytes[offset],
          bytes[offset + 1],
          bytes[offset + 2],
          bytes[offset + 3]
        );
        if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

        const frameSize =
          version >= 4
            ? ((bytes[offset + 4] & 0x7f) << 21) |
              ((bytes[offset + 5] & 0x7f) << 14) |
              ((bytes[offset + 6] & 0x7f) << 7) |
              (bytes[offset + 7] & 0x7f)
            : view.getUint32(offset + 4, false);

        offset += 10;
        if (frameSize <= 0 || offset + frameSize > limit) break;

        const frameBytes = bytes.subarray(offset, offset + frameSize);
        if (frameId === 'TIT2') {
          const val = decodeId3Text(frameBytes);
          if (val) meta.title = val;
        } else if (frameId === 'TPE1') {
          const val = decodeId3Text(frameBytes);
          if (val) meta.artist = val;
        } else if (frameId === 'TALB') {
          const val = decodeId3Text(frameBytes);
          if (val) meta.album = val;
        } else if (frameId === 'APIC' && !meta.artworkBlob && frameBytes.length > 16) {
          let p = 1;
          let mime = '';
          while (p < frameBytes.length && frameBytes[p] !== 0) {
            mime += String.fromCharCode(frameBytes[p++]);
          }
          p += 2;
          if (frameBytes[0] === 1 || frameBytes[0] === 2) {
            while (p + 1 < frameBytes.length && !(frameBytes[p] === 0 && frameBytes[p + 1] === 0)) p += 2;
            p += 2;
          } else {
            while (p < frameBytes.length && frameBytes[p] !== 0) p++;
            p += 1;
          }
          if (p < frameBytes.length) {
            const imgMime = mime || 'image/jpeg';
            const imgBlob = new Blob([frameBytes.subarray(p)], { type: imgMime });
            meta.artworkBlob = imgBlob;
            meta.artworkMime = imgMime;
            meta.artworkUrl = URL.createObjectURL(imgBlob);
          }
        }

        offset += frameSize;
      }
    }
  } catch {
    // Keep filename fallback cleanly
  }

  // Probe actual duration via offscreen <audio> header metadata when running in browser
  if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const probed = await new Promise((resolve) => {
      let tempUrl = null;
      let timer = null;
      const cleanup = () => {
        if (timer) clearTimeout(timer);
        if (tempUrl) {
          try {
            URL.revokeObjectURL(tempUrl);
          } catch {
            // ignore
          }
        }
      };
      try {
        const probeEl = document.createElement('audio');
        probeEl.preload = 'metadata';
        tempUrl = URL.createObjectURL(file);
        timer = setTimeout(() => {
          cleanup();
          resolve(null);
        }, 1800);
        probeEl.addEventListener(
          'loadedmetadata',
          () => {
            const d = Number.isFinite(probeEl.duration) && probeEl.duration > 0 ? Math.round(probeEl.duration) : null;
            cleanup();
            resolve(d);
          },
          { once: true }
        );
        probeEl.addEventListener(
          'error',
          () => {
            cleanup();
            resolve(null);
          },
          { once: true }
        );
        probeEl.src = tempUrl;
      } catch {
        cleanup();
        resolve(null);
      }
    });
    if (probed) meta.duration = probed;
  }

  return meta;
}

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function describeMediaError(mediaError, srcLabel) {
  const code = mediaError?.code;
  switch (code) {
    case 1:
      return 'Audio loading was aborted.';
    case 2:
      return `Network error while loading audio (${srcLabel}).`;
    case 3:
      return `Audio file appears corrupted or cannot be decoded (${srcLabel}).`;
    case 4:
      return `Audio file is missing or its format is unsupported (${srcLabel}).`;
    default:
      return `Unable to play audio file (${srcLabel}).`;
  }
}

class InCarMusicEngine {
  constructor() {
    this.ctx = null;
    this.spatialRouter = null;
    this.master = null;
    this.synthGain = null;
    this.mediaSource = null;
    this.mediaSourceBound = false;
    this.audioEl = null;
    this.stepTimer = null;
    this.stepIndex = 0;
    this.activeTrack = null;
    this.loadedUrl = '';
    this.pendingSeekSec = null;
    this.isSwitchingTrack = false;
    this.playToken = 0;
    this.isPlaying = false;
    this.volume = 0.72;
    this.muted = false;
    this.lastSpatialParams = null;
    this.lastError = null;
    this.listeners = {
      onEnded: null,
      onTimeUpdate: null,
      onDuration: null,
      onError: null,
      onPlayStateChange: null,
    };
  }

  setCallbacks(callbacks) {
    this.listeners = { ...this.listeners, ...callbacks };
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.spatialRouter = new CabinSpatialAudioRouter(this.ctx);
      this.master = this.spatialRouter.masterOutput;
      this.synthGain = this.ctx.createGain();
      this.synthGain.gain.value = 0.28;
      this.synthGain.connect(this.spatialRouter.inputBus);
      this.spatialRouter.setMasterVolume(this.volume, this.muted);
      // Seed immediately with the live camera/door/window state so starting playback outside
      // starts cleanly muffled instead of bursting at full interior volume for one frame.
      if (this.lastSpatialParams) {
        this.spatialRouter.updateSpatialState(this.lastSpatialParams, { instant: true });
      }
    }
    return this.ctx;
  }

  bindMediaSourceToSpatialGraph(el) {
    if (!el || this.mediaSourceBound) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.spatialRouter || typeof ctx.createMediaElementSource !== 'function') return;
    try {
      this.mediaSource = ctx.createMediaElementSource(el);
      this.mediaSource.connect(this.spatialRouter.inputBus);
      this.mediaSourceBound = true;
      // Keep element gain unity when Web Audio spatial graph owns volume & muffling
      el.volume = 1.0;
      el.muted = false;
      this.spatialRouter.setMasterVolume(this.volume, this.muted);
    } catch {
      this.mediaSourceBound = false;
    }
  }

  updateSpatialScene(spatialParams) {
    if (spatialParams) {
      this.lastSpatialParams = spatialParams;
    }
    if (!this.spatialRouter || !this.ctx) return null;
    return this.spatialRouter.updateSpatialState(spatialParams);
  }

  getAcousticSnapshot() {
    return this.spatialRouter?.lastSnapshot || null;
  }

  ensureAudioElement() {
    if (typeof document === 'undefined') return null;
    if (!this.audioEl) {
      const el = document.createElement('audio');
      el.preload = 'auto';
      el.setAttribute('data-m5-audio-player', 'true');
      el.style.display = 'none';
      if (document.body) {
        document.body.appendChild(el);
      }

      el.addEventListener('loadedmetadata', () => {
        if (!getTrackAudioUrl(this.activeTrack)) return;
        if (this.pendingSeekSec !== null) {
          try {
            const maxDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : this.pendingSeekSec;
            el.currentTime = Math.max(0, Math.min(maxDur, this.pendingSeekSec));
          } catch {
            // Ignore seek failure
          }
          this.pendingSeekSec = null;
        }
        if (Number.isFinite(el.duration) && el.duration > 0) {
          this.listeners.onDuration?.(el.duration, this.activeTrack.id);
        }
      });

      el.addEventListener('timeupdate', () => {
        if (getTrackAudioUrl(this.activeTrack) && !el.paused) {
          this.listeners.onTimeUpdate?.(el.currentTime || 0, this.activeTrack.id);
        }
      });

      el.addEventListener('playing', () => {
        this.isSwitchingTrack = false;
        this.lastError = null;
        this.isPlaying = true;
        this.listeners.onPlayStateChange?.(true);
      });

      el.addEventListener('pause', () => {
        if (getTrackAudioUrl(this.activeTrack) && !this.isSwitchingTrack && !el.ended) {
          this.isPlaying = false;
          this.listeners.onPlayStateChange?.(false);
        }
      });

      el.addEventListener('ended', () => {
        if (getTrackAudioUrl(this.activeTrack)) {
          this.isPlaying = false;
          this.listeners.onEnded?.();
        }
      });

      el.addEventListener('error', () => {
        if (!el.getAttribute('src')) return;
        this.isPlaying = false;
        const label = this.activeTrack?.title || el.getAttribute('src') || 'track';
        const msg = describeMediaError(el.error, label);
        this.lastError = msg;
        this.listeners.onPlayStateChange?.(false);
        this.listeners.onError?.(msg);
      });

      this.audioEl = el;
    }
    if (this.mediaSourceBound) {
      this.audioEl.volume = 1.0;
      this.audioEl.muted = false;
    } else {
      this.audioEl.volume = this.muted ? 0 : this.volume;
      this.audioEl.muted = this.muted || this.volume <= 0;
    }
    return this.audioEl;
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.72));
    if (this.spatialRouter) {
      this.spatialRouter.setMasterVolume(this.volume, this.muted);
    }
    if (this.audioEl) {
      if (this.mediaSourceBound) {
        this.audioEl.volume = 1.0;
        this.audioEl.muted = false;
      } else {
        this.audioEl.volume = this.muted ? 0 : this.volume;
        this.audioEl.muted = this.muted || this.volume <= 0;
      }
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.spatialRouter) {
      this.spatialRouter.setMasterVolume(this.volume, this.muted);
    }
    if (this.audioEl && !this.mediaSourceBound) {
      this.audioEl.volume = this.muted ? 0 : this.volume;
      this.audioEl.muted = this.muted || this.volume <= 0;
    }
  }

  prepareTrack(track) {
    const rawUrl = getTrackAudioUrl(track);
    this.activeTrack = track || null;
    this.lastError = null;
    if (!rawUrl) return;
    const el = this.ensureAudioElement();
    if (!el) return;
    const resolved = resolveAudioUrl(rawUrl);
    if (this.loadedUrl !== resolved) {
      this.loadedUrl = resolved;
      this.pendingSeekSec = 0;
      el.src = resolved;
      el.load();
    }
  }

  triggerSynthStep(track) {
    if (!this.ctx || !this.isPlaying || getTrackAudioUrl(track)) return;
    const now = this.ctx.currentTime;
    const beatDur = 60 / (track.bpm || 116);
    const step = this.stepIndex % 16;

    if (step % 4 === 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(108, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
      g.gain.setValueAtTime(0.42, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g).connect(this.synthGain || this.master);
      osc.start(now);
      osc.stop(now + 0.2);
    }

    if (step % 2 === 0) {
      const scale = track.scale || [0, 3, 7, 10, 12];
      const degree = scale[(step / 2 + Math.floor(this.stepIndex / 16)) % scale.length];
      const hz = midiToHz((track.rootMidi || 45) + 12 + degree);
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, now);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(950, now);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + beatDur * 0.45);
      osc.connect(flt).connect(g).connect(this.synthGain || this.master);
      osc.start(now);
      osc.stop(now + beatDur * 0.46);
    }

    this.stepIndex++;
  }

  async play(track, progressSeconds = 0) {
    const token = ++this.playToken;
    this.stopTimersOnly();
    this.lastError = null;

    if (!track) {
      this.isPlaying = false;
      return { ok: false, error: 'No audio track selected.' };
    }

    this.activeTrack = track;
    const rawUrl = getTrackAudioUrl(track);

    if (rawUrl) {
      const el = this.ensureAudioElement();
      if (!el) {
        this.isPlaying = true;
        return { ok: true };
      }

      // Bind HTMLAudioElement once into our single persistent 3D cabin spatial AudioContext
      this.bindMediaSourceToSpatialGraph(el);
      if (this.ctx?.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch {
          // Safe: el.play() still handles user-gesture autoplay enforcement
        }
      }

      if (track.mimeType && typeof el.canPlayType === 'function' && !el.canPlayType(track.mimeType)) {
        const msg = `Browser does not support format ${track.mimeType} for "${track.title}".`;
        this.isPlaying = false;
        this.lastError = msg;
        this.listeners.onError?.(msg);
        return { ok: false, error: msg };
      }

      const resolved = resolveAudioUrl(rawUrl);
      const srcChanged = this.loadedUrl !== resolved;
      if (srcChanged) {
        this.isSwitchingTrack = true;
        this.loadedUrl = resolved;
        this.pendingSeekSec = progressSeconds > 0 ? progressSeconds : null;
        el.src = resolved;
        el.load();
      } else if (el.readyState >= 1) {
        this.pendingSeekSec = null;
        if (Math.abs((el.currentTime || 0) - progressSeconds) > 0.6) {
          try {
            el.currentTime = Math.max(0, progressSeconds);
          } catch {
            this.pendingSeekSec = progressSeconds;
          }
        }
      } else {
        this.pendingSeekSec = progressSeconds;
      }

      if (this.mediaSourceBound) {
        el.volume = 1.0;
        el.muted = false;
      } else {
        el.volume = this.muted ? 0 : this.volume;
        el.muted = this.muted || this.volume <= 0;
      }

      let playPromise;
      try {
        playPromise = el.play();
      } catch (err) {
        const msg = err?.message || `Unable to start audio playback for "${track.title}".`;
        this.isPlaying = false;
        this.lastError = msg;
        this.listeners.onError?.(msg);
        return { ok: false, error: msg };
      }

      this.isPlaying = true;
      if (playPromise && typeof playPromise.then === 'function') {
        try {
          await playPromise;
          if (token !== this.playToken) {
            return { ok: false, aborted: true };
          }
          this.isPlaying = true;
          this.lastError = null;
          return { ok: true };
        } catch (err) {
          if (token !== this.playToken || err?.name === 'AbortError') {
            return { ok: false, aborted: true };
          }
          this.isPlaying = false;
          const blockedByAutoplay = err?.name === 'NotAllowedError';
          const msg = blockedByAutoplay
            ? 'Browser blocked automatic audio playback. Click Play ▶ to start music.'
            : err?.name === 'NotSupportedError'
              ? `Unsupported or missing audio source for "${track.title}".`
              : err?.message || `Failed to play "${track.title}".`;
          this.lastError = msg;
          this.listeners.onPlayStateChange?.(false);
          this.listeners.onError?.(msg);
          return { ok: false, blockedByAutoplay, error: msg };
        }
      }
      return { ok: true };
    }

    if (track.isSynthDemo) {
      if (this.audioEl) {
        this.audioEl.pause();
      }
      const ctx = this.ensureContext();
      if (!ctx) {
        this.isPlaying = false;
        const msg = 'Web Audio API is unavailable in this browser.';
        this.lastError = msg;
        this.listeners.onError?.(msg);
        return { ok: false, error: msg };
      }
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
      } catch {
        this.isPlaying = false;
        const msg = 'Audio context blocked by autoplay policy. Click Play ▶ again.';
        this.lastError = msg;
        this.listeners.onError?.(msg);
        return { ok: false, blockedByAutoplay: true, error: msg };
      }
      if (token !== this.playToken) {
        return { ok: false, aborted: true };
      }
      this.isPlaying = true;
      const sixteenthMs = (60 / (track.bpm || 116) / 2) * 1000;
      this.stepIndex = Math.floor(progressSeconds * 4);
      this.triggerSynthStep(track);
      this.stepTimer = setInterval(() => {
        this.triggerSynthStep(track);
      }, sixteenthMs);
      return { ok: true };
    }

    this.isPlaying = false;
    const msg = `No audio file loaded for "${track.title}". Import a local MP3/audio file first.`;
    this.lastError = msg;
    this.listeners.onError?.(msg);
    return { ok: false, error: msg };
  }

  pause() {
    this.playToken++;
    this.isSwitchingTrack = false;
    this.isPlaying = false;
    this.stopTimersOnly();
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
  }

  seek(seconds) {
    const target = Math.max(0, Number(seconds) || 0);
    if (getTrackAudioUrl(this.activeTrack) && this.audioEl) {
      if (this.audioEl.readyState >= 1) {
        try {
          const maxDur = Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0 ? this.audioEl.duration : target;
          this.audioEl.currentTime = Math.min(maxDur, target);
          this.pendingSeekSec = null;
        } catch {
          this.pendingSeekSec = target;
        }
      } else {
        this.pendingSeekSec = target;
      }
    }
  }

  stopTimersOnly() {
    if (this.stepTimer) {
      clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  getDiagnostics() {
    return {
      isPlaying: this.isPlaying,
      volume: this.volume,
      activeTrackId: this.activeTrack?.id || null,
      isSynthDemo: Boolean(this.activeTrack?.isSynthDemo),
      activeAudioUrl: getTrackAudioUrl(this.activeTrack),
      loadedUrl: this.loadedUrl || null,
      mediaSourceBound: this.mediaSourceBound,
      audioContextState: this.ctx?.state || null,
      acousticSnapshot: this.spatialRouter?.lastSnapshot || null,
      lastError: this.lastError,
      audioEl: this.audioEl
        ? {
            src: this.audioEl.currentSrc || this.audioEl.src || '',
            paused: this.audioEl.paused,
            ended: this.audioEl.ended,
            readyState: this.audioEl.readyState,
            networkState: this.audioEl.networkState,
            currentTime: this.audioEl.currentTime,
            duration: this.audioEl.duration,
            volume: this.audioEl.volume,
            muted: this.audioEl.muted,
            errorCode: this.audioEl.error?.code || null,
          }
        : null,
    };
  }

  dispose() {
    this.pause();
    this.loadedUrl = '';
    this.pendingSeekSec = null;
    if (this.audioEl) {
      this.audioEl.removeAttribute('src');
      this.audioEl.load();
    }
  }
}

export const musicPlayerEngine = new InCarMusicEngine();
