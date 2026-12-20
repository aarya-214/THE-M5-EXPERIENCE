import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { perfStateRef } from '../../systems/performance/gpuPerformanceManager';

const MIRROR_IDS = ['interior', 'left', 'right'];

function getMirrorResolution(qualityId, mirrorId) {
  const isRvm = mirrorId === 'interior';
  if (qualityId === 'high') {
    return isRvm ? [320, 108] : [208, 144];
  }
  if (qualityId === 'eco') {
    return isRvm ? [144, 48] : [96, 68];
  }
  return isRvm ? [192, 64] : [128, 96];
}

/**
 * Renders live rear-facing 3D reflections into offscreen render targets for all three mirrors
 * (Interior Rear-View Mirror + Door-Mounted Left & Right Side Mirrors).
 * - Automatically suspends offscreen passes when exterior camera is far from mirrors
 * - Skips off-screen/out-of-frustum mirrors and throttles cadence under Intel UHD GPU pressure
 */
export default function LiveMirrorRenderer({
  mirrorRig = null,
  qualityId = 'balanced',
  studioThemeId = 'dark',
}) {
  const frameCounterRef = useRef(0);
  const mirrorRoundRobinRef = useRef(0);
  const projScreenMatRef = useRef(new THREE.Matrix4());
  const frustumRef = useRef(new THREE.Frustum());
  const tmpMirrorWorldRef = useRef(new THREE.Vector3());

  const mirrorResources = useMemo(() => {
    if (!mirrorRig?.mirrors) return null;
    const resources = {};

    for (const id of MIRROR_IDS) {
      const mInfo = mirrorRig.mirrors[id];
      if (!mInfo) continue;

      const [w, h] = getMirrorResolution(qualityId, id);
      const rt = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: true,
        stencilBuffer: false,
      });
      rt.texture.generateMipmaps = false;

      const cam = new THREE.PerspectiveCamera(mInfo.fov, mInfo.aspect, 0.08, 45);
      resources[id] = {
        id,
        info: mInfo,
        rt,
        cam,
        worldPos: new THREE.Vector3(),
        worldTarget: new THREE.Vector3(),
        initialRendered: false,
      };
    }
    return resources;
  }, [mirrorRig, qualityId]);

  useEffect(() => {
    if (!mirrorResources) return undefined;
    for (const res of Object.values(mirrorResources)) {
      const mat = res.info.material;
      mat.map = res.rt.texture;
      mat.emissiveMap = res.rt.texture;
      mat.emissiveIntensity = studioThemeId === 'light' ? 0.48 : 0.72;
      mat.needsUpdate = true;
    }

    return () => {
      for (const res of Object.values(mirrorResources)) {
        const mat = res.info.material;
        if (mat) {
          mat.map = null;
          mat.emissiveMap = null;
          mat.needsUpdate = true;
        }
        res.rt.dispose();
      }
    };
  }, [mirrorResources, studioThemeId]);

  useFrame(({ gl, scene, camera }) => {
    if (!mirrorResources) return;

    const frame = frameCounterRef.current++;
    const pState = perfStateRef.current;

    // Seed each mirror once right after load so mirrors never show black from close inspection
    const needsSeed = Object.values(mirrorResources).some((r) => !r.initialRendered);
    if (!needsSeed) {
      // Skip expensive extra full-scene mirror render when outside cabin & distant from mirrors
      if (!pState.isInteriorOrClose) return;

      const baseStride =
        qualityId === 'eco' ? 8 : qualityId === 'high' ? 3 : 4;
      const adaptiveStride =
        pState.tier >= 2 ? Math.max(baseStride, 8) : pState.tier === 1 ? baseStride + 2 : baseStride;
      const parkedThrottle = !pState.engineOn ? Math.max(adaptiveStride, 10) : adaptiveStride;
      if (frame % parkedThrottle !== 0) return;
    }

    projScreenMatRef.current.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustumRef.current.setFromProjectionMatrix(projScreenMatRef.current);

    let idsToUpdate;
    if (needsSeed) {
      idsToUpdate = MIRROR_IDS.filter((id) => mirrorResources[id] && !mirrorResources[id].initialRendered);
    } else {
      const idx = mirrorRoundRobinRef.current++ % MIRROR_IDS.length;
      const candidateId = MIRROR_IDS[idx];
      const cand = mirrorResources[candidateId];
      if (cand?.info?.mesh) {
        cand.info.mesh.getWorldPosition(tmpMirrorWorldRef.current);
        if (!frustumRef.current.containsPoint(tmpMirrorWorldRef.current)) {
          // Try next in-frustum mirror instead of rendering an off-screen mirror
          const fallback = MIRROR_IDS.find((id) => {
            const r = mirrorResources[id];
            if (!r?.info?.mesh) return false;
            r.info.mesh.getWorldPosition(tmpMirrorWorldRef.current);
            return frustumRef.current.containsPoint(tmpMirrorWorldRef.current);
          });
          if (!fallback) return;
          idsToUpdate = [fallback];
        } else {
          idsToUpdate = [candidateId];
        }
      } else {
        idsToUpdate = [candidateId];
      }
    }

    const prevTarget = gl.getRenderTarget();
    const prevXr = gl.xr.enabled;
    const prevShadowAuto = gl.shadowMap.autoUpdate;
    const prevShadowEnabled = gl.shadowMap.enabled;

    gl.xr.enabled = false;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.enabled = false;

    for (const id of idsToUpdate) {
      const res = mirrorResources[id];
      if (!res?.info?.mesh || !res?.info?.parent) continue;

      const { info, rt, cam, worldPos, worldTarget } = res;
      info.parent.updateMatrixWorld(true);

      worldPos.copy(info.camPosLocal).applyMatrix4(info.parent.matrixWorld);
      worldTarget.copy(info.camTargetLocal).applyMatrix4(info.parent.matrixWorld);

      cam.position.copy(worldPos);
      cam.up.set(0, 1, 0);
      cam.lookAt(worldTarget);
      cam.updateMatrixWorld(true);

      const wasVis = info.mesh.visible;
      info.mesh.visible = false;
      gl.setRenderTarget(rt);
      gl.clear();
      gl.render(scene, cam);
      info.mesh.visible = wasVis;
      res.initialRendered = true;
    }

    gl.setRenderTarget(prevTarget);
    gl.shadowMap.enabled = prevShadowEnabled;
    gl.shadowMap.autoUpdate = prevShadowAuto;
    gl.xr.enabled = prevXr;
  });

  return null;
}
