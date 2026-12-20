/**
 * BMW M5 G90 Harman Kardon 3D Cabin & Exterior Acoustic Enclosure Engine:
 * - Spatializes a single shared local audio stream across 6 directional vehicle-anchored
 *   speaker PannerNodes (Front-Left door, Front-Right door, Centre Dash, Rear-Left, Rear-Right,
 *   Under-Seat Woofer) with stereo channel enforcement, crossover shaping, cabin enclosure EQ,
 *   coherent early-reflection delays, and protective output limiting.
 * - Tracks the active R3F camera as the Web Audio AudioListener across all 4 seats, Orbit, and Free Walk,
 *   classifying inside vs outside purely from true camera world position relative to cabin geometry.
 * - Models sealed-cabin acoustic isolation (quiet, 24 dB/oct 235 Hz low-pass muffled outside when shut)
 *   plus directional per-doorway / per-window sound leakage scaled by animated door angles & distance.
 */

export const CABIN_SPEAKER_POSITIONS = {
  frontLeft: [0.74, 0.88, 0.46],
  frontRight: [-0.74, 0.88, 0.46],
  centerDash: [0.0, 0.96, 0.64],
  rearLeft: [0.71, 0.90, -0.78],
  rearRight: [-0.71, 0.90, -0.78],
  subwoofer: [0.0, 0.40, 0.02],
};

// Speaker acoustic axes aim inward toward cabin occupants for authentic seat-to-seat & head-turn localization
const CABIN_SPEAKER_ORIENTATIONS = {
  frontLeft: [-0.86, 0.18, -0.48],
  frontRight: [0.86, 0.18, -0.48],
  centerDash: [0.0, 0.1, -0.99],
  rearLeft: [-0.85, 0.15, 0.5],
  rearRight: [0.85, 0.15, 0.5],
};

export const DOOR_LEAK_POSITIONS = {
  lf: [0.9, 0.88, 0.22],
  rf: [-0.9, 0.88, 0.22],
  lr: [0.88, 0.9, -0.78],
  rr: [-0.88, 0.9, -0.78],
};

const DOOR_LEAK_ORIENTATIONS = {
  lf: [0.96, 0.04, -0.28],
  rf: [-0.96, 0.04, -0.28],
  lr: [0.96, 0.04, -0.25],
  rr: [-0.96, 0.04, -0.25],
};

const CABIN_CENTER = [0.0, 0.88, -0.15];

function clamp01(v) {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * (3 - 2 * t);
}

/**
 * Computes deterministic acoustic parameters purely from active camera world position
 * and live animated door/window states.
 */
