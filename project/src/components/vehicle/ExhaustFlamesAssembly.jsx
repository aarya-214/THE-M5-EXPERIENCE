import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { perfStateRef } from '../../systems/performance/gpuPerformanceManager';

/**
 * Exact BMW M5 G90 quad tailpipe bore centers strictly recessed inside each outlet rim:
 * - Inner pipes extend to z = -2.487 -> emitter seated inside bore at z = -2.465
 * - Outer pipes extend to z = -2.454 -> emitter seated inside bore at z = -2.432
 */
export const QUAD_EXHAUST_OUTLETS = [
  { id: 'outerLeft', position: [0.598, 0.333, -2.432], radius: 0.036 },
  { id: 'innerLeft', position: [0.488, 0.333, -2.465], radius: 0.036 },
  { id: 'innerRight', position: [-0.488, 0.333, -2.465], radius: 0.036 },
  { id: 'outerRight', position: [-0.598, 0.333, -2.432], radius: 0.036 },
];

const SPARK_COUNT_PER_PIPE = 7;

const FLAME_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uEnvelope;
  uniform float uIsCore;

  varying float vZNorm;
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    float zNorm = clamp(-position.z, 0.0, 1.0);
    vZNorm = zNorm;

    vec3 pos = position;
    // Energetic downstream jet whip so elongated flames dance like real combustion gas
    float whipAmp = mix(0.16, 0.08, uIsCore) * zNorm * (0.65 + 0.35 * uEnvelope);
    float waveA = sin(uTime * 31.0 - zNorm * 9.5 + uSeed);
    float waveB = cos(uTime * 23.0 - zNorm * 7.5 + uSeed * 1.9);
    pos.x += waveA * whipAmp;
    pos.y += waveB * whipAmp * 0.85;

    float pulse = 1.0 + 0.12 * sin(uTime * 48.0 - zNorm * 14.0 + uSeed) * zNorm;
    pos.xy *= pulse;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vViewNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FLAME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uOpacity;
  uniform float uIsCore;

  varying float vZNorm;
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = p * 2.1 + vec2(2.7, 1.9);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float ndotv = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
    // Soften side edges while keeping high rear/3-4 core density
    float angleMask = smoothstep(0.06, 0.62, ndotv);
    float rearBoost = smoothstep(0.55, 0.96, abs(vViewDir.z)) * 0.55;
    float rimDensity = clamp(mix(angleMask, 1.0, rearBoost), 0.0, 1.0);

    vec2 flowUv = vec2(vUv.x * 5.0 + uSeed * 0.17, vZNorm * 3.8 - uTime * 11.5);
    float turb = fbm(flowUv);
    float wisp = fbm(flowUv * 2.3 + vec2(1.1, -uTime * 7.5));

    float shock = 0.82 + 0.18 * cos(vZNorm * 22.0 - uTime * 26.0) * (1.0 - smoothstep(0.0, 0.52, vZNorm));
    float rootEmergence = smoothstep(0.0, 0.06, vZNorm);
    float tailFade = pow(max(0.0, 1.0 - vZNorm), mix(0.85, 1.45, uIsCore));
    float turbulentBody = smoothstep(0.14, 0.72, turb * 0.65 + wisp * 0.42 + (1.0 - vZNorm) * 0.48);

    vec3 col;
    if (uIsCore > 0.5) {
      // Intense incandescent blue-white root plasma transitioning cleanly into golden yellow
      vec3 whiteCore = vec3(1.0, 1.0, 1.0);
      vec3 sapphireBlue = vec3(0.30, 0.68, 1.0);
      vec3 yellowCore = vec3(1.0, 0.88, 0.28);
      col = mix(whiteCore, sapphireBlue, smoothstep(0.06, 0.44, vZNorm));
      col = mix(col, yellowCore, smoothstep(0.42, 0.92, vZNorm));
    } else {
      // Bright blue-white tip exit -> vivid golden yellow -> amber -> subtle orange flickering tips
      vec3 blueRoot = vec3(0.42, 0.76, 1.0);
      vec3 vividYellow = vec3(1.0, 0.92, 0.26);
      vec3 goldenAmber = vec3(1.0, 0.62, 0.10);
      vec3 orangeTip = vec3(1.0, 0.34, 0.04);

      col = mix(blueRoot, vividYellow, smoothstep(0.05, 0.30, vZNorm));
      col = mix(col, goldenAmber, smoothstep(0.32, 0.68, vZNorm));
      col = mix(col, orangeTip, smoothstep(0.66, 0.98, vZNorm));
      col += vec3(0.16, 0.38, 0.78) * (1.0 - angleMask) * (1.0 - smoothstep(0.15, 0.78, vZNorm));
    }

    float alpha = rimDensity * rootEmergence * tailFade * turbulentBody * shock * uOpacity;
    if (alpha < 0.005) discard;
    // High luminance so additive flames read unmistakably vivid against the dark rear diffuser
    gl_FragColor = vec4(col * (1.75 + 0.65 * shock), clamp(alpha * 1.35, 0.0, 0.98));
  }
