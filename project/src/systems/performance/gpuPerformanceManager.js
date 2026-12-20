/**
 * Central Intel UHD / Integrated GPU Performance & Adaptive Quality Controller.
 * Targets >= 30 FPS minimum (45–60 FPS ideal) by coordinating:
 * - Adaptive DPR scaling without recreating the WebGL context
 * - Cached Directional Shadow Map updates (only re-rendered on scene/door/hood motion)
 * - Tiered reflection/mirror cadence & particle/point-light throttling under high GPU load
 * - Camera proximity awareness (interior vs close vs exterior) to cull unneeded interior/mirror GPU passes
 * - Live telemetry snapshot on `window.__M5_PERF__` for diagnostics & verification
 */

export const perfStateRef = {
  current: {
    fps: 60,
    frameMs: 16.7,
    tier: 0, // 0 = Full Selected Quality | 1 = Tuned Load | 2 = Heavy Load Protection
    dprScale: 1.0,
    effectiveDpr: 1.0,
    baseDprMax: 1.0,
    shadowDirty: true,
    isInteriorOrClose: false,
    camDistToCenter: 5.2,
    engineOn: false,
    qualityId: 'balanced',
    idle: false,
    lastActivityMs: 0,
    lastTickMs: 0,
    warmupFrames: 12,
    sampleFrames: 0,
    sampleAccumSec: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    programs: 0,
  },
};

const listeners = new Set();

export function subscribePerfMetrics(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function notifyPerfMetrics() {
  const s = perfStateRef.current;
  const snap = {
    fps: Math.round(s.fps),
    frameMs: Number(s.frameMs.toFixed(1)),
    tier: s.tier,
    dprScale: Number(s.dprScale.toFixed(2)),
    effectiveDpr: Number(s.effectiveDpr.toFixed(2)),
    drawCalls: s.drawCalls,
    triangles: s.triangles,
  };
  if (typeof window !== 'undefined') {
    window.__M5_PERF__ = {
      ...snap,
      geometries: s.geometries,
      textures: s.textures,
      programs: s.programs,
      qualityId: s.qualityId,
      isInteriorOrClose: s.isInteriorOrClose,
      idle: s.idle,
    };
  }
  for (const cb of listeners) {
    try {
      cb(snap);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function markShadowDirty() {
  perfStateRef.current.shadowDirty = true;
}

export function markSceneActive() {
  perfStateRef.current.lastActivityMs =
    typeof performance !== 'undefined' ? performance.now() : Date.now();
  perfStateRef.current.idle = false;
}

export function computeTargetPixelRatio(quality, dprScale = 1.0) {
  const deviceDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const [minDpr, maxDpr] = Array.isArray(quality?.dpr) ? quality.dpr : [0.8, 1.0];
  const clampedBase = Math.min(deviceDpr, maxDpr);
  const scaled = clampedBase * dprScale;
  return Math.max(0.65, Math.min(maxDpr, Math.max(minDpr * 0.85, scaled)));
}

export function resetAdaptiveQualityForPreset(quality) {
  const s = perfStateRef.current;
  s.qualityId = quality?.id || 'balanced';
  s.baseDprMax = Array.isArray(quality?.dpr) ? quality.dpr[1] : 1.0;
  s.tier = s.qualityId === 'eco' ? 1 : 0;
  s.dprScale = s.qualityId === 'eco' ? 0.88 : 1.0;
  s.shadowDirty = true;
  s.warmupFrames = 12;
  s.sampleFrames = 0;
  s.sampleAccumSec = 0;
}

/**
 * Updates rolling FPS, adapts `dprScale` and `tier`, and syncs WebGL renderer info.
 * Called once per rendered frame inside Canvas without triggering React re-renders.
 */
export function stepAdaptiveGpuMetrics({ delta, camera, gl, quality, isSeated }) {
  const s = perfStateRef.current;
  const dt = Math.min(Math.max(delta, 0.001), 0.25);

  if (camera?.position) {
    const px = camera.position.x;
    const py = camera.position.y;
    const pz = camera.position.z;
    const dist = Math.hypot(px, py - 0.9, pz);
    s.camDistToCenter = dist;
    s.isInteriorOrClose = Boolean(
      isSeated ||
        (Math.abs(px) < 1.15 && pz > -1.35 && pz < 1.05 && py > 0.45 && py < 1.48) ||
        dist < 2.15
    );
  }

  // Skip initial WebGL shader compilation frames from skewing steady-state FPS
  if (s.warmupFrames > 0) {
    s.warmupFrames -= 1;
    if (gl) {
      s.drawCalls = gl.info?.render?.calls ?? 0;
      s.triangles = gl.info?.render?.triangles ?? 0;
      s.geometries = gl.info?.memory?.geometries ?? 0;
      s.textures = gl.info?.memory?.textures ?? 0;
      s.programs = gl.info?.programs?.length ?? 0;
      s.effectiveDpr = gl.getPixelRatio();
    }
    notifyPerfMetrics();
    return;
  }

  // Ignore abnormal single-frame wake/focus gaps (>120ms)
  if (dt > 0.12) {
    return;
  }

  s.sampleFrames += 1;
  s.sampleAccumSec += dt;

  // Evaluate FPS every ~0.65s window so sudden micro-hitches don't thrash DPR
  if (s.sampleAccumSec >= 0.65) {
    const instFps = s.sampleFrames / s.sampleAccumSec;
    s.fps = s.fps * 0.35 + instFps * 0.65;
    s.frameMs = 1000 / Math.max(1, s.fps);
    s.sampleFrames = 0;
    s.sampleAccumSec = 0;

    let changedDpr = false;
    if (s.fps < 31) {
      if (s.tier < 2) s.tier += 1;
      const nextScale = Math.max(0.72, s.dprScale - 0.1);
      if (Math.abs(nextScale - s.dprScale) > 0.01) {
        s.dprScale = nextScale;
        changedDpr = true;
      }
    } else if (s.fps < 38 && s.tier === 0 && s.qualityId !== 'high') {
      s.tier = 1;
    } else if (s.fps >= 46) {
      if (s.dprScale < 1.0) {
        s.dprScale = Math.min(1.0, s.dprScale + 0.06);
        changedDpr = true;
      }
      if (s.tier > (s.qualityId === 'eco' ? 1 : 0)) {
        s.tier -= 1;
      }
    }

    if (gl) {
      const targetDpr = computeTargetPixelRatio(quality, s.dprScale);
      if (changedDpr || Math.abs(gl.getPixelRatio() - targetDpr) > 0.03) {
        gl.setPixelRatio(targetDpr);
      }
      s.effectiveDpr = gl.getPixelRatio();
      s.drawCalls = gl.info?.render?.calls ?? 0;
      s.triangles = gl.info?.render?.triangles ?? 0;
      s.geometries = gl.info?.memory?.geometries ?? 0;
      s.textures = gl.info?.memory?.textures ?? 0;
      s.programs = gl.info?.programs?.length ?? 0;
    }

    notifyPerfMetrics();
  }
}