export function computeCabinAcousticState({
  listenerPos = [0, 1.08, -0.22],
  doors = {},
  doorOpenFractions = null,
  windows = {},
} = {}) {
  const [lx, ly, lz] = listenerPos;

  // Tight G90 interior greenhouse bounds x:[-0.73,0.73], y:[0.38,1.32], z:[-1.18,0.68].
  // All 4 seat presets and interior views fall inside; walking or zooming out cleanly transitions outside.
  const dx = Math.max(0, Math.abs(lx) - 0.73);
  const dy = ly < 0.38 ? 0.38 - ly : ly > 1.32 ? ly - 1.32 : 0;
  const dz = lz < -1.18 ? -1.18 - lz : lz > 0.68 ? lz - 0.68 : 0;
  const distOutsideCabin = Math.sqrt(dx * dx + dy * dy + dz * dz);

  const insideFactor = 1.0 - smoothstep(0.0, 0.18, distOutsideCabin);
  const outsideFactor = 1.0 - insideFactor;

  const distToCar = Math.sqrt(
    (lx - CABIN_CENTER[0]) ** 2 + (ly - CABIN_CENTER[1]) ** 2 + (lz - CABIN_CENTER[2]) ** 2
  );

  const doorApertures = {};
  const doorOnlyOpen = {};
  const windowOnlyOpen = {};
  let totalAperture = 0;
  let openDoorCount = 0;
  let openWindowCount = 0;
  let maxAperture = 0;

  for (const id of ['lf', 'rf', 'lr', 'rr']) {
    const doorOpen =
      doorOpenFractions && Number.isFinite(doorOpenFractions[id])
        ? clamp01(doorOpenFractions[id])
        : doors?.[id]
          ? 1
          : 0;
    const winDrop = clamp01(windows?.[id] || 0);
    const aperture = Math.max(doorOpen, winDrop * 0.42);
    doorOnlyOpen[id] = doorOpen;
    windowOnlyOpen[id] = winDrop;
    doorApertures[id] = aperture;
    totalAperture += aperture;
    if (doorOpen > 0.08) openDoorCount += 1;
    if (winDrop > 0.08) openWindowCount += 1;
    if (aperture > maxAperture) maxAperture = aperture;
  }

  // Progressive multi-portal energy scaling:
  // 1 open door -> focused directional leak; 2 -> wider; 4 open doors -> fullest exterior escape (~1.9x single)
  const apertureNorm =
    totalAperture > 1.0
      ? (1.0 + Math.min(3.0, totalAperture - 1.0) * 0.30) / totalAperture
      : 1.0;

  const doorGains = {};
  const doorFilterHz = {};
  let nearestDoorAperture = 0;
  let nearestDoorWeight = 0;

  for (const id of ['lf', 'rf', 'lr', 'rr']) {
    const doorOpen = doorOnlyOpen[id];
    const winDrop = windowOnlyOpen[id];
    const ap = doorApertures[id];
    const dp = DOOR_LEAK_POSITIONS[id];
    const dDoor = Math.sqrt((lx - dp[0]) ** 2 + (ly - dp[1]) ** 2 + (lz - dp[2]) ** 2);
    const prox = 1 / (1 + dDoor * 0.8);
    if (ap * prox > nearestDoorWeight) {
      nearestDoorWeight = ap * prox;
      nearestDoorAperture = ap;
    }

    // Distinct acoustic aperture laws:
    // - Lowered window releases moderate mid-high cabin audio through glass slot
    // - Opened door exposes full doorway with rich, wide-band projection
    const doorEnergy = doorOpen > 0.01 ? 0.64 * Math.pow(doorOpen, 0.8) : 0;
    const winEnergy = winDrop > 0.01 ? 0.26 * Math.pow(winDrop, 0.9) : 0;
    const portalGain = Math.max(doorEnergy, winEnergy);
    doorGains[id] = outsideFactor * portalGain * apertureNorm;

    const doorHz = doorOpen > 0.01 ? 380 + doorOpen * 12800 : 260;
    const winHz = winDrop > 0.01 ? 320 + winDrop * 5200 : 260;
    doorFilterHz[id] = Math.max(doorHz, winHz);
  }

  const interiorGain = insideFactor;
  // Cabin early-reflection air reduces gently as doors/windows open to let reflections escape
  const cabinAmbienceGain = 0.14 * (1 - clamp01(totalAperture * 0.18) * 0.45);

  // Exterior closed-cabin hull attenuation (~-23 dB + 24 dB/oct 235 Hz muffling when sealed)
  const enclosedAttenuation = 0.068 + clamp01(totalAperture * 0.18) * 0.032;
  const hullGain = outsideFactor * enclosedAttenuation;
  const hullFilterHz = 235 + clamp01(totalAperture * 0.25) * 245;

  let statusMode = 'CABIN_SPATIAL';
  if (insideFactor < 0.5) {
    if (totalAperture < 0.06) statusMode = 'EXTERIOR_SEALED';
    else statusMode = 'EXTERIOR_DOOR_LEAK';
  }

  return {
    insideFactor,
    outsideFactor,
    distOutsideCabin,
    distToCar,
    interiorGain,
    cabinAmbienceGain,
    hullGain,
    hullFilterHz,
    doorApertures,
    doorGains,
    doorFilterHz,
    openDoorCount,
    openWindowCount,
    totalAperture,
    maxAperture,
    nearestDoorAperture,
    statusMode,
  };
}

/**
 * Pure compliant volume-only distance & door/window attenuation curve for the official
 * Spotify Web Playback SDK (`player.setVolume`). Never captures, filters, or DSP-processes
 * Spotify's protected audio stream; strictly modulates master SDK volume from camera position.
 */
