/**
 * BMW M5 G90 (S68 4.4L Twin-Turbo V8 + M Hybrid eDrive) Multi-Layer Positional Audio Engine
 *
 * Vehicle-anchored 3D Web Audio architecture separating three true acoustic buses:
 * 1) Front Engine Bay (`[0, 0.78, 1.56]`): Cross-plane mechanical S68 V8 load, twin-turbo intake
 *    compressor spool, whistle & diverter flutter (opens dynamically with bonnet aperture)
 * 2) Rear Quad Exhaust (`[0, 0.34, -2.44]`): Multi-order V8 exhaust harmonic bank + real S68
 *    multi-zone samples, Valvetronic active baffle saturation/EQ, gear-shift snaps, overrun
 *    deceleration burbles/pops, and dynamic boost punch
 * 3) Rear eDrive Hybrid Transaxle (`[0, 0.45, -1.55]`): Multi-harmonic BMW IconicSounds electric
 *    propulsion choir & eBoost torque sweep for M Hybrid operation
 */

const SAMPLE_URL = '/audio/m5_s68_recording.mp3';

export const FRONT_ENGINE_POS = [0.0, 0.78, 1.56];
export const REAR_EXHAUST_POS = [0.0, 0.34, -2.44];
export const HYBRID_MOTOR_POS = [0.0, 0.45, -1.55];

export const DRIVE_MODE_AUDIO_PROFILES = {
  COMFORT: {
    id: 'COMFORT',
    exhaustGain: 0.62,
    bayGain: 0.60,
    evGain: 0.14,
    exhaustValveBaseHz: 390,
    exhaustValveSpanHz: 1650,
    throatBoostDb: 2.2,
    harmonicBite: 0.34,
    shaperDrive: 0.36,
    turboScale: 0.28,
    overrunEnabled: false,
    overrunMinRpm: 9999,
    shiftPopChance: 0.0,
    snapStrength: 0.15,
    slewSec: 0.095,
  },
  HYBRID: {
    id: 'HYBRID',
    exhaustGain: 0.86,
    bayGain: 0.78,
    evGain: 1.15,
    exhaustValveBaseHz: 680,
    exhaustValveSpanHz: 2800,
    throatBoostDb: 3.4,
    harmonicBite: 0.56,
    shaperDrive: 0.58,
    turboScale: 0.54,
    overrunEnabled: false,
    overrunMinRpm: 9999,
    shiftPopChance: 0.22,
    snapStrength: 0.32,
    slewSec: 0.068,
  },
  SPORT: {
    id: 'SPORT',
    exhaustGain: 1.18,
    bayGain: 0.96,
    evGain: 0.22,
    exhaustValveBaseHz: 980,
    exhaustValveSpanHz: 4200,
    throatBoostDb: 5.2,
    harmonicBite: 0.92,
    shaperDrive: 0.94,
    turboScale: 0.94,
    overrunEnabled: true,
    overrunMinRpm: 2450,
    shiftPopChance: 0.72,
    snapStrength: 0.58,
    slewSec: 0.044,
  },
  SPORT_PLUS: {
    id: 'SPORT_PLUS',
    exhaustGain: 1.48,
    bayGain: 1.14,
    evGain: 0.32,
    exhaustValveBaseHz: 1580,
    exhaustValveSpanHz: 6100,
    throatBoostDb: 7.4,
    harmonicBite: 1.38,
    shaperDrive: 1.34,
    turboScale: 1.32,
    overrunEnabled: true,
    overrunMinRpm: 2050,
    shiftPopChance: 1.0,
    snapStrength: 0.92,
    slewSec: 0.026,
  },
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(v) ? v : min));
}

function setAudioVec3(panner, pos) {
  if (!panner) return;
  if (panner.positionX) {
    panner.positionX.value = pos[0];
    panner.positionY.value = pos[1];
    panner.positionZ.value = pos[2];
  } else if (typeof panner.setPosition === 'function') {
    panner.setPosition(pos[0], pos[1], pos[2]);
  }
}

function setPannerDir(panner, dir) {
  if (!panner) return;
  if (panner.orientationX) {
    panner.orientationX.value = dir[0];
    panner.orientationY.value = dir[1];
    panner.orientationZ.value = dir[2];
  } else if (typeof panner.setOrientation === 'function') {
    panner.setOrientation(dir[0], dir[1], dir[2]);
  }
}

function createCrossplaneWave(ctx) {
  if (!ctx || typeof ctx.createPeriodicWave !== 'function') return null;
  // Cross-plane 4.4L twin-turbo V8 Fourier profile: strong fundamental + octave + uneven 3rd/5th/6th bank burble
  const real = new Float32Array([0, 0.24, 0.88, 0.42, 1.0, 0.36, 0.58, 0.18, 0.34, 0.12, 0.16]);
  const imag = new Float32Array([0, 0.12, 0.28, 0.36, 0.14, 0.22, 0.12, 0.10, 0.08, 0.05, 0.04]);
  try {
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  } catch {
    return null;
  }
}

function createSoftClipCurve(amount = 2.4, samples = 1024) {
  const curve = new Float32Array(samples);
  const norm = Math.tanh(amount) || 1;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(amount * x) / norm;
  }
  return curve;
}

function buildCrossfadedLoopBuffer(ctx, srcBuffer, startSec, endSec, fadeSec = 0.2) {
  if (!ctx || !srcBuffer || typeof ctx.createBuffer !== 'function') return null;
  const sr = srcBuffer.sampleRate;
  const chCount = srcBuffer.numberOfChannels;
  const startIdx = clamp(Math.floor(startSec * sr), 0, srcBuffer.length - 1);
  const endIdx = clamp(Math.floor(endSec * sr), startIdx + 1024, srcBuffer.length);
  const totalLen = endIdx - startIdx;
  const fadeSamples = clamp(Math.floor(fadeSec * sr), 64, Math.floor(totalLen * 0.25));
  const outLen = totalLen - fadeSamples;
  if (outLen <= 512) return null;

  const out = ctx.createBuffer(chCount, outLen, sr);
  for (let ch = 0; ch < chCount; ch++) {
    const src = srcBuffer.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < outLen; i++) dst[i] = src[startIdx + i];
    for (let i = 0; i < fadeSamples; i++) {
      const alpha = (i + 0.5) / fadeSamples;
      const wHead = Math.sin(alpha * Math.PI * 0.5);
      const wTail = Math.cos(alpha * Math.PI * 0.5);
      dst[i] = dst[i] * wHead + src[startIdx + outLen + i] * wTail;
    }
  }
  return out;
}

function buildSplicedLoopBuffer(ctx, srcBuffer, segA, segB, spliceSec = 0.18, loopFadeSec = 0.22) {
  if (!ctx || !srcBuffer || typeof ctx.createBuffer !== 'function') return null;
  const sr = srcBuffer.sampleRate;
  const chCount = srcBuffer.numberOfChannels;
  const a0 = clamp(Math.floor(segA[0] * sr), 0, srcBuffer.length - 1);
  const a1 = clamp(Math.floor(segA[1] * sr), a0 + 1024, srcBuffer.length);
  const b0 = clamp(Math.floor(segB[0] * sr), 0, srcBuffer.length - 1);
  const b1 = clamp(Math.floor(segB[1] * sr), b0 + 1024, srcBuffer.length);

  const spliceSamples = clamp(Math.floor(spliceSec * sr), 64, 4096);
  const lenA = a1 - a0;
  const lenB = b1 - b0;
  const combinedLen = lenA + lenB - spliceSamples;
  if (combinedLen <= 1024) return null;

  const temp = ctx.createBuffer(chCount, combinedLen, sr);
  for (let ch = 0; ch < chCount; ch++) {
    const src = srcBuffer.getChannelData(ch);
    const dst = temp.getChannelData(ch);
    for (let i = 0; i < lenA; i++) dst[i] = src[a0 + i];
    for (let i = 0; i < lenB; i++) {
      const pos = lenA - spliceSamples + i;
      if (i < spliceSamples) {
        const t = (i + 0.5) / spliceSamples;
        dst[pos] = dst[pos] * Math.cos(t * Math.PI * 0.5) + src[b0 + i] * Math.sin(t * Math.PI * 0.5);
      } else {
        dst[pos] = src[b0 + i];
      }
    }
  }
  return buildCrossfadedLoopBuffer(ctx, temp, 0, temp.duration, loopFadeSec);
}

