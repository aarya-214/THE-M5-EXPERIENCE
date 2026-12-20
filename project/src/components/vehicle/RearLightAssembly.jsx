import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { COMPARTMENT_SPECS } from '../../systems/vehicle/compartmentSplitter';

/**
 * Authentic 2025 BMW M5 G90 rear lighting spline coordinates (Left +X reference; Right -X symmetric).
 * Every curve sits 7–16 mm strictly inside Object_4301_Body_lightRearLens (`StayBody` & `BOOT`)
 * and aligns across the trunk shutline seam (`x ≈ 0.627`).
 */
export const REAR_TAILLIGHT_CURVE_POINTS = {
  upperShortOuter: [
    [0.682, 0.959, -2.336],
    [0.715, 0.962, -2.316],
    [0.746, 0.964, -2.288],
    [0.772, 0.963, -2.226],
  ],
  upperMainOuter: [
    [0.638, 0.941, -2.371],
    [0.680, 0.942, -2.357],
    [0.730, 0.944, -2.328],
    [0.766, 0.945, -2.266],
    [0.786, 0.945, -2.190],
  ],
  upperMainBoot: [
    [0.376, 0.935, -2.420],
    [0.440, 0.938, -2.413],
    [0.510, 0.940, -2.401],
    [0.575, 0.941, -2.387],
    [0.626, 0.941, -2.375],
  ],
  lowerMainOuter: [
    [0.622, 0.885, -2.372],
    [0.685, 0.886, -2.354],
    [0.740, 0.888, -2.322],
    [0.780, 0.892, -2.262],
    [0.808, 0.900, -2.168],
  ],
  lowerMainBoot: [
    [0.308, 0.882, -2.420],
    [0.390, 0.883, -2.412],
    [0.475, 0.883, -2.400],
    [0.555, 0.884, -2.385],
    [0.612, 0.885, -2.367],
  ],
  dividerOuter: [
    [0.638, 0.914, -2.365],
    [0.682, 0.915, -2.352],
    [0.735, 0.917, -2.322],
    [0.772, 0.920, -2.260],
    [0.796, 0.924, -2.176],
  ],
  dividerBoot: [
    [0.320, 0.910, -2.421],
    [0.420, 0.912, -2.412],
    [0.520, 0.913, -2.397],
    [0.585, 0.914, -2.382],
    [0.616, 0.914, -2.368],
  ],
  centerChmslBar: [
    [-0.172, 1.384, -1.386],
    [-0.086, 1.384, -1.393],
    [0.0, 1.384, -1.396],
    [0.086, 1.384, -1.393],
    [0.172, 1.384, -1.386],
  ],
};

/**
 * Procedural fine vertical optical flute diffuser texture so rear LED bars look like
 * crystalline BMW G90 polycarbonate light guides rather than flat glowing strips.
 */
function createRearMicroPrismTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let x = 0; x < canvas.width; x += 3) {
    const lum = 200 + Math.round(52 * Math.abs(Math.sin((x / canvas.width) * Math.PI * 22)));
    ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
    ctx.fillRect(x, 0, 2, canvas.height);
  }
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0.0, 'rgba(205, 205, 215, 0.78)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(1.0, 'rgba(205, 205, 215, 0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a sleek, tapered optical prism ribbon along a spline with an explicit rearward optical normal
 * and chirality-checked winding so Left (+X) and Right (-X) meshes always face cleanly outward.
 */
function createRearOpticalRibbonGeometry(
  curve,
  tStart = 0,
  tEnd = 1,
  { halfH = 0.0044, depth = 0.0072, steps = 20, offsetFwd = 0, taperEnds = true } = {}
) {
  // 8-vertex rounded-edge optical bar cross section: (fwd_local [-Z out], up_local [+Y])
  const profile = [
    [depth * 0.55, -halfH * 0.45],
    [depth * 0.55, halfH * 0.45],
    [depth * 0.25, halfH * 0.92],
    [-depth * 0.20, halfH],
    [-depth * 0.55, halfH * 0.85],
    [-depth * 0.55, -halfH * 0.85],
    [-depth * 0.20, -halfH],
    [depth * 0.25, -halfH * 0.92],
  ];
  const ringLen = profile.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  const worldUp = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const upDir = new THREE.Vector3();
  const crossCheck = new THREE.Vector3();
  let flipWinding = null;

  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const u = tStart + (tEnd - tStart) * frac;
    curve.getPointAt(u, pos);
    curve.getTangentAt(u, tan).normalize();

    const tipFactor = taperEnds ? 0.62 + 0.38 * Math.sin(Math.min(1, Math.max(0, u)) * Math.PI) : 1.0;

    // Force fwd rearward (-Z) and upDir generally upward (+Y)
    fwd.crossVectors(tan, worldUp);
    if (fwd.lengthSq() < 1e-4) {
      fwd.set(0, 0, -1);
    } else {
      fwd.normalize();
    }
    if (fwd.z > 0) fwd.negate();

    upDir.crossVectors(tan, fwd).normalize();
    if (upDir.y < 0) upDir.negate();

    if (flipWinding === null) {
      crossCheck.crossVectors(fwd, upDir);
      flipWinding = crossCheck.dot(tan) < 0;
    }

    for (let j = 0; j < ringLen; j++) {
      const pf = profile[j][0] + offsetFwd;
      const pu = profile[j][1] * tipFactor;
      positions.push(
        pos.x + fwd.x * pf + upDir.x * pu,
        pos.y + fwd.y * pf + upDir.y * pu,
        pos.z + fwd.z * pf + upDir.z * pu
      );
      uvs.push(u * 2.0, j / ringLen);
    }
  }

  for (let i = 0; i < steps; i++) {
    const a0 = i * ringLen;
    const b0 = (i + 1) * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jNext = (j + 1) % ringLen;
      const v00 = a0 + j;
      const v01 = a0 + jNext;
      const v10 = b0 + j;
      const v11 = b0 + jNext;
      if (flipWinding) {
        indices.push(v00, v11, v10, v00, v01, v11);
      } else {
        indices.push(v00, v10, v11, v00, v11, v01);
      }
    }
  }

  const startCapIdx = positions.length / 3;
  const p0 = curve.getPointAt(tStart);
  positions.push(p0.x, p0.y, p0.z);
  uvs.push(0, 0.5);
  for (let j = 0; j < ringLen; j++) {
    const jNext = (j + 1) % ringLen;
    if (flipWinding) {
      indices.push(startCapIdx, j, jNext);
    } else {
      indices.push(startCapIdx, jNext, j);
    }
  }

  const endCapIdx = positions.length / 3;
  const p1 = curve.getPointAt(tEnd);
  positions.push(p1.x, p1.y, p1.z);
  uvs.push(1, 0.5);
  const lastRing = steps * ringLen;
  for (let j = 0; j < ringLen; j++) {
    const jNext = (j + 1) % ringLen;
    if (flipWinding) {
      indices.push(endCapIdx, lastRing + jNext, lastRing + j);
    } else {
      indices.push(endCapIdx, lastRing + j, lastRing + jNext);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// ACESFilmic-calibrated true BMW Ruby Crimson & Amber Optical Palette (keeps B >= G to prevent orange shift on reds!)
const RUBY_OFF_COLOR = new THREE.Color('#240207');
const RUBY_OFF_EMIT = new THREE.Color('#0c0103');
const RUBY_TAIL_JACKET = new THREE.Color('#dc001c');
const RUBY_TAIL_CORE = new THREE.Color('#ff425a');
const RUBY_BRAKE_JACKET = new THREE.Color('#ff0024');
const RUBY_BRAKE_CORE = new THREE.Color('#ffb8c4');

const AMBER_OFF_COLOR = new THREE.Color('#301402');
const AMBER_OFF_EMIT = new THREE.Color('#190801');
const AMBER_ON_COLOR = new THREE.Color('#ff9a14');
const AMBER_ON_EMIT = new THREE.Color('#ff6400');
const AMBER_CORE_PEAK = new THREE.Color('#ffd37a');

function updateRubyPair({ jacketMat, coreMat }, { tailOn, braking, isDark, tailIntensity = 1.45, brakeIntensity = 3.0 }) {
  if (braking) {
    jacketMat.color.copy(RUBY_BRAKE_JACKET);
    jacketMat.emissive.copy(RUBY_BRAKE_JACKET);
    jacketMat.emissiveIntensity = isDark ? brakeIntensity * 0.92 : brakeIntensity;

    coreMat.color.copy(RUBY_BRAKE_CORE);
    coreMat.emissive.copy(RUBY_BRAKE_CORE);
    coreMat.emissiveIntensity = isDark ? brakeIntensity * 1.25 : brakeIntensity * 1.32;
  } else if (tailOn) {
    jacketMat.color.copy(RUBY_TAIL_JACKET);
    jacketMat.emissive.copy(RUBY_TAIL_JACKET);
    jacketMat.emissiveIntensity = isDark ? tailIntensity * 0.9 : tailIntensity;

    coreMat.color.copy(RUBY_TAIL_CORE);
    coreMat.emissive.copy(RUBY_TAIL_CORE);
    coreMat.emissiveIntensity = isDark ? tailIntensity * 1.38 : tailIntensity * 1.45;
  } else {
    jacketMat.color.copy(RUBY_OFF_COLOR);
    jacketMat.emissive.copy(RUBY_OFF_EMIT);
    jacketMat.emissiveIntensity = 0.03;

    coreMat.color.copy(RUBY_OFF_COLOR);
    coreMat.emissive.copy(RUBY_OFF_EMIT);
    coreMat.emissiveIntensity = 0.025;
  }
}

function updateRearSide(
  { upperMats, bootMats, lowerIndMats, indPointLight },
  { indActive, blink, seqTimerRef, pulseRefs, dt, tailOn, braking, isDark }
) {
  // Upper Short Outer, Upper Main Outer, Upper Main Boot & Lower Boot stay clean BMW Ruby Tail/Brake
  updateRubyPair(upperMats, { tailOn, braking, isDark, tailIntensity: 1.48, brakeIntensity: 2.95 });
  updateRubyPair(bootMats, { tailOn, braking, isDark, tailIntensity: 1.45, brakeIntensity: 3.15 });

  // Outer Lower Signature Bar: Sequential Amber Turn Indicator OR Ruby Tail/Brake
  if (indActive && blink) {
    seqTimerRef.current += dt;
  } else if (!blink) {
    seqTimerRef.current = 0;
  }

  const segDelays = [0.0, 0.026, 0.052];
  let maxP = 0;

  for (let i = 0; i < lowerIndMats.length; i++) {
    const { jacketMat, coreMat } = lowerIndMats[i];
    if (indActive) {
      const gate = blink && seqTimerRef.current >= segDelays[i];
      const target = gate ? 1 : 0;
      pulseRefs.current[i] = THREE.MathUtils.damp(pulseRefs.current[i], target, target > 0.5 ? 44 : 22, dt);
      const p = pulseRefs.current[i];
      if (p > maxP) maxP = p;

      jacketMat.color.copy(AMBER_OFF_COLOR).lerp(AMBER_ON_COLOR, p);
      jacketMat.emissive.copy(AMBER_OFF_EMIT).lerp(AMBER_ON_EMIT, p);
      jacketMat.emissiveIntensity = 0.04 + p * (isDark ? 2.45 : 2.8);

      coreMat.color.copy(AMBER_OFF_COLOR).lerp(AMBER_ON_COLOR, p);
      coreMat.emissive.copy(AMBER_ON_COLOR).lerp(AMBER_CORE_PEAK, p * 0.35);
      coreMat.emissiveIntensity = 0.04 + p * (isDark ? 2.9 : 3.25);
    } else {
      pulseRefs.current[i] = 0;
      updateRubyPair({ jacketMat, coreMat }, { tailOn, braking, isDark, tailIntensity: 1.48, brakeIntensity: 3.05 });
    }
  }

  if (indPointLight) {
    const lum = indActive ? maxP * (isDark ? 0.75 : 0.45) : 0;
    indPointLight.intensity = lum;
    indPointLight.visible = lum > 0.02;
  }
}

/**
 * Photorealistic 2025 BMW M5 G90 Rear Lighting System:
 * - Twin continuous horizontal crimson LED signature ribbons + slim central optical filament cores
 * - Functional Upper Short Outer LED eyebrow strips matching the G90 outer corner contour
 * - Clean dark Shadowline horizontal dividers & cradle housings (boot-split aligned with compartmentPivots.boot)
 * - Sequential 3-cell amber outer turn indicators / hazard switchback
 * - Sleek High-Mounted 3rd Brake Light (CHMSL) bar inside the upper rear windshield (clear of trim occlusion)
 */
export default function RearLightAssembly({ sim, compartmentPivots, studioThemeId = 'dark' }) {
  const bootRearPivotRef = useRef(null);
  const leftSeqTimerRef = useRef(0);
  const rightSeqTimerRef = useRef(0);
  const leftPulsesRef = useRef([0, 0, 0]);
  const rightPulsesRef = useRef([0, 0, 0]);
  const leftIndLightRef = useRef(null);
  const rightIndLightRef = useRef(null);
  const lastStaticKeyRef = useRef('');

  const bootHinge = COMPARTMENT_SPECS.boot.hinge;

  const assets = useMemo(() => {
    const microPrismTex = createRearMicroPrismTexture();
    const hingeVec = new THREE.Vector3(...bootHinge);

    const makeCurve = (pts, sideSign, toBootLocal = false) =>
      new THREE.CatmullRomCurve3(
        pts.map(([x, y, z]) => {
          const v = new THREE.Vector3(sideSign * x, y, z);
          if (toBootLocal) v.sub(hingeVec);
          return v;
        }),
        false,
        'catmullrom',
        0.25
      );

    const buildRibbonPair = (curve, { halfH = 0.0044, coreH = 0.0018, t0 = 0, t1 = 1, taper = true } = {}) => ({
      cradle: createRearOpticalRibbonGeometry(curve, t0, t1, {
        halfH: halfH * 1.25,
        depth: 0.0082,
        offsetFwd: -0.0032,
        taperEnds: taper,
      }),
      jacket: createRearOpticalRibbonGeometry(curve, t0, t1, {
        halfH,
        depth: 0.0062,
        offsetFwd: 0.0,
        taperEnds: taper,
      }),
      core: createRearOpticalRibbonGeometry(curve, t0, t1, {
        halfH: coreH,
        depth: 0.0032,
        offsetFwd: 0.0022,
        taperEnds: taper,
      }),
    });

    const buildSideGeoms = (sideSign) => {
      const upperShortC = makeCurve(REAR_TAILLIGHT_CURVE_POINTS.upperShortOuter, sideSign, false);
      const upperOuterC = makeCurve(REAR_TAILLIGHT_CURVE_POINTS.upperMainOuter, sideSign, false);
      const upperBootC = makeCurve(REAR_TAILLIGHT_CURVE_POINTS.upperMainBoot, sideSign, true);
      const lowerOuterC = makeCurve(REAR_TAILLIGHT_CURVE_POINTS.lowerMainOuter, sideSign, false);
      const lowerBootC = makeCurve(REAR_TAILLIGHT_CURVE_POINTS.lowerMainBoot, sideSign, true);
      const divOuterC = makeCurve(REAR_TAILLIGHT_CURVE_POINTS.dividerOuter, sideSign, false);
      const divBootC = makeCurve(REAR_TAILLIGHT_CURVE_POINTS.dividerBoot, sideSign, true);

      return {
        upperShort: buildRibbonPair(upperShortC, { halfH: 0.0032, coreH: 0.0014 }),
        upperOuter: buildRibbonPair(upperOuterC, { halfH: 0.0044, coreH: 0.0018, taper: false }),
        upperBoot: buildRibbonPair(upperBootC, { halfH: 0.0042, coreH: 0.0017 }),
        lowerBoot: buildRibbonPair(lowerBootC, { halfH: 0.0044, coreH: 0.0018 }),
        lowerIndSegs: [
          buildRibbonPair(lowerOuterC, { halfH: 0.0045, coreH: 0.0018, t0: 0.0, t1: 0.34, taper: false }),
          buildRibbonPair(lowerOuterC, { halfH: 0.0045, coreH: 0.0018, t0: 0.33, t1: 0.67, taper: false }),
          buildRibbonPair(lowerOuterC, { halfH: 0.0045, coreH: 0.0018, t0: 0.66, t1: 1.0, taper: false }),
        ],
        dividerOuter: createRearOpticalRibbonGeometry(divOuterC, 0, 1, {
          halfH: 0.0046,
          depth: 0.0075,
          offsetFwd: -0.0005,
          taperEnds: false,
        }),
        dividerBoot: createRearOpticalRibbonGeometry(divBootC, 0, 1, {
          halfH: 0.0045,
          depth: 0.0075,
          offsetFwd: -0.0005,
          taperEnds: true,
        }),
      };
    };

    const leftGeoms = buildSideGeoms(1);
    const rightGeoms = buildSideGeoms(-1);

    const chmslCurve = makeCurve(REAR_TAILLIGHT_CURVE_POINTS.centerChmslBar, 1, false);
    const chmslGeoms = {
      pod: createRearOpticalRibbonGeometry(chmslCurve, 0, 1, {
        halfH: 0.0062,
        depth: 0.0085,
        offsetFwd: -0.0028,
        steps: 24,
        taperEnds: false,
      }),
      bar: createRearOpticalRibbonGeometry(chmslCurve, 0.01, 0.99, {
        halfH: 0.0034,
        depth: 0.0052,
        offsetFwd: 0.0014,
        steps: 24,
        taperEnds: false,
      }),
      core: createRearOpticalRibbonGeometry(chmslCurve, 0.02, 0.98, {
        halfH: 0.0015,
        depth: 0.0026,
        offsetFwd: 0.0032,
        steps: 24,
        taperEnds: false,
      }),
    };

    const makeJacketMat = () =>
      new THREE.MeshPhysicalMaterial({
        color: '#240207',
        emissive: '#0c0103',
        emissiveIntensity: 0.03,
        map: microPrismTex,
        emissiveMap: microPrismTex,
        roughness: 0.16,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      });

    const makeCoreMat = () =>
      new THREE.MeshStandardMaterial({
        color: '#240207',
        emissive: '#0c0103',
        emissiveIntensity: 0.025,
        roughness: 0.18,
        metalness: 0.04,
      });

    const createSideMaterials = () => ({
      upperMats: { jacketMat: makeJacketMat(), coreMat: makeCoreMat() },
      bootMats: { jacketMat: makeJacketMat(), coreMat: makeCoreMat() },
      lowerIndMats: [
        { jacketMat: makeJacketMat(), coreMat: makeCoreMat() },
        { jacketMat: makeJacketMat(), coreMat: makeCoreMat() },
        { jacketMat: makeJacketMat(), coreMat: makeCoreMat() },
      ],
    });

    const materials = {
      shadowlineDivider: new THREE.MeshStandardMaterial({
        color: '#0a0b0e',
        roughness: 0.42,
        metalness: 0.65,
      }),
      cradleObsidian: new THREE.MeshStandardMaterial({
        color: '#0d0407',
        roughness: 0.52,
        metalness: 0.45,
      }),
      left: createSideMaterials(),
      right: createSideMaterials(),
      chmsl: { jacketMat: makeJacketMat(), coreMat: makeCoreMat() },
    };

    return {
      microPrismTex,
      leftGeoms,
      rightGeoms,
      chmslGeoms,
      materials,
    };
  }, [bootHinge]);

  useEffect(() => {
    const disposeSide = (sg) => {
      [sg.upperShort, sg.upperOuter, sg.upperBoot, sg.lowerBoot, ...sg.lowerIndSegs].forEach((p) => {
        p.cradle.dispose();
        p.jacket.dispose();
        p.core.dispose();
      });
      sg.dividerOuter.dispose();
      sg.dividerBoot.dispose();
    };
    const disposeMats = (sm) => {
      sm.upperMats.jacketMat.dispose();
      sm.upperMats.coreMat.dispose();
      sm.bootMats.jacketMat.dispose();
      sm.bootMats.coreMat.dispose();
      sm.lowerIndMats.forEach((p) => {
        p.jacketMat.dispose();
        p.coreMat.dispose();
      });
    };

    return () => {
      disposeSide(assets.leftGeoms);
      disposeSide(assets.rightGeoms);
      assets.chmslGeoms.pod.dispose();
      assets.chmslGeoms.bar.dispose();
      assets.chmslGeoms.core.dispose();
      assets.materials.shadowlineDivider.dispose();
      assets.materials.cradleObsidian.dispose();
      disposeMats(assets.materials.left);
      disposeMats(assets.materials.right);
      assets.materials.chmsl.jacketMat.dispose();
      assets.materials.chmsl.coreMat.dispose();
      assets.microPrismTex?.dispose();
    };
  }, [assets]);

  const isDark = studioThemeId === 'dark';
  const leftIndActive = sim?.indicator === 'left' || sim?.indicator === 'hazard';
  const rightIndActive = sim?.indicator === 'right' || sim?.indicator === 'hazard';

  useFrame((_, delta) => {
    if (bootRearPivotRef.current && compartmentPivots?.boot) {
      bootRearPivotRef.current.rotation.x = compartmentPivots.boot.rotation.x;
    }

    if (!sim) return;
    const dt = Math.min(delta, 0.05);
    const tailOn = sim.headlightMode !== 'off';
    const braking = Boolean(sim.braking);
    const blink = Boolean(sim.indicatorBlinkOn);

    // Also update boot-lid rotation only if boot angle actually moved
    const settledStatic =
      !leftIndActive &&
      !rightIndActive &&
      leftPulsesRef.current.every((p) => p === 0) &&
      rightPulsesRef.current.every((p) => p === 0);
    const staticKey = `${tailOn ? 1 : 0}|${braking ? 1 : 0}|${isDark ? 1 : 0}|${leftIndActive ? 1 : 0}|${rightIndActive ? 1 : 0}`;
    if (settledStatic && staticKey === lastStaticKeyRef.current) return;
    lastStaticKeyRef.current = settledStatic ? staticKey : '';

    updateRearSide(
      { ...assets.materials.left, indPointLight: leftIndLightRef.current },
      {
        indActive: leftIndActive,
        blink,
        seqTimerRef: leftSeqTimerRef,
        pulseRefs: leftPulsesRef,
        dt,
        tailOn,
        braking,
        isDark,
      }
    );

    updateRearSide(
      { ...assets.materials.right, indPointLight: rightIndLightRef.current },
      {
        indActive: rightIndActive,
        blink,
        seqTimerRef: rightSeqTimerRef,
        pulseRefs: rightPulsesRef,
        dt,
        tailOn,
        braking,
        isDark,
      }
    );

    // High-Mounted 3rd Brake Light (CHMSL): punches crisply through top rear windshield ONLY during braking
    updateRubyPair(assets.materials.chmsl, {
      tailOn: false,
      braking,
      isDark,
      tailIntensity: 0,
      brakeIntensity: isDark ? 4.4 : 4.8,
    });
  });

  const renderRibbonPair = (pair, matPair, keyPrefix) => (
    <group key={keyPrefix}>
      <mesh geometry={pair.cradle} material={assets.materials.cradleObsidian} />
      <mesh geometry={pair.jacket} material={matPair.jacketMat} />
      <mesh geometry={pair.core} material={matPair.coreMat} />
    </group>
  );

  return (
    <group name="BMW_G90_RearLightingSystem">
      {/* Stationary Quarter-Panel Outer Lamps (Upper Short Eyebrows + Upper Main Outer + Sequential Amber Lower) */}
      {renderRibbonPair(assets.leftGeoms.upperShort, assets.materials.left.upperMats, 'L-up-short')}
      {renderRibbonPair(assets.leftGeoms.upperOuter, assets.materials.left.upperMats, 'L-up-outer')}
      {assets.leftGeoms.lowerIndSegs.map((seg, i) =>
        renderRibbonPair(seg, assets.materials.left.lowerIndMats[i], `L-low-ind-${i}`)
      )}
      <mesh geometry={assets.leftGeoms.dividerOuter} material={assets.materials.shadowlineDivider} />

      {renderRibbonPair(assets.rightGeoms.upperShort, assets.materials.right.upperMats, 'R-up-short')}
      {renderRibbonPair(assets.rightGeoms.upperOuter, assets.materials.right.upperMats, 'R-up-outer')}
      {assets.rightGeoms.lowerIndSegs.map((seg, i) =>
        renderRibbonPair(seg, assets.materials.right.lowerIndMats[i], `R-low-ind-${i}`)
      )}
      <mesh geometry={assets.rightGeoms.dividerOuter} material={assets.materials.shadowlineDivider} />

      {/* Boot-Lid Synchronized Inner Taillights (Swings seamlessly upward when Dikki opens) */}
      <group ref={bootRearPivotRef} position={bootHinge} name="BMW_G90_BootTaillightPivot">
        {renderRibbonPair(assets.leftGeoms.upperBoot, assets.materials.left.bootMats, 'L-up-boot')}
        {renderRibbonPair(assets.leftGeoms.lowerBoot, assets.materials.left.bootMats, 'L-low-boot')}
        <mesh geometry={assets.leftGeoms.dividerBoot} material={assets.materials.shadowlineDivider} />

        {renderRibbonPair(assets.rightGeoms.upperBoot, assets.materials.right.bootMats, 'R-up-boot')}
        {renderRibbonPair(assets.rightGeoms.lowerBoot, assets.materials.right.bootMats, 'R-low-boot')}
        <mesh geometry={assets.rightGeoms.dividerBoot} material={assets.materials.shadowlineDivider} />
      </group>

      {/* Center High-Mounted 3rd Brake Light Bar (CHMSL) along top rear windshield */}
      <group name="BMW_G90_CHMSL">
        <mesh geometry={assets.chmslGeoms.pod} material={assets.materials.shadowlineDivider} />
        <mesh geometry={assets.chmslGeoms.bar} material={assets.materials.chmsl.jacketMat} />
        <mesh geometry={assets.chmslGeoms.core} material={assets.materials.chmsl.coreMat} />
      </group>
    </group>
  );
}
