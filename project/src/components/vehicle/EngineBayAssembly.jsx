import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createEngineBayTextures } from '../../systems/vehicle/engineBayTextureFactory.js';

const HOOD_HINGE = new THREE.Vector3(0.0, 1.046, 0.942);
const STRUT_X = 0.635;
const STRUT_CHASSIS_L = new THREE.Vector3(STRUT_X, 0.855, 1.24);
const STRUT_CHASSIS_R = new THREE.Vector3(-STRUT_X, 0.855, 1.24);
const STRUT_HOOD_LOCAL_L = new THREE.Vector3(STRUT_X, -0.121, 0.738);
const STRUT_HOOD_LOCAL_R = new THREE.Vector3(-STRUT_X, -0.121, 0.738);

function createTaperedCoverGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.235, -0.27);
  shape.lineTo(0.235, -0.27);
  shape.quadraticCurveTo(0.258, -0.14, 0.236, 0.045);
  shape.lineTo(0.186, 0.25);
  shape.quadraticCurveTo(0.142, 0.285, 0, 0.292);
  shape.quadraticCurveTo(-0.142, 0.285, -0.186, 0.25);
  shape.lineTo(-0.236, 0.045);
  shape.quadraticCurveTo(-0.258, -0.14, -0.235, -0.27);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.034,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.018,
    bevelSegments: 4,
    curveSegments: 20,
  });
  geom.rotateX(-Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function createCarbonWedgeInsertGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.088, -0.245);
  shape.lineTo(0.088, -0.245);
  shape.lineTo(0.068, 0.225);
  shape.quadraticCurveTo(0, 0.255, -0.068, 0.225);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  geom.rotateX(-Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function createChevronSlotGeometry() {
  // Hooked BMW M5 G90 gill contour (`>`) pointing outboard-forward
  const shape = new THREE.Shape();
  shape.moveTo(0.0, 0.0);
  shape.lineTo(0.072, -0.022);
  shape.lineTo(0.095, 0.006);
  shape.lineTo(0.076, 0.015);
  shape.lineTo(0.064, -0.004);
  shape.lineTo(0.006, 0.014);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.0015,
    bevelSize: 0.0015,
    bevelSegments: 2,
  });
  geom.rotateX(-Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function createFacetedAirboxGeometry() {
  // Pentagonal beveled G90 air filter housing footprint
  const shape = new THREE.Shape();
  shape.moveTo(-0.078, -0.125);
  shape.lineTo(0.072, -0.125);
  shape.lineTo(0.086, 0.03);
  shape.lineTo(0.056, 0.125);
  shape.lineTo(-0.062, 0.125);
  shape.lineTo(-0.086, 0.015);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.072,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  geom.rotateX(-Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function createChargePodGeometry() {
  // Sculpted tapered side charge-cooler/valve pod alongside strut towers
  const shape = new THREE.Shape();
  shape.moveTo(-0.048, -0.205);
  shape.lineTo(0.046, -0.195);
  shape.quadraticCurveTo(0.062, 0.0, 0.044, 0.185);
  shape.lineTo(-0.046, 0.20);
  shape.quadraticCurveTo(-0.058, 0.0, -0.048, -0.205);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  geom.rotateX(-Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function createStrutBraceCurveGeometry() {
  const mainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.635, 0.885, 1.46),
    new THREE.Vector3(-0.535, 0.905, 1.32),
    new THREE.Vector3(-0.34, 0.945, 1.20),
    new THREE.Vector3(0.0, 0.96, 1.175),
    new THREE.Vector3(0.34, 0.945, 1.20),
    new THREE.Vector3(0.535, 0.905, 1.32),
    new THREE.Vector3(0.635, 0.885, 1.46),
  ]);
  return new THREE.TubeGeometry(mainCurve, 48, 0.0155, 14, false);
}

function createDiagonalBraceGeometry(sign) {
  const c = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sign * 0.34, 0.942, 1.205),
    new THREE.Vector3(sign * 0.44, 0.916, 1.38),
    new THREE.Vector3(sign * 0.535, 0.884, 1.54),
  ]);
  return new THREE.TubeGeometry(c, 20, 0.0125, 12, false);
}

function createCoolantHoseCurveGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.425, 0.805, 1.915),
    new THREE.Vector3(-0.34, 0.768, 1.978),
    new THREE.Vector3(-0.16, 0.79, 1.995),
    new THREE.Vector3(0.0, 0.798, 2.005),
    new THREE.Vector3(0.16, 0.785, 1.995),
    new THREE.Vector3(0.33, 0.768, 1.976),
    new THREE.Vector3(0.425, 0.805, 1.915),
  ]);
  return new THREE.TubeGeometry(curve, 40, 0.014, 14, false);
}

function createSecondaryCoolantReturnGeometry(sign) {
  const c = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sign * 0.145, 0.792, 1.99),
    new THREE.Vector3(sign * 0.18, 0.785, 1.91),
    new THREE.Vector3(sign * 0.22, 0.77, 1.82),
  ]);
  return new THREE.TubeGeometry(c, 16, 0.0085, 10, false);
}

function createTurboYChargePipeGeometry(sign) {
  // Local to `engineCoreRef` ([0, 0.56, 1.56]) -> spans world y: 0.725..0.825, z: 1.80..2.01 under the cover nose
  const c = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sign * 0.145, 0.265, 0.24),
    new THREE.Vector3(sign * 0.125, 0.242, 0.31),
    new THREE.Vector3(sign * 0.105, 0.205, 0.385),
    new THREE.Vector3(sign * 0.095, 0.165, 0.45),
  ]);
  return new THREE.TubeGeometry(c, 18, 0.025, 14, false);
}

function createHvCableCurveGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.56, 0.835, 1.36),
    new THREE.Vector3(-0.585, 0.845, 1.50),
    new THREE.Vector3(-0.585, 0.835, 1.66),
    new THREE.Vector3(-0.50, 0.785, 1.76),
    new THREE.Vector3(-0.42, 0.76, 1.82),
  ]);
  return new THREE.TubeGeometry(curve, 24, 0.0085, 10, false);
}

function createWireLoomCurveGeometry(sign) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sign * 0.44, 0.83, 1.22),
    new THREE.Vector3(sign * 0.57, 0.835, 1.38),
    new THREE.Vector3(sign * 0.59, 0.83, 1.62),
    new THREE.Vector3(sign * 0.58, 0.805, 1.86),
    new THREE.Vector3(sign * 0.53, 0.77, 2.05),
  ]);
  return new THREE.TubeGeometry(curve, 28, 0.008, 10, false);
}

/**
 * Photorealistic BMW M5 G90 (S68 4.4L Twin-Turbo V8 M Hybrid) Under-Bonnet Assembly.
 * Features sculpted PA66-GF30 housings, carbon-twill centerpiece with 3D crimson chevrons,
 * sand-cast V8 banks, braided thermal crossover, Y-pipe turbo ducts, multi-pin connectors,
 * factory decals, P-clamps, articulated hinges, and telescoping gas struts.
 */