function buildOneShotBuffer(ctx, srcBuffer, startSec, endSec, fadeInSec = 0.012, fadeOutSec = 0.18) {
  if (!ctx || !srcBuffer || typeof ctx.createBuffer !== 'function') return null;
  const sr = srcBuffer.sampleRate;
  const chCount = srcBuffer.numberOfChannels;
  const sIdx = clamp(Math.floor(startSec * sr), 0, srcBuffer.length - 1);
  const eIdx = clamp(Math.floor(endSec * sr), sIdx + 256, srcBuffer.length);
  const len = eIdx - sIdx;
  const out = ctx.createBuffer(chCount, len, sr);
  const inSamps = Math.min(Math.floor(fadeInSec * sr), Math.floor(len * 0.25));
  const outSamps = Math.min(Math.floor(fadeOutSec * sr), Math.floor(len * 0.5));

  for (let ch = 0; ch < chCount; ch++) {
    const src = srcBuffer.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      let g = 1.0;
      if (i < inSamps) g *= (i + 0.5) / inSamps;
      if (i >= len - outSamps) {
        const r = (len - i) / outSamps;
        g *= r * r;
      }
      dst[i] = src[sIdx + i] * g;
    }
  }
  return out;
}

class M5SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;

    // 3 Vehicle-anchored positional buses
    this.engineBayPanner = null;
    this.exhaustPanner = null;
    this.evPanner = null;

    this.bayAcousticFilter = null;
    this.bayAcousticGain = null;
    this.exhaustAcousticFilter = null;
    this.exhaustAcousticGain = null;
    this.exhaustThroatEq = null;
    this.exhaustBassShelf = null;
    this.evAcousticGain = null;

    // Engine loop sub-nodes
    this.filter = null; // exhaust active valve LPF
    this.bayFilter = null;
    this.engineGain = null;
    this.exhaustDriveGain = null;
    this.bayDriveGain = null;
    this.exhaustShaper = null;
    this.shaperDriveGain = null;

    // Continuous V8 harmonic & cross-plane cylinder-bank oscillators (zero sawtooth buzz)
    this.oscSub = null;
    this.oscLow = null;
    this.oscMid = null;
    this.oscCrossplane = null;
    this.oscGrowl = null;
    this.fallbackGain = null;
    this.harmonicDriveGain = null;
    this.crossplaneDriveGain = null;

    // M Hybrid eDrive smooth electric motor choir oscillators
    this.evOscA = null;
    this.evOscB = null;
    this.evOscC = null;
    this.evFilter = null;
    this.evDriveGain = null;

    // Real BMW M5 multi-zone sample nodes
    this.sampleBank = null;
    this.sampleLoadPromise = null;
    this.sampleIdleNode = null;
    this.sampleMidNode = null;
    this.sampleHighNode = null;
    this.sampleIdleGain = null;
    this.sampleMidGain = null;
    this.sampleHighGain = null;

    // Twin-turbo intake air + subtle compressor whistle layer
    this.noiseBuffer = null;
    this.turboNoiseNode = null;
    this.turboFilter = null;
    this.turboGain = null;
    this.turboWhistleOsc = null;
    this.turboWhistleGain = null;

    // Live simulation & state smoothing
    this.running = false;
    this.muted = false;
    this.activeDriveMode = 'SPORT';
    this.turboSpool = 0;
    this.throttleSnap = 0;
    this.hybridBlend = 0; // 0 = EV lead, 1 = full V8 blend
    this.lastRpm = 0;
    this.lastThrottle = 0;
    this.lastPopTime = -1;
    this.lastDiverterTime = -1;
    this.lastShiftTime = -1;
    this.lastUpdateMs = 0;
    this.stopTimer = null;
    this.startFlavorUntil = 0;
    this.boostFlareUntil = 0;
    this.popToggle = false;
    this.overrunTimers = [];
    this.exhaustBurstListener = null;

    this.acoustics = {
      listenerPos: [0, 1.08, 4.5],
      insideFactor: 0,
      hoodOpen: false,
      openAperture: 0,
      distToCar: 4.5,
      exhaustSideWeight: 0.5,
    };
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      // Healthy authoritative showroom headroom without double-choking loop gains
      this.masterGain.gain.value = this.muted ? 0 : 0.82;
      this.masterGain.connect(this.ctx.destination);

      // 1. Rear Quad-Exhaust Positional Output Chain
      this.exhaustBassShelf = this.ctx.createBiquadFilter();
      this.exhaustBassShelf.type = 'lowshelf';
      this.exhaustBassShelf.frequency.value = 110;
      this.exhaustBassShelf.gain.value = 4.6;

      this.exhaustThroatEq = this.ctx.createBiquadFilter();
      this.exhaustThroatEq.type = 'peaking';
      this.exhaustThroatEq.frequency.value = 210;
      this.exhaustThroatEq.Q.value = 1.1;
      this.exhaustThroatEq.gain.value = 4.2;

      this.exhaustAcousticFilter = this.ctx.createBiquadFilter();
      this.exhaustAcousticFilter.type = 'lowpass';
      this.exhaustAcousticFilter.frequency.value = 4800;
      this.exhaustAcousticFilter.Q.value = 0.68;

      this.exhaustAcousticGain = this.ctx.createGain();
      this.exhaustAcousticGain.gain.value = 1.08;

      if (typeof this.ctx.createPanner === 'function') {
        this.exhaustPanner = this.ctx.createPanner();
        this.exhaustPanner.panningModel = 'HRTF';
        this.exhaustPanner.distanceModel = 'inverse';
        this.exhaustPanner.refDistance = 3.2;
        this.exhaustPanner.rolloffFactor = 0.82;
        this.exhaustPanner.maxDistance = 32;
        this.exhaustPanner.coneInnerAngle = 215;
        this.exhaustPanner.coneOuterAngle = 335;
        this.exhaustPanner.coneOuterGain = 0.72;
        setAudioVec3(this.exhaustPanner, REAR_EXHAUST_POS);
        setPannerDir(this.exhaustPanner, [0.0, 0.08, -1.0]);
      }

      this.exhaustBassShelf
        .connect(this.exhaustThroatEq)
        .connect(this.exhaustAcousticFilter)
        .connect(this.exhaustAcousticGain);
      if (this.exhaustPanner) {
        this.exhaustAcousticGain.connect(this.exhaustPanner).connect(this.masterGain);
      } else {
        this.exhaustAcousticGain.connect(this.masterGain);
      }

      // 2. Front Engine Bay Positional Output Chain (Mechanical + Twin-Turbo Intake)
      this.bayAcousticFilter = this.ctx.createBiquadFilter();
      this.bayAcousticFilter.type = 'lowpass';
      this.bayAcousticFilter.frequency.value = 3400;
      this.bayAcousticFilter.Q.value = 0.65;

      this.bayAcousticGain = this.ctx.createGain();
      this.bayAcousticGain.gain.value = 0.88;

      if (typeof this.ctx.createPanner === 'function') {
        this.engineBayPanner = this.ctx.createPanner();
        this.engineBayPanner.panningModel = 'HRTF';
        this.engineBayPanner.distanceModel = 'inverse';
        this.engineBayPanner.refDistance = 2.6;
        this.engineBayPanner.rolloffFactor = 0.85;
        this.engineBayPanner.maxDistance = 26;
        setAudioVec3(this.engineBayPanner, FRONT_ENGINE_POS);
      }

      this.bayAcousticFilter.connect(this.bayAcousticGain);
      if (this.engineBayPanner) {
        this.bayAcousticGain.connect(this.engineBayPanner).connect(this.masterGain);
      } else {
        this.bayAcousticGain.connect(this.masterGain);
      }

      // 3. M Hybrid eDrive Rear Transaxle Positional Bus
      this.evAcousticGain = this.ctx.createGain();
      this.evAcousticGain.gain.value = 0.92;
      if (typeof this.ctx.createPanner === 'function') {
        this.evPanner = this.ctx.createPanner();
        this.evPanner.panningModel = 'HRTF';
        this.evPanner.distanceModel = 'inverse';
        this.evPanner.refDistance = 2.8;
        this.evPanner.rolloffFactor = 0.85;
        this.evPanner.maxDistance = 26;
        setAudioVec3(this.evPanner, HYBRID_MOTOR_POS);
        this.evAcousticGain.connect(this.evPanner).connect(this.masterGain);
      } else {
        this.evAcousticGain.connect(this.masterGain);
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.sampleBank && !this.sampleLoadPromise) {
      this.preloadSamples(this.ctx);
    }
    return this.ctx;
  }

  preloadSamples(ctx) {
    if (!ctx || typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') {
      return Promise.resolve(null);
    }
    this.sampleLoadPromise = fetch(SAMPLE_URL)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
      .then((decoded) => {
        if (!decoded) return null;
        this.sampleBank = {
          idle: buildCrossfadedLoopBuffer(ctx, decoded, 24.4, 29.0, 0.2),
          lowMid: buildCrossfadedLoopBuffer(ctx, decoded, 5.0, 13.0, 0.24),
          highRev: buildSplicedLoopBuffer(ctx, decoded, [39.4, 43.4], [47.5, 52.8], 0.18, 0.22),
          startBark: buildOneShotBuffer(ctx, decoded, 39.65, 41.25, 0.02, 0.42),
          shiftBrap: buildOneShotBuffer(ctx, decoded, 40.05, 40.42, 0.008, 0.16),
          overrunPop: buildOneShotBuffer(ctx, decoded, 48.15, 48.54, 0.006, 0.18),
        };
        if (this.running && !this.sampleIdleNode && !this.stopTimer) {
          this.attachSampleLayers(ctx);
        }
        return this.sampleBank;
      })
      .catch(() => null);
    return this.sampleLoadPromise;
  }

  ensureNoiseBuffer(ctx) {
    if (this.noiseBuffer || typeof ctx.createBuffer !== 'function') return this.noiseBuffer;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.18) * 0.45;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  attachSampleLayers(ctx) {
    if (!this.sampleBank || !this.filter || !this.bayFilter || !ctx || typeof ctx.createBufferSource !== 'function') {
      return;
    }
    if (this.sampleIdleNode) return;

    const now = ctx.currentTime;
    const makeLayer = (buffer, initGain, destNode) => {
      if (!buffer) return { src: null, gain: null };
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.playbackRate.value = 1.0;
      const g = ctx.createGain();
      g.gain.value = initGain;
      src.connect(g).connect(destNode);
      src.start(now);
      return { src, gain: g };
    };

    const idleL = makeLayer(this.sampleBank.idle, 0.92, this.filter);
    const midL = makeLayer(this.sampleBank.lowMid, 0.0, this.filter);
    const highL = makeLayer(this.sampleBank.highRev, 0.0, this.filter);

    this.sampleIdleNode = idleL.src;
    this.sampleIdleGain = idleL.gain;
    this.sampleMidNode = midL.src;
    this.sampleMidGain = midL.gain;
    this.sampleHighNode = highL.src;
    this.sampleHighGain = highL.gain;

    // Reinforce real recordings with cross-plane harmonic synthesis across all RPMs
    if (this.fallbackGain) {
      this.fallbackGain.gain.setTargetAtTime(0.46, now, 0.08);
    }
  }

  clearOverrunTimers() {
    while (this.overrunTimers.length > 0) {
      clearTimeout(this.overrunTimers.pop());
    }
  }

  cleanupLoopNodes() {
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    this.clearOverrunTimers();

    const stoppable = [
      this.oscSub,
      this.oscLow,
      this.oscMid,
      this.oscCrossplane,
      this.oscGrowl,
      this.evOscA,
      this.evOscB,
      this.evOscC,
      this.turboWhistleOsc,
      this.sampleIdleNode,
      this.sampleMidNode,
      this.sampleHighNode,
      this.turboNoiseNode,
    ];
    for (const node of stoppable) {
      if (!node) continue;
      try {
        node.stop();
      } catch {
        // Ignore already stopped sources
      }
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }

    const disconnectable = [
      this.filter,
      this.bayFilter,
      this.evFilter,
      this.engineGain,
      this.exhaustDriveGain,
      this.bayDriveGain,
      this.evDriveGain,
      this.fallbackGain,
      this.harmonicDriveGain,
      this.crossplaneDriveGain,
      this.exhaustShaper,
      this.shaperDriveGain,
      this.sampleIdleGain,
      this.sampleMidGain,
      this.sampleHighGain,
      this.turboFilter,
      this.turboGain,
      this.turboWhistleGain,
    ];
    for (const node of disconnectable) {
      if (!node) continue;
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }

    this.oscSub = null;
    this.oscLow = null;
    this.oscMid = null;
    this.oscCrossplane = null;
    this.oscGrowl = null;
    this.evOscA = null;
    this.evOscB = null;
    this.evOscC = null;
    this.turboWhistleOsc = null;
    this.fallbackGain = null;
    this.harmonicDriveGain = null;
    this.crossplaneDriveGain = null;
    this.exhaustShaper = null;
    this.shaperDriveGain = null;
    this.sampleIdleNode = null;
    this.sampleMidNode = null;
    this.sampleHighNode = null;
    this.sampleIdleGain = null;
    this.sampleMidGain = null;
    this.sampleHighGain = null;
    this.turboNoiseNode = null;
    this.turboFilter = null;
    this.turboGain = null;
    this.turboWhistleGain = null;
    this.filter = null;
    this.bayFilter = null;
    this.evFilter = null;
    this.engineGain = null;
    this.exhaustDriveGain = null;
    this.bayDriveGain = null;
    this.evDriveGain = null;
    this.running = false;
    this.turboSpool = 0;
    this.throttleSnap = 0;
  }

  startEngineLoop() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.running && this.oscLow && this.engineGain) return;
    if (this.oscSub || this.oscLow || this.oscMid || this.oscCrossplane || this.sampleIdleNode) {
      this.cleanupLoopNodes();
    }

    // Active valve exhaust filter -> rear exhaust bus
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 1250;
    this.filter.Q.value = 0.85;

    this.exhaustDriveGain = ctx.createGain();
    this.exhaustDriveGain.gain.value = 0.95;

    // Front mechanical intake filter -> engine bay bus
    this.bayFilter = ctx.createBiquadFilter();
    this.bayFilter.type = 'lowpass';
    this.bayFilter.frequency.value = 1650;
    this.bayFilter.Q.value = 0.7;

    this.bayDriveGain = ctx.createGain();
    this.bayDriveGain.gain.value = 0.82;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0001;

    // Cross-plane S68 V8 continuous harmonic layer (smooth sine/triangle + custom V8 PeriodicWave, zero sawtooth buzz)
    this.fallbackGain = ctx.createGain();
    this.fallbackGain.gain.value = this.sampleBank ? 0.46 : 0.96;

    this.harmonicDriveGain = ctx.createGain();
    this.harmonicDriveGain.gain.value = 0.55;

    this.crossplaneDriveGain = ctx.createGain();
    this.crossplaneDriveGain.gain.value = 0.48;

    this.oscSub = ctx.createOscillator();
    this.oscSub.type = 'sine';
    this.oscSub.frequency.value = 42;

    this.oscLow = ctx.createOscillator();
    this.oscLow.type = 'triangle';
    this.oscLow.frequency.value = 64;

    this.oscMid = ctx.createOscillator();
    this.oscMid.type = 'triangle';
    this.oscMid.frequency.value = 128;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.34;
    const lowGain = ctx.createGain();
    lowGain.gain.value = 0.30;
    const midGain = ctx.createGain();
    midGain.gain.value = 0.20;

    this.oscSub.connect(subGain).connect(this.harmonicDriveGain);
    this.oscLow.connect(lowGain).connect(this.harmonicDriveGain);
    this.oscMid.connect(midGain).connect(this.harmonicDriveGain);

    // Rich PeriodicWave S68 V8 Cylinder-Bank Growl (when supported by Web Audio)
    const v8Wave = createCrossplaneWave(ctx);
    this.oscCrossplane = ctx.createOscillator();
    this.oscGrowl = ctx.createOscillator();
    if (v8Wave && typeof this.oscCrossplane.setPeriodicWave === 'function') {
      this.oscCrossplane.setPeriodicWave(v8Wave);
      this.oscGrowl.setPeriodicWave(v8Wave);
    } else {
      this.oscCrossplane.type = 'triangle';
      this.oscGrowl.type = 'triangle';
    }
    this.oscCrossplane.frequency.value = 54;
    this.oscGrowl.frequency.value = 81; // Slight 3rd-order cross-plane rumble asymmetry

    const bankAGain = ctx.createGain();
    bankAGain.gain.value = 0.42;
    const bankBGain = ctx.createGain();
    bankBGain.gain.value = 0.28;
    this.oscCrossplane.connect(bankAGain).connect(this.crossplaneDriveGain);
    this.oscGrowl.connect(bankBGain).connect(this.crossplaneDriveGain);

    this.harmonicDriveGain.connect(this.fallbackGain);
    this.crossplaneDriveGain.connect(this.fallbackGain);

    // Optional soft-clipping Valvetronic waveshaper stage on exhaust bus
    if (typeof ctx.createWaveShaper === 'function') {
      this.exhaustShaper = ctx.createWaveShaper();
      this.exhaustShaper.curve = createSoftClipCurve(2.2);
      this.exhaustShaper.oversample = '2x';
      this.shaperDriveGain = ctx.createGain();
      this.shaperDriveGain.gain.value = 0.72;
      this.fallbackGain.connect(this.shaperDriveGain).connect(this.exhaustShaper).connect(this.filter);
    } else {
      this.fallbackGain.connect(this.filter);
    }

    // Mechanical front engine bay intake resonance feed
    const bayHarmonicSend = ctx.createGain();
    bayHarmonicSend.gain.value = 0.54;
    this.fallbackGain.connect(bayHarmonicSend).connect(this.bayFilter);

    // M Hybrid eDrive smooth electric propulsion choir (fundamental + 5th + upper harmonic)
    this.evOscA = ctx.createOscillator();
    this.evOscA.type = 'sine';
    this.evOscA.frequency.value = 180;

    this.evOscB = ctx.createOscillator();
    this.evOscB.type = 'triangle';
    this.evOscB.frequency.value = 270;

    this.evOscC = ctx.createOscillator();
    this.evOscC.type = 'sine';
    this.evOscC.frequency.value = 540;

    const evBTrim = ctx.createGain();
    evBTrim.gain.value = 0.30;
    const evCTrim = ctx.createGain();
    evCTrim.gain.value = 0.14;

    this.evFilter = ctx.createBiquadFilter();
    this.evFilter.type = 'lowpass';
    this.evFilter.frequency.value = 1450;
    this.evFilter.Q.value = 0.75;

    this.evDriveGain = ctx.createGain();
    this.evDriveGain.gain.value = 0.0001;

    this.evOscA.connect(this.evFilter);
    this.evOscB.connect(evBTrim).connect(this.evFilter);
    this.evOscC.connect(evCTrim).connect(this.evFilter);
    this.evFilter.connect(this.evDriveGain).connect(this.evAcousticGain || this.masterGain);

    // Twin-Turbo compressor air rush + whistle routed cleanly to Front Engine Bay
    const nBuf = this.ensureNoiseBuffer(ctx);
    if (nBuf && typeof ctx.createBufferSource === 'function') {
      this.turboNoiseNode = ctx.createBufferSource();
      this.turboNoiseNode.buffer = nBuf;
      this.turboNoiseNode.loop = true;

      this.turboFilter = ctx.createBiquadFilter();
      this.turboFilter.type = 'bandpass';
      this.turboFilter.frequency.value = 2100;
      this.turboFilter.Q.value = 1.65;

      this.turboGain = ctx.createGain();
      this.turboGain.gain.value = 0.0001;

      this.turboNoiseNode.connect(this.turboFilter).connect(this.turboGain).connect(this.bayDriveGain);
    }

    this.turboWhistleOsc = ctx.createOscillator();
    this.turboWhistleOsc.type = 'sine';
    this.turboWhistleOsc.frequency.value = 2200;
    this.turboWhistleGain = ctx.createGain();
    this.turboWhistleGain.gain.value = 0.0001;
    this.turboWhistleOsc.connect(this.turboWhistleGain).connect(this.bayDriveGain);

    // Hook output buses
    this.filter
      .connect(this.exhaustDriveGain)
      .connect(this.engineGain)
      .connect(this.exhaustBassShelf || this.masterGain);
    this.bayFilter.connect(this.bayDriveGain).connect(this.bayAcousticFilter || this.masterGain);

    const now = ctx.currentTime;
    this.oscSub.start(now);
    this.oscLow.start(now);
    this.oscMid.start(now);
    this.oscCrossplane.start(now);
    this.oscGrowl.start(now);
    this.evOscA.start(now);
    this.evOscB.start(now);
    this.evOscC.start(now);
    this.turboWhistleOsc.start(now);
    if (this.turboNoiseNode) this.turboNoiseNode.start(now);

    if (this.sampleBank) {
      this.attachSampleLayers(ctx);
    }

    this.engineGain.gain.setTargetAtTime(0.42, now, 0.12);
    this.running = true;
  }

  playOneShotBuffer(buf, { gain = 0.5, rate = 1.0, targetNode = null, delaySec = 0 } = {}) {
    if (!this.ctx || !buf || this.muted || typeof this.ctx.createBufferSource !== 'function') return;
    const now = this.ctx.currentTime + delaySec;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(targetNode || this.exhaustBassShelf || this.masterGain);
    src.start(now);
  }

  playShutdownCue() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(70, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.36);
    flt.type = 'lowpass';
    flt.frequency.value = 190;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.4);
    osc.connect(flt).connect(g).connect(this.exhaustBassShelf || this.masterGain);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  stopEngineLoop(withShutdownSound = false) {
    if (!this.ctx || (!this.running && !this.oscLow && !this.sampleIdleNode)) return;
    if (this.stopTimer) return;
    this.clearOverrunTimers();
    const now = this.ctx.currentTime;
    try {
      if (withShutdownSound && this.running) {
        if (this.sampleIdleNode) this.sampleIdleNode.playbackRate.setTargetAtTime(0.68, now, 0.14);
        if (this.sampleMidNode) this.sampleMidNode.playbackRate.setTargetAtTime(0.65, now, 0.12);
        this.oscSub?.frequency.setTargetAtTime(24, now, 0.14);
        this.oscLow?.frequency.setTargetAtTime(34, now, 0.14);
        this.oscCrossplane?.frequency.setTargetAtTime(28, now, 0.14);
        this.oscGrowl?.frequency.setTargetAtTime(42, now, 0.14);
        this.evDriveGain?.gain.setTargetAtTime(0.0001, now, 0.08);
        this.turboWhistleGain?.gain.setTargetAtTime(0.0001, now, 0.05);
        this.turboGain?.gain.setTargetAtTime(0.0001, now, 0.05);
        this.engineGain?.gain.setTargetAtTime(0.0001, now, 0.12);
        this.bayDriveGain?.gain.setTargetAtTime(0.0001, now, 0.1);
        this.playShutdownCue();
        this.stopTimer = setTimeout(() => {
          this.cleanupLoopNodes();
        }, 420);
      } else {
        this.engineGain?.gain.setTargetAtTime(0.0001, now, 0.045);
        this.bayDriveGain?.gain.setTargetAtTime(0.0001, now, 0.045);
        this.evDriveGain?.gain.setTargetAtTime(0.0001, now, 0.045);
        this.stopTimer = setTimeout(() => {
          this.cleanupLoopNodes();
        }, 170);
      }
    } catch {
      this.cleanupLoopNodes();
    }
  }

  /**
   * Starter cranking -> V8 ignition flare -> continuous idle/drive transition.
   */
  playStarterAndBark() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    this.startFlavorUntil = now + 1.35;

    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.125;
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(92 + i * 6, t);
      osc.frequency.exponentialRampToValueAtTime(148 + i * 10, t + 0.085);
      flt.type = 'bandpass';
      flt.frequency.value = 320;
      flt.Q.value = 1.2;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(flt).connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }

    const scheduleBark = () => {
      if (this.sampleBank?.startBark) {
        this.playOneShotBuffer(this.sampleBank.startBark, {
          gain: 0.44,
          rate: 0.96,
          delaySec: 0.36,
          targetNode: this.exhaustBassShelf,
        });
      }
    };
    if (this.sampleBank) {
      scheduleBark();
    } else if (this.sampleLoadPromise) {
      this.sampleLoadPromise.then(() => {
        if (this.running && ctx.currentTime < this.startFlavorUntil + 0.25) {
          this.playOneShotBuffer(this.sampleBank?.startBark, {
            gain: 0.42,
            rate: 0.96,
            targetNode: this.exhaustBassShelf,
          });
        }
      });
    }

    this.startEngineLoop();
  }

  /**
   * Immediate Valvetronic exhaust flap actuation cue when changing drive modes while engine is running.
   */
  playModeTransitionCue(nextMode = 'SPORT') {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || !this.running) return;
    const now = ctx.currentTime;
    const prof = DRIVE_MODE_AUDIO_PROFILES[nextMode] || DRIVE_MODE_AUDIO_PROFILES.SPORT;
    this.activeDriveMode = prof.id;

    if (prof.id === 'SPORT_PLUS' || prof.id === 'SPORT') {
      // Audible Valvetronic exhaust baffle snap open + chest flare
      this.throttleSnap = Math.max(this.throttleSnap, prof.id === 'SPORT_PLUS' ? 0.65 : 0.38);
      if (this.sampleBank?.shiftBrap && prof.id === 'SPORT_PLUS') {
        this.playOneShotBuffer(this.sampleBank.shiftBrap, {
          gain: 0.26,
          rate: 0.88,
          targetNode: this.exhaustBassShelf,
        });
      }
    } else if (prof.id === 'HYBRID') {
      // Subtle BMW IconicSounds M Hybrid chime engagement pulse
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.24);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g).connect(this.evAcousticGain || this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  playDiverterFlutter(spoolAmount = 0.6) {
    if (!this.ctx || this.muted || !this.running || !this.bayDriveGain) return;
    const nBuf = this.ensureNoiseBuffer(this.ctx);
    if (!nBuf || typeof this.ctx.createBufferSource !== 'function') return;
    const now = this.ctx.currentTime;
    if (now - this.lastDiverterTime < 0.35) return;
    this.lastDiverterTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = nBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(3200, now);
    flt.frequency.exponentialRampToValueAtTime(1400, now + 0.16);
    flt.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(clamp(spoolAmount * 0.11, 0.02, 0.14), now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    src.connect(flt).connect(g).connect(this.bayDriveGain);
    src.start(now);
    src.stop(now + 0.19);
  }

  playGearShift({
    prevGear = 'P',
    nextGear = 'P',
    prevGearNum = 1,
    nextGearNum = 1,
    rpm = 900,
    throttle = 0,
    driveMode = 'SPORT',
    boostActive = false,
  } = {}) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || !this.running) return;
    const now = ctx.currentTime;
    if (now - this.lastShiftTime < 0.09) return;
    this.lastShiftTime = now;

    const prof = DRIVE_MODE_AUDIO_PROFILES[driveMode] || DRIVE_MODE_AUDIO_PROFILES.SPORT;

    if (prevGear !== nextGear) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.065);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.085);
      return;
    }

    if (nextGearNum > prevGearNum && this.engineGain) {
      const baseGain = this.engineGain.gain.value || 0.45;
      // Snappy M Steptronic torque-cut dip
      this.engineGain.gain.setTargetAtTime(Math.max(0.12, baseGain * 0.34), now, 0.009);
      this.engineGain.gain.setTargetAtTime(baseGain, now + 0.048, 0.024);

      const triggerPop = boostActive || throttle > 0.35 || prof.shiftPopChance >= 0.65;
      if (triggerPop && this.sampleBank?.shiftBrap) {
        const clip =
          this.popToggle && this.sampleBank.overrunPop
            ? this.sampleBank.overrunPop
            : this.sampleBank.shiftBrap;
        this.popToggle = !this.popToggle;
        this.playOneShotBuffer(clip, {
          gain: (boostActive ? 0.56 : 0.38) * prof.exhaustGain,
          rate: 0.94 + Math.min(0.28, rpm / 16000),
          delaySec: 0.018,
          targetNode: this.exhaustBassShelf,
        });
      }
      if (this.turboSpool > 0.45 && prof.turboScale > 0.7) {
        this.playDiverterFlutter(this.turboSpool * 0.65);
      }
    } else if (nextGearNum < prevGearNum && rpm > 1400) {
      const boostFlareStrength = clamp(prof.exhaustGain / 1.48, 0.55, 1.05);
    if (prof.id === 'SPORT' || prof.id === 'SPORT_PLUS') {
      this.exhaustBurstListener?.({
        source: 'boost',
        strength: boostFlareStrength,
        driveMode: prof.id,
        rpm: currentRpm,
      });
    }

    if (this.sampleBank?.shiftBrap) {
        this.playOneShotBuffer(this.sampleBank.shiftBrap, {
          gain: 0.32 * prof.exhaustGain,
          rate: 1.1,
          targetNode: this.exhaustBassShelf,
        });
      }
      if (prof.overrunEnabled) {
        this.scheduleOverrunSequence(prof, prof.id === 'SPORT_PLUS' ? 2 : 1);
      }
    }
  }

  scheduleOverrunSequence(prof, maxPops = 2) {
    if (!this.ctx || this.muted || !this.running || !prof.overrunEnabled) return;
    this.clearOverrunTimers();
    const steps = prof.id === 'SPORT_PLUS' ? Math.max(2, maxPops) : 1;
    for (let i = 0; i < steps; i++) {
      const delayMs = i * (88 + Math.round(Math.random() * 52));
      const tid = setTimeout(() => {
        if (!this.running || this.muted) return;
        this.playExhaustCrackle(prof.exhaustGain);
      }, delayMs);
      this.overrunTimers.push(tid);
    }
  }

  updateAcoustics({
    listenerPos = [0, 1.08, 4.5],
    listenerForward = [0, 0, -1],
    listenerUp = [0, 1, 0],
    insideFactor = 0,
    hoodOpen = false,
    openAperture = 0,
    distToCar = 4.5,
  } = {}) {
    this.acoustics.listenerPos = listenerPos;
    this.acoustics.insideFactor = clamp(insideFactor, 0, 1);
    this.acoustics.hoodOpen = Boolean(hoodOpen);
    this.acoustics.openAperture = clamp(openAperture, 0, 4);
    this.acoustics.distToCar = Math.max(0.4, distToCar);

    const lz = listenerPos?.[2] ?? 0;
    this.acoustics.exhaustSideWeight = clamp(0.5 - lz * 0.24, 0.2, 1.0);

    if (!this.ctx) return;

    const l = this.ctx.listener;
    if (l && this.exhaustPanner) {
      if (l.positionX) {
        l.positionX.value = listenerPos[0];
        l.positionY.value = listenerPos[1];
        l.positionZ.value = listenerPos[2];
        if (l.forwardX) {
          l.forwardX.value = listenerForward[0];
          l.forwardY.value = listenerForward[1];
          l.forwardZ.value = listenerForward[2];
          l.upX.value = listenerUp[0];
          l.upY.value = listenerUp[1];
          l.upZ.value = listenerUp[2];
        }
      } else if (typeof l.setPosition === 'function') {
        l.setPosition(listenerPos[0], listenerPos[1], listenerPos[2]);
        l.setOrientation?.(
          listenerForward[0],
          listenerForward[1],
          listenerForward[2],
          listenerUp[0],
          listenerUp[1],
          listenerUp[2]
        );
      }
    }

    if (!this.exhaustAcousticFilter || !this.exhaustAcousticGain || !this.bayAcousticFilter || !this.bayAcousticGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const portalBoost = clamp(openAperture * 0.24, 0, 0.65);
    const hoodBoost = hoodOpen ? 0.45 + 0.4 * clamp((lz + 0.2) / 1.8, 0, 1) : 0;

    // PannerNode already models inverse-distance rolloff natively, so keep acoustic gains un-choked:
    // warm/refined inside sealed cabin, authoritative & visceral outside near rear quad tailpipes
    const cabinExhaustHz = 1750 + portalBoost * 2400;
    const cabinExhaustLevel = 0.72 + portalBoost * 0.24;
    const exteriorExhaustHz = 5200 + this.acoustics.exhaustSideWeight * 3200;
    const exteriorExhaustLevel = clamp(1.06 + this.acoustics.exhaustSideWeight * 0.24, 0.9, 1.32);

    this.exhaustAcousticFilter.frequency.setTargetAtTime(
      this.acoustics.insideFactor * cabinExhaustHz + (1 - this.acoustics.insideFactor) * exteriorExhaustHz,
      now,
      0.06
    );
    this.exhaustAcousticGain.gain.setTargetAtTime(
      this.acoustics.insideFactor * cabinExhaustLevel + (1 - this.acoustics.insideFactor) * exteriorExhaustLevel,
      now,
      0.06
    );

    const cabinBayHz = 1450 + portalBoost * 1900;
    const cabinBayLevel = 0.60 + portalBoost * 0.22;
    const exteriorBayHz = Math.min(8200, 3600 + hoodBoost * 4200);
    const exteriorBayLevel = clamp(0.86 + hoodBoost * 0.34, 0.75, 1.24);

    this.bayAcousticFilter.frequency.setTargetAtTime(
      this.acoustics.insideFactor * cabinBayHz + (1 - this.acoustics.insideFactor) * exteriorBayHz,
      now,
      0.06
    );
    this.bayAcousticGain.gain.setTargetAtTime(
      this.acoustics.insideFactor * cabinBayLevel + (1 - this.acoustics.insideFactor) * exteriorBayLevel,
      now,
      0.06
    );
  }

  updateEngine(rpmOrState, throttleArg = 0, boostArg = false, engineOnArg = false, driveModeArg = 'SPORT') {
    const stateObj =
      typeof rpmOrState === 'object' && rpmOrState !== null
        ? rpmOrState
        : {
            rpm: rpmOrState,
            throttle: throttleArg,
            boostActive: boostArg,
            engineOn: engineOnArg,
            driveMode: driveModeArg,
            speedKmh: 0,
            gear: 'P',
            gearNum: 1,
            braking: false,
          };

    const {
      rpm = 0,
      throttle = 0,
      boostActive = false,
      engineOn = false,
      driveMode = 'SPORT',
      speedKmh = 0,
      gear = 'P',
      braking = false,
    } = stateObj;

    if (!engineOn || this.muted) {
      if (this.running) this.stopEngineLoop(false);
      return;
    }
    if (!this.running) {
      this.startEngineLoop();
    }
    if (!this.ctx || !this.oscLow || !this.engineGain) return;

    const now = this.ctx.currentTime;
    const prof = DRIVE_MODE_AUDIO_PROFILES[driveMode] || DRIVE_MODE_AUDIO_PROFILES.SPORT;
    this.activeDriveMode = prof.id;

    const dtMs = this.lastUpdateMs ? clamp(now * 1000 - this.lastUpdateMs, 10, 120) : 33;
    this.lastUpdateMs = now * 1000;
    const dtSec = dtMs / 1000;

    const clampedRpm = clamp(rpm || 740, 680, 7400);
    const rpmNorm = clamp((clampedRpm - 700) / 6500, 0, 1);
    const rpmSlope = (clampedRpm - this.lastRpm) / Math.max(0.016, dtSec);
    const isDecel =
      (rpmSlope < -200 || (throttle < 0.06 && speedKmh > 10)) && clampedRpm > 1350;

    // Pedal stab transient snap ("bark") + quick exponential decay
    const throttleJump = throttle - this.lastThrottle;
    if (throttleJump > 0.24) {
      this.throttleSnap = clamp(this.throttleSnap + throttleJump * prof.snapStrength, 0, 1.0);
    } else {
      this.throttleSnap = Math.max(0, this.throttleSnap - dtSec * 3.4);
    }

    // Twin-turbo spool pressure (builds rapidly under load/boost; vents on throttle lift)
    const targetSpool = clamp(
      (throttle * 0.90 + (boostActive ? 0.45 : 0) + this.throttleSnap * 0.25) *
        clamp((clampedRpm - 1250) / 3200, 0, 1),
      0,
      1.2
    );
    const spoolRate = targetSpool > this.turboSpool ? 4.8 : 2.8;
    this.turboSpool += (targetSpool - this.turboSpool) * Math.min(1, dtSec * spoolRate);

    // Trigger subtle front compressor diverter flutter when lifting off boost
    if (this.lastThrottle > 0.45 && throttle < 0.12 && this.turboSpool > 0.4 && prof.turboScale >= 0.7) {
      this.playDiverterFlutter(this.turboSpool * prof.turboScale);
    }

    // 1. Update continuous S68 cross-plane V8 multi-order frequencies (2nd, 4th firing + cross-plane bank order)
    // True 4-stroke V8 firing rate: 4 pulses/rev = (RPM/60)*4 -> e.g. 750rpm=50Hz, 3000rpm=200Hz, 7000rpm=467Hz
    const rps = clampedRpm / 60;
    const firing4Hz = Math.max(44, rps * 4.0);
    const sub2Hz = Math.max(36, rps * 2.0);
    const octave8Hz = rps * 8.0;

    this.oscSub.frequency.setTargetAtTime(sub2Hz, now, prof.slewSec);
    this.oscLow.frequency.setTargetAtTime(firing4Hz, now, prof.slewSec);
    this.oscMid.frequency.setTargetAtTime(octave8Hz, now, prof.slewSec);
    if (this.oscCrossplane) {
      this.oscCrossplane.frequency.setTargetAtTime(sub2Hz, now, prof.slewSec);
    }
    if (this.oscGrowl) {
      this.oscGrowl.frequency.setTargetAtTime(Math.max(40, rps * 3.0), now, prof.slewSec);
    }

    const harmonicDrive =
      (0.32 + rpmNorm * 0.68 + throttle * 0.42 + this.throttleSnap * 0.35 + (isDecel ? 0.24 : 0)) *
      prof.harmonicBite;
    if (this.harmonicDriveGain) {
      this.harmonicDriveGain.gain.setTargetAtTime(clamp(harmonicDrive * 0.62, 0.18, 1.15), now, prof.slewSec);
    }
    if (this.crossplaneDriveGain) {
      this.crossplaneDriveGain.gain.setTargetAtTime(
        clamp((0.28 + rpmNorm * 0.62 + throttle * 0.48) * prof.harmonicBite, 0.12, 1.25),
        now,
        prof.slewSec
      );
    }
    if (this.shaperDriveGain) {
      this.shaperDriveGain.gain.setTargetAtTime(
        clamp(prof.shaperDrive * (0.65 + throttle * 0.55 + (boostActive ? 0.28 : 0)), 0.28, 1.85),
        now,
        prof.slewSec
      );
    }

    // 2. Real BMW M5 3-Zone Equal-Power Sample Blending + Pitch Tracking
    if (this.sampleIdleNode && this.sampleIdleGain) {
      const idleWeight = clamp(1 - Math.max(0, clampedRpm - 1400) / 1700, 0, 1);
      const midIn = clamp((clampedRpm - 1050) / 1300, 0, 1);
      const midOut = clamp(1 - Math.max(0, clampedRpm - 4400) / 1800, 0, 1);
      const midWeight = midIn * midOut;
      const highWeight = clamp((clampedRpm - 2800) / 2100, 0, 1);

      const normSum = Math.sqrt(idleWeight * idleWeight + midWeight * midWeight + highWeight * highWeight) || 1;
      const wIdle = idleWeight / normSum;
      const wMid = midWeight / normSum;
      const wHigh = highWeight / normSum;

      const idleRate = clamp(0.92 + ((clampedRpm - 700) / 2400) * 0.48, 0.86, 1.44);
      const midRate = clamp(0.84 + ((clampedRpm - 1250) / 3400) * 0.62, 0.82, 1.48);
      const highRate = clamp(0.80 + ((clampedRpm - 3000) / 3800) * 0.60, 0.78, 1.44);

      this.sampleIdleNode.playbackRate.setTargetAtTime(idleRate, now, prof.slewSec);
      this.sampleIdleGain.gain.setTargetAtTime(wIdle * 1.05, now, prof.slewSec);

      if (this.sampleMidNode && this.sampleMidGain) {
        this.sampleMidNode.playbackRate.setTargetAtTime(midRate, now, prof.slewSec);
        this.sampleMidGain.gain.setTargetAtTime(wMid * 1.24, now, prof.slewSec);
      }
      if (this.sampleHighNode && this.sampleHighGain) {
        this.sampleHighNode.playbackRate.setTargetAtTime(highRate, now, prof.slewSec);
        this.sampleHighGain.gain.setTargetAtTime(wHigh * (boostActive ? 1.45 : 1.28), now, prof.slewSec);
      }
    }

    // 3. Authentic M Hybrid eDrive Dual-Powertrain Crossfade
    // Low-speed / light-throttle D in HYBRID mode glides predominantly electric; pushing throttle wakes V8!
    let v8ModeWeight = 1.0;
    let evLevel = 0.0;
    const isMovingOrRevving = speedKmh > 1.5 || throttle > 0.04 || clampedRpm > 790;
    if (prof.id === 'HYBRID') {
      const iceDemand = clamp(
        Math.max((clampedRpm - 1550) / 1450, (throttle - 0.30) / 0.32, (speedKmh - 42) / 35),
        0,
        1
      );
      const targetBlend = boostActive || gear === 'S' || gear === 'P' || gear === 'N'
        ? Math.max(0.55, iceDemand)
        : iceDemand;
      this.hybridBlend += (targetBlend - this.hybridBlend) * Math.min(1, dtSec * 4.5);
      v8ModeWeight = 0.22 + this.hybridBlend * 0.86;
      evLevel = isMovingOrRevving
        ? (0.34 + (1 - this.hybridBlend * 0.4) * 0.28 + throttle * 0.16) * prof.evGain
        : 0.04;
    } else if (boostActive) {
      this.hybridBlend = 1.0;
      evLevel = 0.22 + throttle * 0.16;
    } else if (speedKmh > 10 && (prof.id === 'SPORT' || prof.id === 'SPORT_PLUS')) {
      this.hybridBlend = 1.0;
      evLevel = 0.05 * prof.evGain;
    } else {
      this.hybridBlend = 1.0;
    }

    if (this.evOscA && this.evOscB && this.evDriveGain && this.evFilter) {
      const evBaseHz = 128 + (speedKmh / 260) * 340 + rpmNorm * 160 + (boostActive ? 85 : 0);
      this.evOscA.frequency.setTargetAtTime(evBaseHz, now, 0.065);
      this.evOscB.frequency.setTargetAtTime(evBaseHz * 1.5, now, 0.065);
      this.evOscC?.frequency.setTargetAtTime(evBaseHz * 3.0, now, 0.065);
      this.evFilter.frequency.setTargetAtTime(780 + rpmNorm * 1650 + (boostActive ? 550 : 0), now, 0.075);
      this.evDriveGain.gain.setTargetAtTime(clamp(evLevel, 0.0001, 0.58), now, 0.065);
    }

    // 4. Valvetronic Exhaust Cutoff, Throat Formant Peak & Front Bay Filter
    const isBoostFlare = now < this.boostFlareUntil;
    const boostMult = boostActive ? 1.26 : 1.0;
    const decelRumble = isDecel ? 0.22 : 0.0;
    const valveHz = Math.min(
      8400,
      (prof.exhaustValveBaseHz +
        Math.pow(rpmNorm, 0.82) * prof.exhaustValveSpanHz +
        throttle * 1950 +
        this.throttleSnap * 1400) *
        boostMult
    );
    this.filter.frequency.setTargetAtTime(valveHz, now, prof.slewSec);
    this.bayFilter?.frequency.setTargetAtTime(Math.min(8400, valveHz * 1.12 + 420), now, prof.slewSec);

    if (this.exhaustThroatEq) {
      this.exhaustThroatEq.frequency.setTargetAtTime(160 + rpmNorm * 155, now, 0.055);
      this.exhaustThroatEq.gain.setTargetAtTime(
        prof.throatBoostDb +
          this.throttleSnap * 1.6 +
          (boostActive ? 2.0 : 0) +
          (braking && isDecel ? 1.2 : 0),
        now,
        0.055
      );
    }

    const exhaustDrive =
      prof.exhaustGain *
      v8ModeWeight *
      (0.92 +
        throttle * 0.28 +
        this.throttleSnap * 0.26 +
        decelRumble +
        (boostActive ? 0.28 : 0) +
        (isBoostFlare ? 0.22 : 0));
    const bayDrive =
      prof.bayGain *
      v8ModeWeight *
      (0.84 + throttle * 0.30 + this.throttleSnap * 0.22 + (boostActive ? 0.20 : 0));

    this.exhaustDriveGain?.gain.setTargetAtTime(clamp(exhaustDrive, 0.24, 2.25), now, prof.slewSec);
    this.bayDriveGain?.gain.setTargetAtTime(clamp(bayDrive, 0.20, 1.75), now, prof.slewSec);

    const isStartupFlare = now < this.startFlavorUntil;
    const modeIdleBase =
      prof.id === 'SPORT_PLUS' ? 0.44 : prof.id === 'SPORT' ? 0.36 : prof.id === 'HYBRID' ? 0.30 : 0.24;
    const revEnergy =
      Math.pow(rpmNorm, 0.72) * 0.56 +
      throttle * 0.28 +
      this.throttleSnap * 0.20 +
      (boostActive ? 0.16 : 0);
    const totalGain = clamp(modeIdleBase + revEnergy + (isStartupFlare ? 0.12 : 0), 0.20, 1.15);
    this.engineGain.gain.setTargetAtTime(totalGain, now, prof.slewSec);

    // 5. Twin-Turbo Compressor Air Spool + Whistle
    if (this.turboGain && this.turboFilter) {
      const spoolScaled = this.turboSpool * prof.turboScale;
      this.turboFilter.frequency.setTargetAtTime(1650 + spoolScaled * 2800, now, 0.055);
      this.turboGain.gain.setTargetAtTime(
        clamp(spoolScaled * (this.acoustics.hoodOpen ? 0.095 : 0.048), 0.0001, 0.16),
        now,
        0.055
      );
    }
    if (this.turboWhistleOsc && this.turboWhistleGain) {
      const whistleSpool = clamp((this.turboSpool - 0.10) * prof.turboScale, 0, 1.25);
      this.turboWhistleOsc.frequency.setTargetAtTime(2100 + whistleSpool * 2850, now, 0.065);
      this.turboWhistleGain.gain.setTargetAtTime(
        whistleSpool > 0.02
          ? clamp(whistleSpool * (this.acoustics.hoodOpen ? 0.032 : 0.016), 0.0001, 0.055)
          : 0.0001,
        now,
        0.065
      );
    }

    // 6. Overrun Exhaust Pops & Burbles on Throttle Release / Braking Deceleration (works while driving OR revving!)
    const liftedThrottle = this.lastThrottle > 0.28 && throttle < 0.08;
    const hardDecelBurble = isDecel && (braking || throttle < 0.05) && clampedRpm > prof.overrunMinRpm;
    if (
      prof.overrunEnabled &&
      clampedRpm >= prof.overrunMinRpm &&
      (liftedThrottle || hardDecelBurble) &&
      now - this.lastPopTime > 0.50
    ) {
      this.lastPopTime = now;
      const maxPops = prof.id === 'SPORT_PLUS' || boostActive ? 3 : 1;
      this.scheduleOverrunSequence(prof, maxPops);
    }

    this.lastThrottle = throttle;
    this.lastRpm = clampedRpm;
  }

  setExhaustBurstListener(fn) {
    this.exhaustBurstListener = typeof fn === 'function' ? fn : null;
  }

  playExhaustCrackle(exhaustScale = 1.0) {
    this.exhaustBurstListener?.({
      source: 'overrun',
      strength: clamp(exhaustScale / 1.48, 0.45, 1.08),
      driveMode: this.activeDriveMode,
    });
    if (!this.ctx || this.muted) return;
    if (this.sampleBank?.overrunPop || this.sampleBank?.shiftBrap) {
      const buf =
        this.popToggle && this.sampleBank.overrunPop
          ? this.sampleBank.overrunPop
          : this.sampleBank.shiftBrap || this.sampleBank.overrunPop;
      this.popToggle = !this.popToggle;
      this.playOneShotBuffer(buf, {
        gain: clamp(0.32 * exhaustScale, 0.18, 0.54),
        rate: 0.78 + Math.random() * 0.28,
        targetNode: this.exhaustBassShelf,
      });
      return;
    }
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.095;
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(118 + i * 26, t);
      osc.frequency.exponentialRampToValueAtTime(40, t + 0.068);
      flt.type = 'lowpass';
      flt.frequency.value = 380;
      g.gain.setValueAtTime(clamp(0.18 * exhaustScale, 0.12, 0.30), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(flt).connect(g).connect(this.exhaustBassShelf || this.masterGain);
      osc.start(t);
      osc.stop(t + 0.09);
    }
  }

  stopBoostEffect() {
    this.boostFlareUntil = 0;
    this.clearOverrunTimers();
  }

  playBoostSurge(currentRpm = 2400, driveMode = this.activeDriveMode) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    this.boostFlareUntil = now + 0.95;
    this.turboSpool = Math.max(this.turboSpool, 0.92);
    this.throttleSnap = Math.max(this.throttleSnap, 0.75);

    const prof = DRIVE_MODE_AUDIO_PROFILES[driveMode] || DRIVE_MODE_AUDIO_PROFILES.SPORT;

    const boostFlareStrength = clamp(prof.exhaustGain / 1.48, 0.65, 1.1);
    this.exhaustBurstListener?.({
      source: 'boost',
      strength: boostFlareStrength,
      driveMode: prof.id,
      rpm: currentRpm,
    });

    if (this.sampleBank?.shiftBrap) {
      this.playOneShotBuffer(this.sampleBank.shiftBrap, {
        gain: clamp(0.46 * prof.exhaustGain, 0.28, 0.66),
        rate: 0.98 + clamp(currentRpm / 16000, 0, 0.24),
        targetNode: this.exhaustBassShelf,
      });
    }

    const bassOsc = ctx.createOscillator();
    const bassG = ctx.createGain();
    bassOsc.type = 'triangle';
    bassOsc.frequency.setValueAtTime(76, now);
    bassOsc.frequency.exponentialRampToValueAtTime(148, now + 0.22);
    bassOsc.frequency.exponentialRampToValueAtTime(86, now + 0.58);
    bassG.gain.setValueAtTime(0.001, now);
    bassG.gain.linearRampToValueAtTime(0.28, now + 0.05);
    bassG.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    bassOsc.connect(bassG).connect(this.exhaustBassShelf || this.masterGain);
    bassOsc.start(now);
    bassOsc.stop(now + 0.64);

    const eOsc = ctx.createOscillator();
    const eG = ctx.createGain();
    eOsc.type = 'sine';
    eOsc.frequency.setValueAtTime(360, now);
    eOsc.frequency.exponentialRampToValueAtTime(1040, now + 0.42);
    eG.gain.setValueAtTime(0.001, now);
    eG.gain.linearRampToValueAtTime(0.11, now + 0.06);
    eG.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    eOsc.connect(eG).connect(this.evAcousticGain || this.masterGain);
    eOsc.start(now);
    eOsc.stop(now + 0.54);
  }

  playIndicatorClick(isTickHigh = true) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isTickHigh ? 920 : 680, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.024);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  playDoorLatch(opening = true) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(opening ? 190 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 85 : 44, now + 0.09);
    g.gain.setValueAtTime(0.19, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.82, this.ctx.currentTime, 0.05);
    }
  }
}

export const m5SoundEngine = new M5SoundEngine();
