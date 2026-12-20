import { useMemo, useRef, useState } from 'react';
import InfotainmentAmbientPanel from './InfotainmentAmbientPanel';
import InfotainmentSpotifySection from './InfotainmentSpotifySection';
import {
  MUSIC_PLAYLISTS,
  SPOTIFY_WEB_PLAYER_URL,
  buildSpotifyCategoryUrl,
  openSpotifyExternal,
  parseSpotifyPlaylistUrl,
  trackMatchesPlaylist,
} from '../../systems/audio/musicPlayerEngine';

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function SpotifyIcon({ size = 14 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <circle cx="12" cy="12" r="11" fill="#1ED760" />
      <path
        d="M6.8 9.6c3.4-1 7.3-.8 10.4.9M7.6 12.8c2.8-.8 5.9-.6 8.5.7M8.5 15.8c2.2-.6 4.6-.4 6.6.6"
        stroke="#041208"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function InfotainmentMusicPanel({
  isOpen,
  sim,
  customization,
  onUpdateAmbient,
  section = 'media',
  onChangeSection,
}) {
  const fileInputRef = useRef(null);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');
  const [linkNotice, setLinkNotice] = useState('');
  const [spotifyFilter, setSpotifyFilter] = useState('all'); // 'all' | 'category'
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('recent'); // 'recent' | 'title' | 'artist'
  const [showNewPlaylist, setShowNewPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [assigningTrackId, setAssigningTrackId] = useState(null);
  const [confirmDeleteTrackId, setConfirmDeleteTrackId] = useState(null);
  const [confirmDeletePlaylistId, setConfirmDeletePlaylistId] = useState(null);

  const parsedPreview = useMemo(() => {
    if (!linkUrl.trim()) return null;
    return parseSpotifyPlaylistUrl(linkUrl);
  }, [linkUrl]);

  if (!isOpen || !sim) return null;

  const customPlaylists = sim.customPlaylists || [];
  const allCategoryList = [
    ...MUSIC_PLAYLISTS.filter((p) => p.id !== 'synth-demos'),
    ...customPlaylists,
  ];
  const activeCategory =
    [...allCategoryList, MUSIC_PLAYLISTS.find((p) => p.id === 'synth-demos')].find(
      (p) => p && p.id === sim.music.playlistId
    ) || MUSIC_PLAYLISTS[1];
  const list = sim.activePlaylistTracks || [];
  const currentIdx = list.length ? sim.music.trackIndex % list.length : 0;
  const currentTrack = list.length ? list[currentIdx] : null;
  const duration = currentTrack?.duration || 1;
  const pct = currentTrack
    ? Math.min(100, Math.max(0, ((sim.music.progress || 0) / duration) * 100))
    : 0;

  const bollywoodCategories = allCategoryList;
  const demoCategory = MUSIC_PLAYLISTS.find((p) => p.id === 'synth-demos');

  const q = searchQuery.trim().toLowerCase();
  const filteredSortedQueue = list
    .map((track, origIdx) => ({ track, origIdx }))
    .filter(({ track }) => {
      if (!q) return true;
      return (
        (track.title || '').toLowerCase().includes(q) ||
        (track.artist || '').toLowerCase().includes(q) ||
        (track.album || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (sortBy === 'title') {
        return (a.track.title || '').localeCompare(b.track.title || '');
      }
      if (sortBy === 'artist') {
        return (a.track.artist || '').localeCompare(b.track.artist || '');
      }
      return (b.track.uploadedAt || 0) - (a.track.uploadedAt || 0);
    });

  const savedLocalCount = sim.tracks.filter((t) => !t.isSynthDemo).length;
  const acousticMode = sim.acousticStatus?.mode || 'CABIN_SPATIAL';
  const acousticText =
    acousticMode === 'EXTERIOR_DOOR_LEAK'
      ? `EXTERIOR DOOR LEAK (${sim.acousticStatus?.openDoorCount || 1} OPEN)`
      : acousticMode === 'EXTERIOR_SEALED'
        ? 'EXTERIOR ENCLOSED · MUFFLED'
        : 'HARMAN KARDON · CABIN SPATIAL';

  const allSavedLinks = sim.spotifyLinks || [];
  const visibleSpotifyLinks =
    spotifyFilter === 'category' &&
    sim.music.playlistId !== 'all' &&
    sim.music.playlistId !== 'synth-demos'
      ? allSavedLinks.filter((l) => l.categoryId === sim.music.playlistId)
      : allSavedLinks;

  const isSpotifySource = sim.spotify?.activeSource === 'spotify';
  const spConnected = sim.spotify?.authStatus === 'connected';
  const spTrack = sim.spotify?.playback?.currentTrack;

  let statusLabel = 'NO LOCAL MP3 LOADED';
  let statusTone = 'is-idle';
  if (isSpotifySource) {
    if (sim.spotify?.authStatus === 'connecting' || sim.spotify?.loadingLibrary) {
      statusLabel = 'SPOTIFY CONNECTING · VERIFYING SESSION & PLAYLISTS…';
      statusTone = 'is-ready';
    } else if (sim.spotify?.authStatus === 'error') {
      statusLabel = 'SPOTIFY AUTH ERROR · SEE DETAILS BELOW';
      statusTone = 'is-demo';
    } else if (!spConnected) {
      statusLabel = 'SPOTIFY DISCONNECTED · SIGN IN WITH PKCE';
      statusTone = 'is-idle';
    } else if (sim.spotify?.playback?.isPlaying && spTrack) {
      statusLabel = `SPOTIFY CONNECTED · PLAYING ON BMW MEDIA PLAYER`;
      statusTone = 'is-playing';
    } else if (sim.spotify?.deviceStatus === 'ready') {
      statusLabel = `SPOTIFY CONNECTED · ${sim.spotify?.profile?.displayName || 'READY'}`;
      statusTone = 'is-ready';
    } else {
      statusLabel = `SPOTIFY CONNECTED · ${sim.spotify?.deviceStatus?.toUpperCase() || 'SYNCING'}`;
      statusTone = 'is-ready';
    }
  } else if (currentTrack?.isSynthDemo) {
    statusLabel = sim.music.isPlaying
      ? `DEMO SYNTH · ${acousticText}`
      : 'OFFLINE DEMO PAUSED (NOT BOLLYWOOD)';
    statusTone = 'is-demo';
  } else if (currentTrack) {
    statusLabel = sim.music.isPlaying
      ? `PLAYING · ${acousticText}`
      : `READY (${savedLocalCount} SAVED IN LIBRARY)`;
    statusTone = sim.music.isPlaying ? 'is-playing' : 'is-ready';
  }

  const handleImportSpotify = async (e) => {
    e.preventDefault();
    setLinkNotice('');
    const res = await sim.addSpotifyPlaylistLink(linkTitle, linkUrl, activeCategory.id);
    if (!res?.ok) {
      setLinkError(res?.error || 'Enter a valid https://open.spotify.com/playlist/<id> URL.');
      return;
    }
    setLinkTitle('');
    setLinkUrl('');
    setLinkError('');
    setLinkNotice(
      res.reimported
        ? `Re-imported & refreshed Spotify playlist (${res.playlistId}).`
        : `Saved Spotify playlist (${res.playlistId}) permanently to My Spotify Playlists.`
    );
  };

  const handleSaveRename = (id) => {
    sim.updateSpotifyPlaylist(id, { customTitle: editingTitle, title: editingTitle });
    setEditingId(null);
    setEditingTitle('');
  };

  const isAmbientSection = section === 'ambient';

  return (
    <aside className="customizer-drawer" aria-label="BMW OS 8.5 Infotainment">
      <div className="customizer-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <p className="customizer-kicker">BMW OS 8.5 INFOTAINMENT</p>
            <h2 className="customizer-title">
              {isAmbientSection ? 'Interior Light Design' : 'Local MP3 & Spotify'}
            </h2>
          </div>
          {!isAmbientSection && (
            <button
              type="button"
              className="spotify-open-btn"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={() => openSpotifyExternal(SPOTIFY_WEB_PLAYER_URL)}
              title="Opens official Spotify Web Player / App externally (separate from in-car MP3 player)"
            >
              <SpotifyIcon size={14} />
              <span>Open Spotify ↗</span>
            </button>
          )}
        </div>

        <div className="customizer-tabs" role="tablist" aria-label="BMW OS 8.5 Infotainment sections" style={{ marginTop: 10 }}>
          <button
            type="button"
            role="tab"
            aria-selected={!isAmbientSection}
            className={`customizer-tab ${!isAmbientSection ? 'is-active' : ''}`}
            onClick={() => {
              onChangeSection?.('media');
              sim.setInfotainmentTab?.('music');
            }}
          >
            Media &amp; Spotify
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isAmbientSection}
            className={`customizer-tab ${isAmbientSection ? 'is-active' : ''}`}
            onClick={() => {
              onChangeSection?.('ambient');
              sim.setInfotainmentTab?.('ambient');
            }}
          >
            Ambient Lighting
          </button>
        </div>

        {!isAmbientSection && sim.spotify && (
          <div className="spotify-subtabs" role="tablist" aria-label="In-car audio source" style={{ marginTop: 8 }}>
            <button
              type="button"
              role="tab"
              aria-selected={!isSpotifySource}
              className={`pill-btn ${!isSpotifySource ? 'is-active' : ''}`}
              onClick={() => sim.spotify.setActiveSource('local')}
            >
              Local MP3s (Spatial)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSpotifySource}
              className={`pill-btn ${isSpotifySource ? 'is-active' : ''}`}
              onClick={() => sim.spotify.setActiveSource('spotify')}
            >
              Spotify {spConnected ? '●' : '(Connect)'}
            </button>
          </div>
        )}

        {!isAmbientSection && (
          <div className={`player-status-bar ${statusTone}`}>
            <span className="status-dot" />
            <span>{statusLabel}</span>
          </div>
        )}
      </div>

      <div className="customizer-body">
        {isAmbientSection ? (
          <InfotainmentAmbientPanel
            customization={customization}
            onUpdateAmbient={onUpdateAmbient}
          />
        ) : isSpotifySource ? (
          <InfotainmentSpotifySection sim={sim} SpotifyIcon={SpotifyIcon} />
        ) : (
          <>
        {sim.musicError && (
          <div className="music-error-banner" role="alert">
            <span>{sim.musicError}</span>
            <button
              type="button"
              className="music-error-close"
              onClick={sim.clearMusicError}
              aria-label="Dismiss audio error"
            >
              ×
            </button>
          </div>
        )}

        {sim.soundMuted && (
          <div className="music-muted-banner">
            <span>Master showroom sound is muted.</span>
            <button type="button" className="focus-btn" onClick={sim.toggleMuteAll}>
              Unmute Audio
            </button>
          </div>
        )}

        {/* Section 1: In-Car Local MP3 Audio Player */}
        <div className="section-label-row" style={{ marginBottom: 8 }}>
          <span className="section-label">In-Car Local Bollywood MP3 Player</span>
          <button
            type="button"
            className="focus-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Add your own legally obtained local MP3/audio files"
          >
            + Add MP3s
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              sim.addLocalAudioFiles(e.target.files, sim.music.playlistId);
              e.target.value = '';
            }}
          />
        </div>

        {currentTrack ? (
          <div className={`music-now-card ${currentTrack.isSynthDemo ? 'is-demo-card' : ''}`}>
            <div
              className="music-cover"
              style={{
                background: `linear-gradient(135deg, ${currentTrack.accentHex}, ${currentTrack.secondaryHex})`,
              }}
            >
              {currentTrack.artworkUrl ? (
                <img src={currentTrack.artworkUrl} alt="Album art" className="music-cover-img" />
              ) : (
                <span>{currentTrack.isSynthDemo ? 'DEMO' : 'MP3 ♪'}</span>
              )}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              {currentTrack.isSynthDemo && (
                <span className="demo-badge">OFFLINE SYNTH DEMO · NOT SPOTIFY / NOT BOLLYWOOD</span>
              )}
              <div className="music-title">{currentTrack.title}</div>
              <div className="music-artist">{currentTrack.artist}</div>
              <div className="music-album">
                {activeCategory.label} · {currentTrack.album}
              </div>
            </div>
          </div>
        ) : (
          <div className="music-empty-card">
            <p className="music-empty-title">No local MP3s in &ldquo;{activeCategory.label}&rdquo;</p>
            <p className="music-empty-sub">
              Import your own local Bollywood MP3/audio files for in-car playback, or launch your
              saved playlists externally from <strong>My Spotify Playlists</strong> below.
            </p>
            <button
              type="button"
              className="focus-btn"
              style={{ marginTop: 8 }}
              onClick={() => fileInputRef.current?.click()}
            >
              + Select Local MP3 Files
            </button>
          </div>
        )}

        {/* Clickable Seek Bar */}
        <div style={{ marginTop: 12 }}>
          <input
            type="range"
            min="0"
            max="1"
            step="0.005"
            value={pct / 100}
            disabled={!currentTrack}
            aria-label="Track progress"
            className="window-slider"
            onChange={(e) => sim.seekMusic(parseFloat(e.target.value))}
          />
          <div className="music-time-row">
            <span>{formatTime(sim.music.progress)}</span>
            <span>{currentTrack ? formatTime(currentTrack.duration) : '0:00'}</span>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="music-transport">
          <button
            type="button"
            className={`music-mini-btn ${sim.music.shuffle ? 'is-on' : ''}`}
            disabled={!list.length}
            onClick={() => sim.setMusic((p) => ({ ...p, shuffle: !p.shuffle }))}
            title="Shuffle"
          >
            SHF
          </button>
          <button
            type="button"
            className="music-mini-btn"
            disabled={!list.length}
            onClick={() => sim.nextTrack(-1)}
            title="Previous Track"
          >
            |◀
          </button>
          <button
            type="button"
            className="music-play-btn"
            disabled={!list.length}
            onClick={sim.togglePlayMusic}
            title={sim.music.isPlaying ? 'Pause' : 'Play'}
          >
            {sim.music.isPlaying ? '❚❚' : '▶'}
          </button>
          <button
            type="button"
            className="music-mini-btn"
            disabled={!list.length}
            onClick={() => sim.nextTrack(1)}
            title="Next Track"
          >
            ▶|
          </button>
          <button
            type="button"
            className={`music-mini-btn ${sim.music.repeat !== 'off' ? 'is-on' : ''}`}
            disabled={!list.length}
            onClick={() =>
              sim.setMusic((p) => ({
                ...p,
                repeat: p.repeat === 'all' ? 'one' : p.repeat === 'one' ? 'off' : 'all',
              }))
            }
            title="Repeat Mode"
          >
            {sim.music.repeat === 'one' ? '1' : 'RPT'}
          </button>
        </div>

        {/* Volume */}
        <div className="section-label-row" style={{ marginTop: 12, marginBottom: 4 }}>
          <span className="section-label">Bowers &amp; Wilkins Volume</span>
          <span className="section-value">{Math.round(sim.music.volume * 100)}%</span>
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.02"
          value={sim.music.volume}
          aria-label="Audio volume"
          className="window-slider"
          onChange={(e) => sim.setMusicVolume(parseFloat(e.target.value))}
        />

        {/* Local & Saved Music Library + Custom Playlists */}
        <div className="section-label-row" style={{ marginTop: 14 }}>
          <span className="section-label">Saved Music Library ({savedLocalCount} IndexedDB)</span>
          <button
            type="button"
            className="focus-btn"
            onClick={() => setShowNewPlaylist((v) => !v)}
          >
            {showNewPlaylist ? 'Cancel' : '+ Playlist'}
          </button>
        </div>

        {showNewPlaylist && (
          <form
            className="library-inline-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await sim.createCustomPlaylist(newPlaylistName);
              if (res?.ok) {
                setNewPlaylistName('');
                setShowNewPlaylist(false);
                if (res.playlist?.id) sim.selectPlaylist(res.playlist.id);
              }
            }}
          >
            <input
              type="text"
              className="spotify-input"
              placeholder="New playlist name..."
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              aria-label="New playlist name"
              style={{ flex: 1 }}
            />
            <button type="submit" className="focus-btn">
              Create
            </button>
          </form>
        )}

        <div className="bollywood-cat-grid">
          {bollywoodCategories.map((pl) => {
            const count = sim.tracks.filter((t) => trackMatchesPlaylist(t, pl.id)).length;
            const confirmingPlDel = confirmDeletePlaylistId === pl.id;
            return (
              <div key={pl.id} className="library-cat-item">
                <button
                  type="button"
                  className={`finish-pill bollywood-cat-pill ${
                    sim.music.playlistId === pl.id ? 'is-active' : ''
                  }`}
                  style={{ width: '100%', paddingRight: pl.isCustom ? 22 : undefined }}
                  onClick={() => sim.selectPlaylist(pl.id)}
                >
                  <span>{pl.label}</span>
                  {count > 0 && <span className="cat-count">{count}</span>}
                </button>
                {pl.isCustom && !confirmingPlDel && (
                  <button
                    type="button"
                    className="library-pl-del"
                    aria-label={`Delete playlist ${pl.label}`}
                    onClick={() => setConfirmDeletePlaylistId(pl.id)}
                  >
                    ×
                  </button>
                )}
                {pl.isCustom && confirmingPlDel && (
                  <div className="library-confirm-mini">
                    <button
                      type="button"
                      className="library-confirm-yes"
                      onClick={async () => {
                        await sim.deleteCustomPlaylist(pl.id);
                        setConfirmDeletePlaylistId(null);
                      }}
                    >
                      Del
                    </button>
                    <button
                      type="button"
                      className="library-confirm-no"
                      onClick={() => setConfirmDeletePlaylistId(null)}
                    >
                      No
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {demoCategory && (
          <button
            type="button"
            className={`finish-pill bollywood-cat-pill ${
              sim.music.playlistId === demoCategory.id ? 'is-active' : ''
            }`}
            style={{ width: '100%', marginTop: 6 }}
            onClick={() => sim.selectPlaylist(demoCategory.id)}
          >
            <span>{demoCategory.label}</span>
            <span className="cat-count">Synth Only</span>
          </button>
        )}

        {/* Search & Sort Controls for Saved Songs */}
        {list.length > 0 && (
          <div className="library-toolbar" style={{ marginTop: 10 }}>
            <input
              type="search"
              className="spotify-input library-search"
              placeholder="Search songs, artists..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search saved songs"
            />
            <select
              className="library-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort saved songs"
            >
              <option value="recent">Recent</option>
              <option value="title">Title</option>
              <option value="artist">Artist</option>
            </select>
          </div>
        )}

        {filteredSortedQueue.length > 0 ? (
          <div className="music-queue" style={{ marginTop: 8 }}>
            {filteredSortedQueue.map(({ track: t, origIdx }) => {
              const active = origIdx === currentIdx;
              const isConfirmDel = confirmDeleteTrackId === t.id;
              const isAssigning = assigningTrackId === t.id;
              const assignablePlaylists = allCategoryList.filter((c) => c.id !== 'all');
              return (
                <div key={t.id} className={`library-track-wrap ${active ? 'is-active' : ''}`}>
                  <div className="library-track-main">
                    <button
                      type="button"
                      className={`music-track-row ${active ? 'is-active' : ''}`}
                      style={{ flex: 1, minWidth: 0 }}
                      onClick={() => sim.selectTrack(origIdx)}
                    >
                      {t.artworkUrl ? (
                        <img src={t.artworkUrl} alt="" className="library-mini-art" />
                      ) : (
                        <span className="track-dot" style={{ background: t.accentHex }} />
                      )}
                      <span className="track-meta">
                        <span className="track-name">{t.title}</span>
                        <span className="track-sub">{t.artist}</span>
                      </span>
                      <span className="track-len">{formatTime(t.duration)}</span>
                    </button>
                    {!t.isSynthDemo && (
                      <div className="library-track-btns">
                        <button
                          type="button"
                          className="library-icon-btn"
                          title="Add or manage playlists for this song"
                          aria-label={`Assign ${t.title} to playlist`}
                          onClick={() =>
                            setAssigningTrackId((prev) => (prev === t.id ? null : t.id))
                          }
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className="library-icon-btn is-danger"
                          title="Delete song from permanent storage"
                          aria-label={`Remove ${t.title}`}
                          onClick={() => setConfirmDeleteTrackId(t.id)}
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </div>

                  {isAssigning && !t.isSynthDemo && (
                    <div className="library-assign-bar">
                      {assignablePlaylists.map((pl) => {
                        const inPl = trackMatchesPlaylist(t, pl.id);
                        return (
                          <button
                            key={pl.id}
                            type="button"
                            className={`library-assign-chip ${inPl ? 'is-in' : ''}`}
                            onClick={() => sim.assignTrackToPlaylist(t.id, pl.id, true)}
                          >
                            {inPl ? '✓ ' : '+ '}
                            {pl.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {isConfirmDel && !t.isSynthDemo && (
                    <div className="library-confirm-bar">
                      <span>Delete &ldquo;{t.title}&rdquo; permanently?</span>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className="library-confirm-yes"
                          onClick={async () => {
                            await sim.removeLocalTrack(t.id);
                            setConfirmDeleteTrackId(null);
                          }}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="library-confirm-no"
                          onClick={() => setConfirmDeleteTrackId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          list.length > 0 && (
            <p className="music-note" style={{ marginTop: 8 }}>
              No saved songs match &ldquo;{searchQuery}&rdquo;.
            </p>
          )
        )}

        {/* Section 2: Persistent My Spotify Playlists (External Official Spotify Only) */}
        <section className="spotify-external-box" aria-label="My Spotify Playlists">
          <div className="section-label-row" style={{ marginBottom: 6 }}>
            <span className="section-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <SpotifyIcon size={14} />
              <span>My Spotify Playlists ({allSavedLinks.length})</span>
            </span>
            {allSavedLinks.length > 0 && (
              <button
                type="button"
                className="focus-btn"
                onClick={sim.clearSpotifyPlaylists}
                title="Remove all saved Spotify playlists"
              >
                Clear All
              </button>
            )}
          </div>

          <form className="spotify-link-form" onSubmit={handleImportSpotify}>
            <input
              type="text"
              placeholder="Paste Spotify playlist URL (https://open.spotify.com/playlist/...)"
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                setLinkError('');
                setLinkNotice('');
              }}
              className="spotify-input"
              aria-label="Spotify playlist URL"
            />
            {parsedPreview && (
              <div className={parsedPreview.ok ? 'spotify-id-preview' : 'spotify-error'}>
                {parsedPreview.ok
                  ? `Valid Playlist ID: ${parsedPreview.playlistId} · Opens in official Spotify`
                  : parsedPreview.error}
              </div>
            )}
            <input
              type="text"
              placeholder="Optional playlist name (or auto-fetch via Spotify oEmbed)"
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              className="spotify-input"
              aria-label="Custom Spotify playlist name"
            />
            {linkError && <p className="spotify-error">{linkError}</p>}
            {linkNotice && <p className="spotify-id-preview">{linkNotice}</p>}
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="submit" className="spotify-open-btn" style={{ flex: 1 }}>
                Import Spotify Playlist
              </button>
              {activeCategory.spotifyQuery && (
                <button
                  type="button"
                  className="focus-btn"
                  onClick={() => openSpotifyExternal(buildSpotifyCategoryUrl(activeCategory.id))}
                  title="Browse matching playlists in the official Spotify Web Player"
                >
                  Browse Spotify ↗
                </button>
              )}
            </div>
          </form>

          {allSavedLinks.length > 0 && (
            <div className="spotify-filter-row">
              <button
                type="button"
                className={`pill-btn ${spotifyFilter === 'all' ? 'is-active' : ''}`}
                onClick={() => setSpotifyFilter('all')}
              >
                All Saved ({allSavedLinks.length})
              </button>
              <button
                type="button"
                className={`pill-btn ${spotifyFilter === 'category' ? 'is-active' : ''}`}
                onClick={() => setSpotifyFilter('category')}
              >
                {activeCategory.label}
              </button>
            </div>
          )}

          {visibleSpotifyLinks.length > 0 ? (
            <div className="music-queue" style={{ marginTop: 8 }}>
              {visibleSpotifyLinks.map((lnk) => {
                const isEditing = editingId === lnk.id;
                const catLabel =
                  MUSIC_PLAYLISTS.find((p) => p.id === lnk.categoryId)?.label || 'Bollywood';
                return (
                  <div key={lnk.id} className="spotify-saved-card">
                    <div className="spotify-saved-top">
                      {lnk.thumbnailUrl ? (
                        <img src={lnk.thumbnailUrl} alt={lnk.title} className="spotify-thumb" />
                      ) : (
                        <div className="spotify-thumb spotify-thumb-fallback">
                          <SpotifyIcon size={22} />
                        </div>
                      )}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        {isEditing ? (
                          <div style={{ display: 'flex', gap: 4 }}>
                            <input
                              type="text"
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              className="spotify-input"
                              style={{ flex: 1, padding: '4px 6px' }}
                              aria-label="Edit saved playlist name"
                            />
                            <button
                              type="button"
                              className="focus-btn"
                              onClick={() => handleSaveRename(lnk.id)}
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <div className="spotify-card-title-row">
                            <SpotifyIcon size={13} />
                            <span className="track-name">{lnk.title}</span>
                          </div>
                        )}
                        <div className="spotify-id-chip">
                          {catLabel} · ID: {lnk.playlistId || 'spotify'}
                        </div>
                        <div className="spotify-attrib">
                          {lnk.metadataNote || 'Saved link · Opens externally in official Spotify'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="spotify-link-del"
                        onClick={() => sim.removeSpotifyPlaylistLink(lnk.id)}
                        aria-label={`Remove ${lnk.title}`}
                        title="Remove saved playlist"
                      >
                        ×
                      </button>
                    </div>

                    <div className="spotify-saved-actions">
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="spotify-manage-btn"
                          onClick={() => sim.refreshSpotifyPlaylistMetadata(lnk.id)}
                          title="Re-fetch official Spotify oEmbed artwork and title"
                        >
                          ↻ Refresh
                        </button>
                        <button
                          type="button"
                          className="spotify-manage-btn"
                          onClick={() => {
                            if (isEditing) {
                              setEditingId(null);
                            } else {
                              setEditingId(lnk.id);
                              setEditingTitle(lnk.title || '');
                            }
                          }}
                        >
                          {isEditing ? 'Cancel' : 'Rename'}
                        </button>
                      </div>
                      <button
                        type="button"
                        className="spotify-open-btn"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        onClick={() => openSpotifyExternal(lnk.url)}
                        title="Opens this exact playlist in official Spotify Web Player or Spotify app (does not stream inside BMW player)"
                      >
                        <SpotifyIcon size={12} />
                        <span>Play on Spotify ↗</span>
                      </button>
                    </div>
                    <div className="spotify-external-caption">
                      External Spotify Playback · Restored automatically across reloads
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="music-note" style={{ marginTop: 8 }}>
              {allSavedLinks.length === 0
                ? 'No saved Spotify playlists yet. Paste any Spotify playlist link above to store it permanently.'
                : `No Spotify playlists tagged to "${activeCategory.label}". Switch filter to "All Saved" above.`}
            </p>
          )}

          <p className="music-note" style={{ marginTop: 8 }}>
            <strong>Spotify Compliance:</strong> Per Spotify Developer Policy, audio streams are
            not embedded or synced with the 3D driving simulation and engine SFX. Saved playlists
            store locally via <code>localStorage</code> + <code>IndexedDB</code> and open cleanly
            on official Spotify.
          </p>
        </section>
          </>
        )}
      </div>
    </aside>
  );
}
