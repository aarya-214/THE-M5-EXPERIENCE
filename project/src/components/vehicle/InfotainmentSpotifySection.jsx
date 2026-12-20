import { useState } from 'react';
import { SPOTIFY_REQUIRED_SCOPES } from '../../systems/audio/spotifyAuthClient';

function formatMs(ms) {
  const s = Math.max(0, Math.floor((ms || 0) / 1000));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export default function InfotainmentSpotifySection({ sim, SpotifyIcon }) {
  const sp = sim?.spotify;
  const [clientDraft, setClientDraft] = useState(sp?.clientId || '');
  const [showSetup, setShowSetup] = useState(!sp?.clientId);
  const [spotifyTab, setSpotifyTab] = useState('playlists'); // 'playlists' | 'tracks' | 'search'

  if (!sp) return null;

  const isConnected = sp.authStatus === 'connected';
  const cur = sp.playback?.currentTrack;
  const durMs = sp.playback?.durationMs || cur?.durationMs || 1;
  const posMs = sp.playback?.positionMs || 0;
  const pct = cur ? Math.min(100, Math.max(0, (posMs / durMs) * 100)) : 0;

  const isKnownNonPremium =
    sp.profile?.subscriptionTier === 'free' || Boolean(sp.sdkNonPremiumConfirmed);
  const isVerifiedPremium =
    !isKnownNonPremium &&
    (sp.profile?.subscriptionTier === 'premium' || sp.deviceStatus === 'ready');
  const accountTierLabel = !sp.profile
    ? 'Profile unavailable'
    : isKnownNonPremium
      ? `Free Tier (@${sp.profile.id} · Premium required)`
      : isVerifiedPremium
        ? `Spotify Premium (@${sp.profile.id})`
        : `@${sp.profile.id} · Verifying SDK playback`;

  const deviceBadgeText =
    sp.deviceStatus === 'ready'
      ? `${sp.deviceName} · Ready`
      : sp.deviceStatus === 'initializing'
        ? 'Connecting BMW Media Player SDK…'
        : sp.deviceStatus === 'not_ready'
          ? 'Device Offline (Not Ready)'
          : sp.deviceStatus === 'error'
            ? 'Device Initialization Failed'
            : 'Device Idle';

  return (
    <div className="spotify-sdk-section">
      {/* Official Spotify Connection Card */}
      <div className="spotify-conn-card">
        <div className="spotify-conn-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <SpotifyIcon size={18} />
            <div style={{ minWidth: 0 }}>
              <div className="spotify-conn-title">
                {isConnected
                  ? sp.profile?.displayName || 'Spotify Account Connected'
                  : 'Official Spotify Account'}
              </div>
              <div className="spotify-conn-sub">
                {isConnected
                  ? `${accountTierLabel} · ${deviceBadgeText}`
                  : 'OAuth 2.0 PKCE + Official Web Playback SDK'}
              </div>
            </div>
          </div>

          {isConnected ? (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="spotify-manage-btn"
                onClick={sp.refreshLibrary}
                disabled={sp.loadingLibrary}
                title="Reload your Spotify playlists, devices & profile"
              >
                {sp.loadingLibrary ? '…' : '↻'}
              </button>
              <button
                type="button"
                className="spotify-manage-btn"
                onClick={() => sp.reauthorizeSpotify(sp.clientId ? null : clientDraft)}
                title="Clear cached token and force Spotify consent screen (show_dialog=true)"
              >
                Reauthorize
              </button>
              <button
                type="button"
                className="spotify-disconnect-btn"
                onClick={sp.disconnectSpotify}
              >
                Disconnect
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className="spotify-connect-cta"
                disabled={sp.authStatus === 'connecting'}
                onClick={() => sp.connectSpotify(sp.clientId ? null : clientDraft)}
              >
                {sp.authStatus === 'connecting' ? 'Connecting…' : 'CONNECT SPOTIFY'}
              </button>
            </div>
          )}
        </div>

        {/* Localhost -> 127.0.0.1 Redirect Warning per Spotify Dashboard rules */}
        {sp.isLocalhostMismatch && !isConnected && (
          <div className="spotify-warn-box">
            <span>
              Spotify OAuth requires loopback IP <code>127.0.0.1</code> instead of{' '}
              <code>localhost</code>.
            </span>
            <a href={sp.loopbackUrl} className="focus-btn" style={{ textDecoration: 'none' }}>
              Open 127.0.0.1 ↗
            </a>
          </div>
        )}

        {/* Public Client ID Setup (zero Client Secret ever used/stored) */}
        {!isConnected && (
          <div style={{ marginTop: 8 }}>
            <button
              type="button"
              className="spotify-manage-btn"
              onClick={() => setShowSetup((v) => !v)}
            >
              {showSetup ? 'Hide Spotify PKCE Setup ▴' : 'Spotify App Setup (Client ID & Redirect URI) ▾'}
            </button>

            {showSetup && (
              <div className="spotify-setup-box">
                <label className="spotify-setup-label" htmlFor="spotify-client-id-input">
                  Public Spotify Client ID (PKCE · No Client Secret needed)
                </label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    id="spotify-client-id-input"
                    type="text"
                    className="spotify-input"
                    style={{ flex: 1 }}
                    placeholder="Paste Client ID from Spotify Developer Dashboard"
                    value={clientDraft}
                    onChange={(e) => {
                      setClientDraft(e.target.value);
                      sp.updatePublicClientId(e.target.value);
                    }}
                  />
                </div>
                <div className="spotify-setup-meta">
                  <div>
                    <strong>Redirect URI:</strong> <code>{sp.redirectUri}</code>
                  </div>
                  <div>
                    <strong>Scopes:</strong> <code>{SPOTIFY_REQUIRED_SCOPES.slice(0, 5).join(' ')}…</code>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {sp.profileWarning && isConnected && (
          <div className="spotify-warn-box" role="status">
            <span>{sp.profileWarning}</span>
            <button
              type="button"
              className="spotify-manage-btn"
              onClick={() => sp.reauthorizeSpotify(sp.clientId ? null : clientDraft)}
            >
              Reauthorize ↗
            </button>
          </div>
        )}

        {isConnected && sp.missingScopes?.length > 0 && (
          <div className="spotify-warn-box" role="status">
            <span>Missing scope(s): {sp.missingScopes.join(', ')}</span>
            <button
              type="button"
              className="spotify-manage-btn"
              onClick={() => sp.reauthorizeSpotify(sp.clientId ? null : clientDraft)}
            >
              Grant Permissions
            </button>
          </div>
        )}

        {isConnected && sp.availableDevices?.length > 0 && (
          <div className="spotify-setup-meta" style={{ marginTop: 6 }}>
            <strong>Connect Devices:</strong>{' '}
            {sp.availableDevices.map((d) => `${d.name}${d.isActive ? ' (Active)' : ''}`).join(', ')}
          </div>
        )}

        {sp.error && (
          <div className="music-error-banner" role="alert" style={{ marginTop: 8, marginBottom: 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
              <span>{sp.error}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="spotify-manage-btn"
                  onClick={() => sp.reauthorizeSpotify(sp.clientId ? null : clientDraft)}
                >
                  Reauthorize Spotify (show_dialog)
                </button>
              </div>
            </div>
            <button
              type="button"
              className="music-error-close"
              onClick={sp.clearError}
              aria-label="Dismiss Spotify error"
            >
              ×
            </button>
          </div>
        )}
      </div>

      {/* Live In-Car Spotify Player + Library when Authenticated */}
      {isConnected && (
        <>
          <div className="spotify-now-playing" style={{ marginTop: 10 }}>
            <div className="music-now-card">
              <div
                className="music-cover"
                style={{ background: 'linear-gradient(135deg, #1db954, #082914)' }}
              >
                {cur?.artworkUrl ? (
                  <img src={cur.artworkUrl} alt={cur.name} className="music-cover-img" />
                ) : (
                  <SpotifyIcon size={24} />
                )}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="music-title">{cur ? cur.name : 'Select a Spotify Track'}</div>
                <div className="music-artist">
                  {cur ? cur.artist : sp.deviceStatus === 'ready' ? 'BMW Media Player Ready' : deviceBadgeText}
                </div>
                <div className="music-album">
                  {cur
                    ? cur.album
                    : isKnownNonPremium
                      ? 'Non-Premium Account Detected (Premium Required)'
                      : sp.deviceStatus === 'error'
                        ? sp.sdkError || 'SDK Initialization Error'
                        : sp.deviceName}
                </div>
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <input
                type="range"
                min="0"
                max="1"
                step="0.005"
                value={pct / 100}
                disabled={!cur}
                aria-label="Spotify track progress"
                className="window-slider"
                onChange={(e) => sp.seekFraction(parseFloat(e.target.value))}
              />
              <div className="music-time-row">
                <span>{formatMs(posMs)}</span>
                <span>{cur ? formatMs(durMs) : '0:00'}</span>
              </div>
            </div>

            <div className="music-transport">
              <button
                type="button"
                className={`music-mini-btn ${sp.playback?.shuffle ? 'is-on' : ''}`}
                disabled={sp.deviceStatus !== 'ready'}
                onClick={sp.toggleShuffle}
                title="Spotify Shuffle"
              >
                SHF
              </button>
              <button
                type="button"
                className="music-mini-btn"
                disabled={sp.deviceStatus !== 'ready'}
                onClick={() => sp.skipTrack(-1)}
                title="Previous Spotify Track"
              >
                |◀
              </button>
              <button
                type="button"
                className="music-play-btn"
                disabled={sp.deviceStatus !== 'ready'}
                onClick={sp.togglePlay}
                title={sp.playback?.isPlaying ? 'Pause Spotify' : 'Play Spotify'}
              >
                {sp.playback?.isPlaying ? '❚❚' : '▶'}
              </button>
              <button
                type="button"
                className="music-mini-btn"
                disabled={sp.deviceStatus !== 'ready'}
                onClick={() => sp.skipTrack(1)}
                title="Next Spotify Track"
              >
                ▶|
              </button>
              <button
                type="button"
                className={`music-mini-btn ${sp.playback?.repeatMode !== 'off' ? 'is-on' : ''}`}
                disabled={sp.deviceStatus !== 'ready'}
                onClick={sp.cycleRepeat}
                title="Spotify Repeat Mode"
              >
                {sp.playback?.repeatMode === 'track' ? '1' : 'RPT'}
              </button>
            </div>

            <div className="section-label-row" style={{ marginTop: 10, marginBottom: 4 }}>
              <span className="section-label">Spotify Player Volume</span>
              <span className="section-value">{Math.round((sim.music?.volume || 0) * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={sim.music?.volume ?? 0.72}
              aria-label="Spotify volume"
              className="window-slider"
              onChange={(e) => sim.setMusicVolume(parseFloat(e.target.value))}
            />
          </div>

          {/* Sub-navigation: My Playlists | Tracklist | Search */}
          <div className="spotify-subtabs" role="tablist" aria-label="Spotify Library Sections">
            <button
              type="button"
              className={`pill-btn ${spotifyTab === 'playlists' ? 'is-active' : ''}`}
              onClick={() => setSpotifyTab('playlists')}
            >
              Playlists ({sp.playlists.length})
            </button>
            <button
              type="button"
              className={`pill-btn ${spotifyTab === 'tracks' ? 'is-active' : ''}`}
              onClick={() => setSpotifyTab('tracks')}
            >
              Tracks ({sp.tracks.length})
            </button>
            <button
              type="button"
              className={`pill-btn ${spotifyTab === 'search' ? 'is-active' : ''}`}
              onClick={() => setSpotifyTab('search')}
            >
              Search
            </button>
          </div>

          {spotifyTab === 'playlists' && (
            <div style={{ marginTop: 8 }}>
              <div className="bollywood-cat-grid" style={{ marginBottom: 8 }}>
                <button
                  type="button"
                  className={`finish-pill bollywood-cat-pill ${
                    sp.selectedPlaylistId === 'liked-songs' ? 'is-active' : ''
                  }`}
                  onClick={() => {
                    sp.selectPlaylist('liked-songs');
                    setSpotifyTab('tracks');
                  }}
                >
                  <span>♥ Liked Songs</span>
                </button>
                <button
                  type="button"
                  className={`finish-pill bollywood-cat-pill ${
                    sp.selectedPlaylistId === 'recently-played' ? 'is-active' : ''
                  }`}
                  onClick={() => {
                    sp.selectPlaylist('recently-played');
                    setSpotifyTab('tracks');
                  }}
                >
                  <span>⏱ Recently Played</span>
                </button>
              </div>

              {sp.loadingLibrary ? (
                <p className="music-note">Loading your Spotify playlists…</p>
              ) : (
                <div className="music-queue">
                  {sp.playlists.map((pl) => {
                    const sel = sp.selectedPlaylistId === pl.id;
                    const myId = sp.profile?.id;
                    const restrictedInDevMode =
                      Boolean(myId) && !pl.isOwned && !pl.isCollaborative;
                    const roleTag = pl.isOwned
                      ? 'Owned'
                      : pl.isCollaborative
                        ? 'Collab'
                        : myId
                          ? 'External (Restricted)'
                          : '';
                    return (
                      <div key={pl.id} className={`library-track-wrap ${sel ? 'is-active' : ''}`}>
                        <div className="library-track-main">
                          <button
                            type="button"
                            className={`music-track-row ${sel ? 'is-active' : ''}`}
                            style={{ flex: 1, minWidth: 0, opacity: restrictedInDevMode ? 0.68 : 1 }}
                            onClick={() => {
                              sp.selectPlaylist(pl.id);
                              setSpotifyTab('tracks');
                            }}
                          >
                            {pl.artworkUrl ? (
                              <img src={pl.artworkUrl} alt="" className="library-mini-art" />
                            ) : (
                              <SpotifyIcon size={18} />
                            )}
                            <span className="track-meta">
                              <span className="track-name">{pl.name}</span>
                              <span className="track-sub">
                                {roleTag ? `${roleTag} · ` : ''}
                                {pl.ownerName}
                                {pl.isPrivate ? ' · Private' : ''} · {pl.trackCount} tracks
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            className="library-icon-btn"
                            title={
                              restrictedInDevMode
                                ? 'In Spotify Development Mode, only owned/collaborative playlist tracks are accessible via API'
                                : `Play "${pl.name}"`
                            }
                            disabled={
                              restrictedInDevMode ||
                              isKnownNonPremium ||
                              sp.deviceStatus !== 'ready'
                            }
                            onClick={() => sp.playPlaylist(pl.id, 0)}
                          >
                            ▶
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {spotifyTab === 'tracks' && (
            <div style={{ marginTop: 8 }}>
              {sp.loadingTracks ? (
                <p className="music-note">Loading tracks…</p>
              ) : sp.tracks.length === 0 ? (
                <p className="music-note">No tracks in this Spotify collection.</p>
              ) : (
                <div className="music-queue">
                  {sp.tracks.map((t, idx) => {
                    const active = cur?.id === t.id;
                    return (
                      <button
                        key={`${t.id}-${idx}`}
                        type="button"
                        className={`music-track-row ${active ? 'is-active' : ''}`}
                        onClick={() => sp.playTrackItem(t, null, idx)}
                      >
                        {t.artworkUrl ? (
                          <img src={t.artworkUrl} alt="" className="library-mini-art" />
                        ) : (
                          <SpotifyIcon size={16} />
                        )}
                        <span className="track-meta">
                          <span className="track-name">{t.title}</span>
                          <span className="track-sub">
                            {t.unavailableReason ? t.unavailableReason : `${t.artist} · ${t.album}`}
                          </span>
                        </span>
                        <span className="track-len">{formatMs(t.durationMs)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {spotifyTab === 'search' && (
            <div style={{ marginTop: 8 }}>
              <form
                style={{ display: 'flex', gap: 6, marginBottom: 8 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  sp.runSearch(sp.searchQuery);
                }}
              >
                <input
                  type="search"
                  className="spotify-input"
                  style={{ flex: 1 }}
                  placeholder="Search Spotify songs & playlists…"
                  value={sp.searchQuery}
                  onChange={(e) => sp.runSearch(e.target.value)}
                  aria-label="Search Spotify catalog"
                />
              </form>
              {sp.searching && <p className="music-note">Searching Spotify…</p>}
              {sp.searchResults.tracks.length > 0 && (
                <div className="music-queue">
                  {sp.searchResults.tracks.map((t, idx) => (
                    <button
                      key={`sr-${t.id}-${idx}`}
                      type="button"
                      className={`music-track-row ${cur?.id === t.id ? 'is-active' : ''}`}
                      onClick={() => sp.playTrackItem(t, sp.searchResults.tracks, idx)}
                    >
                      {t.artworkUrl ? (
                        <img src={t.artworkUrl} alt="" className="library-mini-art" />
                      ) : (
                        <SpotifyIcon size={16} />
                      )}
                      <span className="track-meta">
                        <span className="track-name">{t.title}</span>
                        <span className="track-sub">{t.artist}</span>
                      </span>
                      <span className="track-len">{formatMs(t.durationMs)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <p className="music-note" style={{ marginTop: 10 }}>
            Protected Spotify audio plays natively inside{' '}
            <strong>{sp.deviceName}</strong> via Spotify&apos;s official encrypted Web Playback SDK
            (local MP3 spatial cabin effects apply exclusively to local MP3 uploads).
          </p>
        </>
      )}
    </div>
  );
}
