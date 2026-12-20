import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { computeSpotifyAcousticVolumeScale } from '../../systems/audio/cabinSpatialAudio';
import { m5SoundEngine } from '../../systems/audio/m5SoundEngine';
import { musicPlayerEngine } from '../../systems/audio/musicPlayerEngine';
import { spotifyWebPlayer } from '../../systems/audio/spotifyWebPlayer';
import { DOOR_SPECS } from '../../systems/vehicle/doorSplitter';

/**
 * Connects the active R3F Three.js Camera, animated 4-door pivots, and window positions
 * to:
 * 1) Local MP3 Harman Kardon Web Audio spatialization & enclosure pipeline (`musicPlayerEngine`).
 * 2) Official Spotify Web Playback SDK distance/enclosure master volume scaling (`player.setVolume` only;
 *    never captures, filters, or processes Spotify's protected audio stream).
 */
export default function SpatialCabinAudioSync({ sim, doorPivots }) {
  const { camera } = useThree();
  const posRef = useRef(new THREE.Vector3());
  const fwdRef = useRef(new THREE.Vector3());
  const upRef = useRef(new THREE.Vector3());
  const lastModeRef = useRef('');
  const accumDtRef = useRef(0);

  useFrame((_, delta) => {
    if (!camera || !sim) return;
    accumDtRef.current += delta;
    // Throttle acoustic geometry polling to ~15 Hz to spare CPU/WebAudio parameter churn
    if (accumDtRef.current < 0.066) return;
    accumDtRef.current = 0;

    camera.getWorldPosition(posRef.current);
    camera.getWorldDirection(fwdRef.current);
    upRef.current.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

    const doorOpenFractions = {};
    for (const id of ['lf', 'rf', 'lr', 'rr']) {
      const pivot = doorPivots?.[id];
      const maxAngle = Math.abs(DOOR_SPECS[id].openAngle) || 0.94;
      if (pivot) {
        doorOpenFractions[id] = Math.min(1, Math.abs(pivot.rotation.y) / maxAngle);
      } else {
        doorOpenFractions[id] = sim.doors?.[id] ? 1 : 0;
      }
    }

    const spatialInput = {
      listenerPos: [posRef.current.x, posRef.current.y, posRef.current.z],
      listenerForward: [fwdRef.current.x, fwdRef.current.y, fwdRef.current.z],
      listenerUp: [upRef.current.x, upRef.current.y, upRef.current.z],
      activeSeat: sim.activeSeat || null,
      doors: sim.doors,
      doorOpenFractions,
      windows: sim.windows,
    };

    const mp3Snap = musicPlayerEngine.updateSpatialScene(spatialInput);

    const isSpotifyActive =
      sim.spotify?.activeSource === 'spotify' && sim.spotify?.authStatus === 'connected';
    let activeSnap = mp3Snap;

    if (isSpotifyActive) {
      const spSnap = computeSpotifyAcousticVolumeScale(spatialInput);
      spotifyWebPlayer.setSpatialVolumeScale(spSnap.volumeScale);
      activeSnap = spSnap;
    } else if (spotifyWebPlayer.spatialScale < 0.999) {
      spotifyWebPlayer.setSpatialVolumeScale(1.0);
    }

    const acousticSnap = activeSnap || computeSpotifyAcousticVolumeScale(spatialInput);
    m5SoundEngine.updateAcoustics({
      listenerPos: spatialInput.listenerPos,
      listenerForward: spatialInput.listenerForward,
      listenerUp: spatialInput.listenerUp,
      insideFactor: acousticSnap.insideFactor,
      hoodOpen: Boolean(sim.compartments?.hood),
      openAperture: acousticSnap.totalAperture ?? 0,
      distToCar: acousticSnap.distToCar,
    });

    if (activeSnap) {
      const stateKey = `${activeSnap.statusMode}:${activeSnap.openDoorCount}:${activeSnap.openWindowCount || 0}`;
      if (stateKey !== lastModeRef.current) {
        lastModeRef.current = stateKey;
        sim.setAcousticStatus?.({
          mode: activeSnap.statusMode,
          openDoorCount: activeSnap.openDoorCount,
          distToCar: Number(activeSnap.distToCar.toFixed(1)),
        });
      }
    }
  });

  return null;
}
