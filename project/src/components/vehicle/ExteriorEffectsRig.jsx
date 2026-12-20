import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import FrontIndicatorAssembly from './FrontIndicatorAssembly';
import RearLightAssembly from './RearLightAssembly';
import ExhaustFlamesAssembly from './ExhaustFlamesAssembly';

function createRadialOpticalTexture(innerHex = '#ffffff', midHex = '#a8ccff') {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, innerHex);
  g.addColorStop(0.22, midHex);
  g.addColorStop(0.55, 'rgba(130, 175, 255, 0.14)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRoadBeamPoolTexture() {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Elliptical forward cutoff fan: bottom (v=0) starts near bumper, fades smoothly downrange
  const grad = ctx.createRadialGradient(w / 2, h * 0.88, 6, w / 2, h * 0.52, h * 0.58);
  grad.addColorStop(0.0, 'rgba(240, 248, 255, 0.92)');
  grad.addColorStop(0.32, 'rgba(215, 232, 255, 0.45)');
  grad.addColorStop(0.68, 'rgba(180, 210, 255, 0.12)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft lateral side vignette so edges never form a visible rectangle
  const sideFade = ctx.createLinearGradient(0, 0, w, 0);
  sideFade.addColorStop(0.0, 'rgba(0,0,0,1)');
  sideFade.addColorStop(0.18, 'rgba(0,0,0,0)');
  sideFade.addColorStop(0.82, 'rgba(0,0,0,0)');
  sideFade.addColorStop(1.0, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = sideFade;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Exterior interactive hardware & physically layered lighting effects:
 * - Optical projector pupil halos on active Low / High Beam lenses
 * - Dual SpotLight floor projection + visible Low/High Beam cutoff road pools
 * - Rear ruby taillight / brake bounce & reverse floor glow
 * - Articulated twin windshield wipers + interactive door hotspots
 */
export default function ExteriorEffectsRig({
  sim,
  doorPivots,
  compartmentPivots,
  studioThemeId = 'dark',
  qualityId = 'balanced',
}) {
  const wiperLeftRef = useRef(null);
  const wiperRightRef = useRef(null);
  const wiperPhaseRef = useRef(0);
  const hoodHotspotPivotRef = useRef(null);
  const bootHotspotPivotRef = useRef(null);
  const spotLeftTarget = useMemo(() => new THREE.Object3D(), []);
  const spotRightTarget = useMemo(() => new THREE.Object3D(), []);
  const baySpotTarget = useMemo(() => new THREE.Object3D(), []);
  const spotLeftRef = useRef(null);
  const spotRightRef = useRef(null);
  const baySpotRef = useRef(null);

  const [textures, setTextures] = useState(null);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const pupilHalo = createRadialOpticalTexture('rgba(255,255,255,0.95)', 'rgba(185,220,255,0.48)');
    const brakeHalo = createRadialOpticalTexture('rgba(255,60,40,0.9)', 'rgba(255,20,10,0.32)');
    const beamPool = createRoadBeamPoolTexture();
    setTextures({ pupilHalo, brakeHalo, beamPool });
    return () => {
      pupilHalo.dispose();
      brakeHalo.dispose();
      beamPool.dispose();
    };
  }, []);

  const isLow = sim?.headlightMode === 'low';
  const isHigh = sim?.headlightMode === 'high';
  const isDark = studioThemeId === 'dark';

  useEffect(() => {
    const reachZ = isHigh ? 15.0 : 6.4;
    spotLeftTarget.position.set(0.55, 0.0, reachZ);
    spotRightTarget.position.set(-0.55, 0.0, reachZ);
    spotLeftTarget.updateMatrixWorld();
    spotRightTarget.updateMatrixWorld();
    if (spotLeftRef.current) spotLeftRef.current.target = spotLeftTarget;
    if (spotRightRef.current) spotRightRef.current.target = spotRightTarget;
  }, [isHigh, isLow, spotLeftTarget, spotRightTarget]);

  useEffect(() => {
    baySpotTarget.position.set(0.0, 0.78, 1.62);
    baySpotTarget.updateMatrixWorld();
    if (baySpotRef.current) baySpotRef.current.target = baySpotTarget;
  }, [baySpotTarget, sim?.compartments?.hood]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (sim?.wipersOn) {
      wiperPhaseRef.current = (wiperPhaseRef.current + dt * 3.1) % (Math.PI * 2);
      const sweep = 0.5 - 0.5 * Math.cos(wiperPhaseRef.current);
      const angle = sweep * 0.92;
      if (wiperLeftRef.current) wiperLeftRef.current.rotation.z = -angle;
      if (wiperRightRef.current) wiperRightRef.current.rotation.z = -angle * 0.95;
    } else {
      if (wiperLeftRef.current && Math.abs(wiperLeftRef.current.rotation.z) > 1e-4) {
        wiperLeftRef.current.rotation.z = THREE.MathUtils.damp(wiperLeftRef.current.rotation.z, 0, 8, dt);
      } else if (wiperLeftRef.current && wiperLeftRef.current.rotation.z !== 0) {
        wiperLeftRef.current.rotation.z = 0;
      }
      if (wiperRightRef.current && Math.abs(wiperRightRef.current.rotation.z) > 1e-4) {
        wiperRightRef.current.rotation.z = THREE.MathUtils.damp(wiperRightRef.current.rotation.z, 0, 8, dt);
      } else if (wiperRightRef.current && wiperRightRef.current.rotation.z !== 0) {
        wiperRightRef.current.rotation.z = 0;
      }
    }
    if (hoodHotspotPivotRef.current && compartmentPivots?.hood && hoodHotspotPivotRef.current.rotation.x !== compartmentPivots.hood.rotation.x) {
      hoodHotspotPivotRef.current.rotation.x = compartmentPivots.hood.rotation.x;
    }
    if (bootHotspotPivotRef.current && compartmentPivots?.boot && bootHotspotPivotRef.current.rotation.x !== compartmentPivots.boot.rotation.x) {
      bootHotspotPivotRef.current.rotation.x = compartmentPivots.boot.rotation.x;
    }
  });

  // High-candela physical SpotLights (`decay=1.35` cuts smoothly onto showroom floor in both day & night)
  const spotIntensity = isHigh ? (isDark ? 165 : 120) : isLow ? (isDark ? 55 : 42) : 0;
  const spotDistance = isHigh ? 24 : 10;
  const spotAngle = isHigh ? 0.52 : 0.44;
  const beamPoolOpacity = isHigh ? (isDark ? 0.55 : 0.34) : isLow ? (isDark ? 0.36 : 0.22) : 0;

  const setPointer = (active) => {
    if (typeof document !== 'undefined') {
      document.body.style.cursor = active ? 'pointer' : '';
    }
  };

  const showHotspots = !sim?.activeSeat;
  const hotspotPositions = [
    ['lf', [0.955, 0.91, 0.01]],
    ['rf', [-0.955, 0.91, 0.01]],
    ['lr', [0.945, 0.935, -0.97]],
    ['rr', [-0.945, 0.935, -0.97]],
  ];

  const tailActive = sim?.headlightMode !== 'off';

  return (
    <group name="ExteriorEffectsRig">
      <primitive object={spotLeftTarget} />
      <primitive object={spotRightTarget} />
      <primitive object={baySpotTarget} />

      {/* 1. Directional Front Headlight Beams (always mounted to prevent GLSL light-count recompile stalls) */}
      <spotLight
        ref={spotLeftRef}
        position={[0.68, 0.74, 2.26]}
        angle={spotAngle || 0.44}
        penumbra={0.58}
        intensity={spotIntensity}
        distance={spotDistance || 10}
        decay={1.35}
        color={isHigh ? '#f6faff' : '#dcebff'}
      />
      <spotLight
        ref={spotRightRef}
        position={[-0.68, 0.74, 2.26]}
        angle={spotAngle || 0.44}
        penumbra={0.58}
        intensity={spotIntensity}
        distance={spotDistance || 10}
        decay={1.35}
        color={isHigh ? '#f6faff' : '#dcebff'}
      />

      {/* 2. Photorealistic BMW M5 G90 Shadowline Bi-LED Projector, Micro-Optic & Twin Chevron LED Assembly */}
      <FrontIndicatorAssembly sim={sim} studioThemeId={studioThemeId} />

      {/* 3. Ground Headlight Beam Cutoff Pool (noticeably wider/longer in High Beam vs Low Beam) */}
      {textures && beamPoolOpacity > 0 && (
        <group position={[0, 0.005, 0]}>
          {[0.58, -0.58].map((bx) => (
            <mesh
              key={`beam-${bx}`}
              position={[bx, 0, isHigh ? 8.2 : 4.9]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <planeGeometry args={[isHigh ? 3.2 : 2.3, isHigh ? 12.2 : 5.4]} />
              <meshBasicMaterial
                map={textures.beamPool}
                transparent
                opacity={beamPoolOpacity}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                color={isHigh ? '#eef5ff' : '#d6e7ff'}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* 4. Photorealistic BMW M5 G90 Rear Taillight, Short Upper Accent, Sequential Amber Indicator & CHMSL */}
      <RearLightAssembly sim={sim} compartmentPivots={compartmentPivots} studioThemeId={studioThemeId} />

      {/* 4a. Volumetric Quad-Exhaust Combustion Flames & Diffuser Illumination */}
      <ExhaustFlamesAssembly sim={sim} studioThemeId={studioThemeId} qualityId={qualityId} />

      {/* 4b. Single Pooled Rear Taillight / Brake / Reverse Bounce (constant light topology -> 0 shader recompiles) */}
      <pointLight
        position={[0, 0.48, -2.82]}
        intensity={
          sim?.gear === 'R' && sim?.engineOn
            ? 2.2
            : sim?.braking
              ? isDark
                ? 2.2
                : 1.2
              : tailActive
                ? isDark
                  ? 0.65
                  : 0.32
                : 0
        }
        distance={3.1}
        decay={1.8}
        color={sim?.gear === 'R' && sim?.engineOn ? '#eef6ff' : '#ff0820'}
      />
      {textures && (tailActive || sim?.braking) && (
        <mesh position={[0, 0.005, -2.95]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.6, 1.55]} />
          <meshBasicMaterial
            map={textures.brakeHalo}
            transparent
            opacity={sim?.braking ? (isDark ? 0.42 : 0.20) : isDark ? 0.14 : 0.07}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* 6. Articulated Twin Matte-Black Windshield Wiper Arms */}
      <group position={[0.42, 1.035, 0.99]} rotation={[-0.54, 0, 0]}>
        <group ref={wiperLeftRef}>
          <mesh position={[-0.26, 0.012, 0]}>
            <boxGeometry args={[0.52, 0.012, 0.014]} />
            <meshStandardMaterial color="#121418" roughness={0.55} metalness={0.2} />
          </mesh>
        </group>
      </group>
      <group position={[-0.08, 1.045, 0.96]} rotation={[-0.54, 0, 0]}>
        <group ref={wiperRightRef}>
          <mesh position={[-0.25, 0.012, 0]}>
            <boxGeometry args={[0.50, 0.012, 0.014]} />
            <meshStandardMaterial color="#121418" roughness={0.55} metalness={0.2} />
          </mesh>
        </group>
      </group>

      {/* 7. Clickable 3D Door Handle Hotspot Rings */}
      {showHotspots &&
        hotspotPositions.map(([id, pos]) => {
          const isOpen = sim?.doors?.[id];
          const isHovered = sim?.hoveredDoor === id;
          const pivotRot = doorPivots?.[id]?.rotation?.y || 0;
          return (
            <mesh
              key={id}
              position={pos}
              rotation={[0, (pos[0] > 0 ? Math.PI / 2 : -Math.PI / 2) + pivotRot, 0]}
              visible={!isOpen || isHovered}
              onClick={(e) => {
                e.stopPropagation();
                sim?.toggleDoor(id);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                sim?.setHoveredDoor(id);
                setPointer(true);
              }}
              onPointerOut={() => {
                sim?.setHoveredDoor(null);
                setPointer(false);
              }}
            >
              <ringGeometry args={[0.024, 0.036, 24]} />
              <meshBasicMaterial
                color={isHovered ? '#59a6ff' : isOpen ? '#1c69d4' : '#ffffff'}
                transparent
                opacity={isHovered ? 0.92 : 0.45}
                side={THREE.DoubleSide}
              />
            </mesh>
          );
        })}

      {/* 8. Clickable Front Bonnet & Rear Boot (Dikki) Hotspots */}
      {showHotspots && (
        <>
          <group ref={hoodHotspotPivotRef} position={[0, 1.046, 0.942]}>
            <mesh
              position={[0, 0.805 - 1.046, 2.435 - 0.942]}
              rotation={[-0.45, 0, 0]}
              visible={!sim?.compartments?.hood || sim?.hoveredCompartment === 'hood'}
              onClick={(e) => {
                e.stopPropagation();
                sim?.toggleCompartment?.('hood');
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                sim?.setHoveredDoor?.(null);
                sim?.setHoveredCompartment?.('hood');
                setPointer(true);
              }}
              onPointerOut={() => {
                sim?.setHoveredCompartment?.(null);
                setPointer(false);
              }}
            >
              <ringGeometry args={[0.028, 0.042, 24]} />
              <meshBasicMaterial
                color={
                  sim?.hoveredCompartment === 'hood'
                    ? '#59a6ff'
                    : sim?.compartments?.hood
                      ? '#1c69d4'
                      : '#ffffff'
                }
                transparent
                opacity={sim?.hoveredCompartment === 'hood' ? 0.94 : 0.55}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>

          <group ref={bootHotspotPivotRef} position={[0, 1.145, -1.888]}>
            <mesh
              position={[0, 0.875 - 1.145, -2.432 - -1.888]}
              rotation={[0, Math.PI, 0]}
              visible={!sim?.compartments?.boot || sim?.hoveredCompartment === 'boot'}
              onClick={(e) => {
                e.stopPropagation();
                sim?.toggleCompartment?.('boot');
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                sim?.setHoveredDoor?.(null);
                sim?.setHoveredCompartment?.('boot');
                setPointer(true);
              }}
              onPointerOut={() => {
                sim?.setHoveredCompartment?.(null);
                setPointer(false);
              }}
            >
              <ringGeometry args={[0.028, 0.042, 24]} />
              <meshBasicMaterial
                color={
                  sim?.hoveredCompartment === 'boot'
                    ? '#59a6ff'
                    : sim?.compartments?.boot
                      ? '#1c69d4'
                      : '#ffffff'
                }
                transparent
                opacity={sim?.hoveredCompartment === 'boot' ? 0.94 : 0.55}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        </>
      )}

      {/* Subtle Conditional Illumination for Open Engine Bay & Trunk Interior (0 GPU overhead when shut) */}
      {sim?.compartments?.hood && (
        <>
          <spotLight
            ref={baySpotRef}
            position={[0.52, 1.68, 2.34]}
            angle={0.58}
            penumbra={0.65}
            intensity={isDark ? 6.8 : 5.2}
            distance={3.6}
            decay={1.4}
            color="#f3f7ff"
            castShadow={qualityId !== 'eco'}
            shadow-mapSize-width={512}
            shadow-mapSize-height={512}
            shadow-bias={-0.0004}
          />
          <pointLight position={[-0.28, 1.24, 1.56]} intensity={0.65} distance={2.4} decay={1.6} color="#e6eefc" />
        </>
      )}
      {sim?.compartments?.boot && (
        <pointLight position={[0, 1.08, -2.02]} intensity={0.95} distance={2.2} decay={1.6} color="#fff5e6" />
      )}
    </group>
  );
}
