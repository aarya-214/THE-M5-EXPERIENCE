import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Authentic 2025 BMW M5 G90 twin vertical slanted chevron LED light-guide paths
 * framing the centered Bi-LED adaptive projector strictly inside the Object_4301 lens envelope.
 */
export const FRONT_INDICATOR_CURVE_POINTS = {
  innerHook: [
    [0.620, 0.687, 2.256],
    [0.631, 0.709, 2.259],
    [0.642, 0.733, 2.263],
    [0.634, 0.758, 2.253],
    [0.622, 0.781, 2.241],
  ],
  outerHook: [
    [0.764, 0.698, 2.172],
    [0.777, 0.721, 2.170],
    [0.790, 0.746, 2.168],
    [0.782, 0.771, 2.157],
    [0.769, 0.795, 2.145],
  ],
};

/**
 * Exact internal optical module anchors (Left +X reference; Right mirrors -X cleanly).
 */
export const G90_HEADLIGHT_MODULES = {
  mainProjector: { position: [0.706, 0.736, 2.185], radius: 0.032, yaw: 0.22 },
  auxCornering: { position: [0.580, 0.728, 2.264], radius: 0.022, yaw: 0.18 },
  carrierAnchor: { position: [0.705, 0.736, 2.152], yaw: 0.58 },
};

/**
 * Generates a subtle vertical micro-prism optical diffuser texture so LED light guides
 * look like sculpted frosted polycarbonate crystal instead of flat painted strips.
 */
function createMicroPrismTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let x = 0; x < canvas.width; x += 4) {
    const shade = 205 + Math.round(45 * Math.abs(Math.sin((x / canvas.width) * Math.PI * 16)));
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x, 0, 2, canvas.height);
  }
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0.0, 'rgba(215, 225, 240, 0.85)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(1.0, 'rgba(215, 225, 240, 0.85)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Sweeps a razor-crisp, smoothly tapered 8-point beveled optical acrylic blade along a spline.
 * Explicit X/Z local frame keeps triangle winding identical for both Left (+1) and Right (-1) sides.
 */