export function computeSpotifyAcousticVolumeScale({
  listenerPos = [0, 1.08, -0.22],
  doors = {},
  doorOpenFractions = null,
  windows = {},
} = {}) {
  const [lx, ly, lz] = listenerPos;
  const dx = Math.max(0, Math.abs(lx) - 0.73);
  const dy = ly < 0.38 ? 0.38 - ly : ly > 1.32 ? ly - 1.32 : 0;
  const dz = lz < -1.18 ? -1.18 - lz : lz > 0.68 ? lz - 0.68 : 0;
  const distOutsideCabin = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const insideFactor = 1.0 - smoothstep(0.0, 0.18, distOutsideCabin);
  const outsideFactor = 1.0 - insideFactor;
  const distToCar = Math.sqrt(
    (lx - CABIN_CENTER[0]) ** 2 + (ly - CABIN_CENTER[1]) ** 2 + (lz - CABIN_CENTER[2]) ** 2
  );

  let openDoorCount = 0;
  let openWindowCount = 0;
  let totalAperture = 0;
  let nearestPortalGain = 0;
  let portalAccum = 0;

  for (const id of ['lf', 'rf', 'lr', 'rr']) {
    const doorOpen =
      doorOpenFractions && Number.isFinite(doorOpenFractions[id])
        ? clamp01(doorOpenFractions[id])
        : doors?.[id]
          ? 1
          : 0;
    const winDrop = clamp01(windows?.[id] || 0);
    const ap = Math.max(doorOpen, winDrop * 0.42);
    totalAperture += ap;
    if (doorOpen > 0.08) openDoorCount += 1;
    if (winDrop > 0.08) openWindowCount += 1;

    const dp = DOOR_LEAK_POSITIONS[id];
    const dDoor = Math.sqrt((lx - dp[0]) ** 2 + (ly - dp[1]) ** 2 + (lz - dp[2]) ** 2);
    const prox = 1 / (1 + dDoor * 0.55);
    const leak = Math.max(doorOpen * 0.64, winDrop * 0.32) * prox;
    if (leak > nearestPortalGain) nearestPortalGain = leak;
    portalAccum += leak;
  }

  // Distance rolloff outside the cabin (clear inside=1.0; contained when closed; natural leakage near open doors/windows)
  const sealedExterior = 0.24 / (1 + distOutsideCabin * 0.38);
  const leakContribution = Math.min(0.68, nearestPortalGain + Math.max(0, portalAccum - nearestPortalGain) * 0.22);
  const exteriorTarget = Math.max(0.06, Math.min(0.86, sealedExterior + leakContribution));
  const volumeScale = insideFactor * 1.0 + outsideFactor * exteriorTarget;

  let statusMode = 'CABIN_SPATIAL';
  if (insideFactor < 0.5) {
    statusMode = totalAperture < 0.06 ? 'EXTERIOR_SEALED' : 'EXTERIOR_DOOR_LEAK';
  }

  return {
    volumeScale,
    insideFactor,
    outsideFactor,
    distOutsideCabin,
    distToCar,
    openDoorCount,
    openWindowCount,
    totalAperture,
    statusMode,
  };
}

function createCabinPanner(
  ctx,
  position,
  {
    refDistance = 1.0,
    rolloffFactor = 1.0,
    maxDistance = 24,
    orientation = null,
    coneInnerAngle = 360,
    coneOuterAngle = 360,
    coneOuterGain = 1,
  } = {}
) {
  if (typeof ctx.createPanner !== 'function') return null;
  const p = ctx.createPanner();
  p.panningModel = 'HRTF';
  p.distanceModel = 'inverse';
  p.refDistance = refDistance;
  p.rolloffFactor = rolloffFactor;
  p.maxDistance = maxDistance;
  p.coneInnerAngle = coneInnerAngle;
  p.coneOuterAngle = coneOuterAngle;
  p.coneOuterGain = coneOuterGain;
  if (p.positionX) {
    p.positionX.value = position[0];
    p.positionY.value = position[1];
    p.positionZ.value = position[2];
  } else if (typeof p.setPosition === 'function') {
    p.setPosition(position[0], position[1], position[2]);
  }
  if (orientation) {
    if (p.orientationX) {
      p.orientationX.value = orientation[0];
      p.orientationY.value = orientation[1];
      p.orientationZ.value = orientation[2];
    } else if (typeof p.setOrientation === 'function') {
      p.setOrientation(orientation[0], orientation[1], orientation[2]);
    }
  }
  return p;
}

export class CabinSpatialAudioRouter {
  constructor(ctx) {
    this.ctx = ctx;
    this.ready = false;
    this.inputBus = null;
    this.masterOutput = null;
    this.outputLimiter = null;
    this.interiorBus = null;
    this.interiorSpeakerSum = null;
    this.cabinAmbienceGain = null;
    this.hullGain = null;
    this.hullFilter = null;
    this.hullFilter2 = null;
    this.doorNodes = {};
    this.lastSnapshot = computeCabinAcousticState();

    this.buildGraph();
  }