export default function EngineBayAssembly({ sim, compartmentPivots }) {
  const [textures, setTextures] = useState(null);

  const rootGroupRef = useRef(null);
  const engineCoreRef = useRef(null);
  const hoodHingeArmGroupRef = useRef(null);
  const barrelLeftRef = useRef(null);
  const barrelRightRef = useRef(null);
  const rodLeftRef = useRef(null);
  const rodRightRef = useRef(null);

  const tmpVec = useMemo(() => new THREE.Vector3(), []);
  const tmpEuler = useMemo(() => new THREE.Euler(), []);

  useEffect(() => {
    const texSet = createEngineBayTextures();
    setTextures(texSet);
    return () => texSet?.dispose();
  }, []);

  const geometries = useMemo(() => {
    return {
      cover: createTaperedCoverGeometry(),
      coverCarbonWedge: createCarbonWedgeInsertGeometry(),
      chevronSlot: createChevronSlotGeometry(),
      airboxBody: createFacetedAirboxGeometry(),
      chargePod: createChargePodGeometry(),
      strutMain: createStrutBraceCurveGeometry(),
      strutDiagL: createDiagonalBraceGeometry(1),
      strutDiagR: createDiagonalBraceGeometry(-1),
      coolantHose: createCoolantHoseCurveGeometry(),
      coolantRetL: createSecondaryCoolantReturnGeometry(1),
      coolantRetR: createSecondaryCoolantReturnGeometry(-1),
      turboYLeft: createTurboYChargePipeGeometry(1),
      turboYRight: createTurboYChargePipeGeometry(-1),
      hvCable: createHvCableCurveGeometry(),
      wireLoomL: createWireLoomCurveGeometry(1),
      wireLoomR: createWireLoomCurveGeometry(-1),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g?.dispose());
    };
  }, [geometries]);

  const materials = useMemo(() => {
    const tex = textures;
    return {
      deepCavityMatte: new THREE.MeshStandardMaterial({
        color: '#090b0e',
        roughness: 0.92,
        metalness: 0.08,
      }),
      matteChassisPlastic: new THREE.MeshStandardMaterial({
        color: '#13161b',
        map: tex?.pa66GrainMap || null,
        bumpMap: tex?.pa66BumpMap || null,
        bumpScale: 0.0022,
        roughnessMap: tex?.pa66RoughMap || null,
        roughness: 0.85,
        metalness: 0.1,
      }),
      moldedPa66Plastic: new THREE.MeshStandardMaterial({
        color: '#1c2028',
        map: tex?.pa66GrainMap || null,
        bumpMap: tex?.pa66BumpMap || null,
        bumpScale: 0.0028,
        roughnessMap: tex?.pa66RoughMap || null,
        roughness: 0.72,
        metalness: 0.14,
      }),
      coverCompositeShell: new THREE.MeshPhysicalMaterial({
        color: '#1b1f26',
        map: tex?.pa66GrainMap || null,
        bumpMap: tex?.pa66BumpMap || null,
        bumpScale: 0.0032,
        roughnessMap: tex?.pa66RoughMap || null,
        roughness: 0.56,
        metalness: 0.16,
        clearcoat: 0.22,
        clearcoatRoughness: 0.42,
      }),
      coverCarbonCenter: new THREE.MeshPhysicalMaterial({
        color: '#252a33',
        map: tex?.compositeWeaveMap || null,
        bumpMap: tex?.compositeBumpMap || null,
        bumpScale: 0.0024,
        roughness: 0.28,
        metalness: 0.22,
        clearcoat: 0.55,
        clearcoatRoughness: 0.2,
      }),
      rubberHose: new THREE.MeshStandardMaterial({
        color: '#0f1115',
        bumpMap: tex?.corrugatedConduitBumpMap || null,
        bumpScale: 0.003,
        roughness: 0.82,
        metalness: 0.05,
      }),
      smoothEpdmHose: new THREE.MeshStandardMaterial({
        color: '#12151a',
        roughness: 0.76,
        metalness: 0.06,
      }),
      castAluminum: new THREE.MeshStandardMaterial({
        color: '#9199a6',
        bumpMap: tex?.castMetalBumpMap || null,
        bumpScale: 0.0025,
        roughnessMap: tex?.castMetalRoughMap || null,
        roughness: 0.48,
        metalness: 0.88,
      }),
      brushedAluminum: new THREE.MeshStandardMaterial({
        color: '#cdd5e0',
        roughness: 0.21,
        metalness: 0.94,
      }),
      darkAnodizedAlloy: new THREE.MeshStandardMaterial({
        color: '#232831',
        bumpMap: tex?.castMetalBumpMap || null,
        bumpScale: 0.0014,
        roughness: 0.36,
        metalness: 0.8,
      }),
      valveCoverTitanium: new THREE.MeshStandardMaterial({
        color: '#4c5461',
        bumpMap: tex?.castMetalBumpMap || null,
        bumpScale: 0.0026,
        roughnessMap: tex?.castMetalRoughMap || null,
        roughness: 0.5,
        metalness: 0.74,
      }),
      mCrimsonAccent: new THREE.MeshStandardMaterial({
        color: '#d91820',
        roughness: 0.3,
        metalness: 0.32,
        emissive: '#380407',
        emissiveIntensity: 0.22,
      }),
      hvOrangeConduit: new THREE.MeshStandardMaterial({
        color: '#ea580c',
        bumpMap: tex?.corrugatedConduitBumpMap || null,
        bumpScale: 0.003,
        roughness: 0.44,
        metalness: 0.1,
      }),
      washerCapBlue: new THREE.MeshStandardMaterial({
        color: '#0b66c3',
        roughness: 0.34,
        metalness: 0.14,
      }),
      oemBlueStripe: new THREE.MeshStandardMaterial({
        color: '#1d4ed8',
        roughness: 0.45,
        metalness: 0.1,
      }),
      smokedTank: new THREE.MeshPhysicalMaterial({
        color: '#2b303a',
        roughness: 0.22,
        metalness: 0.08,
        clearcoat: 0.35,
        clearcoatRoughness: 0.2,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m?.dispose());
    };
  }, [materials]);

  // Synchronize steel bonnet hinges, telescopic hydraulic gas struts, and running V8 micro-rock
  // Also completely cull all ~156 under-bonnet meshes whenever the front hood is shut!
  useFrame((state) => {
    const hoodRot = compartmentPivots?.hood?.rotation?.x ?? 0;
    const isHoodVisible = hoodRot > 0.004 || Boolean(sim?.compartments?.hood);
    if (rootGroupRef.current) {
      rootGroupRef.current.visible = isHoodVisible;
    }
    if (!isHoodVisible) return;

    if (hoodHingeArmGroupRef.current) {
      hoodHingeArmGroupRef.current.rotation.x = hoodRot;
    }

    tmpEuler.set(hoodRot, 0, 0);
    const updateStrut = (chassisAnchor, hoodLocalAnchor, barrelObj, rodObj) => {
      if (!barrelObj || !rodObj) return;
      tmpVec.copy(hoodLocalAnchor).applyEuler(tmpEuler).add(HOOD_HINGE);
      barrelObj.position.copy(chassisAnchor);
      barrelObj.lookAt(tmpVec);
      rodObj.position.copy(tmpVec);
      rodObj.lookAt(chassisAnchor);
    };

    updateStrut(STRUT_CHASSIS_L, STRUT_HOOD_LOCAL_L, barrelLeftRef.current, rodLeftRef.current);
    updateStrut(STRUT_CHASSIS_R, STRUT_HOOD_LOCAL_R, barrelRightRef.current, rodRightRef.current);

    if (engineCoreRef.current) {
      if (sim?.engineOn) {
        const rpm = Math.max(700, sim.rpm || 800);
        const amp = sim.boostActive ? 0.0026 : Math.min(0.0022, 0.0009 + (rpm - 700) / 4800000);
        const freq = 22 + (rpm / 7500) * 32;
        engineCoreRef.current.rotation.z =
          Math.sin(state.clock.elapsedTime * freq) * amp +
          Math.cos(state.clock.elapsedTime * freq * 1.7) * (amp * 0.4);
      } else {
        engineCoreRef.current.rotation.z = THREE.MathUtils.lerp(engineCoreRef.current.rotation.z, 0, 0.15);
      }
    }
  });

  const strutRingBolts = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
  const gillOffsets = [0.16, 0.055, -0.05, -0.155];
  const clampXs = [-0.36, -0.18, 0.0, 0.18, 0.36];
  const fluteAngles = Array.from({ length: 12 }, (_, idx) => (idx / 12) * Math.PI * 2);

  return (
    <group ref={rootGroupRef} visible={Boolean(sim?.compartments?.hood)} name="M5_G90_EngineBayAssembly">
      {/* 1. Acoustic Chassis Under-Tray, Deep Sump AO Floor & Firewall Bulkhead */}
      <group name="EngineBayEnclosure">
        {/* Deep matte cavity under-shield + shadow catcher floor */}
        <mesh position={[0, 0.562, 1.66]} material={materials.deepCavityMatte} receiveShadow>
          <boxGeometry args={[1.22, 0.025, 1.06]} />
        </mesh>
        <mesh position={[0, 0.545, 2.15]} rotation={[0.14, 0, 0]} material={materials.deepCavityMatte} receiveShadow>
          <boxGeometry args={[1.18, 0.025, 0.24]} />
        </mesh>
        {/* Left & Right Stamped Frame Rails with Stiffening Flanges */}
        {[0.415, -0.415].map((rx) => (
          <group key={`rail-${rx}`} position={[rx, 0.625, 1.66]}>
            <mesh material={materials.darkAnodizedAlloy} castShadow receiveShadow>
              <boxGeometry args={[0.055, 0.095, 0.98]} />
            </mesh>
            <mesh position={[0, 0.05, 0]} material={materials.castAluminum}>
              <boxGeometry args={[0.068, 0.008, 0.96]} />
            </mesh>
          </group>
        ))}
        {/* Wheelhouse Splash Shields tucked cleanly beneath painted aprons */}
        {[0.485, -0.485].map((sx) => (
          <mesh key={`splash-${sx}`} position={[sx, 0.655, 1.66]} material={materials.matteChassisPlastic} receiveShadow>
            <boxGeometry args={[0.022, 0.18, 0.94]} />
          </mesh>
        ))}
        {/* Acoustic Ribbed Firewall Bulkhead & Cowl Trough */}
        <mesh position={[0, 0.77, 1.155]} rotation={[-0.18, 0, 0]} material={materials.matteChassisPlastic} receiveShadow>
          <boxGeometry args={[1.26, 0.36, 0.04]} />
        </mesh>
        {[-0.42, -0.21, 0, 0.21, 0.42].map((bx) => (
          <mesh
            key={`fw-rib-${bx}`}
            position={[bx, 0.79, 1.18]}
            rotation={[-0.18, 0, 0]}
            material={materials.moldedPa66Plastic}
          >
            <boxGeometry args={[0.016, 0.24, 0.018]} />
          </mesh>
        ))}
        {/* Continuous Dual-Bulb Rubber Cowl Weatherstrip Seal */}
        <mesh position={[0, 0.965, 1.16]} material={materials.smoothEpdmHose}>
          <boxGeometry args={[1.22, 0.016, 0.024]} />
        </mesh>
      </group>

      {/* 2. Twin Strut Tower Domes, CNC 3-Bolt Top Hats & Curved Aluminum Cross-Bay Strut Brace */}
      <group name="StrutTowerSystem">
        {[1, -1].map((sign) => (
          <group key={`tower-${sign}`} position={[sign * 0.535, 0.858, 1.54]}>
            <mesh material={materials.matteChassisPlastic} receiveShadow>
              <cylinderGeometry args={[0.092, 0.118, 0.024, 28]} />
            </mesh>
            <mesh position={[0, 0.014, 0]} material={materials.castAluminum} castShadow receiveShadow>
              <cylinderGeometry args={[0.068, 0.072, 0.014, 28]} />
            </mesh>
            {/* Central recessed damper nut & anodized dust cap */}
            <mesh position={[0, 0.022, 0]} material={materials.darkAnodizedAlloy}>
              <cylinderGeometry args={[0.028, 0.03, 0.014, 20]} />
            </mesh>
            <mesh position={[0, 0.03, 0]} material={materials.brushedAluminum}>
              <cylinderGeometry args={[0.011, 0.011, 0.005, 6]} />
            </mesh>
            {strutRingBolts.map((a, idx) => (
              <group key={idx} position={[Math.cos(a) * 0.052, 0.021, Math.sin(a) * 0.052]}>
                <mesh material={materials.darkAnodizedAlloy}>
                  <cylinderGeometry args={[0.009, 0.009, 0.003, 12]} />
                </mesh>
                <mesh position={[0, 0.003, 0]} material={materials.brushedAluminum}>
                  <cylinderGeometry args={[0.006, 0.006, 0.006, 6]} />
                </mesh>
              </group>
            ))}
          </group>
        ))}

        {/* Curved Anodized Aluminum Firewall Strut Brace + Billet Machined Clevis Ends */}
        <mesh geometry={geometries.strutMain} material={materials.darkAnodizedAlloy} castShadow receiveShadow />
        <mesh geometry={geometries.strutDiagL} material={materials.darkAnodizedAlloy} castShadow receiveShadow />
        <mesh geometry={geometries.strutDiagR} material={materials.darkAnodizedAlloy} castShadow receiveShadow />

        {/* Cowl Brace Center Machined Clamp Sleeve */}
        <mesh position={[0, 0.96, 1.175]} rotation={[0, 0, Math.PI / 2]} material={materials.brushedAluminum}>
          <cylinderGeometry args={[0.0185, 0.0185, 0.036, 18]} />
        </mesh>

        {/* Rear Fender Strut Anchor Flange Plates */}
        {[1, -1].map((sign) => (
          <group key={`brace-mnt-${sign}`} position={[sign * 0.635, 0.882, 1.46]} rotation={[0, sign * 0.25, 0]}>
            <mesh material={materials.darkAnodizedAlloy} castShadow>
              <boxGeometry args={[0.052, 0.016, 0.084]} />
            </mesh>
            {[-0.024, 0.024].map((bz) => (
              <mesh key={bz} position={[0, 0.01, bz]} material={materials.brushedAluminum}>
                <cylinderGeometry args={[0.006, 0.006, 0.008, 6]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* 3. S68 4.4L Twin-Turbo V8 Engine Core & Hero Carbon-Trimmed "BMW M Power" Cover */}
      <group ref={engineCoreRef} position={[0, 0.56, 1.56]} name="S68_V8_EngineCore">
        {/* Sand-Cast Aluminum Crankcase & Front Timing Cover with Structural Webbing */}
        <mesh position={[0, 0.12, 0.02]} material={materials.castAluminum} castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.22, 0.58]} />
        </mesh>
        {/* Front Accessory Drive Housing & Ribbed Harmonic Damper Pulleys */}
        <mesh position={[0, 0.145, 0.32]} material={materials.darkAnodizedAlloy} castShadow>
          <boxGeometry args={[0.32, 0.17, 0.032]} />
        </mesh>
        <mesh position={[0, 0.105, 0.342]} rotation={[Math.PI / 2, 0, 0]} material={materials.castAluminum}>
          <cylinderGeometry args={[0.068, 0.068, 0.024, 28]} />
        </mesh>
        <mesh position={[0, 0.105, 0.355]} rotation={[Math.PI / 2, 0, 0]} material={materials.brushedAluminum}>
          <cylinderGeometry args={[0.022, 0.022, 0.008, 12]} />
        </mesh>
        {[-0.105, 0.105].map((px) => (
          <mesh key={px} position={[px, 0.17, 0.34]} rotation={[Math.PI / 2, 0, 0]} material={materials.darkAnodizedAlloy}>
            <cylinderGeometry args={[0.036, 0.036, 0.022, 20]} />
          </mesh>
        ))}

        {/* Angled V8 Magnesium Valve Covers, Heat Shields & High-Temp Manifold Wraps */}
        {[1, -1].map((sign) => (
          <group
            key={`vbank-${sign}`}
            position={[sign * 0.205, 0.215, 0.0]}
            rotation={[0.08, 0, sign * -0.44]}
          >
            <mesh material={materials.valveCoverTitanium} castShadow receiveShadow>
              <boxGeometry args={[0.175, 0.095, 0.56]} />
            </mesh>
            {[-0.2, -0.1, 0, 0.1, 0.2].map((rz) => (
              <mesh key={rz} position={[0, 0.05, rz]} material={materials.castAluminum} castShadow>
                <boxGeometry args={[0.145, 0.009, 0.016]} />
              </mesh>
            ))}
            {/* Fuel Rail / Direct Injection Coil Packs visible on Bank Shoulder */}
            {[-0.16, -0.05, 0.06, 0.17].map((cz) => (
              <mesh key={cz} position={[sign * 0.03, 0.054, cz]} material={materials.moldedPa66Plastic}>
                <boxGeometry args={[0.042, 0.018, 0.045]} />
              </mesh>
            ))}
            {/* Quilted Aluminum Hot-V Heat-Shield Wrap */}
            <mesh position={[sign * -0.05, 0.055, -0.04]} castShadow>
              <boxGeometry args={[0.075, 0.032, 0.42]} />
              <meshStandardMaterial
                map={textures?.heatshieldMap || null}
                bumpMap={textures?.heatshieldMap || null}
                bumpScale={0.003}
                color="#9ca4b0"
                roughness={0.32}
                metalness={0.86}
              />
            </mesh>
          </group>
        ))}

        {/* Sculpted Beveled Side Charge-Cooler / Valve Pods Flanking the Main Cover */}
        {[1, -1].map((sign) => (
          <group key={`plenum-${sign}`} position={[sign * 0.315, 0.21, -0.03]} rotation={[0.11, 0, sign * -0.18]}>
            <mesh geometry={geometries.chargePod} material={materials.moldedPa66Plastic} castShadow receiveShadow />
            <mesh position={[0, 0.076, 0]} material={materials.darkAnodizedAlloy}>
              <boxGeometry args={[0.068, 0.008, 0.33]} />
            </mesh>
            {[-0.12, 0.12].map((bz) => (
              <mesh key={bz} position={[0, 0.081, bz]} material={materials.brushedAluminum}>
                <cylinderGeometry args={[0.005, 0.005, 0.005, 6]} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Front-Exiting Twin Turbo Y-Pipe Charge Ducts underneath Cover Nose */}
        <mesh geometry={geometries.turboYLeft} material={materials.moldedPa66Plastic} castShadow receiveShadow />
        <mesh geometry={geometries.turboYRight} material={materials.moldedPa66Plastic} castShadow receiveShadow />
        {[1, -1].map((sign) => (
          <mesh
            key={`ypad-${sign}`}
            position={[sign * 0.115, 0.23, 0.365]}
            rotation={[0.42, sign * 0.2, 0]}
          >
            <boxGeometry args={[0.056, 0.016, 0.11]} />
            <meshStandardMaterial
              map={textures?.heatshieldMap || null}
              color="#9ca4b0"
              roughness={0.35}
              metalness={0.82}
            />
          </mesh>
        ))}

        {/* Hero BMW M5 G90 "BMW M Power" Sculpted Composite + Carbon Engine Cover */}
        <group position={[0, 0.302, -0.01]} rotation={[0.125, 0, 0]}>
          {/* Molded PA66 Composite Main Cover Shell */}
          <mesh geometry={geometries.cover} material={materials.coverCompositeShell} castShadow receiveShadow />

          {/* Recessed 2x2 Twill Carbon Fiber Center Wedge */}
          <mesh position={[0, 0.047, -0.008]} geometry={geometries.coverCarbonWedge} material={materials.coverCarbonCenter} castShadow />

          {/* Crisp Embossed "BMW M Power" + Gloss Tricolor ///M Plaque */}
          {textures && (
            <mesh position={[0, 0.0565, 0.025]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.112, 0.215]} />
              <meshPhysicalMaterial
                map={textures.enginePlaqueMap}
                roughness={0.28}
                metalness={0.36}
                clearcoat={0.45}
                clearcoatRoughness={0.2}
              />
            </mesh>
          )}

          {/* 8 3D Hooked Crimson M Power Gill Fins Recessed in Beveled Louver Channels */}
          {gillOffsets.map((gz, i) =>
            [1, -1].map((sign) => (
              <group
                key={`gill-${i}-${sign}`}
                position={[sign * 0.088, 0.049, gz]}
                scale={[sign, 1, 1]}
              >
                <mesh geometry={geometries.chevronSlot} material={materials.mCrimsonAccent} castShadow />
              </group>
            ))
          )}

          {/* OEM Fluted Engine Oil Filler Cap on Driver-Front Shoulder */}
          <group position={[0.215, -0.025, 0.26]} rotation={[0.08, 0, 0]}>
            <mesh material={materials.moldedPa66Plastic} castShadow>
              <cylinderGeometry args={[0.032, 0.036, 0.028, 24]} />
            </mesh>
            {fluteAngles.map((a, idx) => (
              <mesh
                key={idx}
                position={[Math.cos(a) * 0.034, 0.002, Math.sin(a) * 0.034]}
                material={materials.matteChassisPlastic}
              >
                <boxGeometry args={[0.005, 0.024, 0.005]} />
              </mesh>
            ))}
            {textures && (
              <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.029, 24]} />
                <meshStandardMaterial map={textures.oilCapMap} roughness={0.34} metalness={0.28} />
              </mesh>
            )}
          </group>
        </group>

        {/* Braided Metallic Turbo Crossover Heat Sleeve + Stainless T-Bolt Band Clamps */}
        <group position={[0, 0.242, 0.32]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.025, 0.025, 0.25, 22]} />
            <meshStandardMaterial
              map={textures?.braidedSleeveMap || null}
              bumpMap={textures?.braidedSleeveBumpMap || null}
              bumpScale={0.003}
              color="#adb6c4"
              roughness={0.34}
              metalness={0.82}
            />
          </mesh>
          {[-0.11, 0.11].map((cx) => (
            <group key={cx} position={[cx, 0, 0]}>
              <mesh rotation={[0, 0, Math.PI / 2]} material={materials.brushedAluminum}>
                <cylinderGeometry args={[0.0285, 0.0285, 0.016, 22]} />
              </mesh>
              <mesh position={[0, 0.028, 0.008]} material={materials.brushedAluminum}>
                <boxGeometry args={[0.012, 0.009, 0.018]} />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      {/* 4. Twin Ribbed Turbo Intake Bellows & Faceted Pentagonal Airboxes */}
      <group name="TwinAirIntakeSystem">
        {[1, -1].map((sign) => (
          <group key={`intake-${sign}`}>
            {/* Faceted Beveled Airbox Housing seated on Apron Flange */}
            <group position={[sign * 0.485, 0.772, 1.895]} rotation={[0.12, sign * -0.14, sign * -0.04]} scale={[sign, 1, 1]}>
              <mesh geometry={geometries.airboxBody} material={materials.moldedPa66Plastic} castShadow receiveShadow />
              {/* Molded Center Lid Rib */}
              <mesh position={[0, 0.084, -0.01]} material={materials.darkAnodizedAlloy}>
                <boxGeometry args={[0.085, 0.012, 0.18]} />
              </mesh>
              {/* Cold-Air Intake Snorkel into Slam Panel */}
              <mesh position={[-0.025, 0.032, 0.148]} material={materials.smoothEpdmHose}>
                <boxGeometry args={[0.105, 0.052, 0.10]} />
              </mesh>
              {/* Torx Lid Bolts + Spring Clips */}
              {[-0.085, 0.085].map((tz) =>
                [-0.056, 0.056].map((tx) => (
                  <mesh key={`${tx}-${tz}`} position={[tx, 0.086, tz]} material={materials.brushedAluminum}>
                    <cylinderGeometry args={[0.0045, 0.0045, 0.006, 6]} />
                  </mesh>
                ))
              )}
            </group>

            {/* Corrugated Accordion EPDM Turbo Intake Duct + Worm-Gear Clamps */}
            <group position={[sign * 0.325, 0.812, 1.82]} rotation={[0.14, sign * 0.38, sign * 0.14]}>
              <mesh rotation={[0, 0, Math.PI / 2]} material={materials.smoothEpdmHose} castShadow>
                <cylinderGeometry args={[0.042, 0.044, 0.195, 22]} />
              </mesh>
              {[-0.07, -0.045, -0.02, 0.005, 0.03, 0.055].map((rx) => (
                <mesh
                  key={rx}
                  position={[rx, 0, 0]}
                  rotation={[0, Math.PI / 2, 0]}
                  material={materials.moldedPa66Plastic}
                  castShadow
                >
                  <torusGeometry args={[0.044, 0.0062, 10, 24]} />
                </mesh>
              ))}
              {[-0.088, 0.088].map((cx) => (
                <group key={cx} position={[cx, 0, 0]}>
                  <mesh rotation={[0, 0, Math.PI / 2]} material={materials.brushedAluminum}>
                    <cylinderGeometry args={[0.0475, 0.0475, 0.014, 24]} />
                  </mesh>
                  <mesh position={[0, 0.048, 0.008]} material={materials.brushedAluminum}>
                    <boxGeometry args={[0.01, 0.009, 0.018]} />
                  </mesh>
                </group>
              ))}
            </group>
          </group>
        ))}
      </group>

      {/* 5. Multi-Branch Coolant Piping, Fluted Pressure Caps, Orange HV Conduits & Multi-Pin Plugs */}
      <group name="PlumbingAndWiring">
        {/* Main Swept Front Coolant Pipe + Quick-Disconnect Aluminum Couplers & OEM Blue Stripes */}
        <mesh geometry={geometries.coolantHose} material={materials.smoothEpdmHose} castShadow receiveShadow />
        <mesh geometry={geometries.coolantRetL} material={materials.smoothEpdmHose} castShadow />
        <mesh geometry={geometries.coolantRetR} material={materials.smoothEpdmHose} castShadow />
        {clampXs.map((cx, idx) => (
          <group
            key={`clamp-${idx}`}
            position={[cx, cx === 0 ? 0.798 : 0.785, cx === 0 ? 2.005 : 1.992]}
            rotation={[0, cx * 0.35, Math.PI / 2]}
          >
            <mesh material={materials.brushedAluminum}>
              <cylinderGeometry args={[0.0168, 0.0168, 0.015, 16]} />
            </mesh>
            {idx % 2 === 1 && (
              <mesh position={[0, 0.012, 0]} material={materials.oemBlueStripe}>
                <cylinderGeometry args={[0.0148, 0.0148, 0.008, 12]} />
              </mesh>
            )}
          </group>
        ))}

        {/* Smoked Coolant Expansion Reservoir + Fluted 140 kPa Warning Caps (Driver Rear Bay +X) */}
        <group position={[0.42, 0.815, 1.32]}>
          <mesh material={materials.smokedTank} castShadow receiveShadow>
            <boxGeometry args={[0.142, 0.088, 0.162]} />
          </mesh>
          <mesh position={[0, 0.002, 0]} material={materials.moldedPa66Plastic}>
            <boxGeometry args={[0.146, 0.014, 0.166]} />
          </mesh>
          {/* Main Fluted Coolant Cap */}
          <group position={[-0.02, 0.052, 0.02]}>
            <mesh material={materials.moldedPa66Plastic} castShadow>
              <cylinderGeometry args={[0.032, 0.034, 0.022, 24]} />
            </mesh>
            {fluteAngles.map((a, idx) => (
              <mesh
                key={idx}
                position={[Math.cos(a) * 0.033, 0.0, Math.sin(a) * 0.033]}
                material={materials.matteChassisPlastic}
              >
                <boxGeometry args={[0.005, 0.018, 0.005]} />
              </mesh>
            ))}
            {textures && (
              <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.028, 24]} />
                <meshStandardMaterial map={textures.coolantCapMap} roughness={0.35} metalness={0.22} />
              </mesh>
            )}
          </group>
          {/* Secondary HT/LT Circuit Cap */}
          <mesh position={[0.038, 0.048, -0.042]} material={materials.moldedPa66Plastic} castShadow>
            <cylinderGeometry args={[0.022, 0.024, 0.018, 18]} />
          </mesh>
        </group>

        {/* Windshield Washer Reservoir Neck & Fluted OEM Blue Cap */}
        <group position={[-0.682, 0.875, 1.285]}>
          <mesh material={materials.moldedPa66Plastic}>
            <cylinderGeometry args={[0.021, 0.025, 0.045, 18]} />
          </mesh>
          <mesh position={[0, 0.026, 0]} material={materials.washerCapBlue}>
            <cylinderGeometry args={[0.026, 0.026, 0.012, 20]} />
          </mesh>
        </group>

        {/* M Hybrid Junction Block + Red Locking Connector Tab & Orange HV Conduit (-X Apron) */}
        <group position={[-0.565, 0.815, 1.38]}>
          <mesh material={materials.darkAnodizedAlloy} castShadow receiveShadow>
            <boxGeometry args={[0.092, 0.056, 0.124]} />
          </mesh>
          {/* Multi-pin automotive connector plug with factory red CPA locking tab */}
          <mesh position={[0.015, 0.032, 0.028]} material={materials.matteChassisPlastic}>
            <boxGeometry args={[0.034, 0.018, 0.038]} />
          </mesh>
          <mesh position={[0.015, 0.036, 0.028]} material={materials.mCrimsonAccent}>
            <boxGeometry args={[0.018, 0.016, 0.016]} />
          </mesh>
          {/* Silver retaining bracket clip */}
          <mesh position={[-0.048, 0.005, 0]} material={materials.brushedAluminum}>
            <boxGeometry args={[0.008, 0.032, 0.042]} />
          </mesh>
        </group>
        <mesh geometry={geometries.hvCable} material={materials.hvOrangeConduit} castShadow />

        {/* Corrugated Black Wiring Harnesses + Nylon P-Clip Retainers */}
        <mesh geometry={geometries.wireLoomL} material={materials.rubberHose} castShadow />
        <mesh geometry={geometries.wireLoomR} material={materials.rubberHose} castShadow />
        {[1, -1].map((sign) =>
          [1.42, 1.72, 1.96].map((pz, idx) => (
            <mesh
              key={`pclip-${sign}-${idx}`}
              position={[sign * 0.58, pz > 1.8 ? 0.805 : 0.832, pz]}
              material={materials.brushedAluminum}
            >
              <boxGeometry args={[0.022, 0.016, 0.014]} />
            </mesh>
          ))
        )}
      </group>

      {/* 6. Sculpted Front Slam Panel (`Schlossträger`), Louver Slots, Latches & Finned Core */}
      <group name="FrontSlamPanelAndRadiator">
        <mesh position={[0, 0.742, 2.115]} rotation={[0.16, 0, 0]} material={materials.moldedPa66Plastic} receiveShadow castShadow>
          <boxGeometry args={[1.24, 0.042, 0.145]} />
        </mesh>
        {/* Forward Cooling Lip with Molded Vertical Air-Guide Louver Vents */}
        <mesh position={[0, 0.715, 2.215]} rotation={[0.24, 0, 0]} material={materials.matteChassisPlastic} receiveShadow>
          <boxGeometry args={[1.08, 0.032, 0.095]} />
        </mesh>
        {[0.38, -0.38].map((vx) =>
          [-0.016, 0, 0.016].map((dx, di) => (
            <mesh
              key={`louver-${vx}-${di}`}
              position={[vx + dx, 0.732, 2.215]}
              rotation={[0.24, 0, 0]}
              material={materials.deepCavityMatte}
            >
              <boxGeometry args={[0.008, 0.006, 0.036]} />
            </mesh>
          ))
        )}

        {/* Angled Aluminum Condenser & Radiator Cooling Matrix */}
        <mesh position={[0, 0.615, 2.155]} rotation={[0.12, 0, 0]} receiveShadow>
          <boxGeometry args={[0.88, 0.23, 0.045]} />
          <meshStandardMaterial
            map={textures?.radiatorFinMap || null}
            bumpMap={textures?.radiatorFinMap || null}
            bumpScale={0.002}
            color="#5c6470"
            roughness={0.44}
            metalness={0.82}
          />
        </mesh>

        {/* Twin Spring-Loaded Steel Bonnet Striker Latch Housings */}
        {[0.37, -0.37].map((lx) => (
          <group key={`latch-${lx}`} position={[lx, 0.764, 2.12]} rotation={[0.16, 0, 0]}>
            <mesh material={materials.darkAnodizedAlloy} castShadow>
              <boxGeometry args={[0.082, 0.018, 0.072]} />
            </mesh>
            <mesh position={[0, 0.008, 0]} material={materials.deepCavityMatte}>
              <boxGeometry args={[0.042, 0.008, 0.034]} />
            </mesh>
            <mesh position={[0, 0.011, 0]} material={materials.brushedAluminum}>
              <boxGeometry args={[0.032, 0.01, 0.01]} />
            </mesh>
          </group>
        ))}

        {/* Washered Torx Flange Fasteners across Core Support */}
        {[-0.54, -0.22, 0.0, 0.22, 0.54].map((bx) => (
          <group key={`bolt-${bx}`} position={[bx, 0.768, 2.105]}>
            <mesh material={materials.darkAnodizedAlloy}>
              <cylinderGeometry args={[0.011, 0.011, 0.004, 14]} />
            </mesh>
            <mesh position={[0, 0.003, 0]} material={materials.brushedAluminum}>
              <cylinderGeometry args={[0.0065, 0.0065, 0.007, 6]} />
            </mesh>
          </group>
        ))}

        {/* OEM BMW M Hybrid / R1234yf High-Voltage Caution Spec Label */}
        {textures && (
          <mesh position={[-0.24, 0.766, 2.14]} rotation={[-Math.PI / 2 + 0.16, 0, 0]}>
            <planeGeometry args={[0.165, 0.052]} />
            <meshStandardMaterial map={textures.cautionStickerMap} roughness={0.4} metalness={0.18} />
          </mesh>
        )}
      </group>

      {/* 7. Articulated Steel Bonnet Hinges & Dynamic Hydraulic Telescoping Gas Struts */}
      <group name="HoodHingesAndGasStruts">
        {[1, -1].map((sign) => (
          <group key={`chassis-hw-${sign}`}>
            <mesh position={[sign * 0.648, 0.892, 1.01]} material={materials.darkAnodizedAlloy} castShadow>
              <boxGeometry args={[0.032, 0.045, 0.12]} />
            </mesh>
            <mesh position={[sign * STRUT_X, 0.855, 1.24]} material={materials.brushedAluminum}>
              <sphereGeometry args={[0.011, 12, 12]} />
            </mesh>
          </group>
        ))}

        <group ref={hoodHingeArmGroupRef} position={[HOOD_HINGE.x, HOOD_HINGE.y, HOOD_HINGE.z]}>
          {[1, -1].map((sign) => {
            const stud = sign > 0 ? STRUT_HOOD_LOCAL_L : STRUT_HOOD_LOCAL_R;
            return (
              <group key={`hood-hw-${sign}`}>
                <mesh
                  position={[sign * 0.648, -0.075, 0.12]}
                  rotation={[-0.36, 0, 0]}
                  material={materials.darkAnodizedAlloy}
                  castShadow
                >
                  <boxGeometry args={[0.022, 0.028, 0.24]} />
                </mesh>
                <mesh position={[sign * 0.648, -0.032, 0.21]} material={materials.darkAnodizedAlloy}>
                  <boxGeometry args={[0.036, 0.014, 0.095]} />
                </mesh>
                <mesh position={[stud.x, stud.y, stud.z]} material={materials.brushedAluminum}>
                  <sphereGeometry args={[0.011, 12, 12]} />
                </mesh>
              </group>
            );
          })}
        </group>

        <group ref={barrelLeftRef}>
          <mesh position={[0, 0, 0.195]} rotation={[Math.PI / 2, 0, 0]} material={materials.matteChassisPlastic} castShadow>
            <cylinderGeometry args={[0.0105, 0.0105, 0.37, 16]} />
          </mesh>
          <mesh position={[0, 0, 0.38]} rotation={[Math.PI / 2, 0, 0]} material={materials.darkAnodizedAlloy}>
            <cylinderGeometry args={[0.012, 0.012, 0.018, 16]} />
          </mesh>
        </group>
        <group ref={barrelRightRef}>
          <mesh position={[0, 0, 0.195]} rotation={[Math.PI / 2, 0, 0]} material={materials.matteChassisPlastic} castShadow>
            <cylinderGeometry args={[0.0105, 0.0105, 0.37, 16]} />
          </mesh>
          <mesh position={[0, 0, 0.38]} rotation={[Math.PI / 2, 0, 0]} material={materials.darkAnodizedAlloy}>
            <cylinderGeometry args={[0.012, 0.012, 0.018, 16]} />
          </mesh>
        </group>

        <group ref={rodLeftRef}>
          <mesh position={[0, 0, 0.17]} rotation={[Math.PI / 2, 0, 0]} material={materials.brushedAluminum} castShadow>
            <cylinderGeometry args={[0.0058, 0.0058, 0.33, 14]} />
          </mesh>
        </group>
        <group ref={rodRightRef}>
          <mesh position={[0, 0, 0.17]} rotation={[Math.PI / 2, 0, 0]} material={materials.brushedAluminum} castShadow>
            <cylinderGeometry args={[0.0058, 0.0058, 0.33, 14]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