function createTaperedChevronGeometry(
  curve,
  tStart = 0,
  tEnd = 1,
  { halfW = 0.0022, depth = 0.0076, steps = 20, sideSign = 1 } = {}
) {
  const baseProfile = [
    [depth * 0.52, -halfW * 0.42],
    [depth * 0.52, halfW * 0.42],
    [depth * 0.22, halfW * 0.92],
    [-depth * 0.18, halfW],
    [-depth * 0.52, halfW * 0.84],
    [-depth * 0.52, -halfW * 0.84],
    [-depth * 0.18, -halfW],
    [depth * 0.22, -halfW * 0.92],
  ];
  const ringLen = baseProfile.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  const worldUp = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const lateral = new THREE.Vector3();

  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const u = tStart + (tEnd - tStart) * frac;
    curve.getPointAt(u, pos);
    curve.getTangentAt(u, tan).normalize();

    // Organic BMW tip taper: narrower crystal ends transitioning cleanly into a full-bodied elbow
    const tipTaper = 0.58 + 0.42 * Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);

    // Local optical forward normal directed toward +Z / slightly outward per headlamp sweep
    fwd.crossVectors(tan, worldUp);
    if (fwd.lengthSq() < 1e-4) {
      fwd.set(sideSign * 0.34, 0, 0.94);
    } else {
      fwd.normalize();
    }
    if (fwd.z < 0) fwd.negate();
    lateral.crossVectors(fwd, tan).normalize();

    for (let j = 0; j < ringLen; j++) {
      const pf = baseProfile[j][0];
      const pl = baseProfile[j][1] * tipTaper;
      positions.push(
        pos.x + fwd.x * pf + lateral.x * pl,
        pos.y + fwd.y * pf + lateral.y * pl,
        pos.z + fwd.z * pf + lateral.z * pl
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
      indices.push(v00, v10, v11, v00, v11, v01);
    }
  }

  const startCapIdx = positions.length / 3;
  const p0 = curve.getPointAt(tStart);
  positions.push(p0.x, p0.y, p0.z);
  uvs.push(0, 0.5);
  for (let j = 0; j < ringLen; j++) {
    indices.push(startCapIdx, (j + 1) % ringLen, j);
  }

  const endCapIdx = positions.length / 3;
  const p1 = curve.getPointAt(tEnd);
  positions.push(p1.x, p1.y, p1.z);
  uvs.push(1, 0.5);
  const lastRing = steps * ringLen;
  for (let j = 0; j < ringLen; j++) {
    indices.push(endCapIdx, lastRing + j, lastRing + ((j + 1) % ringLen));
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Revolved precision multi-stepped automotive projector outer barrel (`LatheGeometry`, oriented along +Z).
 */
function createSteppedProjectorBarrel(outerR, innerR, depth = 0.044) {
  const pts = [
    new THREE.Vector2(innerR * 0.94, -depth * 0.85),
    new THREE.Vector2(outerR * 0.96, -depth * 0.85),
    new THREE.Vector2(outerR, -depth * 0.25),
    new THREE.Vector2(outerR, depth * 0.14),
    new THREE.Vector2(outerR * 0.90, depth * 0.22),
    new THREE.Vector2(innerR * 1.12, depth * 0.22),
    new THREE.Vector2(innerR * 1.04, depth * 0.12),
    new THREE.Vector2(innerR, -depth * 0.10),
    new THREE.Vector2(innerR * 0.94, -depth * 0.72),
  ];
  const geom = new THREE.LatheGeometry(pts, 40);
  geom.rotateX(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Machined diamond-cut metallic trim bezel ring surrounding the condenser lens.
 */
function createProjectorTrimBezel(innerR, outerR) {
  const pts = [
    new THREE.Vector2(innerR, -0.002),
    new THREE.Vector2(innerR, 0.0028),
    new THREE.Vector2((innerR + outerR) * 0.5, 0.0042),
    new THREE.Vector2(outerR, 0.0026),
    new THREE.Vector2(outerR, -0.002),
    new THREE.Vector2(innerR, -0.002),
  ];
  const geom = new THREE.LatheGeometry(pts, 44);
  geom.rotateX(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Swept concave anodized Shadowline radiator backplate + recessed louvre fin profile.
 */
function createCarrierBackplateGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.145, -0.036);
  shape.lineTo(0.145, -0.030);
  shape.lineTo(0.152, 0.038);
  shape.lineTo(-0.138, 0.034);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  geom.center();
  geom.computeVertexNormals();
  return geom;
}

const WHITE_DRL_COLOR = new THREE.Color('#eef4ff');
const WHITE_DRL_EMIT = new THREE.Color('#d8e8ff');
const UNLIT_ACRYLIC_COLOR = new THREE.Color('#202630');
const UNLIT_ACRYLIC_EMIT = new THREE.Color('#090c11');

const AMBER_OFF_COLOR = new THREE.Color('#301402');
const AMBER_OFF_EMIT = new THREE.Color('#190801');
const AMBER_ON_COLOR = new THREE.Color('#ff9a14');
const AMBER_ON_EMIT = new THREE.Color('#ff6400');

const CHIP_OFF_COLOR = new THREE.Color('#10151f');
const CHIP_LOW_COLOR = new THREE.Color('#edf4ff');
const CHIP_HIGH_COLOR = new THREE.Color('#ffffff');

const LENS_IDLE_EMIT = new THREE.Color('#142033');
const LENS_LOW_EMIT = new THREE.Color('#7caeff');
const LENS_HIGH_EMIT = new THREE.Color('#b6d6ff');

function updateSequentialSideSegments(
  { segmentMats, backingHighlightLight },
  { active, blink, seqTimerRef, pulseRefs, dt, drlActive, isHigh, isLow, isDark }
) {
  if (active && blink) {
    seqTimerRef.current += dt;
  } else if (!blink) {
    seqTimerRef.current = 0;
  }

  const segDelays = [0.0, 0.022, 0.048, 0.072];
  let maxP = 0;

  for (let i = 0; i < segmentMats.length; i++) {
    const mat = segmentMats[i];
    const onGate = active && blink && seqTimerRef.current >= segDelays[i];
    const target = onGate ? 1 : 0;
    pulseRefs.current[i] = THREE.MathUtils.damp(pulseRefs.current[i], target, target > 0.5 ? 44 : 22, dt);
    const p = active ? pulseRefs.current[i] : 0;
    if (p > maxP) maxP = p;

    if (active) {
      mat.color.copy(AMBER_OFF_COLOR).lerp(AMBER_ON_COLOR, p);
      mat.emissive.copy(AMBER_OFF_EMIT).lerp(AMBER_ON_EMIT, p);
      mat.emissiveIntensity = 0.04 + p * (isDark ? 2.35 : 2.65);
    } else if (drlActive) {
      const drlLum = isHigh ? 1.8 : isLow ? 1.65 : 1.5;
      mat.color.copy(WHITE_DRL_COLOR);
      mat.emissive.copy(WHITE_DRL_EMIT);
      mat.emissiveIntensity = drlLum;
    } else {
      mat.color.copy(UNLIT_ACRYLIC_COLOR);
      mat.emissive.copy(UNLIT_ACRYLIC_EMIT);
      mat.emissiveIntensity = 0.025;
    }
  }

  if (backingHighlightLight) {
    const lum = active ? maxP * (isDark ? 0.95 : 0.55) : 0;
    backingHighlightLight.intensity = lum;
    backingHighlightLight.visible = lum > 0.02;
  }
}

/**
 * Photorealistic 2025 BMW M5 G90 Adaptive Shadowline Bi-LED Headlight Internal Architecture:
 * - Swept matte-obsidian anodized chassis with stepped horizontal cooling louvres & brushed titanium brow trim
 * - Center multi-element Bi-LED projector (machined gunmetal barrel, diamond-cut trim ring, cutoff bowl, convex optical glass dome)
 * - Inner matrix cornering / High-Beam auxiliary optical module & M Shadowline laser detail
 * - Twin vertical slanted tapered crystalline chevron LED light-guides with procedural micro-prism diffusion
 *   recessed inside dark bezels (clean white DRL idle; sequential vivid BMW amber on turn/hazard)
 */
export default function FrontIndicatorAssembly({ sim, studioThemeId = 'dark' }) {
  const leftSeqTimerRef = useRef(0);
  const rightSeqTimerRef = useRef(0);
  const leftPulsesRef = useRef([0, 0, 0, 0]);
  const rightPulsesRef = useRef([0, 0, 0, 0]);
  const leftLightRef = useRef(null);
  const rightLightRef = useRef(null);
  const lastStaticKeyRef = useRef('');

  const assets = useMemo(() => {
    const microPrismTex = createMicroPrismTexture();

    const buildSideGeoms = (sideSign) => {
      const innerCurve = new THREE.CatmullRomCurve3(
        FRONT_INDICATOR_CURVE_POINTS.innerHook.map(([x, y, z]) => new THREE.Vector3(sideSign * x, y, z)),
        false,
        'catmullrom',
        0.25
      );
      const outerCurve = new THREE.CatmullRomCurve3(
        FRONT_INDICATOR_CURVE_POINTS.outerHook.map(([x, y, z]) => new THREE.Vector3(sideSign * x, y, z)),
        false,
        'catmullrom',
        0.25
      );

      return {
        innerCradle: createTaperedChevronGeometry(innerCurve, 0, 1, {
          halfW: 0.0035,
          depth: 0.0095,
          steps: 24,
          sideSign,
        }),
        outerCradle: createTaperedChevronGeometry(outerCurve, 0, 1, {
          halfW: 0.0035,
          depth: 0.0095,
          steps: 24,
          sideSign,
        }),
        seg0: createTaperedChevronGeometry(innerCurve, 0.0, 0.51, {
          halfW: 0.0022,
          depth: 0.0074,
          steps: 14,
          sideSign,
        }),
        seg1: createTaperedChevronGeometry(innerCurve, 0.50, 1.0, {
          halfW: 0.0022,
          depth: 0.0074,
          steps: 14,
          sideSign,
        }),
        seg2: createTaperedChevronGeometry(outerCurve, 0.0, 0.51, {
          halfW: 0.0022,
          depth: 0.0074,
          steps: 14,
          sideSign,
        }),
        seg3: createTaperedChevronGeometry(outerCurve, 0.50, 1.0, {
          halfW: 0.0022,
          depth: 0.0074,
          steps: 14,
          sideSign,
        }),
      };
    };

    const leftGeoms = buildSideGeoms(1);
    const rightGeoms = buildSideGeoms(-1);

    const sharedGeoms = {
      carrierBackplate: createCarrierBackplateGeometry(),
      louvreSlat: new THREE.BoxGeometry(0.245, 0.0024, 0.016),
      lowerTray: new THREE.BoxGeometry(0.26, 0.005, 0.046),
      upperBrowTrim: new THREE.BoxGeometry(0.24, 0.0035, 0.012),
      sideReflectorFlute: new THREE.BoxGeometry(0.018, 0.044, 0.004),
      mainBarrel: createSteppedProjectorBarrel(0.032, 0.023, 0.044),
      mainTrimRing: createProjectorTrimBezel(0.0232, 0.0272),
      mainCutoffBowl: new THREE.CylinderGeometry(0.022, 0.016, 0.030, 32, 1, true),
      mainEmitterDisc: new THREE.CircleGeometry(0.009, 24),
      mainGlassDome: new THREE.SphereGeometry(0.0226, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.48),
      auxBarrel: createSteppedProjectorBarrel(0.022, 0.0155, 0.034),
      auxTrimRing: createProjectorTrimBezel(0.0156, 0.0185),
      auxEmitterDisc: new THREE.CircleGeometry(0.0068, 20),
      auxGlassDome: new THREE.SphereGeometry(0.015, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.48),
      laserShadowlineSliver: new THREE.BoxGeometry(0.018, 0.0024, 0.003),
    };
    sharedGeoms.mainCutoffBowl.rotateX(Math.PI / 2);
    sharedGeoms.mainGlassDome.rotateX(Math.PI / 2);
    sharedGeoms.mainGlassDome.scale(1, 1, 0.46);
    sharedGeoms.auxGlassDome.rotateX(Math.PI / 2);
    sharedGeoms.auxGlassDome.scale(1, 1, 0.44);

    const materials = {
      carrierObsidian: new THREE.MeshStandardMaterial({
        color: '#0a0c10',
        roughness: 0.68,
        metalness: 0.34,
      }),
      louvreGraphite: new THREE.MeshStandardMaterial({
        color: '#181c23',
        roughness: 0.44,
        metalness: 0.66,
      }),
      cradleMatte: new THREE.MeshStandardMaterial({
        color: '#090b0f',
        roughness: 0.56,
        metalness: 0.48,
      }),
      machinedBarrel: new THREE.MeshStandardMaterial({
        color: '#151920',
        roughness: 0.30,
        metalness: 0.84,
      }),
      brushedTitaniumRing: new THREE.MeshStandardMaterial({
        color: '#6b7584',
        roughness: 0.21,
        metalness: 0.94,
      }),
      cutoffBowlMat: new THREE.MeshStandardMaterial({
        color: '#0c0f15',
        roughness: 0.48,
        metalness: 0.60,
        side: THREE.DoubleSide,
      }),
      smokedSideReflector: new THREE.MeshStandardMaterial({
        color: '#1f232b',
        roughness: 0.24,
        metalness: 0.52,
      }),
      mLaserBlueAccent: new THREE.MeshStandardMaterial({
        color: '#1c4da8',
        emissive: '#1e66ff',
        emissiveIntensity: 0.22,
        roughness: 0.22,
        metalness: 0.65,
      }),
      mainChipMat: new THREE.MeshStandardMaterial({
        color: '#10151f',
        emissive: '#10151f',
        emissiveIntensity: 0.02,
        roughness: 0.2,
        metalness: 0.1,
      }),
      auxChipMat: new THREE.MeshStandardMaterial({
        color: '#10151f',
        emissive: '#10151f',
        emissiveIntensity: 0.02,
        roughness: 0.2,
        metalness: 0.1,
      }),
      mainGlassLensMat: new THREE.MeshPhysicalMaterial({
        color: '#c6d8f0',
        emissive: '#142033',
        emissiveIntensity: 0.04,
        transparent: true,
        opacity: 0.48,
        roughness: 0.03,
        metalness: 0.04,
        ior: 1.56,
        reflectivity: 0.96,
        clearcoat: 1.0,
        clearcoatRoughness: 0.015,
        depthWrite: false,
      }),
      auxGlassLensMat: new THREE.MeshPhysicalMaterial({
        color: '#a9bedb',
        emissive: '#101b2d',
        emissiveIntensity: 0.03,
        transparent: true,
        opacity: 0.52,
        roughness: 0.035,
        metalness: 0.05,
        ior: 1.54,
        reflectivity: 0.92,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        depthWrite: false,
      }),
    };

    const makeSegMat = () =>
      new THREE.MeshPhysicalMaterial({
        color: '#eef4ff',
        emissive: '#d8e8ff',
        emissiveIntensity: 1.5,
        map: microPrismTex,
        emissiveMap: microPrismTex,
        roughness: 0.14,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      });

    const leftSegmentMats = [makeSegMat(), makeSegMat(), makeSegMat(), makeSegMat()];
    const rightSegmentMats = [makeSegMat(), makeSegMat(), makeSegMat(), makeSegMat()];

    return {
      microPrismTex,
      leftGeoms,
      rightGeoms,
      sharedGeoms,
      materials,
      leftSegmentMats,
      rightSegmentMats,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(assets.leftGeoms).forEach((g) => g?.dispose());
      Object.values(assets.rightGeoms).forEach((g) => g?.dispose());
      Object.values(assets.sharedGeoms).forEach((g) => g?.dispose());
      Object.values(assets.materials).forEach((m) => m?.dispose());
      assets.leftSegmentMats.forEach((m) => m.dispose());
      assets.rightSegmentMats.forEach((m) => m.dispose());
      assets.microPrismTex?.dispose();
    };
  }, [assets]);

  const isDark = studioThemeId === 'dark';
  const leftIndActive = sim?.indicator === 'left' || sim?.indicator === 'hazard';
  const rightIndActive = sim?.indicator === 'right' || sim?.indicator === 'hazard';

  useFrame((_, delta) => {
    if (!sim) return;
    const dt = Math.min(delta, 0.05);
    const hl = sim.headlightMode;
    const isOff = hl === 'off';
    const isPark = hl === 'parking';
    const isLow = hl === 'low';
    const isHigh = hl === 'high';
    const drlActive = !isOff || Boolean(sim.engineOn);
    const blink = Boolean(sim.indicatorBlinkOn);

    // Skip all material updates when headlights & indicators are completely steady
    const settledStatic =
      !leftIndActive &&
      !rightIndActive &&
      leftPulsesRef.current.every((p) => p === 0) &&
      rightPulsesRef.current.every((p) => p === 0);
    const staticKey = `${hl}|${drlActive ? 1 : 0}|${isDark ? 1 : 0}|${leftIndActive ? 1 : 0}|${rightIndActive ? 1 : 0}`;
    if (settledStatic && staticKey === lastStaticKeyRef.current) return;
    lastStaticKeyRef.current = settledStatic ? staticKey : '';

    updateSequentialSideSegments(
      { segmentMats: assets.leftSegmentMats, backingHighlightLight: leftLightRef.current },
      {
        active: leftIndActive,
        blink,
        seqTimerRef: leftSeqTimerRef,
        pulseRefs: leftPulsesRef,
        dt,
        drlActive,
        isHigh,
        isLow,
        isDark,
      }
    );

    updateSequentialSideSegments(
      { segmentMats: assets.rightSegmentMats, backingHighlightLight: rightLightRef.current },
      {
        active: rightIndActive,
        blink,
        seqTimerRef: rightSeqTimerRef,
        pulseRefs: rightPulsesRef,
        dt,
        drlActive,
        isHigh,
        isLow,
        isDark,
      }
    );

    // Optical glass projector & auxiliary condenser lens modulation (balanced optical depth, zero square blowout)
    const { mainChipMat, mainGlassLensMat, auxChipMat, auxGlassLensMat, mLaserBlueAccent } = assets.materials;

    if (isHigh) {
      mainChipMat.color.copy(CHIP_HIGH_COLOR);
      mainChipMat.emissive.copy(CHIP_HIGH_COLOR);
      mainChipMat.emissiveIntensity = 2.6;
      mainGlassLensMat.emissive.copy(LENS_HIGH_EMIT);
      mainGlassLensMat.emissiveIntensity = 0.85;

      auxChipMat.color.copy(CHIP_HIGH_COLOR);
      auxChipMat.emissive.copy(CHIP_HIGH_COLOR);
      auxChipMat.emissiveIntensity = 2.4;
      auxGlassLensMat.emissive.copy(LENS_HIGH_EMIT);
      auxGlassLensMat.emissiveIntensity = 0.72;
    } else if (isLow) {
      mainChipMat.color.copy(CHIP_LOW_COLOR);
      mainChipMat.emissive.copy(CHIP_LOW_COLOR);
      mainChipMat.emissiveIntensity = 1.45;
      mainGlassLensMat.emissive.copy(LENS_LOW_EMIT);
      mainGlassLensMat.emissiveIntensity = 0.48;

      auxChipMat.color.copy(CHIP_OFF_COLOR);
      auxChipMat.emissive.copy(LENS_LOW_EMIT);
      auxChipMat.emissiveIntensity = 0.14;
      auxGlassLensMat.emissive.copy(LENS_IDLE_EMIT);
      auxGlassLensMat.emissiveIntensity = 0.08;
    } else {
      mainChipMat.color.copy(CHIP_OFF_COLOR);
      mainChipMat.emissive.copy(LENS_IDLE_EMIT);
      mainChipMat.emissiveIntensity = isPark ? 0.18 : 0.02;
      mainGlassLensMat.emissive.copy(LENS_IDLE_EMIT);
      mainGlassLensMat.emissiveIntensity = isPark ? 0.10 : 0.02;

      auxChipMat.color.copy(CHIP_OFF_COLOR);
      auxChipMat.emissive.copy(CHIP_OFF_COLOR);
      auxChipMat.emissiveIntensity = 0.02;
      auxGlassLensMat.emissive.copy(LENS_IDLE_EMIT);
      auxGlassLensMat.emissiveIntensity = 0.02;
    }

    mLaserBlueAccent.emissiveIntensity = drlActive ? 0.42 : 0.06;
  });

  const renderHeadlightSide = (sideKey, sideSign, sideGeoms, segmentMats) => {
    const { mainProjector, auxCornering, carrierAnchor } = G90_HEADLIGHT_MODULES;
    const g = assets.sharedGeoms;
    const m = assets.materials;

    return (
      <group key={sideKey} name={`BMW_G90_Headlight_${sideKey}`}>
        {/* 1. Swept Shadowline Carrier Housing & Louvre Radiator Cavity */}
        <group
          position={[sideSign * carrierAnchor.position[0], carrierAnchor.position[1], carrierAnchor.position[2]]}
          rotation={[0.04, sideSign * carrierAnchor.yaw, 0]}
        >
          <mesh position={[0, 0, -0.008]} geometry={g.carrierBackplate} material={m.carrierObsidian} />
          {[-0.024, -0.012, 0.0, 0.012, 0.024].map((ly, idx) => (
            <mesh
              key={`louvre-${idx}`}
              position={[0, ly, 0.002]}
              rotation={[-0.24, 0, 0]}
              geometry={g.louvreSlat}
              material={m.louvreGraphite}
            />
          ))}
          <mesh position={[0, -0.041, 0.018]} rotation={[0.06, 0, 0]} geometry={g.lowerTray} material={m.carrierObsidian} />
          <mesh position={[0, 0.041, 0.012]} rotation={[-0.08, 0, 0]} geometry={g.upperBrowTrim} material={m.brushedTitaniumRing} />
          <mesh
            position={[sideSign * 0.118, 0.002, 0.012]}
            geometry={g.sideReflectorFlute}
            material={m.smokedSideReflector}
          />
        </group>

        {/* 2. Center Main Multi-Element Bi-LED Optical Projector */}
        <group
          position={[sideSign * mainProjector.position[0], mainProjector.position[1], mainProjector.position[2]]}
          rotation={[0.02, sideSign * mainProjector.yaw, 0]}
        >
          <mesh geometry={g.mainBarrel} material={m.machinedBarrel} />
          <mesh position={[0, 0, 0.006]} geometry={g.mainTrimRing} material={m.brushedTitaniumRing} />
          <mesh position={[0, 0, -0.008]} geometry={g.mainCutoffBowl} material={m.cutoffBowlMat} />
          <mesh position={[0, 0, -0.020]} geometry={g.mainEmitterDisc} material={m.mainChipMat} />
          <mesh position={[0, 0, 0.0055]} geometry={g.mainGlassDome} material={m.mainGlassLensMat} renderOrder={4} />
          <mesh position={[0, 0.029, 0.006]} geometry={g.laserShadowlineSliver} material={m.mLaserBlueAccent} />
        </group>

        {/* 3. Inner Matrix Cornering / High-Beam Optical Module */}
        <group
          position={[sideSign * auxCornering.position[0], auxCornering.position[1], auxCornering.position[2]]}
          rotation={[0.02, sideSign * auxCornering.yaw, 0]}
        >
          <mesh geometry={g.auxBarrel} material={m.machinedBarrel} />
          <mesh position={[0, 0, 0.0045]} geometry={g.auxTrimRing} material={m.brushedTitaniumRing} />
          <mesh position={[0, 0, -0.014]} geometry={g.auxEmitterDisc} material={m.auxChipMat} />
          <mesh position={[0, 0, 0.004]} geometry={g.auxGlassDome} material={m.auxGlassLensMat} renderOrder={4} />
        </group>

        {/* 4. Dark-Anodized Chevron Mount Cradles (-3mm behind optical prisms) */}
        <group position={[0, 0, -0.003]}>
          <mesh geometry={sideGeoms.innerCradle} material={m.cradleMatte} />
          <mesh geometry={sideGeoms.outerCradle} material={m.cradleMatte} />
        </group>

        {/* 5. Twin Vertical Slanted Crystalline BMW G90 Chevron Light-Guides */}
        <mesh geometry={sideGeoms.seg0} material={segmentMats[0]} />
        <mesh geometry={sideGeoms.seg1} material={segmentMats[1]} />
        <mesh geometry={sideGeoms.seg2} material={segmentMats[2]} />
        <mesh geometry={sideGeoms.seg3} material={segmentMats[3]} />
      </group>
    );
  };

  return (
    <group name="BMW_G90_FrontHeadlightLEDSystem">
      {renderHeadlightSide('L', 1, assets.leftGeoms, assets.leftSegmentMats)}
      {renderHeadlightSide('R', -1, assets.rightGeoms, assets.rightSegmentMats)}
    </group>
  );
}