  buildGraph() {
    const ctx = this.ctx;
    if (!ctx) return;

    this.inputBus = ctx.createGain();
    this.inputBus.gain.value = 1.0;
    // Enforce 2-channel stereo up-mix so even mono MP3 files always drive both L & R cabin doors
    this.inputBus.channelCount = 2;
    this.inputBus.channelCountMode = 'explicit';
    this.inputBus.channelInterpretation = 'speakers';

    this.masterOutput = ctx.createGain();
    this.masterOutput.gain.value = 0.72;

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const limiter = ctx.createDynamicsCompressor();
      // Protective ceiling only: preserves full inside/outside dynamic range & L/R stereo contrast
      limiter.threshold.value = -1.0;
      limiter.knee.value = 4;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.005;
      limiter.release.value = 0.12;
      this.masterOutput.connect(limiter).connect(ctx.destination);
      this.outputLimiter = limiter;
    } else {
      this.masterOutput.connect(ctx.destination);
    }

    // Fallback flat stereo path if browser environment lacks PannerNode / ChannelSplitter
    if (typeof ctx.createPanner !== 'function' || typeof ctx.createChannelSplitter !== 'function') {
      this.interiorBus = ctx.createGain();
      this.interiorBus.gain.value = 1.0;
      this.inputBus.connect(this.interiorBus).connect(this.masterOutput);
      this.ready = true;
      return;
    }

    // 1. Harman Kardon G90 Cabin Bus (single stream -> 6 directional speaker panners + enclosed cabin acoustic voicing)
    this.interiorBus = ctx.createGain();
    this.interiorBus.gain.value = 1.0;

    // Inner cabin acoustic sum: shapes speakers to sound inside an enclosed leather/glass cabin rather than raw headphones
    this.interiorSpeakerSum = ctx.createGain();
    this.interiorSpeakerSum.gain.value = 1.0;

    const cabinWarmth = ctx.createBiquadFilter();
    cabinWarmth.type = 'peaking';
    cabinWarmth.frequency.value = 145;
    cabinWarmth.Q.value = 1.0;
    cabinWarmth.gain.value = 2.2;

    const cabinDashClarity = ctx.createBiquadFilter();
    cabinDashClarity.type = 'peaking';
    cabinDashClarity.frequency.value = 2200;
    cabinDashClarity.Q.value = 0.85;
    cabinDashClarity.gain.value = 1.6;

    const cabinTrimAir = ctx.createBiquadFilter();
    cabinTrimAir.type = 'lowpass';
    cabinTrimAir.frequency.value = 10800;
    cabinTrimAir.Q.value = 0.65;

    this.interiorSpeakerSum
      .connect(cabinWarmth)
      .connect(cabinDashClarity)
      .connect(cabinTrimAir)
      .connect(this.interiorBus);

    // Subtle coherent cabin early-reflection taps (9ms left glass, 15.5ms right glass -> upholstery LPF @ 1.85kHz)
    // Routed inside interiorBus so exterior listeners never receive cabin ambience reflections!
    if (typeof ctx.createDelay === 'function') {
      const reflFilter = ctx.createBiquadFilter();
      reflFilter.type = 'lowpass';
      reflFilter.frequency.value = 1850;
      reflFilter.Q.value = 0.6;

      const d1 = ctx.createDelay(0.1);
      d1.delayTime.value = 0.009;
      const d2 = ctx.createDelay(0.1);
      d2.delayTime.value = 0.0155;

      const d2Gain = ctx.createGain();
      d2Gain.gain.value = 0.65;

      const ambGain = ctx.createGain();
      ambGain.gain.value = 0.14;

      this.interiorSpeakerSum.connect(d1).connect(reflFilter);
      this.interiorSpeakerSum.connect(d2).connect(d2Gain).connect(reflFilter);
      reflFilter.connect(ambGain).connect(this.interiorBus);
      this.cabinAmbienceGain = ambGain;
    }

    const splitter = ctx.createChannelSplitter(2);
    this.inputBus.connect(splitter);

    const monoSum = ctx.createGain();
    monoSum.gain.value = 0.5;
    splitter.connect(monoSum, 0);
    splitter.connect(monoSum, 1);

