import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { BMW_M5_MODEL_PATH } from '../../data/vehicleManifest';
import { applyAllCustomizations } from '../../systems/customization/materialApplicator';
import { buildMaterialRegistry } from '../../systems/customization/materialRegistry';
import { createCockpitDisplayTextures } from '../../systems/vehicle/cockpitDisplayFactory';
import { COMPARTMENT_SPECS, prepareSplitCompartments } from '../../systems/vehicle/compartmentSplitter';
import { DOOR_SPECS, prepareSplitDoors } from '../../systems/vehicle/doorSplitter';
import { prepareSplitInteriorMeshes } from '../../systems/vehicle/interiorSplitter';
import { prepareSplitExteriorLights } from '../../systems/vehicle/lightSplitter';
import { prepareLiveMirrors } from '../../systems/vehicle/mirrorReflectionSystem';
import { inspectAndPrepareVehicle } from '../../systems/vehicle/modelInspector';
import { batchStaticMeshesForGpu } from '../../systems/vehicle/meshBatcher';
import { markShadowDirty, perfStateRef } from '../../systems/performance/gpuPerformanceManager';
import { calibrateStudioMaterials } from '../../systems/vehicle/studioMaterialCalibrator';
import { createNumberPlateTextures } from '../../systems/vehicle/plateTextureFactory';
import EngineBayAssembly from './EngineBayAssembly';
import ExteriorEffectsRig from './ExteriorEffectsRig';
import InteriorCockpitDetails from './InteriorCockpitDetails';
import LiveMirrorRenderer from './LiveMirrorRenderer';
import PhysicalNumberPlate from './PhysicalNumberPlate';
import SpatialCabinAudioSync from './SpatialCabinAudioSync';

// Rear plate upward tilt matched to Object_4330 flat surface normal [0.0047, 0.1641, -0.9864]
const REAR_PLATE_PITCH = Math.atan2(0.1641, 0.9864);

function updateOpticalMaterial(registry, zoneName, baseHex, emissiveHex, emissiveIntensity, roughness = null) {
  const entry = registry?.zones?.get(zoneName);
  if (!entry) return;
  for (const mat of entry.materials) {
    mat.color.set(baseHex);
    if (mat.emissive) {
      mat.emissive.set(emissiveHex);
      mat.emissiveIntensity = emissiveIntensity;
    }
    if (roughness !== null && 'roughness' in mat) {
      mat.roughness = roughness;
    }
  }
}

const AMBIENT_EMIT_OFF = new THREE.Color('#210d02');
const AMBIENT_EMIT_ON = new THREE.Color('#ff6a00');
const AMBIENT_BASE_OFF = new THREE.Color('#3b1b04');
const AMBIENT_BASE_ON = new THREE.Color('#ff9d14');

function updateAmberPulseMaterial(registry, zoneName, pulse) {
  const entry = registry?.zones?.get(zoneName);
  if (!entry) return;
  for (const mat of entry.materials) {
    mat.color.copy(AMBIENT_BASE_OFF).lerp(AMBIENT_BASE_ON, pulse);
    if (mat.emissive) {
      mat.emissive.copy(AMBIENT_EMIT_OFF).lerp(AMBIENT_EMIT_ON, pulse);
      mat.emissiveIntensity = 0.05 + pulse * 2.75;
    }
    if ('roughness' in mat) {
      mat.roughness = 0.14;
    }
  }
}

