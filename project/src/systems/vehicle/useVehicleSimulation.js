import { useCallback, useEffect, useRef, useState } from 'react';
import { m5SoundEngine } from '../audio/m5SoundEngine.js';
import {
  BUILTIN_TRACKS,
  MUSIC_PLAYLISTS,
  extractLocalAudioMetadata,
  fetchSpotifyOEmbedMetadata,
  getTrackAudioUrl,
  musicPlayerEngine,
  parseSpotifyPlaylistUrl,
  trackMatchesPlaylist,
} from '../audio/musicPlayerEngine.js';
import {
  deleteCustomPlaylistFromIdb,
  deleteLocalTrackFromIdb,
  hydrateStoredTrack,
  loadMusicLibraryIdb,
  normalizePlaylistIds,
  revokeTrackObjectUrls,
  saveCustomPlaylistToIdb,
  saveLocalTrackToIdb,
  updateTrackMetadataInIdb,
} from '../audio/localMusicLibraryStore.js';
import {
  loadSpotifyPlaylistsIdb,
  loadSpotifyPlaylistsSync,
  persistSpotifyPlaylists,
} from '../audio/spotifyPlaylistStore.js';
import { useSpotifyIntegration } from '../audio/useSpotifyIntegration.js';
import { spotifyWebPlayer } from '../audio/spotifyWebPlayer.js';

function loadSavedSpotifyLinks() {
  return loadSpotifyPlaylistsSync();
}

export const DRIVE_MODES = [
  { id: 'COMFORT', label: 'Comfort', idleRpm: 750, maxRpm: 6800, shiftRpm: 4600, accelRate: 42 },
  { id: 'HYBRID', label: 'M Hybrid', idleRpm: 720, maxRpm: 7000, shiftRpm: 5400, accelRate: 52 },
  { id: 'SPORT', label: 'Sport', idleRpm: 880, maxRpm: 7200, shiftRpm: 6300, accelRate: 66 },
  { id: 'SPORT_PLUS', label: 'Sport+', idleRpm: 980, maxRpm: 7200, shiftRpm: 7050, accelRate: 82 },
];