    // Front Door Mid/Tweeters (directional inward dispersion + refDistance 0.44m -> clear L/R seat localization!)
    const pFL = createCabinPanner(ctx, CABIN_SPEAKER_POSITIONS.frontLeft, {
      refDistance: 0.44,
      rolloffFactor: 1.15,
      orientation: CABIN_SPEAKER_ORIENTATIONS.frontLeft,
      coneInnerAngle: 82,
      coneOuterAngle: 170,
      coneOuterGain: 0.34,
    });
    const pFR = createCabinPanner(ctx, CABIN_SPEAKER_POSITIONS.frontRight, {
      refDistance: 0.44,
      rolloffFactor: 1.15,
      orientation: CABIN_SPEAKER_ORIENTATIONS.frontRight,
      coneInnerAngle: 82,
      coneOuterAngle: 170,
      coneOuterGain: 0.34,
    });
    const flTrim = ctx.createGain();
    const frTrim = ctx.createGain();
    flTrim.gain.value = 0.78;
    frTrim.gain.value = 0.78;
    splitter.connect(flTrim, 0);
    splitter.connect(frTrim, 1);
    flTrim.connect(pFL).connect(this.interiorSpeakerSum);
    frTrim.connect(pFR).connect(this.interiorSpeakerSum);

    // Centre Dash Speaker (Band-limited vocal imaging anchor on top of dashboard)
    const pCenter = createCabinPanner(ctx, CABIN_SPEAKER_POSITIONS.centerDash, {
      refDistance: 0.65,
      rolloffFactor: 1.05,
      orientation: CABIN_SPEAKER_ORIENTATIONS.centerDash,
      coneInnerAngle: 90,
      coneOuterAngle: 180,
      coneOuterGain: 0.4,
    });
    const centerBpf = ctx.createBiquadFilter();
    centerBpf.type = 'bandpass';
    centerBpf.frequency.value = 1200;
    centerBpf.Q.value = 0.72;
    const centerTrim = ctx.createGain();
    centerTrim.gain.value = 0.18;
    monoSum.connect(centerBpf).connect(centerTrim).connect(pCenter).connect(this.interiorSpeakerSum);

    // Rear Door Surround Coaxial Fill (Warm < 3.4kHz fill, prominent in rear seats & gentler in front)
    const pRL = createCabinPanner(ctx, CABIN_SPEAKER_POSITIONS.rearLeft, {
      refDistance: 0.48,
      rolloffFactor: 1.15,
      orientation: CABIN_SPEAKER_ORIENTATIONS.rearLeft,
      coneInnerAngle: 78,
      coneOuterAngle: 165,
      coneOuterGain: 0.3,
    });
    const pRR = createCabinPanner(ctx, CABIN_SPEAKER_POSITIONS.rearRight, {
      refDistance: 0.48,
      rolloffFactor: 1.15,
      orientation: CABIN_SPEAKER_ORIENTATIONS.rearRight,
      coneInnerAngle: 78,
      coneOuterAngle: 165,
      coneOuterGain: 0.3,
    });
    const rlLpf = ctx.createBiquadFilter();
    const rrLpf = ctx.createBiquadFilter();
    rlLpf.type = 'lowpass';
    rrLpf.type = 'lowpass';
    rlLpf.frequency.value = 3400;
    rrLpf.frequency.value = 3400;
    const rlTrim = ctx.createGain();
    const rrTrim = ctx.createGain();
    rlTrim.gain.value = 0.36;
    rrTrim.gain.value = 0.36;
    splitter.connect(rlLpf, 0);
    splitter.connect(rrLpf, 1);
    rlLpf.connect(rlTrim).connect(pRL).connect(this.interiorSpeakerSum);
    rrLpf.connect(rrTrim).connect(pRR).connect(this.interiorSpeakerSum);

    // Under-seat Dual Woofers (tight < 100 Hz floor resonance without muddiness)
    const pSub = createCabinPanner(ctx, CABIN_SPEAKER_POSITIONS.subwoofer, {
      refDistance: 0.9,
      rolloffFactor: 0.95,
    });
    const subLpf = ctx.createBiquadFilter();
    subLpf.type = 'lowpass';
    subLpf.frequency.value = 100;
    subLpf.Q.value = 0.707;
    const subTrim = ctx.createGain();
    subTrim.gain.value = 0.19;
    monoSum.connect(subLpf).connect(subTrim).connect(pSub).connect(this.interiorSpeakerSum);

    this.interiorBus.connect(this.masterOutput);

    // 2. Closed-Cabin Acoustic Enclosure Path (steep 24 dB/oct 2-stage lowpass through steel & laminated glass)
    this.hullFilter = ctx.createBiquadFilter();
    this.hullFilter.type = 'lowpass';
    this.hullFilter.frequency.value = 235;
    this.hullFilter.Q.value = 0.72;

    this.hullFilter2 = ctx.createBiquadFilter();
    this.hullFilter2.type = 'lowpass';
    this.hullFilter2.frequency.value = 235;
    this.hullFilter2.Q.value = 0.72;

