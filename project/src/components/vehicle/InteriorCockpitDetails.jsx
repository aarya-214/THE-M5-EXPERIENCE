import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { perfStateRef } from '../../systems/performance/gpuPerformanceManager';
import { resolveAmbientSettings } from '../../data/customizationCatalog';
import {
  AMBIENT_STRIP_SPECS,
  buildAmbientStripGeometries,
  CUPHOLDER_WELL_POSITIONS,
} from '../../systems/vehicle/ambientLightingSystem';
import { DOOR_SPECS } from '../../systems/vehicle/doorSplitter';

function buildCurvedDisplayGeometry() {
  const segsX = 24;
  const segsY = 2;
  const xStart = 0.542;
  const xEnd = -0.175;
  const yBot = 0.924;
  const yTop = 1.058;

  const sampleZ = (x) => {
    if (x >= 0.18) {
      const t = (xStart - x) / (xStart - 0.18);
      return THREE.MathUtils.lerp(0.594, 0.587, t);
    }
    const t = (0.18 - x) / (0.18 - xEnd);
    return THREE.MathUtils.lerp(0.587, 0.533, t);
  };

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= segsY; iy++) {
    const v = iy / segsY;
    const y = THREE.MathUtils.lerp(yBot, yTop, v);
    const tiltZ = v * 0.0275;
    for (let ix = 0; ix <= segsX; ix++) {
      const u = ix / segsX;
      const x = THREE.MathUtils.lerp(xStart, xEnd, u);
      const z = sampleZ(x) + tiltZ - 0.004;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const rowStride = segsX + 1;
  for (let iy = 0; iy < segsY; iy++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iy * rowStride + ix;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export default function InteriorCockpitDetails({
  cockpitTextures,
  customization = null,
  ambientLightingId = 'motorsport-red',
  studioThemeId = 'dark',
  qualityId = 'balanced',
  doorPivots = null,
  sim = null,
}) {
  const curvedDisplayGeom = useMemo(() => buildCurvedDisplayGeometry(), []);
  const ambientGeoms = useMemo(() => buildAmbientStripGeometries(), []);

  const doorStripRefs = {
    lf: useRef(null),
    rf: useRef(null),
    lr: useRef(null),
    rr: useRef(null),
  };

  const ambientChannelsGroupRef = useRef(null);
  const domeLightRef = useRef(null);
  const dashBounceLightRef = useRef(null);
  const dashBounceTargetIntensityRef = useRef(0);

  const housingMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#0a0c11',
        roughness: 0.78,
        metalness: 0.2,
        side: THREE.DoubleSide,
      }),
    []
  );

  const lensMaterials = useMemo(() => {
    const map = {};
    for (const id of Object.keys(AMBIENT_STRIP_SPECS)) {
      map[id] = new THREE.MeshStandardMaterial({
        color: '#06080d',
        emissive: '#1c69d4',
        emissiveIntensity: 1.0,
        roughness: 0.34,
        metalness: 0.02,
        envMapIntensity: 0.14,
        side: THREE.DoubleSide,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
    }
    return map;
  }, []);

  const cupholderMaterials = useMemo(
    () =>
      CUPHOLDER_WELL_POSITIONS.map(
        () =>
          new THREE.MeshStandardMaterial({
            color: '#06080d',
            emissive: '#e22718',
            emissiveIntensity: 0.85,
            roughness: 0.34,
            metalness: 0.02,
            envMapIntensity: 0.14,
            toneMapped: false,
          })
      ),
    []
  );

  useEffect(() => {
    return () => {
      curvedDisplayGeom.dispose();
      housingMaterial.dispose();
      for (const mat of Object.values(lensMaterials)) {
        mat.dispose();
      }
      for (const mat of cupholderMaterials) {
        mat.dispose();
      }
      for (const channel of Object.values(ambientGeoms)) {
        channel.housing?.dispose();
        channel.lens?.dispose();
      }
    };
  }, [curvedDisplayGeom, ambientGeoms, housingMaterial, lensMaterials, cupholderMaterials]);

  // Keep door Interaction Bar ambient strips perfectly synchronized with the 4 swinging door pivots
  // Also gate recessed ambient strip meshes outside closed doors while keeping light count constant (0 shader recompiles)
  useFrame(() => {
    if (doorPivots) {
      for (const id of ['lf', 'rf', 'lr', 'rr']) {
        const refObj = doorStripRefs[id].current;
        const pivot = doorPivots[id];
        if (refObj && pivot && Math.abs(refObj.rotation.y - pivot.rotation.y) > 1e-4) {
          refObj.rotation.y = pivot.rotation.y;
        }
      }
    }

    const pState = perfStateRef.current;
    const anyDoorOpen = Boolean(
      sim?.doors?.lf || sim?.doors?.rf || sim?.doors?.lr || sim?.doors?.rr
    );
    const insideOrOpen = pState.isInteriorOrClose || anyDoorOpen;

    if (ambientChannelsGroupRef.current) {
      ambientChannelsGroupRef.current.visible = insideOrOpen;
    }
    if (dashBounceLightRef.current) {
      const showDetailed = insideOrOpen && qualityId !== 'eco' && pState.tier < 2;
      dashBounceLightRef.current.intensity = showDetailed
        ? dashBounceTargetIntensityRef.current
        : 0;
    }
  });

  if (!cockpitTextures) return null;

  const ambient = resolveAmbientSettings(customization || { ambientLightingId });
  const { enabled, syncZones, brightness, zones, isMTrack, secondaryHex } = ambient;
  const isDarkStudio = studioThemeId === 'dark';
  const engineLit = Boolean(sim?.engineOn || sim?.headlightMode !== 'off');
  const brightnessCurve = 0.16 + 0.9 * brightness;
  const themeBoost = isDarkStudio ? 1.15 : 0.96;
  const powerScale = engineLit ? 1.0 : 0.82;
  const barIntensity = enabled ? Number((brightnessCurve * themeBoost * powerScale).toFixed(3)) : 0;
  const hvacRightHex =
    enabled && isMTrack && syncZones ? secondaryHex : zones.dashboard;
  const domeIntensity = sim?.interiorDomeLight
    ? isDarkStudio
      ? 1.02
      : 0.9
    : !enabled
      ? isDarkStudio
        ? 0.22
        : 0.18
      : (isDarkStudio ? 0.56 : 0.32) * (0.35 + 0.65 * brightness);

  // Imperatively synchronize every Three.js LED Lens material & cabin pointLight with active RGB state
  useLayoutEffect(() => {
    const tmpColor = new THREE.Color();
    for (const [id, spec] of Object.entries(AMBIENT_STRIP_SPECS)) {
      const mat = lensMaterials[id];
      if (!mat) continue;
      const targetHex = id === 'dashCentreRight' ? hvacRightHex : zones[spec.zone];
      if (enabled) {
        tmpColor.set(targetHex);
        // Keep base diffuse low so warm studio directional/HDRI light never shifts LED hue greenish/yellowish
        mat.color.copy(tmpColor).multiplyScalar(0.18);
        mat.emissive.copy(tmpColor);
        mat.emissiveIntensity = barIntensity * (spec.intensityScale || 1);
        mat.roughness = 0.34;
        mat.envMapIntensity = 0.14;
      } else {
        mat.color.set('#151922');
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
        mat.roughness = 0.44;
        mat.envMapIntensity = 0.68;
      }
      mat.userData.ambientHex = enabled ? targetHex : '#000000';
      mat.needsUpdate = true;
    }

    for (const mat of cupholderMaterials) {
      if (enabled) {
        tmpColor.set(zones.console);
        mat.color.copy(tmpColor).multiplyScalar(0.18);
        mat.emissive.copy(tmpColor);
        mat.emissiveIntensity = barIntensity * 0.72;
        mat.roughness = 0.34;
        mat.envMapIntensity = 0.14;
      } else {
        mat.color.set('#151922');
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
        mat.roughness = 0.44;
        mat.envMapIntensity = 0.68;
      }
      mat.needsUpdate = true;
    }

    const syncLight = (ref, hex, intensityVal) => {
      const light = ref.current;
      if (!light) return;
      light.color.set(hex);
      light.intensity = intensityVal;
    };

    const spillScale = (isDarkStudio ? 1.0 : 0.56) * brightness;
    syncLight(
      domeLightRef,
      sim?.interiorDomeLight ? '#fff7eb' : !enabled ? '#e8eef8' : zones.dashboard,
      domeIntensity
    );
    dashBounceTargetIntensityRef.current = enabled ? 0.92 * spillScale : 0;
    syncLight(dashBounceLightRef, zones.dashboard, dashBounceTargetIntensityRef.current);
  }, [
    lensMaterials,
    cupholderMaterials,
    enabled,
    barIntensity,
    brightness,
    hvacRightHex,
    zones,
    isDarkStudio,
    domeIntensity,
    sim?.interiorDomeLight,
  ]);

  const staticStripEntries = Object.entries(AMBIENT_STRIP_SPECS).filter(([, spec]) => !spec.door);
  const doorStripEntries = (doorId) =>
    Object.entries(AMBIENT_STRIP_SPECS).filter(([, spec]) => spec.door === doorId);

  const renderRecessedChannel = (id, hex, spec) => {
    const channel = ambientGeoms[id];
    const lensMat = lensMaterials[id];
    if (!channel || !lensMat) return null;
    return (
      <group key={id} name={`AmbientChannel_${id}`}>
        <mesh
          name={`Ambient_${id}_Housing`}
          geometry={channel.housing}
          material={housingMaterial}
          renderOrder={1}
        />
        <mesh
          name={`Ambient_${id}_Lens`}
          geometry={channel.lens}
          material={lensMat}
          renderOrder={2}
          userData={{ ambientZone: spec.zone, ambientHex: enabled ? hex : '#000000' }}
        />
      </group>
    );
  };

  const setCursor = (pointer) => {
    if (typeof document !== 'undefined') {
      document.body.style.cursor = pointer ? 'pointer' : '';
    }
  };

  return (
    <group name="BMW_M5_G90_CockpitDetails">
      {/* 1. Interactive BMW Curved Display (Cluster + Clickable iDrive 8.5 Screen) */}
      <mesh
        name="Cockpit_CurvedDisplay"
        geometry={curvedDisplayGeom}
        userData={{ interactiveId: 'curved-display', interactiveLabel: 'BMW Curved Display' }}
        onClick={(e) => {
          if (!sim || !e.uv) return;
          const handled = cockpitTextures.handleDisplayClick(e.uv, sim, customization);
          if (handled) e.stopPropagation();
        }}
        onPointerOver={() => setCursor(true)}
        onPointerOut={() => setCursor(false)}
      >
        <meshStandardMaterial
          map={cockpitTextures.curvedDisplayMap}
          emissiveMap={cockpitTextures.curvedDisplayMap}
          emissive="#ffffff"
          emissiveIntensity={sim?.engineOn ? 1.05 : 0.72}
          roughness={0.14}
          metalness={0.08}
        />
      </mesh>

      {/* 2. Windshield Holographic Head-Up Display (visible when engine active) */}
      <mesh
        name="Cockpit_WindshieldHUD"
        position={[0.395, 1.152, 0.775]}
        rotation={[-0.08, 0, 0]}
        visible={Boolean(sim?.engineOn)}
        userData={{ interactiveId: 'windshield-hud', interactiveLabel: 'M Head-Up Display' }}
      >
        <planeGeometry args={[0.165, 0.078]} />
        <meshBasicMaterial
          map={cockpitTextures.hudMap}
          transparent
          opacity={0.72}
          depthWrite={false}
          side={THREE.FrontSide}
        />
      </mesh>

      {/* 3. Steering Wheel 12-o'clock Marker & Clickable M1/M2 Sport Mode Buttons */}
      <group name="Cockpit_SteeringDetails">
        <mesh
          name="Cockpit_Steering12OClockMarker"
          position={[0.395, 0.991, 0.369]}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.0206, 0.0206, 0.022, 16]} />
          <meshStandardMaterial color="#d41f17" roughness={0.44} metalness={0.08} />
        </mesh>

        <mesh
          name="Cockpit_ButtonM1"
          position={[0.474, 0.923, 0.356]}
          rotation={[-0.30, 0.14, 0]}
          userData={{ interactiveId: 'm1-button', interactiveLabel: 'M1 Sport Mode' }}
          onClick={(e) => {
            e.stopPropagation();
            sim?.setDriveMode('SPORT');
          }}
          onPointerOver={() => setCursor(true)}
          onPointerOut={() => setCursor(false)}
        >
          <boxGeometry args={[0.015, 0.011, 0.007]} />
          <meshStandardMaterial
            color="#d92218"
            emissive="#450805"
            emissiveIntensity={sim?.driveMode === 'SPORT' ? 1.2 : 0.35}
            roughness={0.32}
            metalness={0.25}
          />
        </mesh>
        <mesh
          name="Cockpit_ButtonM2"
          position={[0.316, 0.923, 0.356]}
          rotation={[-0.30, -0.14, 0]}
          userData={{ interactiveId: 'm2-button', interactiveLabel: 'M2 Sport+ & Boost' }}
          onClick={(e) => {
            e.stopPropagation();
            sim?.setDriveMode('SPORT_PLUS');
            sim?.activateBoost();
          }}
          onPointerOver={() => setCursor(true)}
          onPointerOut={() => setCursor(false)}
        >
          <boxGeometry args={[0.015, 0.011, 0.007]} />
          <meshStandardMaterial
            color="#d92218"
            emissive="#450805"
            emissiveIntensity={sim?.driveMode === 'SPORT_PLUS' ? 1.2 : 0.35}
            roughness={0.32}
            metalness={0.25}
          />
        </mesh>
      </group>

      {/* 4. Interactive Centre Console Deck (Clicking triggers Engine Start / Music toggle!) */}
      <group name="Cockpit_CentreConsoleDeck">
        <mesh
          name="Cockpit_ConsoleTouchSurface"
          position={[0.0, 0.7525, 0.232]}
          rotation={[-Math.PI / 2, 0, Math.PI]}
          userData={{ interactiveId: 'console-controls', interactiveLabel: 'Start/Stop & Console' }}
          onClick={(e) => {
            e.stopPropagation();
            if (!sim) return;
            // Top-left quadrant (+X, +Z on panel) corresponds to Start/Stop button (`uv.x < 0.4, uv.y > 0.55`)
            if (e.uv && e.uv.x < 0.42 && e.uv.y > 0.52) {
              sim.toggleEngine();
            } else {
              sim.togglePlayMusic();
            }
          }}
          onPointerOver={() => setCursor(true)}
          onPointerOut={() => setCursor(false)}
        >
          <planeGeometry args={[0.168, 0.175]} />
          <meshStandardMaterial
            map={cockpitTextures.consoleDeckMap}
            emissiveMap={cockpitTextures.consoleDeckMap}
            emissive="#ffffff"
            emissiveIntensity={sim?.engineOn ? 0.95 : 0.6}
            roughness={0.14}
            metalness={0.18}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>

        <mesh
          name="Cockpit_IdriveCrystalRing"
          position={[-0.0302, 0.756, 0.266]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <torusGeometry args={[0.0235, 0.0024, 10, 28]} />
          <meshStandardMaterial color="#b9c3d1" metalness={0.88} roughness={0.22} />
        </mesh>
      </group>

      {/* 5. Rear Console Digital Climate Control Screen */}
      <group position={[0.0, 0.562, -0.3375]} rotation={[0, Math.PI, 0]}>
        <mesh>
          <planeGeometry args={[0.108, 0.056]} />
          <meshStandardMaterial
            map={cockpitTextures.rearClimateMap}
            emissiveMap={cockpitTextures.rearClimateMap}
            emissive="#ffffff"
            emissiveIntensity={sim?.engineOn ? 0.9 : 0.45}
            roughness={0.15}
            metalness={0.1}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      </group>

      {/* 6. Symmetric Front Seat Headrest ///M5 Neck Badges */}
      {[0.4, -0.4].map((xPos, idx) => (
        <mesh
          key={xPos}
          name={`Cockpit_HeadrestBadge_${idx === 0 ? 'Driver' : 'Passenger'}`}
          position={[xPos, 1.082, -0.357]}
          rotation={[-0.38, 0, 0]}
        >
          <planeGeometry args={[0.06, 0.029]} />
          <meshStandardMaterial
            map={cockpitTextures.m5HeadrestMap}
            emissiveMap={cockpitTextures.m5HeadrestMap}
            emissive="#ffffff"
            emissiveIntensity={sim?.engineOn ? 0.68 : 0.36}
            roughness={0.28}
            metalness={0.55}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      ))}

      {/* 7. Recessed OEM BMW Interaction Bar, Upper Door Trim Channels, Console & Soft Footwell Wash */}
      <group name="Cockpit_AmbientInteractionBar">
        <group ref={ambientChannelsGroupRef}>
          {/* Static Cabin Contours (Dashboard & Centre Console Flanks) */}
          {staticStripEntries.map(([id, spec]) => {
            const hex = id === 'dashCentreRight' ? hvacRightHex : zones[spec.zone];
            return renderRecessedChannel(id, hex, spec);
          })}

          {/* Hinge-synced Door Ambient Light Channels (Strictly integrated along upper carbon/black trim groove) */}
          {['lf', 'rf', 'lr', 'rr'].map((doorId) => {
            const h = DOOR_SPECS[doorId].hinge;
            const entries = doorStripEntries(doorId);
            return (
              <group key={doorId} ref={doorStripRefs[doorId]} position={[h[0], h[1], h[2]]}>
                <group position={[-h[0], -h[1], -h[2]]}>
                  {entries.map(([id, spec]) => renderRecessedChannel(id, zones[spec.zone], spec))}
                </group>
              </group>
            );
          })}

          {/* Subtle Recessed Cupholder Well Floor Illumination Rings */}
          {CUPHOLDER_WELL_POSITIONS.map(([cx, cy, cz], idx) => (
            <mesh
              key={`cup-${idx}`}
              name={`Ambient_Cupholder_${idx}`}
              position={[cx, cy, cz]}
              rotation={[Math.PI / 2, 0, 0]}
              material={cupholderMaterials[idx]}
              renderOrder={2}
              userData={{ ambientZone: 'console', ambientHex: enabled ? zones.console : '#000000' }}
            >
              <torusGeometry args={[0.024, 0.0009, 8, 28]} />
            </mesh>
          ))}
        </group>

        {/* Consolidated Fixed-Count Interior Illumination (Always mounted -> 0 shader recompiles) */}
        <pointLight
          ref={domeLightRef}
          name="AmbientLight_Dome"
          position={[0.0, 1.24, 0.16]}
          intensity={domeIntensity}
          distance={2.8}
          decay={1.6}
          color={sim?.interiorDomeLight ? '#fff7eb' : !enabled ? '#e8eef8' : zones.dashboard}
        />
        <pointLight
          ref={dashBounceLightRef}
          name="AmbientLight_Dashboard"
          position={[0.0, 0.78, 0.36]}
          intensity={enabled && qualityId !== 'eco' ? 0.75 * brightness : 0}
          distance={2.2}
          decay={1.6}
          color={zones.dashboard}
        />
      </group>
    </group>
  );
}
