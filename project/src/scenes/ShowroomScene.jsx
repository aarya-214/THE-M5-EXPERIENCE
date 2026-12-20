import { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CAMERA_PRESETS } from '../data/vehicleManifest';
import ShowroomEnvironment from '../components/showroom/ShowroomEnvironment';
import CameraRig from '../components/showroom/CameraRig';
import BmwM5Model from '../components/vehicle/BmwM5Model';
import { ModelErrorBoundary } from '../components/ui/ErrorFallback';
import {
  markSceneActive,
  markShadowDirty,
  notifyPerfMetrics,
  perfStateRef,
  resetAdaptiveQualityForPreset,
  stepAdaptiveGpuMetrics,
} from '../systems/performance/gpuPerformanceManager';

const INITIAL_CAMERA = CAMERA_PRESETS[0];

/**
 * Inside-Canvas Intel UHD GPU Controller:
 * - Disables redundant per-frame directional shadow map re-renders (`autoUpdate = false`)
 * - Adapts WebGL pixel ratio smoothly to hold >= 30 FPS (targeting 45+ FPS)
 * - Switches R3F frameloop to `'demand'` after 1.6s of full stillness & wakes immediately on input
 */
function AdaptiveGpuController({ quality, sim, activePreset, presetTrigger, seatTrigger, studioThemeId, customization }) {
  const { gl, camera, setFrameloop, invalidate, frameloop } = useThree();
  const prevCamPosRef = useRef(new THREE.Vector3());
  const prevCamQuatRef = useRef(new THREE.Quaternion());
  const activeKeyRef = useRef('');

  useEffect(() => {
    resetAdaptiveQualityForPreset(quality);
    if (gl?.shadowMap) {
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.needsUpdate = true;
    }
    markShadowDirty();
    markSceneActive();
    setFrameloop('always');
    invalidate();
  }, [quality, gl, setFrameloop, invalidate]);

  useEffect(() => {
    markShadowDirty();
    markSceneActive();
    setFrameloop('always');
    invalidate();
  }, [activePreset, presetTrigger, seatTrigger, studioThemeId, customization, setFrameloop, invalidate]);

  useEffect(() => {
    const wake = () => {
      markSceneActive();
      setFrameloop('always');
      invalidate();
    };
    const dom = gl?.domElement;
    dom?.addEventListener('pointerdown', wake, { passive: true });
    dom?.addEventListener('pointermove', wake, { passive: true });
    dom?.addEventListener('wheel', wake, { passive: true });
    window.addEventListener('keydown', wake, { passive: true });
    return () => {
      dom?.removeEventListener('pointerdown', wake);
      dom?.removeEventListener('pointermove', wake);
      dom?.removeEventListener('wheel', wake);
      window.removeEventListener('keydown', wake);
    };
  }, [gl, setFrameloop, invalidate]);

  useFrame((_, delta) => {
    const pState = perfStateRef.current;
    pState.engineOn = Boolean(sim?.engineOn || sim?.engineStarting);

    // Trigger shadow map refresh strictly when scene geometry/doors/compartments changed
    if (pState.shadowDirty && gl?.shadowMap) {
      gl.shadowMap.needsUpdate = true;
      pState.shadowDirty = false;
    }

    stepAdaptiveGpuMetrics({
      delta,
      camera,
      gl,
      quality,
      isSeated: Boolean(sim?.activeSeat),
    });

    // Wake / detect active state vs true idle
    const liveKey = sim
      ? `${sim.engineOn ? 1 : 0}|${sim.engineStarting ? 1 : 0}|${sim.boostActive ? 1 : 0}|${sim.wipersOn ? 1 : 0}|${sim.braking ? 1 : 0}|${sim.indicator}|${sim.headlightMode}|${sim.doors?.lf ? 1 : 0}${sim.doors?.rf ? 1 : 0}${sim.doors?.lr ? 1 : 0}${sim.doors?.rr ? 1 : 0}|${sim.compartments?.hood ? 1 : 0}${sim.compartments?.boot ? 1 : 0}|${sim.windows?.lf ?? 0}|${sim.cameraMode}|${sim.hoveredDoor || ''}|${sim.hoveredCompartment || ''}|${sim.music?.isPlaying ? 1 : 0}`
      : '';
    if (liveKey !== activeKeyRef.current) {
      activeKeyRef.current = liveKey;
      markSceneActive();
      if (frameloop !== 'always') {
        setFrameloop('always');
      }
      return;
    }

    const camMoved =
      camera.position.distanceToSquared(prevCamPosRef.current) > 1e-6 ||
      Math.abs(camera.quaternion.dot(prevCamQuatRef.current)) < 0.999995;

    if (camMoved) {
      prevCamPosRef.current.copy(camera.position);
      prevCamQuatRef.current.copy(camera.quaternion);
      markSceneActive();
      if (frameloop !== 'always') setFrameloop('always');
      return;
    }

    const continuousActive = Boolean(
      sim?.engineOn ||
        sim?.engineStarting ||
        sim?.boostActive ||
        sim?.wipersOn ||
        (sim?.indicator && sim.indicator !== 'none') ||
        sim?.cameraMode === 'free' ||
        pState.shadowDirty
    );

    if (continuousActive) {
      markSceneActive();
      if (frameloop !== 'always') setFrameloop('always');
      return;
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!pState.idle && nowMs - pState.lastActivityMs > 900) {
      pState.idle = true;
      notifyPerfMetrics();
      setFrameloop('demand');
    }
  });

  return null;
}

export default function ShowroomScene({
  quality,
  studioThemeId,
  customization,
  sim,
  activePreset,
  presetTrigger,
  seatTrigger,
  modelReady,
  onModelReady,
  onError,
  reloadKey,
}) {
  return (
    <Canvas
      className="showroom-canvas"
      shadows={quality.shadowsEnabled ? (quality.id === 'eco' ? 'basic' : 'percentage') : false}
      dpr={quality.dpr}
      camera={{
        position: INITIAL_CAMERA.position,
        fov: 36,
        near: 0.1,
        far: 80,
      }}
      gl={{
        antialias: quality.id !== 'eco',
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: studioThemeId === 'light' ? 1.02 : 1.08,
      }}
      onCreated={({ gl }) => {
        gl.shadowMap.autoUpdate = false;
        gl.shadowMap.needsUpdate = true;
        gl.domElement.addEventListener('webglcontextlost', (event) => {
          event.preventDefault();
          onError?.(new Error('WebGL context lost. Try lowering GPU quality to Eco.'));
        });
      }}
    >
      <AdaptiveGpuController
        quality={quality}
        sim={sim}
        activePreset={activePreset}
        presetTrigger={presetTrigger}
        seatTrigger={seatTrigger}
        studioThemeId={studioThemeId}
        customization={customization}
      />

      <ShowroomEnvironment
        quality={quality}
        modelReady={modelReady}
        studioThemeId={studioThemeId}
      />

      <ModelErrorBoundary key={reloadKey} onError={onError}>
        <Suspense fallback={null}>
          <BmwM5Model
            customization={customization}
            sim={sim}
            studioThemeId={studioThemeId}
            qualityId={quality?.id || 'balanced'}
            onModelReady={onModelReady}
          />
        </Suspense>
      </ModelErrorBoundary>

      <CameraRig
        activePreset={activePreset}
        presetTrigger={presetTrigger}
        cameraMode={sim?.cameraMode || 'orbit'}
        activeSeat={sim?.activeSeat || null}
        seatTrigger={seatTrigger}
        doors={sim?.doors || {}}
      />
    </Canvas>
  );
}