export function useVehicleSimulation({ onSelectAmbientLighting, onUpdateAmbient } = {}) {
  const [cameraMode, setCameraMode] = useState('orbit'); // 'orbit' | 'free'
  const [ambientDrawerTrigger, setAmbientDrawerTrigger] = useState(0);
  const [activeSeat, setActiveSeat] = useState(null); // null | 'driver' | 'front-passenger' | 'rear-left' | 'rear-right'
  const [doors, setDoors] = useState({ lf: false, rf: false, lr: false, rr: false });
  const [windows, setWindows] = useState({ lf: 0, rf: 0, lr: 0, rr: 0 });
  const [hoveredDoor, setHoveredDoor] = useState(null);
  const [compartments, setCompartments] = useState({ hood: false, boot: false });
  const [hoveredCompartment, setHoveredCompartment] = useState(null);

  const [engineOn, setEngineOn] = useState(false);
  const [engineStarting, setEngineStarting] = useState(false);
  const [headlightMode, setHeadlightMode] = useState('parking'); // 'off' | 'parking' | 'low' | 'high'
  const [indicator, setIndicator] = useState('none'); // 'none' | 'left' | 'right' | 'hazard'
  const [indicatorBlinkOn, setIndicatorBlinkOn] = useState(false);
  const [braking, setBraking] = useState(false);
  const [interiorDomeLight, setInteriorDomeLight] = useState(false);
  const [wipersOn, setWipersOn] = useState(false);

  const [driveMode, setDriveModeState] = useState('SPORT');
  const [gear, setGear] = useState('P'); // 'P' | 'R' | 'N' | 'D' | 'S'
  const [gearNum, setGearNum] = useState(1);
  const [throttle, setThrottle] = useState(0);
  const [boostActive, setBoostActive] = useState(false);
  const [boostTimer, setBoostTimer] = useState(0);
  const [rpm, setRpm] = useState(0);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [batterySoc, setBatterySoc] = useState(89);
  const [soundMuted, setSoundMuted] = useState(false);

  const [infotainmentTab, setInfotainmentTab] = useState('home');
  const [tracks, setTracks] = useState(BUILTIN_TRACKS);
  const [customPlaylists, setCustomPlaylists] = useState([]);
  const [libraryLoaded, setLibraryLoaded] = useState(false);
  const [spotifyLinks, setSpotifyLinks] = useState(() => loadSavedSpotifyLinks());
  const [musicError, setMusicError] = useState(null);
  const [acousticStatus, setAcousticStatus] = useState({
    mode: 'CABIN_SPATIAL',
    openDoorCount: 0,
    distToCar: 4.5,
  });
  const [music, setMusic] = useState({
    isPlaying: false,
    playlistId: 'bollywood-hits',
    trackIndex: 0,
    progress: 0,
    volume: 0.72,
    shuffle: false,
    repeat: 'all', // 'off' | 'all' | 'one'
  });

  const tracksRef = useRef(tracks);
  const musicRef = useRef(music);
  tracksRef.current = tracks;
  musicRef.current = music;

  const spotify = useSpotifyIntegration({
    volume: music.volume,
    soundMuted,
    onSpotifyPlaybackWillStart: () => {
      musicPlayerEngine.pause();
      setMusic((prev) => ({ ...prev, isPlaying: false }));
    },
  });
  const spotifyRef = useRef(spotify);
  spotifyRef.current = spotify;

  const simRef = useRef({
    rpm: 0,
    speedKmh: 0,
    gearNum: 1,
    throttle: 0,
    boostTimer: 0,
    boostActive: false,
    braking: false,
    engineOn: false,
    engineStarting: false,
    gear: 'P',
    driveMode: 'SPORT',
  });

  const flameEventQueueRef = useRef([]);
  const lastFlameBurstMsRef = useRef(0);
  const lastUiSyncAtRef = useRef(0);
  const lastUiSnapRef = useRef({ rpm: 0, speedKmh: 0, gearNum: 1, batterySoc: 89 });

  simRef.current.throttle = throttle;
  simRef.current.braking = braking;
  simRef.current.engineOn = engineOn;
  simRef.current.engineStarting = engineStarting;
  simRef.current.gear = gear;
  simRef.current.driveMode = driveMode;

  const toggleDoor = useCallback((doorId) => {
    setDoors((prev) => {
      const nextVal = !prev[doorId];
      m5SoundEngine.playDoorLatch(nextVal);
      return { ...prev, [doorId]: nextVal };
    });
  }, []);

  const setAllDoors = useCallback((open) => {
    m5SoundEngine.playDoorLatch(open);
    setDoors({ lf: open, rf: open, lr: open, rr: open });
  }, []);

  const setWindowLevel = useCallback((doorId, value) => {
    setWindows((prev) => ({ ...prev, [doorId]: Math.max(0, Math.min(1, value)) }));
  }, []);

  const toggleCompartment = useCallback((compId) => {
    if (compId !== 'hood' && compId !== 'boot') return;
    setCompartments((prev) => {
      const nextVal = !prev[compId];
      m5SoundEngine.playDoorLatch(nextVal);
      return { ...prev, [compId]: nextVal };
    });
  }, []);

  const setCompartment = useCallback((compId, open) => {
    if (compId !== 'hood' && compId !== 'boot') return;
    setCompartments((prev) => {
      const nextVal = Boolean(open);
      if (prev[compId] !== nextVal) {
        m5SoundEngine.playDoorLatch(nextVal);
      }
      return { ...prev, [compId]: nextVal };
    });
  }, []);

  const toggleEngine = useCallback(() => {
    setEngineOn((prev) => {
      if (!prev) {
        setEngineStarting(true);
        m5SoundEngine.playStarterAndBark();
        setTimeout(() => {
          setEngineStarting(false);
          setEngineOn(true);
        }, 620);
        return false;
      }
      setEngineStarting(false);
      simRef.current.boostActive = false;
      simRef.current.boostTimer = 0;
      flameEventQueueRef.current.length = 0;
      setBoostActive(false);
      setBoostTimer(0);
      setThrottle(0);
      setSpeedKmh(0);
      setRpm(0);
      setGear('P');
      m5SoundEngine.stopBoostEffect();
      m5SoundEngine.stopEngineLoop(true);
      return false;
    });
  }, []);

  const revPulseTimerRef = useRef(null);

  const enqueueExhaustFlameBurst = useCallback(
    ({ reason = 'boost', strength = 0.9, forceAllPipes = false, ignoreCooldown = false } = {}) => {
      const s = simRef.current;
      // Exhaust flames are bound strictly to the single shared BOOST toggle state
      if (!s.boostActive || !s.engineOn || s.engineStarting) return false;
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (!ignoreCooldown && nowMs - lastFlameBurstMsRef.current < 85) return false;

      lastFlameBurstMsRef.current = nowMs;
      const mode = s.driveMode;
      const strengthMult =
        mode === 'SPORT_PLUS' ? 1.12 : mode === 'SPORT' ? 0.98 : mode === 'HYBRID' ? 0.85 : 0.78;
      const finalStrength = Math.max(0.62, Math.min(1.22, strength * strengthMult));

      const useAllFour = forceAllPipes || reason === 'boost' || reason === 'shift' || Math.random() < 0.65;
      flameEventQueueRef.current.push({
        id: nowMs + Math.random(),
        reason,
        mode,
        strength: finalStrength,
        durationMs: mode === 'SPORT_PLUS' ? 165 + Math.random() * 95 : 135 + Math.random() * 75,
        pipes: useAllFour ? [0, 1, 2, 3] : Math.random() < 0.5 ? [0, 1] : [2, 3],
      });
      if (flameEventQueueRef.current.length > 10) {
        flameEventQueueRef.current.splice(0, flameEventQueueRef.current.length - 10);
      }
      return true;
    },
    []
  );

  const setDriveMode = useCallback((nextMode) => {
    setDriveModeState(nextMode);
    if (simRef.current.engineOn) {
      m5SoundEngine.playModeTransitionCue(nextMode);
    }
  }, []);

  // Dedicated ON / OFF BOOST toggle linked directly to boost overdrive & quad exhaust flames
  const activateBoost = useCallback(() => {
    if (!simRef.current.engineOn) return false;
    const nextBoostState = !simRef.current.boostActive;
    simRef.current.boostActive = nextBoostState;
    simRef.current.boostTimer = 0;
    setBoostActive(nextBoostState);
    setBoostTimer(0);

    if (nextBoostState) {
      m5SoundEngine.playBoostSurge(simRef.current.rpm, simRef.current.driveMode);
      enqueueExhaustFlameBurst({
        reason: 'boost',
        strength: 1.12,
        forceAllPipes: true,
        ignoreCooldown: true,
      });
    } else {
      flameEventQueueRef.current.length = 0;
      m5SoundEngine.stopBoostEffect();
    }
    return nextBoostState;
  }, [enqueueExhaustFlameBurst]);

  const triggerRevPulse = useCallback(() => {
    if (!simRef.current.engineOn) return;
    if (revPulseTimerRef.current) clearTimeout(revPulseTimerRef.current);
    setThrottle(0.95);
    revPulseTimerRef.current = setTimeout(() => {
      revPulseTimerRef.current = null;
      setThrottle(0);
    }, 680);
  }, []);

  const changeGear = useCallback(
    (nextGear) => {
      if (!engineOn && nextGear !== 'P') return;
      const prevGear = simRef.current.gear;
      setGear(nextGear);
      if (engineOn && prevGear !== nextGear) {
        m5SoundEngine.playGearShift({
          prevGear,
          nextGear,
          rpm: simRef.current.rpm,
          throttle: simRef.current.throttle,
          driveMode: simRef.current.driveMode,
          boostActive: simRef.current.boostActive,
        });
      }
      if (nextGear === 'P' || nextGear === 'N') {
        setGearNum(1);
      }
    },
    [engineOn]
  );

  // Synchronized turn indicator & hazard blink timer + BMW relay tick
  useEffect(() => {
    if (indicator === 'none') {
      setIndicatorBlinkOn(false);
      return undefined;
    }
    let tick = true;
    setIndicatorBlinkOn(true);
    m5SoundEngine.playIndicatorClick(true);

    const timer = setInterval(() => {
      tick = !tick;
      setIndicatorBlinkOn(tick);
      m5SoundEngine.playIndicatorClick(tick);
    }, 410);

    return () => clearInterval(timer);
  }, [indicator]);

  // Continuous lightweight drivetrain simulation loop (~30 Hz state sync)
  useEffect(() => {
    let lastTs = performance.now();
    let prevLoopThrottle = 0;
    let nextBoostBurstAtMs = 0;

    m5SoundEngine.setExhaustBurstListener(({ source, strength }) => {
      if (simRef.current.boostActive) {
        enqueueExhaustFlameBurst({ reason: source, strength, forceAllPipes: true });
      }
    });

    const interval = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      const s = simRef.current;
      const modeSpec = DRIVE_MODES.find((d) => d.id === s.driveMode) || DRIVE_MODES[2];

      let nextRpm = s.rpm;
      let nextSpeed = s.speedKmh;
      let nextGearNum = s.gearNum;

      if (s.engineStarting) {
        nextRpm = Math.min(2250, nextRpm + dt * 5200);
      } else if (!s.engineOn) {
        nextRpm = Math.max(0, nextRpm - dt * 2600);
        nextSpeed = Math.max(0, nextSpeed - dt * 45);
      } else {
        const boostFactor = s.boostActive ? 1.32 : 1.0;
        if (s.gear === 'P' || s.gear === 'N') {
          const targetRpm =
            s.throttle > 0.02
              ? modeSpec.idleRpm + s.throttle * (modeSpec.maxRpm - modeSpec.idleRpm)
              : modeSpec.idleRpm;
          const slew = s.throttle > 0.02 ? 4800 * boostFactor : 2900;
          nextRpm += Math.sign(targetRpm - nextRpm) * Math.min(Math.abs(targetRpm - nextRpm), dt * slew);
          nextSpeed = Math.max(0, nextSpeed - dt * 35);
        } else if (s.gear === 'R') {
          const targetSpeed = s.braking ? 0 : s.throttle * 48;
          const accel = s.braking ? 65 : 28 * boostFactor;
          nextSpeed += Math.sign(targetSpeed - nextSpeed) * Math.min(Math.abs(targetSpeed - nextSpeed), dt * accel);
          nextRpm = modeSpec.idleRpm + (nextSpeed / 48) * 3400 + s.throttle * 900;
        } else {
          // D / S 8-speed M Steptronic simulated road load & gear shifts
          const maxTop = s.boostActive ? 305 : 280;
          if (s.braking) {
            nextSpeed = Math.max(0, nextSpeed - dt * 78);
          } else if (s.throttle > 0.02) {
            const gain = modeSpec.accelRate * boostFactor * s.throttle * Math.max(0.28, 1 - nextSpeed / maxTop);
            nextSpeed = Math.min(maxTop, nextSpeed + gain * dt);
          } else {
            // Subtle idle creep below 7 km/h or gentle coast deceleration
            nextSpeed = nextSpeed > 7 ? Math.max(7, nextSpeed - dt * 11) : 6.5;
          }

          const shiftSpan = 34; // km/h per gear step weighted cleanly across 8 gears
          const idealGear = Math.min(8, Math.max(1, Math.floor(nextSpeed / shiftSpan) + 1));
          nextGearNum = idealGear;
          const gearBaseSpeed = (nextGearNum - 1) * shiftSpan;
          const ratioFrac = Math.max(0, Math.min(1, (nextSpeed - gearBaseSpeed) / shiftSpan));
          // In M Hybrid mode at low speed/light throttle in D, keep ICE in quiet low RPM standby while eDrive leads
          const isElectricGlide =
            s.driveMode === 'HYBRID' &&
            s.gear === 'D' &&
            nextSpeed < 36 &&
            s.throttle < 0.34 &&
            !s.boostActive;
          const targetRpm = isElectricGlide
            ? 700 + nextSpeed * 10
            : modeSpec.idleRpm +
            ratioFrac * (modeSpec.shiftRpm - modeSpec.idleRpm) +
            s.throttle * 1350 +
            (s.boostActive ? 520 : 0);
          nextRpm += (targetRpm - nextRpm) * Math.min(1, dt * (isElectricGlide ? 4.5 : 8.5));
        }

        if (s.boostActive) {
          s.batterySoc = Math.max(12, +((s.batterySoc ?? 89) - dt * 0.45).toFixed(1));
        }
      }

      const prevGearNum = s.gearNum;
      const prevRpm = s.rpm;
      const prevSpeed = s.speedKmh;
      s.rpm = nextRpm;
      s.speedKmh = nextSpeed;
      s.gearNum = nextGearNum;

      // Skip all idle React & WebAudio updates once engine is OFF and spun down to 0
      const engineStoppedAndSettled =
        !s.engineOn && !s.engineStarting && nextRpm === 0 && nextSpeed === 0 && prevRpm === 0 && prevSpeed === 0;
      if (engineStoppedAndSettled && !s.boostActive) {
        return;
      }

      // Throttle React telemetry re-renders cleanly (~10 Hz) so 30 Hz driving doesn't storm VDOM/CSS blur
      if (now - lastUiSyncAtRef.current >= 95 || nextGearNum !== prevGearNum) {
        lastUiSyncAtRef.current = now;
        const rRpm = Math.round(nextRpm);
        const rSpeed = Math.round(nextSpeed);
        const u = lastUiSnapRef.current;
        if (u.rpm !== rRpm) {
          u.rpm = rRpm;
          setRpm(rRpm);
        }
        if (u.speedKmh !== rSpeed) {
          u.speedKmh = rSpeed;
          setSpeedKmh(rSpeed);
        }
        if (u.gearNum !== nextGearNum) {
          u.gearNum = nextGearNum;
          setGearNum(nextGearNum);
        }
        if (s.boostActive && s.batterySoc !== undefined && u.batterySoc !== s.batterySoc) {
          u.batterySoc = s.batterySoc;
          setBatterySoc(s.batterySoc);
        }
      }

      if (s.engineOn && (s.gear === 'D' || s.gear === 'S') && nextGearNum !== prevGearNum) {
        m5SoundEngine.playGearShift({
          prevGear: s.gear,
          nextGear: s.gear,
          prevGearNum,
          nextGearNum,
          rpm: nextRpm,
          throttle: s.throttle,
          driveMode: s.driveMode,
          boostActive: s.boostActive,
        });
        if (s.boostActive) {
          enqueueExhaustFlameBurst({
            reason: 'shift',
            strength: 1.08,
            forceAllPipes: true,
          });
        }
      }

      // Generate continuous intermittent quad exhaust flame bursts ONLY while BOOST toggle is ON
      if (s.engineOn && !s.engineStarting && s.boostActive) {
        if (prevLoopThrottle > 0.35 && s.throttle < 0.1) {
          enqueueExhaustFlameBurst({
            reason: 'lift',
            strength: 1.12,
            forceAllPipes: true,
          });
          nextBoostBurstAtMs = now + 260;
        } else if (now >= nextBoostBurstAtMs) {
          const isAggressive = s.throttle > 0.3 || s.driveMode === 'SPORT_PLUS' || nextRpm > 2800;
          const burstStrength = isAggressive ? 0.94 + Math.random() * 0.2 : 0.74 + Math.random() * 0.18;
          enqueueExhaustFlameBurst({
            reason: 'boost',
            strength: burstStrength,
            forceAllPipes: isAggressive || Math.random() < 0.72,
          });
          // Sync subtle exhaust pop audio with intermittent boost flame pops
          if (Math.random() < (s.driveMode === 'SPORT_PLUS' ? 0.65 : 0.45)) {
            m5SoundEngine.playExhaustCrackle(burstStrength * 1.15);
          }
          nextBoostBurstAtMs = now + (isAggressive ? 220 + Math.random() * 190 : 320 + Math.random() * 240);
        }
      } else {
        nextBoostBurstAtMs = 0;
      }
      prevLoopThrottle = s.throttle;

      m5SoundEngine.updateEngine({
        rpm: nextRpm,
        throttle: s.throttle,
        boostActive: s.boostActive,
        engineOn: s.engineOn || s.engineStarting,
        driveMode: s.driveMode,
        speedKmh: nextSpeed,
        gear: s.gear,
        gearNum: nextGearNum,
        braking: s.braking,
      });
    }, 33);

    return () => {
      clearInterval(interval);
      m5SoundEngine.setExhaustBurstListener(null);
      m5SoundEngine.stopEngineLoop();
    };
  }, [enqueueExhaustFlameBurst]);

  const getTracksForPlaylist = useCallback(
    (playlistId = musicRef.current.playlistId, trackPool = tracksRef.current) => {
      return trackPool.filter((t) => trackMatchesPlaylist(t, playlistId));
    },
    []
  );

  const startTrackPlayback = useCallback((track, startSeconds = 0) => {
    setMusicError(null);
    spotifyWebPlayer.pause();
    if (spotifyRef.current?.activeSource === 'spotify') {
      spotifyRef.current.setActiveSource('local');
    }
    const playPromise = musicPlayerEngine.play(track, startSeconds);
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then((res) => {
        if (res && !res.ok && !res.aborted) {
          setMusic((prev) => ({ ...prev, isPlaying: false }));
          setMusicError(res.error || 'Unable to play selected audio track.');
        }
      });
    }
  }, []);

  // Wire real HTML5 <audio> events (duration, timeupdate, playing/pause, error, auto-advance)
  useEffect(() => {
    musicPlayerEngine.setCallbacks({
      onTimeUpdate: (timeSec) => {
        setMusic((prev) => (prev.isPlaying ? { ...prev, progress: timeSec } : prev));
      },
      onDuration: (durSec, trackId) => {
        const rounded = Math.max(1, Math.round(durSec));
        setTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, duration: rounded } : t)));
        updateTrackMetadataInIdb(trackId, { duration: rounded });
      },
      onPlayStateChange: (playing) => {
        setMusic((prev) => (prev.isPlaying === playing ? prev : { ...prev, isPlaying: playing }));
      },
      onError: (msg) => {
        setMusicError(msg || 'Audio playback error.');
        setMusic((prev) => ({ ...prev, isPlaying: false }));
      },
      onEnded: () => {
        const curMusic = musicRef.current;
        const list = getTracksForPlaylist(curMusic.playlistId, tracksRef.current);
        if (!list.length) {
          setMusic((prev) => ({ ...prev, isPlaying: false, progress: 0 }));
          return;
        }
        if (curMusic.repeat === 'one') {
          const cur = list[curMusic.trackIndex % list.length];
          setMusic((prev) => ({ ...prev, progress: 0, isPlaying: true }));
          startTrackPlayback(cur, 0);
          return;
        }
        const nextIdx = curMusic.shuffle
          ? Math.floor(Math.random() * list.length)
          : (curMusic.trackIndex + 1) % list.length;
        if (nextIdx === 0 && curMusic.repeat === 'off') {
          musicPlayerEngine.pause();
          setMusic((prev) => ({ ...prev, isPlaying: false, progress: 0 }));
          return;
        }
        const nextT = list[nextIdx];
        setMusic((prev) => ({ ...prev, trackIndex: nextIdx, progress: 0, isPlaying: true }));
        startTrackPlayback(nextT, 0);
      },
    });
  }, [getTracksForPlaylist, startTrackPlayback]);

  // Synth demo timer ONLY for offline Web Audio synth tracks without real <audio> files
  useEffect(() => {
    if (!music.isPlaying) return undefined;
    const list = getTracksForPlaylist(music.playlistId, tracks);
    const active = list[music.trackIndex % (list.length || 1)];
    if (!active || getTrackAudioUrl(active)) return undefined;

    const timer = setInterval(() => {
      const curMusic = musicRef.current;
      const curList = getTracksForPlaylist(curMusic.playlistId, tracksRef.current);
      const current = curList[curMusic.trackIndex % (curList.length || 1)];
      if (!curMusic.isPlaying || !current || getTrackAudioUrl(current)) return;

      const nextProg = curMusic.progress + 0.5;
      if (nextProg >= (current.duration || 120)) {
        if (curMusic.repeat === 'one') {
          setMusic((prev) => ({ ...prev, progress: 0 }));
          startTrackPlayback(current, 0);
          return;
        }
        const nextIdx = curMusic.shuffle
          ? Math.floor(Math.random() * curList.length)
          : (curMusic.trackIndex + 1) % curList.length;
        if (nextIdx === 0 && curMusic.repeat === 'off') {
          musicPlayerEngine.pause();
          setMusic((prev) => ({ ...prev, isPlaying: false, progress: 0 }));
          return;
        }
        setMusic((prev) => ({ ...prev, trackIndex: nextIdx, progress: 0 }));
        startTrackPlayback(curList[nextIdx], 0);
      } else {
        setMusic((prev) => ({ ...prev, progress: nextProg }));
      }
    }, 500);
    return () => clearInterval(timer);
  }, [music.isPlaying, music.playlistId, music.trackIndex, tracks, getTracksForPlaylist, startTrackPlayback]);

  const getActivePlaylistTracks = useCallback(
    () => getTracksForPlaylist(music.playlistId, tracks),
    [getTracksForPlaylist, music.playlistId, tracks]
  );

  const togglePlayMusic = useCallback(() => {
    const sp = spotifyRef.current;
    if (sp?.activeSource === 'spotify' && sp.authStatus === 'connected') {
      sp.togglePlay();
      return;
    }
    const curMusic = musicRef.current;
    const list = getTracksForPlaylist(curMusic.playlistId, tracksRef.current);
    if (!list.length) {
      setMusicError('No playable tracks in this playlist yet. Import MP3 files or switch category.');
      return;
    }
    const track = list[curMusic.trackIndex % list.length] || list[0];
    if (!curMusic.isPlaying) {
      setMusic((prev) => ({ ...prev, isPlaying: true }));
      startTrackPlayback(track, curMusic.progress);
    } else {
      musicPlayerEngine.pause();
      setMusic((prev) => ({ ...prev, isPlaying: false }));
    }
  }, [getTracksForPlaylist, startTrackPlayback]);

  const selectTrack = useCallback(
    (index) => {
      const curMusic = musicRef.current;
      const list = getTracksForPlaylist(curMusic.playlistId, tracksRef.current);
      if (!list.length) return;
      const safeIdx = ((index % list.length) + list.length) % list.length;
      const track = list[safeIdx];
      setMusic((prev) => ({ ...prev, trackIndex: safeIdx, progress: 0, isPlaying: true }));
      startTrackPlayback(track, 0);
    },
    [getTracksForPlaylist, startTrackPlayback]
  );

  const selectPlaylist = useCallback(
    (playlistId) => {
      setMusicError(null);
      const curMusic = musicRef.current;
      const nextList = getTracksForPlaylist(playlistId, tracksRef.current);
      if (curMusic.isPlaying) {
        if (nextList.length > 0) {
          setMusic((prev) => ({ ...prev, playlistId, trackIndex: 0, progress: 0, isPlaying: true }));
          startTrackPlayback(nextList[0], 0);
        } else {
          musicPlayerEngine.pause();
          setMusic((prev) => ({ ...prev, playlistId, trackIndex: 0, progress: 0, isPlaying: false }));
        }
      } else {
        musicPlayerEngine.pause();
        if (nextList[0]) {
          musicPlayerEngine.prepareTrack(nextList[0]);
        }
        setMusic((prev) => ({ ...prev, playlistId, trackIndex: 0, progress: 0 }));
      }
    },
    [getTracksForPlaylist, startTrackPlayback]
  );

  const nextTrack = useCallback(
    (dir = 1) => {
      const sp = spotifyRef.current;
      if (sp?.activeSource === 'spotify' && sp.authStatus === 'connected') {
        sp.skipTrack(dir);
        return;
      }
      const curMusic = musicRef.current;
      const list = getTracksForPlaylist(curMusic.playlistId, tracksRef.current);
      if (!list.length) return;
      const nextIdx =
        list.length === 1
          ? 0
          : curMusic.shuffle
            ? Math.floor(Math.random() * list.length)
            : (curMusic.trackIndex + dir + list.length) % list.length;
      const nextT = list[nextIdx];
      setMusicError(null);
      setMusic((prev) => ({ ...prev, trackIndex: nextIdx, progress: 0 }));
      if (curMusic.isPlaying && nextT) {
        startTrackPlayback(nextT, 0);
      } else if (nextT) {
        musicPlayerEngine.prepareTrack(nextT);
      }
    },
    [getTracksForPlaylist, startTrackPlayback]
  );

  const seekMusic = useCallback(
    (frac) => {
      const sp = spotifyRef.current;
      if (sp?.activeSource === 'spotify' && sp.authStatus === 'connected') {
        sp.seekFraction(frac);
        return;
      }
      const curMusic = musicRef.current;
      const list = getTracksForPlaylist(curMusic.playlistId, tracksRef.current);
      const track = list[curMusic.trackIndex % (list.length || 1)];
      if (!track) return;
      const elDur = musicPlayerEngine.audioEl?.duration;
      const dur = Number.isFinite(elDur) && elDur > 0 ? elDur : track.duration || 24;
      const nextSec = Math.max(0, Math.min(1, frac)) * dur;
      musicPlayerEngine.seek(nextSec);
      if (curMusic.isPlaying && !getTrackAudioUrl(track)) {
        startTrackPlayback(track, nextSec);
      }
      setMusic((prev) => ({ ...prev, progress: nextSec }));
    },
    [getTracksForPlaylist, startTrackPlayback]
  );

  const setMusicVolume = useCallback((vol) => {
    const clamped = Math.max(0, Math.min(1, vol));
    musicPlayerEngine.setMuted(false);
    musicPlayerEngine.setVolume(clamped);
    setSoundMuted(false);
    m5SoundEngine.setMuted(false);
    setMusic((prev) => ({ ...prev, volume: clamped }));
  }, []);

  // Automatically restore permanently saved MP3s & custom playlists from IndexedDB on startup
  useEffect(() => {
    let cancelled = false;
    loadMusicLibraryIdb().then(({ ok, tracks: idbTracks, customPlaylists: idbPlaylists, error }) => {
      if (cancelled) {
        idbTracks.forEach(revokeTrackObjectUrls);
        return;
      }
      setLibraryLoaded(true);
      if (!ok && error) {
        setMusicError((prev) => prev || error);
      }
      if (idbPlaylists?.length) {
        setCustomPlaylists(idbPlaylists);
      }
      if (idbTracks?.length) {
        setTracks((prev) => {
          const existingIds = new Set(prev.map((t) => t.id));
          const uniqueRestored = idbTracks.filter((t) => !existingIds.has(t.id));
          return [...uniqueRestored, ...prev];
        });
        const curPl = musicRef.current.playlistId;
        const hasMatchInCur = idbTracks.some((t) => trackMatchesPlaylist(t, curPl));
        const nextPl = hasMatchInCur ? curPl : 'all';
        const matchingList = idbTracks.filter((t) => trackMatchesPlaylist(t, nextPl));
        if (matchingList[0] && !musicRef.current.isPlaying) {
          musicPlayerEngine.prepareTrack(matchingList[0]);
        }
        if (!hasMatchInCur) {
          setMusic((prev) => ({ ...prev, playlistId: 'all', trackIndex: 0, progress: 0 }));
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const addLocalAudioFiles = useCallback(
    async (fileList, targetPlaylistId = 'bollywood-hits') => {
      if (!fileList || !fileList.length) return;
      const allCats = [...MUSIC_PLAYLISTS, ...customPlaylists];
      const category = allCats.find((p) => p.id === targetPlaylistId) || MUSIC_PLAYLISTS[1];
      const assignId =
        targetPlaylistId === 'all' || targetPlaylistId === 'synth-demos'
          ? 'bollywood-hits'
          : targetPlaylistId;

      const rawList = Array.from(fileList);
      const validFiles = [];
      const skippedNames = [];
      for (const file of rawList) {
        const isAudioMime = file.type?.startsWith('audio/');
        const hasAudioExt = /\.(mp3|wav|ogg|m4a|flac|aac|opus|webm)$/i.test(file.name || '');
        if (!file.size || (!isAudioMime && !hasAudioExt)) {
          skippedNames.push(file.name || 'unknown');
        } else {
          validFiles.push(file);
        }
      }

      if (!validFiles.length) {
        setMusicError(
          'No playable audio files selected. Choose non-empty MP3, WAV, OGG, M4A, or FLAC files.'
        );
        return;
      }

      const added = [];
      const storageErrors = [];
      const baseTs = Date.now();

      for (let idx = 0; idx < validFiles.length; idx++) {
        const file = validFiles[idx];
        const meta = await extractLocalAudioMetadata(file);
        const trackId = `local-${baseTs}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
        const record = {
          id: trackId,
          audioBlob: file,
          artworkBlob: meta.artworkBlob || null,
          mimeType: file.type || 'audio/mpeg',
          fileName: file.name || `${meta.title}.mp3`,
          fileSize: file.size || 0,
          title: meta.title,
          artist: meta.artist,
          album: meta.album,
          duration: meta.duration || 180,
          playlistId: assignId,
          playlistIds: [assignId],
          accentHex: category.accentHex || '#ff6a2b',
          secondaryHex: category.secondaryHex || '#3b1106',
          uploadedAt: baseTs + idx,
        };

        const saveRes = await saveLocalTrackToIdb(record);
        if (!saveRes.ok && saveRes.error) {
          storageErrors.push(saveRes.error);
        }

        // Hydrate from stored record (uses permanent Blob if saved, or runtime Blob fallback)
        const hydrated = hydrateStoredTrack(record);
        if (!hydrated.artworkUrl && meta.artworkUrl) {
          hydrated.artworkUrl = meta.artworkUrl;
        } else if (meta.artworkUrl && meta.artworkUrl !== hydrated.artworkUrl) {
          try {
            URL.revokeObjectURL(meta.artworkUrl);
          } catch {
            // ignore
          }
        }
        added.push(hydrated);
      }

      if (storageErrors.length) {
        setMusicError(`Storage warning: ${storageErrors[0]}`);
      } else if (skippedNames.length) {
        setMusicError(`Skipped unsupported/empty file(s): ${skippedNames.join(', ')}`);
      } else {
        setMusicError(null);
      }

      setTracks((prev) => [...added, ...prev]);
      setMusic((prev) => ({
        ...prev,
        playlistId: assignId,
        trackIndex: 0,
        progress: 0,
        isPlaying: true,
      }));
      startTrackPlayback(added[0], 0);
    },
    [customPlaylists, startTrackPlayback]
  );

  const removeLocalTrack = useCallback(
    async (trackId) => {
      const target = tracksRef.current.find((t) => t.id === trackId);
      if (!target || target.isSynthDemo) return { ok: false };

      const curMusic = musicRef.current;
      const curList = getTracksForPlaylist(curMusic.playlistId, tracksRef.current);
      const activeTrack = curList[curMusic.trackIndex % (curList.length || 1)];
      if (activeTrack?.id === trackId) {
        musicPlayerEngine.pause();
        setMusic((prev) => ({ ...prev, isPlaying: false, progress: 0, trackIndex: 0 }));
      }

      revokeTrackObjectUrls(target);
      const res = await deleteLocalTrackFromIdb(trackId);
      if (!res.ok && res.error) {
        setMusicError(res.error);
      }
      setTracks((prev) => prev.filter((t) => t.id !== trackId));
      return res;
    },
    [getTracksForPlaylist]
  );

  const assignTrackToPlaylist = useCallback(async (trackId, playlistId, toggle = true) => {
    const target = tracksRef.current.find((t) => t.id === trackId);
    if (!target || target.isSynthDemo || !playlistId || playlistId === 'all' || playlistId === 'synth-demos') {
      return;
    }
    const existing = normalizePlaylistIds(target);
    let nextIds;
    if (toggle && existing.includes(playlistId)) {
      nextIds = existing.filter((id) => id !== playlistId);
      if (!nextIds.length) nextIds = ['bollywood-hits'];
    } else {
      nextIds = Array.from(new Set([playlistId, ...existing]));
    }
    setTracks((prev) =>
      prev.map((t) =>
        t.id === trackId ? { ...t, playlistIds: nextIds, playlistId: nextIds[0] } : t
      )
    );
    const res = await updateTrackMetadataInIdb(trackId, {
      playlistIds: nextIds,
      playlistId: nextIds[0],
    });
    if (!res.ok && res.error) {
      setMusicError(res.error);
    }
  }, []);

  const createCustomPlaylist = useCallback(async (rawLabel) => {
    const label = String(rawLabel || '').trim();
    if (!label) {
      return { ok: false, error: 'Enter a playlist name.' };
    }
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const palette = ['#1c69d4', '#e22718', '#00b8d9', '#9b4dff', '#18c964', '#ff7315'];
    const accentHex = palette[customPlaylists.length % palette.length];
    const pl = {
      id,
      label: label.slice(0, 32),
      accentHex,
      secondaryHex: '#0a1426',
      createdAt: Date.now(),
      isCustom: true,
    };
    const res = await saveCustomPlaylistToIdb(pl);
    if (!res.ok) {
      setMusicError(res.error || 'Could not save playlist.');
      return { ok: false, error: res.error };
    }
    setCustomPlaylists((prev) => [...prev, pl]);
    return { ok: true, playlist: pl };
  }, [customPlaylists.length]);

  const deleteCustomPlaylist = useCallback(async (playlistId) => {
    const res = await deleteCustomPlaylistFromIdb(playlistId);
    if (!res.ok && res.error) {
      setMusicError(res.error);
      return res;
    }
    setCustomPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
    // Reassign tracks that were only in this custom playlist safely back to bollywood-hits
    const updatedTracks = [];
    for (const t of tracksRef.current) {
      if (!t.isSynthDemo && normalizePlaylistIds(t).includes(playlistId)) {
        let nextIds = normalizePlaylistIds(t).filter((id) => id !== playlistId);
        if (!nextIds.length) nextIds = ['bollywood-hits'];
        updatedTracks.push({ id: t.id, playlistIds: nextIds, playlistId: nextIds[0] });
        updateTrackMetadataInIdb(t.id, { playlistIds: nextIds, playlistId: nextIds[0] });
      }
    }
    if (updatedTracks.length) {
      const map = new Map(updatedTracks.map((u) => [u.id, u]));
      setTracks((prev) => prev.map((t) => (map.has(t.id) ? { ...t, ...map.get(t.id) } : t)));
    }
    if (musicRef.current.playlistId === playlistId) {
      setMusic((prev) => ({ ...prev, playlistId: 'all', trackIndex: 0, progress: 0 }));
    }
    return { ok: true };
  }, []);

  const enrichSpotifyPlaylistEntry = useCallback((entryId, canonicalUrl, customTitle = '') => {
    fetchSpotifyOEmbedMetadata(canonicalUrl).then((meta) => {
      setSpotifyLinks((prev) => {
        const next = prev.map((item) => {
          if (item.id !== entryId) return item;
          const activeCustom = String(customTitle || item.customTitle || '').trim();
          return {
            ...item,
            title: activeCustom || (meta.ok && meta.title ? meta.title : item.title),
            oembedTitle: meta.ok ? meta.title : item.oembedTitle || null,
            thumbnailUrl: meta.ok && meta.thumbnailUrl ? meta.thumbnailUrl : item.thumbnailUrl || null,
            providerName: meta.ok ? meta.providerName : item.providerName || 'Spotify',
            providerUrl: meta.ok ? meta.providerUrl : item.providerUrl || 'https://open.spotify.com',
            metadataStatus: meta.ok ? 'ready' : 'unavailable',
            metadataNote: meta.ok
              ? 'Artwork & title via Spotify oEmbed · Plays externally on Spotify'
              : meta.error || 'Metadata temporarily unavailable · Playlist link preserved & opens in Spotify',
          };
        });
        persistSpotifyPlaylists(next);
        return next;
      });
    });
  }, []);

  // Restore any missing playlists from IndexedDB backup automatically on startup
  useEffect(() => {
    let cancelled = false;
    loadSpotifyPlaylistsIdb().then((idbList) => {
      if (cancelled || !idbList.length) return;
      setSpotifyLinks((prev) => {
        const existingKeys = new Set(prev.map((p) => p.playlistId || p.url));
        const restored = idbList.filter((x) => !existingKeys.has(x.playlistId || x.url));
        if (!restored.length) return prev;
        const merged = [...prev, ...restored];
        persistSpotifyPlaylists(merged);
        return merged;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const addSpotifyPlaylistLink = useCallback(
    async (title, url, categoryId = 'bollywood-hits') => {
      const parsed = parseSpotifyPlaylistUrl(url);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      const customTitle = String(title || '').trim();
      const assignCategory =
        categoryId === 'all' || categoryId === 'synth-demos' ? 'bollywood-hits' : categoryId;

      let targetId = `sp-${parsed.playlistId}-${Date.now()}`;
      let reimported = false;

      setSpotifyLinks((prev) => {
        const existing = prev.find(
          (x) => x.playlistId === parsed.playlistId || x.url === parsed.canonicalUrl
        );
        let next;
        if (existing) {
          reimported = true;
          targetId = existing.id;
          const updatedEntry = {
            ...existing,
            customTitle: customTitle || existing.customTitle || '',
            title:
              customTitle ||
              existing.oembedTitle ||
              existing.title ||
              `Spotify Playlist (${parsed.playlistId.slice(0, 8)}…)`,
            url: parsed.canonicalUrl,
            categoryId: assignCategory,
            metadataStatus: 'loading',
            metadataNote: 'Re-importing & checking official Spotify oEmbed metadata…',
            addedAt: Date.now(),
          };
          next = [updatedEntry, ...prev.filter((x) => x.id !== existing.id)];
        } else {
          const initialEntry = {
            id: targetId,
            playlistId: parsed.playlistId,
            customTitle,
            title: customTitle || `Spotify Playlist (${parsed.playlistId.slice(0, 8)}…)`,
            oembedTitle: null,
            url: parsed.canonicalUrl,
            categoryId: assignCategory,
            thumbnailUrl: null,
            providerName: 'Spotify',
            providerUrl: 'https://open.spotify.com',
            metadataStatus: 'loading',
            metadataNote: 'Fetching official Spotify oEmbed metadata…',
            addedAt: Date.now(),
          };
          next = [initialEntry, ...prev];
        }
        persistSpotifyPlaylists(next);
        return next;
      });

      enrichSpotifyPlaylistEntry(targetId, parsed.canonicalUrl, customTitle);
      return {
        ok: true,
        reimported,
        playlistId: parsed.playlistId,
        canonicalUrl: parsed.canonicalUrl,
      };
    },
    [enrichSpotifyPlaylistEntry]
  );

  const refreshSpotifyPlaylistMetadata = useCallback(
    (id) => {
      const target = spotifyLinks.find((x) => x.id === id);
      if (!target) return;
      setSpotifyLinks((prev) => {
        const next = prev.map((x) =>
          x.id === id
            ? {
              ...x,
              metadataStatus: 'loading',
              metadataNote: 'Refreshing Spotify oEmbed metadata…',
            }
            : x
        );
        persistSpotifyPlaylists(next);
        return next;
      });
      enrichSpotifyPlaylistEntry(target.id, target.url, target.customTitle);
    },
    [spotifyLinks, enrichSpotifyPlaylistEntry]
  );

  const updateSpotifyPlaylist = useCallback((id, patch) => {
    setSpotifyLinks((prev) => {
      const next = prev.map((item) => {
        if (item.id !== id) return item;
        const nextCustom =
          patch.customTitle !== undefined ? String(patch.customTitle).trim() : item.customTitle;
        return {
          ...item,
          ...patch,
          customTitle: nextCustom,
          title:
            patch.title !== undefined
              ? String(patch.title).trim() || item.oembedTitle || item.title
              : nextCustom || item.oembedTitle || item.title,
        };
      });
      persistSpotifyPlaylists(next);
      return next;
    });
  }, []);

  const removeSpotifyPlaylistLink = useCallback((id) => {
    setSpotifyLinks((prev) => {
      const next = prev.filter((x) => x.id !== id);
      persistSpotifyPlaylists(next);
      return next;
    });
  }, []);

  const clearSpotifyPlaylists = useCallback(() => {
    setSpotifyLinks([]);
    persistSpotifyPlaylists([]);
  }, []);

  const toggleMuteAll = useCallback(() => {
    setSoundMuted((prev) => {
      const next = !prev;
      m5SoundEngine.setMuted(next);
      musicPlayerEngine.setMuted(next);
      return next;
    });
  }, []);

  useEffect(() => {
    musicPlayerEngine.setVolume(musicRef.current.volume);
    const list = getTracksForPlaylist(musicRef.current.playlistId, tracksRef.current);
    if (list[0]) {
      musicPlayerEngine.prepareTrack(list[0]);
    }
    return () => {
      musicPlayerEngine.dispose();
      tracksRef.current.forEach(revokeTrackObjectUrls);
      m5SoundEngine.stopEngineLoop();
    };
  }, [getTracksForPlaylist]);

  return {
    cameraMode,
    setCameraMode,
    activeSeat,
    setActiveSeat,
    doors,
    toggleDoor,
    setAllDoors,
    windows,
    setWindowLevel,
    hoveredDoor,
    setHoveredDoor,
    compartments,
    toggleCompartment,
    setCompartment,
    hoveredCompartment,
    setHoveredCompartment,
    engineOn,
    engineStarting,
    toggleEngine,
    headlightMode,
    setHeadlightMode,
    indicator,
    setIndicator,
    indicatorBlinkOn,
    braking,
    setBraking,
    interiorDomeLight,
    setInteriorDomeLight,
    wipersOn,
    setWipersOn,
    driveMode,
    setDriveMode,
    gear,
    gearNum,
    changeGear,
    throttle,
    setThrottle,
    triggerRevPulse,
    boostActive,
    boostTimer,
    activateBoost,
    rpm,
    speedKmh,
    batterySoc,
    soundMuted,
    toggleMuteAll,
    toggleBoost: activateBoost,
    flameEventQueueRef,
    liveRef: simRef,
    infotainmentTab,
    setInfotainmentTab,
    tracks,
    customPlaylists,
    libraryLoaded,
    music,
    acousticStatus,
    setAcousticStatus,
    spotify,
    musicError,
    clearMusicError: () => setMusicError(null),
    setMusic,
    spotifyLinks,
    addSpotifyPlaylistLink,
    refreshSpotifyPlaylistMetadata,
    updateSpotifyPlaylist,
    removeSpotifyPlaylistLink,
    clearSpotifyPlaylists,
    activePlaylistTracks: getActivePlaylistTracks(),
    togglePlayMusic,
    selectTrack,
    selectPlaylist,
    nextTrack,
    seekMusic,
    setMusicVolume,
    addLocalAudioFiles,
    removeLocalTrack,
    assignTrackToPlaylist,
    createCustomPlaylist,
    deleteCustomPlaylist,
    onSelectAmbientLighting,
    onUpdateAmbient,
    ambientDrawerTrigger,
    onOpenInfotainmentAmbient: () => setAmbientDrawerTrigger((c) => c + 1),
  };
}