export default function BmwM5Model({
  customization,
  sim,
  studioThemeId = 'dark',
  qualityId = 'balanced',
  onModelReady,
}) {
  const gltf = useGLTF(BMW_M5_MODEL_PATH);
  const [registry, setRegistry] = useState(null);
  const [plateTextures, setPlateTextures] = useState(null);
  const [cockpitTextures, setCockpitTextures] = useState(null);
  const [doorPivots, setDoorPivots] = useState(null);
  const [compartmentPivots, setCompartmentPivots] = useState(null);
  const [mirrorRig, setMirrorRig] = useState(null);
  const doorControllerRef = useRef(null);
  const compartmentControllerRef = useRef(null);
  const rearPlatePivotRef = useRef(null);
  const indLeftPulseRef = useRef(0);
  const indRightPulseRef = useRef(0);
  const lastOpticalKeyRef = useRef('');
  const lastDisplaySyncAtRef = useRef(0);
  const customizationRef = useRef(customization);
  customizationRef.current = customization;

  const groundOffset = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    const center = new THREE.Vector3();
    bounds.getCenter(center);
    return [-center.x, -bounds.min.y, -center.z];
  }, [gltf.scene]);

  useEffect(() => {
    const interiorSplit = prepareSplitInteriorMeshes(gltf.scene);
    const doorSplit = prepareSplitDoors(gltf.scene);
    const lightSplit = prepareSplitExteriorLights(gltf.scene, doorSplit.pivots);
    const compSplit = prepareSplitCompartments(gltf.scene);
    const nextRegistry = buildMaterialRegistry(gltf.scene);
    const inspection = inspectAndPrepareVehicle(gltf.scene);
    const nextPlateTextures =
      typeof document !== 'undefined' ? createNumberPlateTextures() : null;
    const nextCockpitTextures =
      typeof document !== 'undefined' ? createCockpitDisplayTextures() : null;

    calibrateStudioMaterials(nextRegistry);
    applyAllCustomizations(nextRegistry, customizationRef.current);

    // Hide flat polygonal GLB front & rear light decals/quads so the photorealistic G90
    // front projectors/chevrons and multi-layer rear light guides render cleanly without orange slabs,
    // while keeping every optical zone registered for diagnostics & state inspection.
    const hiddenLegacyFrontMeshes = [];
    for (const zoneName of [
      'lightLowBeamFront',
      'lightHighBeamFront',
      'lightDrlFront',
      'lightIndFrontL',
      'lightIndFrontR',
      'lightTaillightUpper',
      'lightBrakeInner',
      'lightBrakeCenter',
      'lightIndRearL',
      'lightIndRearR',
    ]) {
      const zone = nextRegistry.zones.get(zoneName);
      if (zone) {
        for (const m of zone.meshes) {
          hiddenLegacyFrontMeshes.push([m, m.visible]);
          m.visible = false;
        }
      }
    }

    const liveMirrors = prepareLiveMirrors(gltf.scene, doorSplit.pivots);
    const batcher = batchStaticMeshesForGpu(gltf.scene);

    doorControllerRef.current = doorSplit;
    compartmentControllerRef.current = compSplit;
    setDoorPivots(doorSplit.pivots);
    setCompartmentPivots(compSplit.pivots);
    setMirrorRig(liveMirrors);
    setRegistry(nextRegistry);
    setPlateTextures(nextPlateTextures);
    setCockpitTextures(nextCockpitTextures);
    markShadowDirty();

    onModelReady?.({
      ...inspection,
      stats: {
        ...inspection.stats,
        batchedMeshesSaved: batcher.drawCallsSaved,
      },
      zones: nextRegistry.zoneSummary,
    });

    return () => {
      doorControllerRef.current = null;
      compartmentControllerRef.current = null;
      setDoorPivots(null);
      setCompartmentPivots(null);
      setMirrorRig(null);
      setRegistry(null);
      setPlateTextures(null);
      setCockpitTextures(null);
      nextPlateTextures?.dispose();
      nextCockpitTextures?.dispose();
      batcher.restore();
      liveMirrors.restore();
      for (const [m, wasVisible] of hiddenLegacyFrontMeshes) {
        m.visible = wasVisible;
      }
      nextRegistry.dispose();
      compSplit.restore();
      lightSplit.restore();
      doorSplit.restore();
      interiorSplit.restore();
    };
  }, [gltf.scene, onModelReady]);

  useEffect(() => {
    if (!registry) return;
    applyAllCustomizations(registry, customization);
  }, [registry, customization]);

  // Smooth animations & physically differentiated automotive LED states
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const ds = doorControllerRef.current;
    let geometryMoved = false;

    if (ds && sim) {
      for (const id of ['lf', 'rf', 'lr', 'rr']) {
        const pivot = ds.pivots[id];
        if (pivot) {
          const targetRot = sim.doors[id] ? DOOR_SPECS[id].openAngle : 0;
          if (Math.abs(pivot.rotation.y - targetRot) > 1e-4) {
            pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, targetRot, 7.5, dt);
            geometryMoved = true;
          } else if (pivot.rotation.y !== targetRot) {
            pivot.rotation.y = targetRot;
            geometryMoved = true;
          }
        }
        const winGroup = ds.windowGroups[id];
        if (winGroup) {
          const targetY = -(sim.windows[id] || 0) * 0.34;
          if (Math.abs(winGroup.position.y - targetY) > 1e-4) {
            winGroup.position.y = THREE.MathUtils.damp(winGroup.position.y, targetY, 8.0, dt);
          } else if (winGroup.position.y !== targetY) {
            winGroup.position.y = targetY;
          }
        }
      }
    }

    const cs = compartmentControllerRef.current;
    if (cs && sim) {
      for (const compId of ['hood', 'boot']) {
        const pivot = cs.pivots?.[compId];
        if (pivot) {
          const targetRotX = sim.compartments?.[compId] ? COMPARTMENT_SPECS[compId].openAngle : 0;
          if (Math.abs(pivot.rotation.x - targetRotX) > 1e-4) {
            pivot.rotation.x = THREE.MathUtils.damp(pivot.rotation.x, targetRotX, 6.2, dt);
            geometryMoved = true;
          } else if (pivot.rotation.x !== targetRotX) {
            pivot.rotation.x = targetRotX;
            geometryMoved = true;
          }
        }
      }
      if (rearPlatePivotRef.current && cs.pivots?.boot) {
        rearPlatePivotRef.current.rotation.x = cs.pivots.boot.rotation.x;
      }
    }

    if (geometryMoved) {
      markShadowDirty();
    }

    if (registry && sim) {
      const hl = sim.headlightMode;
      const isOff = hl === 'off';
      const isPark = hl === 'parking';
      const isLow = hl === 'low';
      const isHigh = hl === 'high';
      const drlActive = !isOff || sim.engineOn;

      const leftIndActive = sim.indicator === 'left' || sim.indicator === 'hazard';
      const rightIndActive = sim.indicator === 'right' || sim.indicator === 'hazard';
      const leftBlink = leftIndActive && sim.indicatorBlinkOn;
      const rightBlink = rightIndActive && sim.indicatorBlinkOn;

      if (leftIndActive || indLeftPulseRef.current > 0.001) {
        indLeftPulseRef.current = THREE.MathUtils.damp(
          indLeftPulseRef.current,
          leftBlink ? 1 : 0,
          leftBlink ? 36 : 18,
          dt
        );
        if (indLeftPulseRef.current < 0.001 && !leftBlink) indLeftPulseRef.current = 0;
      }
      if (rightIndActive || indRightPulseRef.current > 0.001) {
        indRightPulseRef.current = THREE.MathUtils.damp(
          indRightPulseRef.current,
          rightBlink ? 1 : 0,
          rightBlink ? 36 : 18,
          dt
        );
        if (indRightPulseRef.current < 0.001 && !rightBlink) indRightPulseRef.current = 0;
      }
      const leftPulse = leftIndActive ? indLeftPulseRef.current : 0;
      const rightPulse = rightIndActive ? indRightPulseRef.current : 0;

      const opticalKey = `${hl}|${sim.engineOn ? 1 : 0}|${sim.braking ? 1 : 0}|${sim.gear}|${leftIndActive ? leftPulse.toFixed(2) : 'x'}|${rightIndActive ? rightPulse.toFixed(2) : 'x'}`;
      if (opticalKey === lastOpticalKeyRef.current) {
        if (cockpitTextures && sim) {
          const nowMs = state.clock.elapsedTime * 1000;
          const minIntervalMs = perfStateRef.current.isInteriorOrClose ? 70 : 420;
          if (nowMs - lastDisplaySyncAtRef.current >= minIntervalMs) {
            lastDisplaySyncAtRef.current = nowMs;
            cockpitTextures.updateLiveDisplays(sim, customization);
          }
        }
        return;
      }
      lastOpticalKeyRef.current = opticalKey;

      // Keep headlight internal shroud dark Shadowline chrome/graphite so lenses never wash out white
      updateOpticalMaterial(
        registry,
        'lightHousingInner',
        '#151a22',
        isHigh ? '#dce8ff' : isLow ? '#b8d0f2' : '#090c12',
        isHigh ? 0.14 : isLow ? 0.07 : 0.02,
        0.22
      );

      // Kidney Iconic Glow subtle rim
      updateOpticalMaterial(
        registry,
        'lightKidneyGlow',
        isOff ? '#1a2029' : '#d8e8ff',
        '#d8ecff',
        isHigh ? 0.85 : isLow ? 0.72 : isPark ? 0.65 : sim.engineOn ? 0.35 : 0.02,
        0.18
      );

      // Inner LED DRL L-blades (switches to synced amber pulse during hazard, crisp diamond white otherwise)
      if (leftIndActive && rightIndActive) {
        updateAmberPulseMaterial(registry, 'lightDrlFront', Math.max(leftPulse, rightPulse));
      } else {
        updateOpticalMaterial(
          registry,
          'lightDrlFront',
          drlActive ? '#f2f7ff' : '#252b34',
          '#e8f3ff',
          isHigh ? 2.6 : isLow ? 2.25 : drlActive ? 2.05 : 0.04,
          0.12
        );
      }

      // Outer DRL / Turn Indicator Blades (white when DRL, vivid smooth amber pulse when indicating!)
      if (leftIndActive) {
        updateAmberPulseMaterial(registry, 'lightIndFrontL', leftPulse);
      } else {
        updateOpticalMaterial(
          registry,
          'lightIndFrontL',
          drlActive ? '#f2f7ff' : '#252b34',
          '#e8f3ff',
          isHigh ? 2.5 : isLow ? 2.2 : drlActive ? 2.0 : 0.04,
          0.12
        );
      }

      if (rightIndActive) {
        updateAmberPulseMaterial(registry, 'lightIndFrontR', rightPulse);
      } else {
        updateOpticalMaterial(
          registry,
          'lightIndFrontR',
          drlActive ? '#f2f7ff' : '#252b34',
          '#e8f3ff',
          isHigh ? 2.5 : isLow ? 2.2 : drlActive ? 2.0 : 0.04,
          0.12
        );
      }

      // Outer Low-Beam Projector Pupil (`v=63`)
      updateOpticalMaterial(
        registry,
        'lightLowBeamFront',
        isLow || isHigh ? '#ffffff' : '#1e2736',
        isLow || isHigh ? '#eef5ff' : '#0f1622',
        isHigh ? 4.1 : isLow ? 2.75 : isPark ? 0.14 : 0.03,
        0.08
      );

      // Inner High-Beam / BMW Laserlight Projector (`v=72 + v=25`) — stays dark sapphire until High Beam!
      updateOpticalMaterial(
        registry,
        'lightHighBeamFront',
        isHigh ? '#ffffff' : '#16243d',
        isHigh ? '#f5f9ff' : '#163875',
        isHigh ? 4.8 : isLow ? 0.18 : 0.05,
        0.08
      );

      // Wing Mirror Amber Indicators
      updateOpticalMaterial(
        registry,
        'lightIndMirrorL',
        leftBlink ? '#ff9900' : '#22180c',
        '#ff7b00',
        leftBlink ? 3.4 : 0.04,
        0.16
      );
      updateOpticalMaterial(
        registry,
        'lightIndMirrorR',
        rightBlink ? '#ff9900' : '#22180c',
        '#ff7b00',
        rightBlink ? 3.4 : 0.04,
        0.16
      );

      // Rear Internal Taillight Buckets — dark smoked Shadowline interior depth (zero flat glow)
      updateOpticalMaterial(
        registry,
        'lightTaillightBucket',
        '#110306',
        '#290208',
        sim.braking ? 0.08 : !isOff ? 0.04 : 0.01,
        0.32
      );

      // Rear Sculpted Upper LED Signature Blades (`Object_4384` `v=89, v=48`)
      updateOpticalMaterial(
        registry,
        'lightTaillightUpper',
        !isOff || sim.braking ? '#ff261e' : '#3a090c',
        '#ff170f',
        sim.braking ? 3.1 : !isOff ? 1.85 : 0.06,
        0.12
      );

      // Rear Inner Boot Brake Strips (`v=37`) & 3rd Top-Window Brake Bar (`v=60`)
      const brakeLum = sim.braking ? 3.8 : !isOff ? 1.35 : 0.05;
      updateOpticalMaterial(
        registry,
        'lightBrakeInner',
        sim.braking || !isOff ? '#ff2118' : '#38090c',
        '#ff1108',
        brakeLum,
        0.12
      );
      updateOpticalMaterial(
        registry,
        'lightBrakeCenter',
        sim.braking ? '#ff2218' : '#24080a',
        '#ff1008',
        sim.braking ? 4.2 : 0.04,
        0.12
      );

      // Rear Lower Dynamic Outer Blades (Blinks amber when indicating; glows ruby tail/brake otherwise)
      if (leftIndActive) {
        updateOpticalMaterial(
          registry,
          'lightIndRearL',
          leftBlink ? '#ff9400' : '#331c08',
          '#ff7800',
          leftBlink ? 3.5 : 0.06,
          0.14
        );
      } else {
        updateOpticalMaterial(
          registry,
          'lightIndRearL',
          !isOff || sim.braking ? '#ff221a' : '#38090c',
          '#ff160e',
          sim.braking ? 3.2 : !isOff ? 1.75 : 0.06,
          0.12
        );
      }

      if (rightIndActive) {
        updateOpticalMaterial(
          registry,
          'lightIndRearR',
          rightBlink ? '#ff9400' : '#331c08',
          '#ff7800',
          rightBlink ? 3.5 : 0.06,
          0.14
        );
      } else {
        updateOpticalMaterial(
          registry,
          'lightIndRearR',
          !isOff || sim.braking ? '#ff221a' : '#38090c',
          '#ff160e',
          sim.braking ? 3.2 : !isOff ? 1.75 : 0.06,
          0.12
        );
      }

      // Reverse White Lamps (`R`)
      const revOn = sim.gear === 'R' && sim.engineOn;
      updateOpticalMaterial(
        registry,
        'lightReverseRear',
        revOn ? '#ffffff' : '#232830',
        '#f2f7ff',
        revOn ? 3.6 : 0.06,
        0.12
      );
    }

    if (cockpitTextures && sim) {
      const nowMs = state.clock.elapsedTime * 1000;
      const minIntervalMs = perfStateRef.current.isInteriorOrClose ? 70 : 420;
      if (nowMs - lastDisplaySyncAtRef.current >= minIntervalMs) {
        lastDisplaySyncAtRef.current = nowMs;
        cockpitTextures.updateLiveDisplays(sim, customization);
      }
    }
  });

  const handleMeshClick = (e) => {
    const doorId = e.object?.userData?.doorId;
    if (doorId && sim) {
      e.stopPropagation();
      sim.toggleDoor(doorId);
      return;
    }
    const compartmentId = e.object?.userData?.compartmentId;
    if (compartmentId && sim && !sim.activeSeat) {
      e.stopPropagation();
      sim.toggleCompartment?.(compartmentId);
    }
  };

  const handlePointerOver = (e) => {
    const doorId = e.object?.userData?.doorId;
    if (doorId && sim) {
      e.stopPropagation();
      sim.setHoveredCompartment?.(null);
      sim.setHoveredDoor(doorId);
      if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
      return;
    }
    const compartmentId = e.object?.userData?.compartmentId;
    if (compartmentId && sim && !sim.activeSeat) {
      e.stopPropagation();
      sim.setHoveredDoor(null);
      sim.setHoveredCompartment?.(compartmentId);
      if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
    }
  };

  const handlePointerOut = (e) => {
    if (e.object?.userData?.doorId && sim) {
      sim.setHoveredDoor(null);
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    } else if (e.object?.userData?.compartmentId && sim) {
      sim.setHoveredCompartment?.(null);
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    }
  };

  return (
    <group>
      <primitive
        object={gltf.scene}
        position={groundOffset}
        onClick={handleMeshClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      />

      {/* Interactive Cockpit Displays, Steering Controls & Synchronized Door Interaction Bars */}
      {cockpitTextures && (
        <InteriorCockpitDetails
          cockpitTextures={cockpitTextures}
          customization={customization}
          ambientLightingId={customization.ambientLightingId}
          studioThemeId={studioThemeId}
          qualityId={qualityId}
          doorPivots={doorPivots}
          sim={sim}
        />
      )}

      {/* Live Optical Rearview & Door-Mounted Side Mirror Reflection Render Targets */}
      <LiveMirrorRenderer
        mirrorRig={mirrorRig}
        qualityId={qualityId}
        studioThemeId={studioThemeId}
      />

      {/* Detailed BMW M5 G90 S68 V8 M Hybrid Engine Compartment & Synchronized Gas Struts/Hinges */}
      <EngineBayAssembly sim={sim} compartmentPivots={compartmentPivots} />

      {/* Exterior SpotLights, Optical Halo Pupils, Beam Cones, Brake Glow, Wipers & Hotspots */}
      <ExteriorEffectsRig
        sim={sim}
        doorPivots={doorPivots}
        compartmentPivots={compartmentPivots}
        studioThemeId={studioThemeId}
        qualityId={qualityId}
      />

      {/* 3D Harman Kardon Spatial Audio Listener & Door/Window Occlusion Sync */}
      <SpatialCabinAudioSync sim={sim} doorPivots={doorPivots} />

      {/* Front & Rear Physical "THE M5 EXPERIENCE" Number Plates */}
      {plateTextures && (
        <>
          <PhysicalNumberPlate
            textures={plateTextures}
            width={0.495}
            height={0.118}
            position={[0.009, 0.425, 2.5542]}
            rotation={[0, 0, 0]}
          />
          <group
            ref={rearPlatePivotRef}
            position={[0, COMPARTMENT_SPECS.boot.hinge[1], COMPARTMENT_SPECS.boot.hinge[2]]}
          >
            <group
              position={[
                0.009,
                0.772 - COMPARTMENT_SPECS.boot.hinge[1],
                -2.4125 - COMPARTMENT_SPECS.boot.hinge[2],
              ]}
              rotation={[0, Math.PI, 0]}
            >
              <PhysicalNumberPlate
                textures={plateTextures}
                width={0.39}
                height={0.096}
                position={[0, 0, 0]}
                rotation={[-REAR_PLATE_PITCH, 0, 0]}
              />
            </group>
          </group>
        </>
      )}
    </group>
  );
}