    this.hullGain = ctx.createGain();
    this.hullGain.gain.value = 0.0;

    const pHull = createCabinPanner(ctx, CABIN_CENTER, {
      refDistance: 0.95,
      rolloffFactor: 1.65,
      maxDistance: 24,
    });
    monoSum
      .connect(this.hullFilter)
      .connect(this.hullFilter2)
      .connect(this.hullGain)
      .connect(pHull)
      .connect(this.masterOutput);

    // 3. Four Outward-Facing Doorway / Window Acoustic Leakage Portals
    for (const id of ['lf', 'rf', 'lr', 'rr']) {
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 260;
      filt.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.value = 0.0;

      const panner = createCabinPanner(ctx, DOOR_LEAK_POSITIONS[id], {
        refDistance: 1.05,
        rolloffFactor: 1.45,
        maxDistance: 24,
        orientation: DOOR_LEAK_ORIENTATIONS[id],
        coneInnerAngle: 95,
        coneOuterAngle: 210,
        coneOuterGain: 0.28,
      });

      const sideChan = id === 'lf' || id === 'lr' ? 0 : 1;
      const sideMix = ctx.createGain();
      sideMix.gain.value = 0.68;
      const centerMix = ctx.createGain();
      centerMix.gain.value = 0.32;

      splitter.connect(sideMix, sideChan);
      monoSum.connect(centerMix);
      sideMix.connect(filt);
      centerMix.connect(filt);
      filt.connect(gain).connect(panner).connect(this.masterOutput);

      this.doorNodes[id] = { filt, gain, panner };
    }

    this.ready = true;
  }

  setMasterVolume(vol, muted = false) {
    if (!this.masterOutput || !this.ctx) return;
    const effective = muted ? 0 : Math.max(0, Math.min(1, vol)) * 0.9;
    this.masterOutput.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.04);
  }

  updateSpatialState(params, { instant = false } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.ready) return;

    const now = ctx.currentTime;
    const tau = 0.095; // ~95ms smooth acoustic transition without abrupt jumps

    const applyParam = (audioParam, value, paramTau) => {
      if (!audioParam) return;
      if (instant) {
        audioParam.value = value;
      } else {
        audioParam.setTargetAtTime(value, now, paramTau);
      }
    };

    // Update Web Audio AudioListener position & orientation from active Three.js camera
    const listener = ctx.listener;
    if (listener && params?.listenerPos) {
      const [px, py, pz] = params.listenerPos;
      const [fx, fy, fz] = params.listenerForward || [0, 0, 1];
      const [ux, uy, uz] = params.listenerUp || [0, 1, 0];
      if (listener.positionX) {
        applyParam(listener.positionX, px, 0.025);
        applyParam(listener.positionY, py, 0.025);
        applyParam(listener.positionZ, pz, 0.025);
        applyParam(listener.forwardX, fx, 0.025);
        applyParam(listener.forwardY, fy, 0.025);
        applyParam(listener.forwardZ, fz, 0.025);
        applyParam(listener.upX, ux, 0.025);
        applyParam(listener.upY, uy, 0.025);
        applyParam(listener.upZ, uz, 0.025);
      } else if (typeof listener.setPosition === 'function') {
        listener.setPosition(px, py, pz);
        listener.setOrientation(fx, fy, fz, ux, uy, uz);
      }
    }

    const acoustic = computeCabinAcousticState(params);
    this.lastSnapshot = acoustic;

    if (this.interiorBus) {
      applyParam(this.interiorBus.gain, acoustic.interiorGain, tau);
    }
    if (this.cabinAmbienceGain) {
      applyParam(this.cabinAmbienceGain.gain, acoustic.cabinAmbienceGain, tau);
    }
    if (this.hullGain && this.hullFilter) {
      applyParam(this.hullGain.gain, acoustic.hullGain, tau);
      applyParam(this.hullFilter.frequency, acoustic.hullFilterHz, tau);
      if (this.hullFilter2) {
        applyParam(this.hullFilter2.frequency, acoustic.hullFilterHz, tau);
      }
    }
    for (const id of ['lf', 'rf', 'lr', 'rr']) {
      const dn = this.doorNodes[id];
      if (dn) {
        applyParam(dn.gain.gain, acoustic.doorGains[id], tau);
        applyParam(dn.filt.frequency, acoustic.doorFilterHz[id], tau);
      }
    }

    return acoustic;
  }
}