`;

/**
 * Builds an elongated 3D teardrop combustion jet paraboloid extending cleanly behind the pipe along -Z [0..-1].
 */
function createCombustionJetGeometry(tipPinch = 0.24, maxBulge = 1.24) {
  const geom = new THREE.CylinderGeometry(1, 1, 1, 32, 24, true);
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, 0, -0.5);

  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const zNorm = Math.max(0, Math.min(1, -pos.getZ(i)));
    const profile =
      0.66 * (1 - zNorm) +
      tipPinch * zNorm +
      Math.sin(Math.pow(zNorm, 0.58) * Math.PI) * (maxBulge - 0.38);
    pos.setX(i, pos.getX(i) * profile);
    pos.setY(i, pos.getY(i) * profile);
  }
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Generates an irregular multi-lobe turbulent flame-gas puff texture so sprites blend smoothly
 * from ANY camera angle (dead-rear, rear-three-quarter, or side) without flat card edges.
 */
function createTurbulentFlamePuffTexture(palette = 'yellow') {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const ny = (y / (size - 1)) * 2 - 1;
      const angle = Math.atan2(ny, nx);
      const r = Math.hypot(nx, ny);
      const lobe =
        1 +
        0.16 * Math.sin(angle * 3.0 + 0.4) +
        0.12 * Math.cos(angle * 5.0 - 1.1) +
        0.08 * Math.sin(angle * 7.0 + r * 4.0);
      const nr = r / lobe;
      const falloff = Math.max(0, 1 - nr);
      const density = Math.pow(falloff, 1.55);

      let cr, cg, cb;
      if (palette === 'blueCore') {
        cr = Math.round(255 * Math.max(0.32, Math.pow(falloff, 1.8)));
        cg = Math.round(255 * Math.max(0.68, Math.pow(falloff, 1.2)));
        cb = 255;
      } else if (palette === 'yellow') {
        cr = 255;
        cg = Math.round(145 + falloff * 108);
        cb = Math.round(20 + Math.pow(falloff, 2.2) * 185);
      } else if (palette === 'amberTip') {
        cr = 255;
        cg = Math.round(78 + falloff * 118);
        cb = Math.round(8 + Math.pow(falloff, 2.5) * 60);
      } else {
        // Cobalt gas vapor aura surrounding the rear of the flame jet
        cr = Math.round(64 + falloff * 80);
        cg = Math.round(135 + falloff * 90);
        cb = 255;
      }

      const idx = (y * size + x) * 4;
      d[idx] = cr;
      d[idx + 1] = cg;
      d[idx + 2] = cb;
      d[idx + 3] = Math.round(Math.min(1, density * 1.15) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-visibility Blue-White / Golden-Yellow Volumetric Exhaust Flame Assembly:
 * - Mounted inside all 4 exhaust outlets, projecting 0.36–0.58m clearly BEHIND the rear bumper/diffuser
 * - Dual GLSL 3D volumetric combustion jets + 4 turbulent irregular axial flame tongues per pipe + sparks + dual-tone road illumination
 * - Strictly driven by existing BOOST ON/OFF toggle without altering controls, timing, or audio
 */
export default function ExhaustFlamesAssembly({
  sim,
  studioThemeId = 'dark',
  qualityId = 'balanced',
}) {
  const rootRef = useRef(null);
  const leftBankLightRef = useRef(null);
  const rightBankLightRef = useRef(null);

  const pipeRefs = useRef(
    QUAD_EXHAUST_OUTLETS.map(() => ({
      group: null,
      outerJet: null,
      coreJet: null,
      boreGlow: null,
      tongueSprites: [],
      points: null,
    }))
  );

  const pipeStatesRef = useRef(
    QUAD_EXHAUST_OUTLETS.map((_, idx) => ({
      life: 0,
      duration: 0.28,
      strength: 0,
      seed: idx * 13.7 + Math.random() * 25,
      sparkPos: new Float32Array(SPARK_COUNT_PER_PIPE * 3),
      sparkVel: new Float32Array(SPARK_COUNT_PER_PIPE * 3),
      sparkLife: new Float32Array(SPARK_COUNT_PER_PIPE),
    }))
  );
  const lightAmberColor = useMemo(() => new THREE.Color('#ffb232'), []);
  const lightBlueColor = useMemo(() => new THREE.Color('#5fa8ff'), []);

  const assets = useMemo(() => {
    const outerJetGeom = createCombustionJetGeometry(0.22, 1.24);
    const coreJetGeom = createCombustionJetGeometry(0.12, 0.92);
    const boreDiscGeom = new THREE.PlaneGeometry(0.072, 0.072);

    const blueCoreTex = createTurbulentFlamePuffTexture('blueCore');
    const yellowBodyTex = createTurbulentFlamePuffTexture('yellow');
    const amberTipTex = createTurbulentFlamePuffTexture('amberTip');
    const blueAuraTex = createTurbulentFlamePuffTexture('blueAura');

    const makeShaderMat = (isCore, seed) =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: seed },
          uEnvelope: { value: 0 },
          uOpacity: { value: 0 },
          uIsCore: { value: isCore ? 1.0 : 0.0 },
        },
        vertexShader: FLAME_VERTEX_SHADER,
        fragmentShader: FLAME_FRAGMENT_SHADER,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

    // 5 axial turbulent sprites per outlet spanning cleanly BEHIND the exhaust tip (-0.06m to -0.46m):
    // 0: Blue-white root plasma | 1: Blue->Yellow transition | 2: Bright yellow heart | 3: Amber-orange tail | 4: Outer blue gas aura
    const tongueTextures = [blueCoreTex, blueCoreTex, yellowBodyTex, amberTipTex, blueAuraTex];

    const pipeAssets = QUAD_EXHAUST_OUTLETS.map((_, idx) => {
      const sparkPositions = new Float32Array(SPARK_COUNT_PER_PIPE * 3);
      const sparkGeom = new THREE.BufferGeometry();
      sparkGeom.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
      const sparkMat = new THREE.PointsMaterial({
        map: yellowBodyTex,
        size: 0.020,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      });

      const tongueMats = tongueTextures.map(
        (tex) =>
          new THREE.SpriteMaterial({
            map: tex,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
      );

      return {
        outerMat: makeShaderMat(false, idx * 19.3 + 3.1),
        coreMat: makeShaderMat(true, idx * 27.1 + 7.4),
        boreMat: new THREE.MeshBasicMaterial({
          map: blueCoreTex,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
        tongueMats,
        sparkGeom,
        sparkMat,
      };
    });

    return {
      outerJetGeom,
      coreJetGeom,
      boreDiscGeom,
      blueCoreTex,
      yellowBodyTex,
      amberTipTex,
      blueAuraTex,
      pipeAssets,
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.outerJetGeom.dispose();
      assets.coreJetGeom.dispose();
      assets.boreDiscGeom.dispose();
      assets.blueCoreTex?.dispose();
      assets.yellowBodyTex?.dispose();
      assets.amberTipTex?.dispose();
      assets.blueAuraTex?.dispose();
      assets.pipeAssets.forEach((p) => {
        p.outerMat.dispose();
        p.coreMat.dispose();
        p.boreMat.dispose();
        p.tongueMats.forEach((m) => m.dispose());
        p.sparkGeom.dispose();
        p.sparkMat.dispose();
      });
    };
  }, [assets]);

  const isDark = studioThemeId === 'dark';

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;
    const states = pipeStatesRef.current;
    const enabled = Boolean(sim?.boostActive && sim?.engineOn);

    // 1. Drain newly triggered boost bursts into per-pipe timers
    const queue = sim?.flameEventQueueRef?.current;
    if (queue && queue.length) {
      if (!enabled) {
        queue.length = 0;
      } else {
        while (queue.length > 0) {
          const evt = queue.shift();
          const targets = evt.pipes?.length ? evt.pipes : [0, 1, 2, 3];
          for (const pipeIdx of targets) {
            const st = states[pipeIdx];
            if (!st) continue;
            // Rich, clearly readable combustion pulse duration (~240..330ms per burst)
            st.duration = Math.max(0.24, ((evt.durationMs || 180) * 1.45) / 1000);
            st.life = st.duration;
            st.strength = Math.max(st.strength * 0.5, evt.strength || 1.0);
            st.seed = Math.random() * 60;
            for (let k = 0; k < SPARK_COUNT_PER_PIPE; k++) {
              st.sparkLife[k] = st.duration * (0.9 + Math.random() * 0.7);
              st.sparkPos[k * 3] = (Math.random() - 0.5) * 0.032;
              st.sparkPos[k * 3 + 1] = (Math.random() - 0.5) * 0.032;
              st.sparkPos[k * 3 + 2] = -0.02;
              st.sparkVel[k * 3] = (Math.random() - 0.5) * 0.36;
              st.sparkVel[k * 3 + 1] = (Math.random() - 0.3) * 0.24;
              st.sparkVel[k * 3 + 2] = -(3.2 + Math.random() * 3.0) * (0.8 + 0.3 * st.strength);
            }
          }
        }
      }
    }

    let leftBurstTotal = 0;
    let rightBurstTotal = 0;
    let anyPipeVisible = false;
    const lowGpuLoad = qualityId === 'eco' || perfStateRef.current.tier >= 2;

    // 2. Step volumetric 3D flame plumes, trailing yellow/blue sprites & sparks cleanly behind exhaust outlets
    for (let i = 0; i < QUAD_EXHAUST_OUTLETS.length; i++) {
      const st = states[i];
      const refs = pipeRefs.current[i];
      const pa = assets.pipeAssets[i];

      let activeEnvelope = 0;
      if (st.life > 0) {
        // Rapid extinction when BOOST toggles OFF; natural combustion hold + fade when ON
        st.life = Math.max(0, st.life - dt * (enabled ? 1 : 7.0));
        const progress = 1 - st.life / Math.max(0.05, st.duration);
        const attack = Math.min(1, progress / 0.10);
        // Strong bright combustion plateau through mid-burst before decaying cleanly
        const holdFade = progress < 0.45 ? 1.0 : Math.pow(Math.max(0, 1 - (progress - 0.45) / 0.55), 1.15);
        const flicker = 0.86 + 0.14 * Math.sin(elapsed * 76 + st.seed);
        activeEnvelope = st.strength * attack * holdFade * flicker;
        if (!enabled) {
          activeEnvelope *= st.life / Math.max(0.05, st.duration);
        }
      }

      if (i < 2) leftBurstTotal = Math.max(leftBurstTotal, activeEnvelope);
      else rightBurstTotal = Math.max(rightBurstTotal, activeEnvelope);

      const isVisible = activeEnvelope > 0.02;
      const showPipe = isVisible || pa.sparkMat.opacity > 0.01;
      if (showPipe) anyPipeVisible = true;
      if (refs.group) {
        refs.group.visible = showPipe;
      }

      if (isVisible) {
        // Long unmistakable combustion jet extending 0.36..0.58 m cleanly behind the rear bumper/diffuser
        const jetLength = (0.36 + activeEnvelope * 0.22) * (0.92 + 0.10 * Math.sin(elapsed * 88 + st.seed));
        const jetRadius = 0.056 + Math.min(0.018, activeEnvelope * 0.014);

        if (refs.outerJet) {
          refs.outerJet.scale.set(jetRadius, jetRadius, jetLength);
        }
        if (refs.coreJet) {
          refs.coreJet.scale.set(jetRadius * 0.72, jetRadius * 0.72, jetLength * 0.65);
        }

        pa.outerMat.uniforms.uTime.value = elapsed;
        pa.outerMat.uniforms.uSeed.value = st.seed;
        pa.outerMat.uniforms.uEnvelope.value = activeEnvelope;
        pa.outerMat.uniforms.uOpacity.value = Math.min(0.98, activeEnvelope * (isDark ? 1.0 : 0.92));

        pa.coreMat.uniforms.uTime.value = elapsed;
        pa.coreMat.uniforms.uSeed.value = st.seed + 4.8;
        pa.coreMat.uniforms.uEnvelope.value = activeEnvelope;
        pa.coreMat.uniforms.uOpacity.value = Math.min(1.0, activeEnvelope * 1.1);

        pa.boreMat.opacity = Math.min(0.95, activeEnvelope * 0.88);

        // Step the 5 turbulent volumetric axial flame-gas sprites behind the outlet (skip 5th halo sprite under heavy GPU load)
        const reachScale = 0.85 + activeEnvelope * 0.32;
        const configs = [
          { z: -0.055 * reachScale, sx: 0.095, sy: 0.088, op: 0.92, freq: 52 },
          { z: -0.145 * reachScale, sx: 0.120, sy: 0.105, op: 0.82, freq: 64 },
          { z: -0.245 * reachScale, sx: 0.138, sy: 0.118, op: 0.86, freq: 72 },
          { z: -0.355 * reachScale, sx: 0.145, sy: 0.115, op: 0.66, freq: 84 },
          { z: -0.320 * reachScale, sx: 0.250, sy: 0.190, op: lowGpuLoad ? 0 : isDark ? 0.34 : 0.22, freq: 38 },
        ];

        for (let t = 0; t < configs.length; t++) {
          const sp = refs.tongueSprites[t];
          const mat = pa.tongueMats[t];
          const cfg = configs[t];
          if (!sp || !mat) continue;

          if (cfg.op <= 0) {
            sp.visible = false;
            mat.opacity = 0;
            continue;
          }
          sp.visible = true;
          const swayX = Math.sin(elapsed * cfg.freq * 0.45 + st.seed + t) * (0.008 * (t + 1));
          const swayY = Math.cos(elapsed * cfg.freq * 0.38 + st.seed + t * 1.4) * (0.007 * (t + 1));
          const sizePulse = 0.92 + 0.14 * Math.sin(elapsed * cfg.freq + st.seed + t);

          sp.position.set(swayX, swayY, cfg.z);
          sp.scale.set(
            cfg.sx * reachScale * sizePulse,
            cfg.sy * reachScale * sizePulse,
            1
          );
          mat.rotation = Math.sin(elapsed * 18 + st.seed + t) * 0.35;
          mat.opacity = Math.min(0.95, activeEnvelope * cfg.op);
        }
      } else {
        pa.outerMat.uniforms.uOpacity.value = 0;
        pa.coreMat.uniforms.uOpacity.value = 0;
        pa.boreMat.opacity = 0;
        for (let t = 0; t < pa.tongueMats.length; t++) {
          pa.tongueMats[t].opacity = 0;
        }
      }

      // Kinetic combustion carbon sparks ejecting cleanly out the back
      const sparkAttr = pa.sparkGeom.attributes.position;
      const arr = sparkAttr.array;
      let maxSpark = 0;
      const sparkStep = dt * (enabled ? 1 : 4.8);
      for (let k = 0; k < SPARK_COUNT_PER_PIPE; k++) {
        if (st.sparkLife[k] > 0) {
          st.sparkLife[k] = Math.max(0, st.sparkLife[k] - sparkStep);
          st.sparkPos[k * 3] += st.sparkVel[k * 3] * dt;
          st.sparkPos[k * 3 + 1] += st.sparkVel[k * 3 + 1] * dt;
          st.sparkPos[k * 3 + 2] += st.sparkVel[k * 3 + 2] * dt;
          st.sparkVel[k * 3 + 1] -= 1.2 * dt;
          st.sparkVel[k * 3 + 2] *= 1 - Math.min(0.4, dt * 3.5);
          arr[k * 3] = st.sparkPos[k * 3];
          arr[k * 3 + 1] = st.sparkPos[k * 3 + 1];
          arr[k * 3 + 2] = st.sparkPos[k * 3 + 2];
          maxSpark = Math.max(maxSpark, st.sparkLife[k] / 0.22);
        } else {
          arr[k * 3] = 0;
          arr[k * 3 + 1] = 0;
          arr[k * 3 + 2] = 0;
        }
      }
      if (maxSpark > 0 || pa.sparkMat.opacity > 0.005) {
        sparkAttr.needsUpdate = true;
        anyPipeVisible = true;
      }
      pa.sparkMat.opacity = Math.min(0.95, maxSpark * 0.9);
    }

    if (rootRef.current) {
      rootRef.current.visible = anyPipeVisible;
    }

    // 3. Pooled Dual-Bank Reflection Lighting (kept permanently visible={true} so light count stays constant -> 0 shader recompiles)
    const bankScale = isDark ? 3.2 : 2.0;
    const blueMix = 0.22 + 0.14 * Math.sin(elapsed * 22);
    if (leftBankLightRef.current) {
      const lum = leftBurstTotal > 0.02 ? leftBurstTotal * bankScale : 0;
      leftBankLightRef.current.intensity = lum;
      leftBankLightRef.current.color.copy(lightAmberColor).lerp(lightBlueColor, blueMix);
    }
    if (rightBankLightRef.current) {
      const lum = rightBurstTotal > 0.02 ? rightBurstTotal * bankScale : 0;
      rightBankLightRef.current.intensity = lum;
      rightBankLightRef.current.color.copy(lightAmberColor).lerp(lightBlueColor, blueMix);
    }
  });

  return (
    <group name="BMW_G90_ExhaustFlamesWrapper">
      <group ref={rootRef} visible={false} name="BMW_G90_ExhaustFlamesSystem">
        {QUAD_EXHAUST_OUTLETS.map((outlet, idx) => {
          const pa = assets.pipeAssets[idx];
          return (
            <group
              key={outlet.id}
              ref={(el) => {
                pipeRefs.current[idx].group = el;
              }}
              position={outlet.position}
              visible={false}
            >
              {/* Internal Tailpipe Bore Blue-White Flash */}
              <mesh position={[0, 0, 0.004]} rotation={[0, Math.PI, 0]} geometry={assets.boreDiscGeom} material={pa.boreMat} />

              {/* Volumetric Sculpted Outer Flame Mantle (blue root -> golden yellow -> subtle orange tip) */}
              <mesh
                ref={(el) => {
                  pipeRefs.current[idx].outerJet = el;
                }}
                geometry={assets.outerJetGeom}
                material={pa.outerMat}
                renderOrder={6}
              />

              {/* Incandescent Inner Supersonic Blue-White Plasma Core */}
              <mesh
                ref={(el) => {
                  pipeRefs.current[idx].coreJet = el;
                }}
                geometry={assets.coreJetGeom}
                material={pa.coreMat}
                renderOrder={7}
              />

              {/* Turbulent Axial Flame-Gas Tongues & Blue Vapor Aura extending cleanly behind exhaust tips */}
              {pa.tongueMats.map((tMat, tIdx) => (
                <sprite
                  key={`tongue-${tIdx}`}
                  ref={(el) => {
                    pipeRefs.current[idx].tongueSprites[tIdx] = el;
                  }}
                  material={tMat}
                  renderOrder={8}
                />
              ))}

              {/* Kinetic Combustion Carbon Sparks */}
              <points
                ref={(el) => {
                  pipeRefs.current[idx].points = el;
                }}
                geometry={pa.sparkGeom}
                material={pa.sparkMat}
              />
            </group>
          );
        })}
      </group>

      {/* Pooled Dual-Bank Exhaust Illumination (always mounted & visible with intensity 0 when idle to avoid GLSL recompiles) */}
      <pointLight ref={leftBankLightRef} position={[0.543, 0.26, -2.64]} intensity={0} distance={2.1} decay={1.9} color="#ffb232" />
      <pointLight ref={rightBankLightRef} position={[-0.543, 0.26, -2.64]} intensity={0} distance={2.1} decay={1.9} color="#ffb232" />
    </group>
  );
}
