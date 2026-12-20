import { useEffect, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CAMERA_PRESETS, SEAT_PRESETS } from '../../data/vehicleManifest';
import { useShowroomCamera } from '../../hooks/useShowroomCamera';
import { markSceneActive } from '../../systems/performance/gpuPerformanceManager';

/**
 * Dual-mode M5 G90 Showroom Camera System:
 * - `'orbit'` Mode: Smooth GSAP transitions to exterior presets, cabin views, and 4 real seat perspectives
 *   with calibrated distance & polar clamping so seated look-around never clips headrests or roof.
 * - `'free'` Mode: Unrestricted free-roaming camera with mouse-drag look, WASD / Arrow keys movement
 *   (Q/E vertical), scroll-wheel zoom/dolly, floor boundary clamping, and vehicle body collision push-out.
 */
export default function CameraRig({
  activePreset,
  presetTrigger,
  cameraMode = 'orbit',
  activeSeat = null,
  seatTrigger = 0,
  doors = {},
}) {
  const controlsRef = useRef(null);
  const { camera, gl } = useThree();
  const { moveToPreset, cancelTransition } = useShowroomCamera(controlsRef);
  const hasMountedRef = useRef(false);

  const activePresetObj = CAMERA_PRESETS.find((p) => p.id === activePreset) || CAMERA_PRESETS[0];
  const activeSeatObj = activeSeat ? SEAT_PRESETS.find((s) => s.id === activeSeat) : null;
  const isInteriorView = Boolean(activeSeatObj) || activePresetObj.group === 'interior';

  // Free camera state & keyboard listeners
  const freeStateRef = useRef({
    keys: new Set(),
    dragging: false,
    lastX: 0,
    lastY: 0,
    yaw: 0,
    pitch: 0,
    velocity: new THREE.Vector3(),
  });
  const freeVecRef = useRef({
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    moveDir: new THREE.Vector3(),
    zero: new THREE.Vector3(),
    euler: new THREE.Euler(0, 0, 0, 'YXZ'),
  });

  // Sync camera transition when seat changes
  useEffect(() => {
    if (cameraMode !== 'orbit') return;
    if (activeSeatObj) {
      // Place Orbit target slightly ahead of eyes so dragging looks smoothly around the cabin!
      const pos = new THREE.Vector3(...activeSeatObj.position);
      const lookDir = new THREE.Vector3(...activeSeatObj.target).sub(pos).normalize();
      const pivot = pos.clone().addScaledVector(lookDir, 0.14);
      moveToPreset(
        {
          position: activeSeatObj.position,
          target: [pivot.x, pivot.y, pivot.z],
        },
        0.9
      );
    }
  }, [activeSeat, seatTrigger, activeSeatObj, cameraMode, moveToPreset]);

  // Sync camera transition when exterior/interior camera presets change
  useEffect(() => {
    if (cameraMode !== 'orbit' || activeSeatObj) return;
    const preset = activePresetObj;

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      if (controlsRef.current) {
        controlsRef.current.target.set(...preset.target);
        controlsRef.current.update();
      }
      return;
    }

    moveToPreset(preset);
  }, [activePreset, activePresetObj, presetTrigger, cameraMode, activeSeatObj, moveToPreset]);

  // Initialize yaw/pitch when entering Free Exploration Mode + bind input events
  useEffect(() => {
    if (cameraMode !== 'free') return undefined;
    cancelTransition();

    const euler = new THREE.Euler(0, 0, 0, 'YXZ').setFromQuaternion(camera.quaternion, 'YXZ');
    const st = freeStateRef.current;
    st.yaw = euler.y;
    st.pitch = Math.max(-1.3, Math.min(1.3, euler.x));
    st.velocity.set(0, 0, 0);
    st.keys.clear();

    const dom = gl.domElement;

    const onPointerDown = (e) => {
      if (e.button === 0 || e.button === 2) {
        st.dragging = true;
        st.lastX = e.clientX;
        st.lastY = e.clientY;
      }
    };
    const onPointerMove = (e) => {
      if (!st.dragging) return;
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      st.yaw -= dx * 0.0038;
      st.pitch = Math.max(-1.35, Math.min(1.35, st.pitch - dy * 0.0038));
    };
    const onPointerUp = () => {
      st.dragging = false;
    };
    const onWheel = (e) => {
      const fv = freeVecRef.current;
      fv.euler.set(st.pitch, st.yaw, 0, 'YXZ');
      fv.forward.set(0, 0, -1).applyEuler(fv.euler);
      st.velocity.addScaledVector(fv.forward, -Math.sign(e.deltaY) * 2.4);
    };
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      st.keys.add(e.code);
    };
    const onKeyUp = (e) => {
      st.keys.delete(e.code);
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [cameraMode, camera, gl, cancelTransition]);

  // Frame-rate independent smooth free-camera integration + collision guard
  useFrame((_, delta) => {
    if (cameraMode !== 'free') return;
    const dt = Math.min(delta, 0.05);
    const st = freeStateRef.current;

    camera.rotation.order = 'YXZ';
    camera.rotation.y = st.yaw;
    camera.rotation.x = st.pitch;
    camera.rotation.z = 0;

    const fv = freeVecRef.current;
    fv.forward.set(0, 0, -1).applyEuler(camera.rotation);
    fv.right.set(1, 0, 0).applyEuler(camera.rotation);
    fv.moveDir.set(0, 0, 0);

    const k = st.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) fv.moveDir.add(fv.forward);
    if (k.has('KeyS') || k.has('ArrowDown')) fv.moveDir.sub(fv.forward);
    if (k.has('KeyD') || k.has('ArrowRight')) fv.moveDir.add(fv.right);
    if (k.has('KeyA') || k.has('ArrowLeft')) fv.moveDir.sub(fv.right);
    if (k.has('KeyE') || k.has('Space')) fv.moveDir.y += 1;
    if (k.has('KeyQ') || k.has('ControlLeft')) fv.moveDir.y -= 1;

    const speed = k.has('ShiftLeft') || k.has('ShiftRight') ? 4.8 : 2.5;
    if (fv.moveDir.lengthSq() > 0) {
      fv.moveDir.normalize();
      st.velocity.lerp(fv.moveDir.multiplyScalar(speed), Math.min(1, dt * 10));
    } else {
      st.velocity.lerp(fv.zero, Math.min(1, dt * 10));
    }

    camera.position.addScaledVector(st.velocity, dt);

    // 1. Showroom Floor Collision Guard + Outer Stage Bounds
    camera.position.y = Math.max(0.16, Math.min(6.5, camera.position.y));
    camera.position.x = Math.max(-11.0, Math.min(11.0, camera.position.x));
    camera.position.z = Math.max(-11.0, Math.min(11.0, camera.position.z));

    // 2. Solid Engine-Bay / Boot / Roof Collision Guard (lets user peer inside cabin or walk up through open doors)
    const p = camera.position;
    const anyLeftDoorOpen = doors.lf || doors.lr;
    const anyRightDoorOpen = doors.rf || doors.rr;

    // Solid exterior shell push-out outside cabin interior volume
    const inFrontBay = p.z > 0.85 && p.z < 2.62 && Math.abs(p.x) < 1.06 && p.y < 1.24;
    const inRearTrunk = p.z < -1.35 && p.z > -2.62 && Math.abs(p.x) < 1.06 && p.y < 1.32;
    const inRoofCap = p.y > 1.34 && p.y < 1.56 && Math.abs(p.x) < 0.88 && p.z > -1.8 && p.z < 1.05;

    if (inRoofCap) {
      p.y = 1.56;
    } else if (inFrontBay || inRearTrunk) {
      const boxMinX = -1.06, boxMaxX = 1.06;
      const boxMinZ = inFrontBay ? 0.85 : -2.62;
      const boxMaxZ = inFrontBay ? 2.62 : -1.35;
      const dx = Math.min(Math.abs(p.x - boxMinX), Math.abs(boxMaxX - p.x));
      const dz = Math.min(Math.abs(p.z - boxMinZ), Math.abs(boxMaxZ - p.z));
      if (dx < dz) {
        p.x = p.x >= 0 ? boxMaxX : boxMinX;
      } else {
        p.z = p.z > (boxMinZ + boxMaxZ) / 2 ? boxMaxZ : boxMinZ;
      }
    }

    // Closed door side barrier (`x = ±0.98..0.82`)
    if (!anyLeftDoorOpen && p.x > 0.72 && p.x < 1.04 && p.z >= -1.35 && p.z <= 0.88 && p.y < 1.42) {
      p.x = p.x > 0.86 ? 1.04 : 0.72;
    }
    if (!anyRightDoorOpen && p.x < -0.72 && p.x > -1.04 && p.z >= -1.35 && p.z <= 0.88 && p.y < 1.42) {
      p.x = p.x < -0.86 ? -1.04 : -0.72;
    }
  });

  if (cameraMode === 'free') {
    return null;
  }

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.06}
      enablePan={false}
      minDistance={activeSeatObj ? 0.12 : isInteriorView ? 0.18 : 1.05}
      maxDistance={activeSeatObj ? 0.28 : isInteriorView ? 1.35 : 10.5}
      minPolarAngle={isInteriorView ? 0.52 : 0.18}
      maxPolarAngle={isInteriorView ? Math.PI - 0.52 : Math.PI / 2 - 0.035}
      rotateSpeed={isInteriorView ? 0.55 : 0.75}
      zoomSpeed={isInteriorView ? 0.6 : 0.85}
      onStart={cancelTransition}
      onChange={markSceneActive}
    />
  );
}
