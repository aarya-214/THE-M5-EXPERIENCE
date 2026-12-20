import * as THREE from 'three';
import {
  AMBIENT_LIGHT_PRESETS,
  AMBIENT_SPECTRUM_SWATCHES,
  AMBIENT_ZONES,
  DEFAULT_AMBIENT_SETTINGS,
  hexToRgb,
  hsvToRgb,
  normalizeHexColor,
  resolveAmbientSettings,
  rgbToHsv,
  rgbToHex,
} from '../../data/customizationCatalog';
import {
  MUSIC_PLAYLISTS,
  SPOTIFY_WEB_PLAYER_URL,
  buildSpotifyCategoryUrl,
  openSpotifyExternal,
} from '../audio/musicPlayerEngine';

function finalizeCanvasTexture(canvas, anisotropy = 4) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws backlit smoked-glass centre console surface + rear climate display + headrest M5 emblem + HUD.
 */
function createConsoleDeckTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#07090d');
  grad.addColorStop(0.5, '#0c1018');
  grad.addColorStop(1, '#06080c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(195, 212, 238, 0.24)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 484, 484);

  // Start / Stop M Red Button
  ctx.fillStyle = '#b91a16';
  ctx.beginPath();
  ctx.roundRect(44, 72, 118, 62, 10);
  ctx.fill();
  ctx.strokeStyle = '#ff6a5d';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START', 103, 98);
  ctx.font = '700 14px "Segoe UI", sans-serif';
  ctx.fillText('STOP', 103, 120);

  // Gear Selector Panel (P / R / N / D)
  ctx.fillStyle = '#111622';
  ctx.strokeStyle = 'rgba(130, 165, 215, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(44, 158, 124, 216, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#8aa8d6';
  ctx.font = '700 18px "Segoe UI", sans-serif';
  ctx.fillText('R', 106, 198);
  ctx.fillText('N', 106, 236);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('D / S', 106, 276);

  ctx.fillStyle = 'rgba(28, 105, 212, 0.35)';
  ctx.beginPath();
  ctx.roundRect(58, 304, 96, 52, 8);
  ctx.fill();
  ctx.fillStyle = '#ff4b3e';
  ctx.font = '800 20px "Segoe UI", sans-serif';
  ctx.fillText('(P)', 106, 338);

  // Rotary iDrive Controller surround
  ctx.strokeStyle = 'rgba(195, 214, 240, 0.4)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(348, 156, 82, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#151c28';
  ctx.beginPath();
  ctx.arc(348, 156, 70, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(322, 138);
  ctx.transform(1, 0, -0.32, 1, 0, 0);
  ctx.fillStyle = '#3b8aff';
  ctx.fillRect(0, 0, 12, 36);
  ctx.fillStyle = '#1947b0';
  ctx.fillRect(14, 0, 12, 36);
  ctx.fillStyle = '#ef3729';
  ctx.fillRect(28, 0, 12, 36);
  ctx.restore();
  ctx.fillStyle = '#e9f1ff';
  ctx.font = '800 32px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('M', 356, 170);

  ctx.fillStyle = '#b4c9eb';
  ctx.font = '700 13px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MEDIA', 238, 72);
  ctx.fillText('NAV', 238, 136);
  ctx.fillText('BACK', 238, 224);

  const buttons = [
    ['M HYBRID', '#5da8ff', 246, 286],
    ['M MODE', '#ff5646', 378, 286],
    ['SETUP', '#ff5646', 246, 368],
    ['AUTO H', '#c8d6eb', 378, 368],
    ['EXHAUST', '#c8d6eb', 312, 444],
  ];
  buttons.forEach(([label, color, bx, by]) => {
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.beginPath();
    ctx.roundRect(bx - 52, by - 20, 104, 40, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = '700 14px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, bx, by + 5);
  });

  return finalizeCanvasTexture(canvas, 4);
}

function createRearClimateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#060911';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = 'rgba(135, 175, 235, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.fillStyle = '#7eb2ff';
  ctx.font = '700 16px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('REAR CLIMATE CONTROL  ·  AUTO', 256, 46);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 54px "Segoe UI", sans-serif';
  ctx.fillText('21.0°', 122, 134);
  ctx.fillStyle = '#92a8cc';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  ctx.fillText('LEFT SEAT', 122, 174);

  ctx.fillStyle = 'rgba(28, 105, 212, 0.35)';
  ctx.fillRect(228, 92, 56, 86);
  ctx.fillStyle = '#e7f0ff';
  ctx.font = '700 18px "Segoe UI", sans-serif';
  ctx.fillText('SYNC', 256, 142);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 54px "Segoe UI", sans-serif';
  ctx.fillText('21.5°', 390, 134);
  ctx.fillStyle = '#92a8cc';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  ctx.fillText('RIGHT SEAT', 390, 174);

  ctx.fillStyle = '#1c69d4';
  ctx.fillRect(196, 214, 40, 5);
  ctx.fillStyle = '#133980';
  ctx.fillRect(236, 214, 40, 5);
  ctx.fillStyle = '#e22718';
  ctx.fillRect(276, 214, 40, 5);

  return finalizeCanvasTexture(canvas, 4);
}

function createM5HeadrestBadgeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#11151d';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = 'rgba(200, 214, 236, 0.38)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.save();
  ctx.translate(46, 36);
  ctx.transform(1, 0, -0.34, 1, 0, 0);
  ctx.fillStyle = '#2b86ff';
  ctx.fillRect(0, 0, 18, 56);
  ctx.fillStyle = '#1a42a8';
  ctx.fillRect(22, 0, 18, 56);
  ctx.fillStyle = '#ef3224';
  ctx.fillRect(44, 0, 18, 56);
  ctx.restore();

  ctx.fillStyle = '#f2f6ff';
  ctx.font = 'italic 900 58px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('M5', 114, 86);

  return finalizeCanvasTexture(canvas, 4);
}

function renderHudCanvas(ctx, sim) {
  ctx.clearRect(0, 0, 512, 256);
  if (!sim || !sim.engineOn) return;

  const gearDisp = sim.gear === 'D' || sim.gear === 'S' ? `${sim.gear}${sim.gearNum}` : sim.gear;
  ctx.fillStyle = 'rgba(242, 248, 255, 0.94)';
  ctx.font = '800 68px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(String(sim.speedKmh || 0), 48, 128);
  ctx.fillStyle = 'rgba(130, 195, 255, 0.9)';
  ctx.font = '700 22px "Segoe UI", sans-serif';
  ctx.fillText('km/h', 176, 126);

  ctx.fillStyle = sim.boostActive ? '#ff6a4f' : 'rgba(255, 255, 255, 0.95)';
  ctx.font = '800 32px "Segoe UI", sans-serif';
  ctx.fillText(gearDisp, 52, 174);
  ctx.fillStyle = sim.boostActive ? '#ff8b78' : 'rgba(110, 180, 255, 0.85)';
  ctx.font = '700 20px "Segoe UI", sans-serif';
  ctx.fillText(sim.boostActive ? 'BOOST OVERDRIVE' : `${sim.driveMode.replace('_', ' ')}`, 110, 172);

  // Dynamic M RPM shift-light bar
  const segs = 12;
  const activeSegs = Math.round(((sim.rpm || 0) / 7200) * segs);
  for (let i = 0; i < segs; i++) {
    ctx.fillStyle =
      i < activeSegs
        ? i >= 9
          ? 'rgba(240, 52, 38, 0.95)'
          : i >= 6
          ? 'rgba(245, 165, 35, 0.9)'
          : 'rgba(65, 155, 255, 0.85)'
        : 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(48 + i * 32, 48, 24, 9);
  }
}

/**
 * Draws the LEFT panel (x: 0..482) of the Curved Display: live BMW M Instrument Cluster.
 */
function renderInstrumentCluster(ctx, sim) {
  const W = 482;
  const H = 256;

  if (!sim.engineOn && !sim.engineStarting) {
    // Sleek OLED standby screen when engine is off
    ctx.fillStyle = '#03050a';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(28, 105, 212, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, W - 36, H - 36);

    ctx.save();
    ctx.translate(185, 76);
    ctx.transform(1, 0, -0.34, 1, 0, 0);
    ctx.fillStyle = '#1c69d4';
    ctx.fillRect(0, 0, 16, 40);
    ctx.fillStyle = '#12337d';
    ctx.fillRect(19, 0, 16, 40);
    ctx.fillStyle = '#e22718';
    ctx.fillRect(38, 0, 16, 40);
    ctx.restore();

    ctx.fillStyle = '#e6eefb';
    ctx.font = '800 38px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('M5', 248, 110);

    ctx.fillStyle = '#8fa4c6';
    ctx.font = '600 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STANDBY  ·  PRESS ENGINE START / STOP', W / 2, 154);

    // Open door indicator readout even in standby
    const openDoors = Object.entries(sim.doors || {})
      .filter(([, isOpen]) => isOpen)
      .map(([k]) => k.toUpperCase());
    if (openDoors.length) {
      ctx.fillStyle = '#f59b23';
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.fillText(`DOORS OPEN: ${openDoors.join(' · ')}`, W / 2, 186);
    }

    // Left/Right indicator arrows even with engine off
    const leftBlink = (sim.indicator === 'left' || sim.indicator === 'hazard') && sim.indicatorBlinkOn;
    const rightBlink = (sim.indicator === 'right' || sim.indicator === 'hazard') && sim.indicatorBlinkOn;
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillStyle = leftBlink ? '#29d95c' : 'rgba(255,255,255,0.12)';
    ctx.fillText('◀', 42, 34);
    ctx.fillStyle = rightBlink ? '#29d95c' : 'rgba(255,255,255,0.12)';
    ctx.fillText('▶', W - 42, 34);
    return;
  }

  // Active running M Instrument Cluster
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#04070e');
  bg.addColorStop(0.5, sim.boostActive ? '#1c070b' : '#081226');
  bg.addColorStop(1, '#04070e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Header icons: Left indicator, Mode, Lights, Right indicator
  const leftBlink = (sim.indicator === 'left' || sim.indicator === 'hazard') && sim.indicatorBlinkOn;
  const rightBlink = (sim.indicator === 'right' || sim.indicator === 'hazard') && sim.indicatorBlinkOn;

  ctx.font = '800 18px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = leftBlink ? '#29d95c' : 'rgba(255,255,255,0.14)';
  ctx.fillText('◀', 36, 28);
  ctx.fillStyle = rightBlink ? '#29d95c' : 'rgba(255,255,255,0.14)';
  ctx.fillText('▶', W - 36, 28);

  ctx.textAlign = 'left';
  ctx.fillStyle = sim.boostActive ? '#ff6955' : '#7eb4ff';
  ctx.font = '700 12px "Segoe UI", sans-serif';
  ctx.fillText(sim.boostActive ? 'M BOOST ACTIVE' : sim.driveMode.replace('_', ' '), 62, 26);

  // Headlight badge
  const hlColor =
    sim.headlightMode === 'high'
      ? '#4ca6ff'
      : sim.headlightMode === 'low' || sim.headlightMode === 'parking'
      ? '#2ee075'
      : '#556070';
  ctx.fillStyle = hlColor;
  ctx.textAlign = 'right';
  ctx.fillText(`LIGHTS: ${sim.headlightMode.toUpperCase()}`, W - 62, 26);

  // Left polygonal Speed blade
  ctx.strokeStyle = sim.boostActive ? '#ff543d' : '#3876e8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(42, 198);
  ctx.lineTo(72, 60);
  ctx.lineTo(188, 60);
  ctx.lineTo(214, 126);
  ctx.lineTo(182, 198);
  ctx.closePath();
  ctx.fillStyle = 'rgba(28, 105, 212, 0.22)';
  ctx.fill();
  ctx.stroke();

  const speedFrac = Math.min(1, (sim.speedKmh || 0) / 300);
  const litSpeedBars = Math.round(speedFrac * 12);
  for (let i = 0; i < 12; i++) {
    const by = 186 - i * 10;
    const bx = 54 + i * 2.2;
    ctx.fillStyle = i < litSpeedBars ? '#59a6ff' : 'rgba(255,255,255,0.12)';
    ctx.fillRect(bx, by, 18, 5);
  }
  ctx.fillStyle = '#dce6f7';
  ctx.font = '600 10px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('300', 84, 76);
  ctx.fillText('150', 76, 132);
  ctx.fillText('0', 70, 188);

  // Right polygonal RPM Tachometer blade
  ctx.strokeStyle = '#e63326';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(298, 198);
  ctx.lineTo(268, 126);
  ctx.lineTo(294, 60);
  ctx.lineTo(412, 60);
  ctx.lineTo(440, 198);
  ctx.closePath();
  ctx.fillStyle = 'rgba(226, 39, 24, 0.18)';
  ctx.fill();
  ctx.stroke();

  const rpmFrac = Math.min(1, (sim.rpm || 0) / 7200);
  const litRpmBars = Math.round(rpmFrac * 16);
  for (let i = 0; i < 16; i++) {
    const by = 188 - i * 8;
    const bx = 420 - i * 1.9;
    const on = i < litRpmBars;
    ctx.fillStyle = !on
      ? 'rgba(255,255,255,0.11)'
      : i >= 13
      ? '#ff3326'
      : i >= 10
      ? '#f5a623'
      : '#61adff';
    ctx.fillRect(bx - 16, by, 18, 5);
  }
  ctx.fillStyle = '#f2f6fc';
  ctx.font = '700 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('8', 392, 74);
  ctx.fillText('4', 402, 132);
  ctx.fillText('0', 410, 188);

  // Center Gear Badge + Live Digital km/h + RPM numeric
  const gearLabel =
    sim.gear === 'D' || sim.gear === 'S' ? `${sim.gear}${sim.gearNum}` : sim.gear;
  ctx.fillStyle = sim.braking ? '#ff4438' : sim.boostActive ? '#ff6a48' : '#ffffff';
  ctx.beginPath();
  ctx.roundRect(212, 72, 58, 46, 8);
  ctx.fill();
  ctx.fillStyle = '#070b14';
  ctx.font = '800 30px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(gearLabel, 241, 106);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px "Segoe UI", sans-serif';
  ctx.fillText(String(sim.speedKmh || 0), 241, 154);
  ctx.fillStyle = '#8fa4c8';
  ctx.font = '600 11px "Segoe UI", sans-serif';
  ctx.fillText(`km/h · ${sim.rpm || 0} RPM`, 241, 174);

  if (sim.boostActive) {
    ctx.fillStyle = '#ff4b36';
    ctx.beginPath();
    ctx.roundRect(190, 184, 102, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 11px "Segoe UI", sans-serif';
    ctx.fillText('M BOOST ON', 241, 199);
  } else {
    ctx.fillStyle = '#1c69d4';
    ctx.fillRect(181, 212, 40, 4);
    ctx.fillStyle = '#153b8a';
    ctx.fillRect(221, 212, 40, 4);
    ctx.fillStyle = '#e22718';
    ctx.fillRect(261, 212, 40, 4);
  }

  // Footer Telemetry + Door warning
  const anyDoorOpen = Object.values(sim.doors || {}).some(Boolean);
  ctx.font = '600 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8aa1c4';
  ctx.fillText(`HYBRID ${sim.batterySoc}%`, 30, 238);
  ctx.textAlign = 'right';
  ctx.fillStyle = anyDoorOpen ? '#f5a623' : '#8aa1c4';
  ctx.fillText(anyDoorOpen ? 'DOOR AJAR WARNING' : 'S68 V8 READY · 21.5°C', W - 30, 238);
}

/**
 * Draws the RIGHT interactive panel (x: 494..1024) of the Curved Display: BMW OS 8.5 Infotainment.
 * Pushes exact normalized `(u, v)` hit-boxes into `hitRegions` for 3D raycast clicking.
 */
function renderInfotainmentPanel(ctx, sim, customization, hitRegions, uiState) {
  const X0 = 494;
  const W = 530;
  const H = 256;
  hitRegions.length = 0;

  const pushHit = (x, y, w, h, action, payload) => {
    // Convert full 1024x256 canvas coords -> Mesh UV (u in [0..1], v in [0..1] bottom-to-top)
    hitRegions.push({
      uMin: x / 1024,
      uMax: (x + w) / 1024,
      vMin: 1 - (y + h) / 256,
      vMax: 1 - y / 256,
      action,
      payload,
    });
  };

  // Rich glass background
  const bg = ctx.createLinearGradient(X0, 0, X0 + W, H);
  bg.addColorStop(0, '#070e1c');
  bg.addColorStop(1, '#0c1b36');
  ctx.fillStyle = bg;
  ctx.fillRect(X0, 0, W, H);

  // Left vertical navigation rail (5 tabs)
  ctx.fillStyle = 'rgba(6, 12, 24, 0.92)';
  ctx.fillRect(X0, 0, 62, H);
  ctx.strokeStyle = 'rgba(140, 175, 230, 0.18)';
  ctx.beginPath();
  ctx.moveTo(X0 + 62, 0);
  ctx.lineTo(X0 + 62, H);
  ctx.stroke();

  const tabs = [
    ['home', 'HOME'],
    ['music', 'MUSIC'],
    ['vehicle', 'DOORS'],
    ['modes', 'M MODE'],
    ['ambient', 'LIGHT'],
  ];
  tabs.forEach(([id, lbl], idx) => {
    const ty = 12 + idx * 46;
    const active = sim.infotainmentTab === id;
    ctx.fillStyle = active ? 'rgba(28, 105, 212, 0.38)' : 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.roundRect(X0 + 8, ty, 46, 38, 6);
    ctx.fill();
    if (active) {
      ctx.fillStyle = '#53a2ff';
      ctx.fillRect(X0 + 4, ty + 6, 3, 26);
    }
    ctx.fillStyle = active ? '#ffffff' : '#8ea0bc';
    ctx.font = '700 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lbl, X0 + 31, ty + 23);
    pushHit(X0 + 8, ty, 46, 38, 'tab', id);
  });

  const CX = X0 + 76;
  const CW = W - 90;

  // Top Header Strip
  ctx.textAlign = 'left';
  ctx.fillStyle = '#dce8fa';
  ctx.font = '700 12px "Segoe UI", sans-serif';
  ctx.fillText(
    `BMW OS 8.5  ·  ${
      tabs.find(([id]) => id === sim.infotainmentTab)?.[1] || 'HOME'
    }`,
    CX,
    24
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = sim.engineOn ? '#5ce68a' : '#8ea0bc';
  ctx.font = '600 11px "Segoe UI", sans-serif';
  ctx.fillText(sim.engineOn ? 'ENGINE RUNNING' : 'STANDBY', X0 + W - 16, 24);

  const tab = sim.infotainmentTab || 'home';
  const trackList = sim.activePlaylistTracks || [];
  const localCurrent = trackList[sim.music.trackIndex % trackList.length] || trackList[0];
  const isSpotifyActive =
    sim.spotify?.activeSource === 'spotify' && sim.spotify?.authStatus === 'connected';
  const spTrack = sim.spotify?.playback?.currentTrack;
  const activeMediaPlaying = isSpotifyActive
    ? Boolean(sim.spotify?.playback?.isPlaying)
    : Boolean(sim.music.isPlaying);
  const currentTrack = isSpotifyActive
    ? spTrack
      ? {
          title: spTrack.name,
          artist: spTrack.artist,
          duration: spTrack.durationSec,
          accentHex: '#1ed760',
          secondaryHex: '#082614',
          isSpotify: true,
        }
      : null
    : localCurrent;

  if (tab === 'home') {
    // Tile 1: Drivetrain & Engine
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(CX, 40, 212, 106, 10);
    ctx.fill();
    ctx.fillStyle = '#7eb4ff';
    ctx.textAlign = 'left';
    ctx.font = '700 11px "Segoe UI", sans-serif';
    ctx.fillText('M POWER & STATUS', CX + 14, 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px "Segoe UI", sans-serif';
    ctx.fillText(`${sim.speedKmh} km/h  ·  ${sim.gear}`, CX + 14, 92);
    ctx.fillStyle = '#a4b7d4';
    ctx.font = '600 11px "Segoe UI", sans-serif';
    ctx.fillText(`Mode: ${sim.driveMode.replace('_', ' ')}`, CX + 14, 118);
    pushHit(CX, 40, 212, 106, 'tab', 'modes');

    // Tile 2: Local MP3 & Connected Spotify Widget
    const isDemo = Boolean(currentTrack?.isSynthDemo);
    ctx.fillStyle = isSpotifyActive
      ? 'rgba(30, 215, 96, 0.14)'
      : isDemo
        ? 'rgba(245, 165, 35, 0.14)'
        : 'rgba(28, 105, 212, 0.16)';
    ctx.beginPath();
    ctx.roundRect(CX + 224, 40, 214, 106, 10);
    ctx.fill();
    ctx.fillStyle = isSpotifyActive ? '#5ce68a' : isDemo ? '#ffd990' : '#7eb4ff';
    ctx.font = '700 11px "Segoe UI", sans-serif';
    ctx.fillText(
      isSpotifyActive
        ? 'SPOTIFY · BMW PLAYER'
        : isDemo
          ? 'OFFLINE SYNTH DEMO'
          : currentTrack
            ? 'LOCAL MP3 PLAYER'
            : 'LOCAL MP3 & SPOTIFY',
      CX + 238,
      62
    );
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px "Segoe UI", sans-serif';
    ctx.fillText(
      currentTrack
        ? (currentTrack.title || 'Audio').slice(0, 22)
        : isSpotifyActive
          ? 'Select Spotify Track'
          : 'No Local MP3s Added',
      CX + 238,
      88
    );
    ctx.fillStyle = '#b4c6df';
    ctx.font = '600 11px "Segoe UI", sans-serif';
    ctx.fillText(
      currentTrack ? (currentTrack.artist || '').slice(0, 24) : 'Open Media & Spotify Tab',
      CX + 238,
      108
    );
    ctx.fillStyle = isDemo ? '#f5a523' : '#1ed760';
    ctx.fillText(
      currentTrack ? (activeMediaPlaying ? '❚❚ PAUSE' : '▶ PLAY') : 'OPEN MEDIA TAB →',
      CX + 238,
      132
    );
    pushHit(CX + 224, 40, 214, 106, currentTrack ? 'music-toggle' : 'tab', currentTrack ? null : 'music');

    // Tile 3: Quick Doors & Lights Strip
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(CX, 158, CW, 78, 10);
    ctx.fill();
    ctx.fillStyle = '#7eb4ff';
    ctx.font = '700 11px "Segoe UI", sans-serif';
    ctx.fillText('QUICK VEHICLE ACCESS', CX + 14, 180);

    const quickBtns = [
      [sim.engineOn ? 'STOP ENG' : 'START ENG', 'engine', null, sim.engineOn ? '#e22718' : '#1c69d4'],
      [`LIGHTS: ${sim.headlightMode.toUpperCase()}`, 'cycle-lights', null, '#223352'],
      ['LIGHT DESIGN', 'tab', 'ambient', '#223352'],
    ];
    quickBtns.forEach(([label, act, pl, col], bi) => {
      const bx = CX + 14 + bi * 138;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(bx, 192, 128, 32, 7);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, bx + 64, 212);
      pushHit(bx, 192, 128, 32, act, pl);
    });
  } else if (tab === 'music') {
    const allCats = [...MUSIC_PLAYLISTS, ...(sim.customPlaylists || [])];
    const activeCat = allCats.find((p) => p.id === sim.music.playlistId) || MUSIC_PLAYLISTS[1];

    // Album Cover Art or Vinyl Bollywood Badge
    const artGrad = ctx.createLinearGradient(CX, 44, CX + 96, 140);
    artGrad.addColorStop(0, currentTrack?.accentHex || activeCat.accentHex || '#1c69d4');
    artGrad.addColorStop(1, currentTrack?.secondaryHex || activeCat.secondaryHex || '#081226');
    ctx.fillStyle = artGrad;
    ctx.beginPath();
    ctx.roundRect(CX, 44, 96, 96, 10);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(currentTrack?.isSynthDemo ? 'DEMO' : currentTrack ? 'MP3 ♪' : 'EMPTY', CX + 48, 98);

    // Track Metadata or Honest Category Prompt
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText(
      currentTrack ? (currentTrack.title || '').slice(0, 24) : activeCat.label.slice(0, 24),
      CX + 112,
      64
    );
    ctx.fillStyle = sim.musicError ? '#ff7c7c' : currentTrack?.isSynthDemo ? '#ffd990' : '#9bb2d4';
    ctx.font = '600 11px "Segoe UI", sans-serif';
    ctx.fillText(
      sim.musicError
        ? String(sim.musicError).slice(0, 42)
        : currentTrack?.isSynthDemo
          ? 'OFFLINE SYNTH DEMO · Not Bollywood'
          : currentTrack
            ? (currentTrack.artist || '').slice(0, 30)
            : 'No local MP3s loaded · Add MP3s in panel',
      CX + 112,
      84
    );

    // Clickable Category Cycle Pill + Direct Open Spotify ↗ Button
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.roundRect(CX + 112, 102, 168, 32, 16);
    ctx.fill();
    ctx.fillStyle = '#dbe8ff';
    ctx.font = '700 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${activeCat.label.slice(0, 17)} ▾`, CX + 196, 122);
    pushHit(CX + 112, 102, 168, 32, 'cycle-playlist', null);

    ctx.fillStyle = '#1db954';
    ctx.beginPath();
    ctx.roundRect(CX + 290, 102, 142, 32, 16);
    ctx.fill();
    ctx.fillStyle = '#041209';
    ctx.font = '800 11px "Segoe UI", sans-serif';
    ctx.fillText('OPEN SPOTIFY ↗', CX + 361, 122);
    pushHit(CX + 290, 102, 142, 32, 'open-spotify', null);

    // Clickable Seek Progress Bar
    const dur = isSpotifyActive
      ? (sim.spotify?.playback?.durationMs || 160000) / 1000
      : currentTrack?.duration || 160;
    const progSec = isSpotifyActive
      ? (sim.spotify?.playback?.positionMs || 0) / 1000
      : sim.music.progress || 0;
    const pct = currentTrack ? Math.min(1, Math.max(0, progSec / (dur || 1))) : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(CX, 158, CW, 7);
    ctx.fillStyle = '#1ed760';
    ctx.fillRect(CX, 158, CW * pct, 7);
    pushHit(CX, 148, CW, 28, 'music-seek', { xStart: CX, width: CW });

    // Transport Controls: Shuffle | Prev | Play/Pause | Next | Repeat
    const ctrlY = 186;
    const shufOn = isSpotifyActive ? sim.spotify?.playback?.shuffle : sim.music.shuffle;
    const rptVal = isSpotifyActive ? sim.spotify?.playback?.repeatMode || 'off' : sim.music.repeat;
    const btns = [
      [shufOn ? 'SHF ON' : 'SHF', 'shuffle', CX + 16, 62, shufOn ? '#1ed760' : '#26344b'],
      ['|◀', 'prev', CX + 100, 56, '#222f46'],
      [activeMediaPlaying ? '❚❚' : '▶', 'music-toggle', CX + 174, 78, '#1ed760'],
      ['▶|', 'next', CX + 270, 56, '#222f46'],
      [`RPT:${String(rptVal).toUpperCase()}`, 'repeat', CX + 344, 78, rptVal !== 'off' ? '#1ed760' : '#26344b'],
    ];
    btns.forEach(([lbl, act, bx, bw, col]) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(bx, ctrlY, bw, 40, 20);
      ctx.fill();
      ctx.fillStyle = col === '#1ed760' ? '#041208' : '#ffffff';
      ctx.font = '800 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lbl, bx + bw / 2, ctrlY + 25);
      pushHit(bx, ctrlY, bw, 40, act, null);
    });
  } else if (tab === 'vehicle') {
    ctx.fillStyle = '#7eb4ff';
    ctx.textAlign = 'left';
    ctx.font = '700 12px "Segoe UI", sans-serif';
    ctx.fillText('DOORS & EXTERIOR HARDWARE', CX, 52);

    const doorList = [
      ['lf', 'FRONT LEFT'],
      ['rf', 'FRONT RIGHT'],
      ['lr', 'REAR LEFT'],
      ['rr', 'REAR RIGHT'],
    ];
    doorList.forEach(([id, lbl], idx) => {
      const colIdx = idx % 2;
      const rowIdx = Math.floor(idx / 2);
      const bx = CX + colIdx * 218;
      const by = 68 + rowIdx * 52;
      const open = sim.doors?.[id];
      ctx.fillStyle = open ? 'rgba(28, 105, 212, 0.72)' : 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.roundRect(bx, by, 206, 42, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${lbl}: ${open ? 'OPEN' : 'CLOSED'}`, bx + 103, by + 26);
      pushHit(bx, by, 206, 42, 'toggle-door', id);
    });

    const bottomActions = [
      [`LIGHTS: ${sim.headlightMode.toUpperCase()}`, 'cycle-lights', '#243552'],
      [`WIPERS: ${sim.wipersOn ? 'ON' : 'OFF'}`, 'toggle-wipers', sim.wipersOn ? '#1c69d4' : '#243552'],
      [`DOME: ${sim.interiorDomeLight ? 'ON' : 'OFF'}`, 'toggle-dome', sim.interiorDomeLight ? '#1c69d4' : '#243552'],
    ];
    bottomActions.forEach(([lbl, act, col], bi) => {
      const bx = CX + bi * 144;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(bx, 184, 134, 42, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lbl, bx + 67, 209);
      pushHit(bx, 184, 134, 42, act, null);
    });
  } else if (tab === 'modes') {
    const modes = ['COMFORT', 'HYBRID', 'SPORT', 'SPORT_PLUS'];
    modes.forEach((m, idx) => {
      const colIdx = idx % 2;
      const rowIdx = Math.floor(idx / 2);
      const bx = CX + colIdx * 218;
      const by = 52 + rowIdx * 54;
      const sel = sim.driveMode === m;
      ctx.fillStyle = sel ? '#1c69d4' : 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.roundRect(bx, by, 206, 44, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(m.replace('_', ' '), bx + 103, by + 27);
      pushHit(bx, by, 206, 44, 'drive-mode', m);
    });

    // Engine Start/Stop + M Boost
    ctx.fillStyle = sim.engineOn ? '#c92118' : '#1c69d4';
    ctx.beginPath();
    ctx.roundRect(CX, 174, 206, 52, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px "Segoe UI", sans-serif';
    ctx.fillText(sim.engineOn ? 'STOP ENGINE' : 'START V8 ENGINE', CX + 103, 205);
    pushHit(CX, 174, 206, 52, 'engine', null);

    ctx.fillStyle = sim.boostActive ? '#ff462d' : '#2d3b56';
    ctx.beginPath();
    ctx.roundRect(CX + 218, 174, 206, 52, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sim.boostActive ? 'M BOOST ON' : 'M BOOST OFF', CX + 321, 205);
    pushHit(CX + 218, 174, 206, 52, 'boost', null);
  } else if (tab === 'ambient') {
    const resolved = resolveAmbientSettings(customization || {});
    const zoneIndex = uiState?.ambientZoneIndex || 0;
    const activeZone = AMBIENT_ZONES[zoneIndex % AMBIENT_ZONES.length];
    const activeHex = resolved.syncZones
      ? resolved.globalHex
      : resolved.zones[activeZone.id] || resolved.globalHex;
    const activeRgb = hexToRgb(activeHex);
    const activeHsv = rgbToHsv(activeRgb.r, activeRgb.g, activeRgb.b);

    ctx.fillStyle = '#7eb4ff';
    ctx.textAlign = 'left';
    ctx.font = '700 10.5px "Segoe UI", sans-serif';
    ctx.fillText('AMBIENT LIGHTING / INTERIOR LIGHT DESIGN', CX, 46);

    // Left BMW OS 8.5 Control Column (matching reference iDrive list)
    const LX = CX;
    const LW = 202;

    // 1. Ambient Lighting ON / OFF Row
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(LX, 54, LW, 28, 7);
    ctx.fill();
    ctx.fillStyle = '#edf3ff';
    ctx.font = '600 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Ambient lighting', LX + 9, 72);
    ctx.fillStyle = resolved.enabled ? '#24c469' : '#3a465c';
    ctx.beginPath();
    ctx.roundRect(LX + LW - 46, 59, 38, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(resolved.enabled ? 'ON' : 'OFF', LX + LW - 27, 71);
    pushHit(LX, 54, LW, 28, 'ambient-toggle', null);

    // 2. All Zones / Synchronize Toggle
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(LX, 86, LW, 28, 7);
    ctx.fill();
    ctx.fillStyle = '#edf3ff';
    ctx.font = '600 10.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('All Zones Sync', LX + 9, 104);
    ctx.fillStyle = resolved.syncZones ? '#1c69d4' : '#3a465c';
    ctx.beginPath();
    ctx.roundRect(LX + LW - 46, 91, 38, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(resolved.syncZones ? 'ALL' : 'ZONE', LX + LW - 27, 103);
    pushHit(LX, 86, LW, 28, 'ambient-sync-toggle', null);

    // 3. Individual Zone Selector Row
    ctx.fillStyle = resolved.syncZones ? 'rgba(255,255,255,0.03)' : 'rgba(28,105,212,0.22)';
    ctx.beginPath();
    ctx.roundRect(LX, 118, LW, 28, 7);
    ctx.fill();
    ctx.fillStyle = resolved.syncZones ? '#7f93b2' : '#ffffff';
    ctx.font = '600 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Zone: ${activeZone.label} ▸`, LX + 9, 136);
    pushHit(LX, 118, LW, 28, 'ambient-zone-cycle', null);

    // 4. Brightness Segmented BMW Meter Row (- [|||||||   ] +)
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(LX, 150, LW, 44, 7);
    ctx.fill();
    ctx.fillStyle = '#dbe8ff';
    ctx.font = '600 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Brightness', LX + 9, 165);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#89b8ff';
    ctx.fillText(`${Math.round(resolved.brightness * 100)}%`, LX + LW - 9, 165);

    ctx.fillStyle = '#25344c';
    ctx.beginPath();
    ctx.roundRect(LX + 8, 172, 22, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '800 12px "Segoe UI", sans-serif';
    ctx.fillText('-', LX + 19, 184);
    pushHit(LX + 6, 168, 26, 24, 'ambient-brightness-step', -0.1);

    const barX = LX + 36;
    const barW = LW - 72;
    const segCount = 12;
    const litSegs = Math.max(1, Math.round(resolved.brightness * segCount));
    for (let s = 0; s < segCount; s++) {
      const sx = barX + (s * barW) / segCount + 1;
      const sw = barW / segCount - 2;
      ctx.fillStyle = s < litSegs ? '#e7f0ff' : 'rgba(255,255,255,0.16)';
      ctx.fillRect(sx, 175, sw, 10);
    }
    pushHit(barX, 168, barW, 24, 'ambient-brightness-set', { xStart: barX, width: barW });

    ctx.fillStyle = '#25344c';
    ctx.beginPath();
    ctx.roundRect(LX + LW - 30, 172, 22, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('+', LX + LW - 19, 184);
    pushHit(LX + LW - 32, 168, 26, 24, 'ambient-brightness-step', 0.1);

    // 5. Reset Default + Full RGB Wheel / HEX Drawer Trigger
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(LX, 200, 96, 32, 7);
    ctx.fill();
    ctx.fillStyle = '#c8d7ee';
    ctx.font = '700 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RESET', LX + 48, 220);
    pushHit(LX, 200, 96, 32, 'ambient-reset', null);

    ctx.fillStyle = '#1c69d4';
    ctx.beginPath();
    ctx.roundRect(LX + 102, 200, LW - 102, 32, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('RGB / HEX ↗', LX + 102 + (LW - 102) / 2, 220);
    pushHit(LX + 102, 200, LW - 102, 32, 'open-ambient-ui', null);

    // Right BMW OS 8.5 Scrolling Color Strip + Rainbow Spectrum + Cabin Trim Preview
    const RX = CX + LW + 12;
    const RW = CW - LW - 12;

    // Horizontally Scrollable Color Swatch Row
    const maxScroll = Math.max(0, AMBIENT_SPECTRUM_SWATCHES.length - 5);
    const scrollIdx = Math.max(0, Math.min(maxScroll, uiState?.ambientScrollIdx || 0));

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(RX, 54, 24, 34, 6);
    ctx.fill();
    ctx.fillStyle = scrollIdx > 0 ? '#ffffff' : '#586780';
    ctx.font = '800 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('◀', RX + 12, 75);
    pushHit(RX, 54, 24, 34, 'ambient-scroll', -2);

    const visibleSwatches = AMBIENT_SPECTRUM_SWATCHES.slice(scrollIdx, scrollIdx + 5);
    const slotW = (RW - 54) / 5;
    visibleSwatches.forEach((sw, i) => {
      const cx = RX + 28 + slotW * (i + 0.5);
      const cy = 71;
      const isSelected = resolved.enabled && activeHex === sw.hex;
      if (sw.secondaryHex) {
        ctx.fillStyle = sw.hex;
        ctx.beginPath();
        ctx.arc(cx, cy, 12, Math.PI * 0.5, Math.PI * 1.5);
        ctx.fill();
        ctx.fillStyle = sw.secondaryHex;
        ctx.beginPath();
        ctx.arc(cx, cy, 12, Math.PI * 1.5, Math.PI * 0.5);
        ctx.fill();
      } else {
        ctx.fillStyle = sw.hex;
        ctx.beginPath();
        ctx.arc(cx, cy, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      if (isSelected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 15, 0, Math.PI * 2);
        ctx.stroke();
      }
      pushHit(cx - slotW / 2, 52, slotW, 38, 'ambient-swatch', sw);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(RX + RW - 24, 54, 24, 34, 6);
    ctx.fill();
    ctx.fillStyle = scrollIdx < maxScroll ? '#ffffff' : '#586780';
    ctx.fillText('▶', RX + RW - 12, 75);
    pushHit(RX + RW - 24, 54, 24, 34, 'ambient-scroll', 2);

    // Full-Spectrum Clickable Hue Gradient Strip
    const hueY = 96;
    const hueGrad = ctx.createLinearGradient(RX, 0, RX + RW, 0);
    ['#ff1a1a', '#ffd000', '#1ce64a', '#00e1ff', '#1c69d4', '#8f2bff', '#ff2ba6', '#ff1a1a'].forEach(
      (stopCol, i, arr) => hueGrad.addColorStop(i / (arr.length - 1), stopCol)
    );
    ctx.fillStyle = hueGrad;
    ctx.beginPath();
    ctx.roundRect(RX, hueY, RW, 20, 10);
    ctx.fill();
    const thumbX = RX + (activeHsv.h / 360) * RW;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(thumbX, hueY + 10, 8, 0, Math.PI * 2);
    ctx.stroke();
    pushHit(RX, hueY - 4, RW, 28, 'ambient-hue', { xStart: RX, width: RW });

    // BMW OS 8.5 Illuminated Trim Preview Card (inspired by reference BMW cockpit card)
    const cardY = 126;
    const cardH = 106;
    const cardBg = ctx.createLinearGradient(RX, cardY, RX + RW, cardY + cardH);
    cardBg.addColorStop(0, '#090e18');
    cardBg.addColorStop(1, '#101827');
    ctx.fillStyle = cardBg;
    ctx.beginPath();
    ctx.roundRect(RX, cardY, RW, cardH, 10);
    ctx.fill();

    if (resolved.enabled) {
      const glow = ctx.createRadialGradient(RX + RW * 0.52, cardY + 56, 8, RX + RW * 0.52, cardY + 56, 88);
      glow.addColorStop(0, `rgba(${activeRgb.r},${activeRgb.g},${activeRgb.b},${(0.45 * resolved.brightness).toFixed(2)})`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(RX, cardY, RW, cardH);

      // Angled OEM light blade silhouette
      ctx.strokeStyle = activeHex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(RX + 22, cardY + 76);
      ctx.lineTo(RX + RW - 24, cardY + 26);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.fillStyle = '#c4d4ec';
    ctx.font = '700 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(resolved.enabled ? `ACTIVE · ${activeHex.toUpperCase()}` : 'AMBIENT OFF', RX + 12, cardY + cardH - 12);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#7f95b5';
    ctx.fillText(`RGB ${activeRgb.r},${activeRgb.g},${activeRgb.b}`, RX + RW - 12, cardY + cardH - 12);
  }
}

/**
 * Creates the full cockpit texture controller (static textures + dynamic Curved Display & HUD updater).
 */
export function createCockpitDisplayTextures() {
  const curvedCanvas = document.createElement('canvas');
  curvedCanvas.width = 1024;
  curvedCanvas.height = 256;
  const curvedCtx = curvedCanvas.getContext('2d');

  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = 512;
  hudCanvas.height = 256;
  const hudCtx = hudCanvas.getContext('2d');

  const curvedDisplayMap = finalizeCanvasTexture(curvedCanvas, 2);
  const hudMap = finalizeCanvasTexture(hudCanvas, 2);
  const consoleDeckMap = createConsoleDeckTexture();
  const rearClimateMap = createRearClimateTexture();
  const m5HeadrestMap = createM5HeadrestBadgeTexture();

  const hitRegions = [];
  const uiState = {
    ambientScrollIdx: 0,
    ambientZoneIndex: 0,
  };
  let lastRenderKey = '';

  function updateLiveDisplays(sim, customization, force = false) {
    const live = sim?.liveRef?.current;
    const liveRpm = live ? live.rpm : sim.rpm;
    const liveSpeed = live ? Math.round(live.speedKmh) : sim.speedKmh;
    const liveGearNum = live ? live.gearNum : sim.gearNum;
    const curTrack =
      sim.activePlaylistTracks?.[sim.music.trackIndex % (sim.activePlaylistTracks?.length || 1)];
    const amb = customization?.ambientSettings;
    const ambZones = amb?.zones;
    const renderKey = [
      sim.engineOn ? 1 : 0,
      sim.engineStarting ? 1 : 0,
      liveSpeed,
      Math.round((liveRpm || 0) / 50),
      sim.gear,
      liveGearNum,
      sim.driveMode,
      sim.headlightMode,
      sim.indicator,
      sim.indicatorBlinkOn ? 1 : 0,
      sim.braking ? 1 : 0,
      sim.boostActive ? Math.ceil(sim.boostTimer || 0) : 0,
      sim.batterySoc,
      sim.wipersOn ? 1 : 0,
      sim.interiorDomeLight ? 1 : 0,
      sim.doors?.lf ? 1 : 0,
      sim.doors?.rf ? 1 : 0,
      sim.doors?.lr ? 1 : 0,
      sim.doors?.rr ? 1 : 0,
      sim.infotainmentTab,
      sim.music.isPlaying ? 1 : 0,
      sim.music.playlistId,
      curTrack?.id || '',
      Math.round(sim.music.progress || 0),
      sim.music.shuffle ? 1 : 0,
      sim.music.repeat,
      sim.musicError || '',
      sim.spotify?.activeSource || 'local',
      sim.spotify?.authStatus || 'disconnected',
      sim.spotify?.deviceStatus || 'idle',
      sim.spotify?.playback?.isPlaying ? 1 : 0,
      sim.spotify?.playback?.currentTrack?.id || '',
      Math.round((sim.spotify?.playback?.positionMs || 0) / 1000),
      customization?.ambientLightingId || '',
      amb?.enabled ? 1 : 0,
      amb?.brightness ?? 1,
      amb?.globalHex || '',
      ambZones?.dashboard || '',
      ambZones?.frontDoors || '',
      ambZones?.console || '',
      uiState.ambientScrollIdx,
      uiState.ambientZoneIndex,
    ].join('|');

    if (!force && renderKey === lastRenderKey) return;
    lastRenderKey = renderKey;

    const drawSim = live
      ? { ...sim, rpm: liveRpm, speedKmh: liveSpeed, gearNum: liveGearNum }
      : sim;

    renderInstrumentCluster(curvedCtx, drawSim);
    // Seam divider
    curvedCtx.fillStyle = '#010204';
    curvedCtx.fillRect(482, 0, 12, 256);
    renderInfotainmentPanel(curvedCtx, drawSim, customization, hitRegions, uiState);
    curvedDisplayMap.needsUpdate = true;

    renderHudCanvas(hudCtx, drawSim);
    hudMap.needsUpdate = true;
  }

  /**
   * Translates a Three.js Raycaster `uv` hit on `Cockpit_CurvedDisplay` into live infotainment actions.
   */
  function handleDisplayClick(uv, sim, customization) {
    if (!uv) return false;
    for (const region of hitRegions) {
      if (uv.x >= region.uMin && uv.x <= region.uMax && uv.y >= region.vMin && uv.y <= region.vMax) {
        const curAmb = customization?.ambientSettings || DEFAULT_AMBIENT_SETTINGS;
        const activeZone = AMBIENT_ZONES[uiState.ambientZoneIndex % AMBIENT_ZONES.length];

        const applyAmbientHexFrom3D = (hex, presetId = 'custom-rgb') => {
          if (curAmb.syncZones !== false) {
            sim.onUpdateAmbient?.(
              {
                enabled: true,
                globalHex: hex,
                zones: {
                  dashboard: hex,
                  frontDoors: hex,
                  rearDoors: hex,
                  console: presetId === 'm-tri' ? '#e22718' : hex,
                  footwells: hex,
                },
              },
              presetId
            );
          } else {
            sim.onUpdateAmbient?.(
              {
                enabled: true,
                zones: {
                  ...curAmb.zones,
                  [activeZone.id]: hex,
                },
              },
              'custom-rgb'
            );
          }
        };

        switch (region.action) {
          case 'tab':
            sim.setInfotainmentTab(region.payload);
            return true;
          case 'music-toggle':
            sim.togglePlayMusic();
            return true;
          case 'next':
            sim.nextTrack(1);
            return true;
          case 'prev':
            sim.nextTrack(-1);
            return true;
          case 'shuffle':
            if (sim.spotify?.activeSource === 'spotify' && sim.spotify?.authStatus === 'connected') {
              sim.spotify.toggleShuffle();
            } else {
              sim.setMusic((p) => ({ ...p, shuffle: !p.shuffle }));
            }
            return true;
          case 'repeat':
            if (sim.spotify?.activeSource === 'spotify' && sim.spotify?.authStatus === 'connected') {
              sim.spotify.cycleRepeat();
            } else {
              sim.setMusic((p) => ({
                ...p,
                repeat: p.repeat === 'all' ? 'one' : p.repeat === 'one' ? 'off' : 'all',
              }));
            }
            return true;
          case 'playlist':
            sim.selectPlaylist(region.payload);
            return true;
          case 'cycle-playlist': {
            const allCats = [...MUSIC_PLAYLISTS, ...(sim.customPlaylists || [])];
            const i = allCats.findIndex((pl) => pl.id === sim.music.playlistId);
            const next = allCats[(i + 1) % allCats.length];
            sim.selectPlaylist(next.id);
            return true;
          }
          case 'open-spotify':
            openSpotifyExternal(buildSpotifyCategoryUrl(sim.music.playlistId) || SPOTIFY_WEB_PLAYER_URL);
            return true;
          case 'music-seek': {
            const uPx = uv.x * 1024;
            const frac = (uPx - region.payload.xStart) / region.payload.width;
            sim.seekMusic(frac);
            return true;
          }
          case 'toggle-door':
            sim.toggleDoor(region.payload);
            return true;
          case 'cycle-lights': {
            const order = ['off', 'parking', 'low', 'high'];
            const idx = (order.indexOf(sim.headlightMode) + 1) % order.length;
            sim.setHeadlightMode(order[idx]);
            return true;
          }
          case 'toggle-wipers':
            sim.setWipersOn((w) => !w);
            return true;
          case 'toggle-dome':
            sim.setInteriorDomeLight((d) => !d);
            return true;
          case 'drive-mode':
            sim.setDriveMode(region.payload);
            return true;
          case 'engine':
            sim.toggleEngine();
            return true;
          case 'boost':
            sim.activateBoost();
            return true;
          case 'ambient':
            sim.onSelectAmbientLighting?.(region.payload);
            return true;
          case 'ambient-toggle': {
            const nextEnabled = !(curAmb.enabled !== false && customization?.ambientLightingId !== 'off');
            sim.onUpdateAmbient?.(
              { enabled: nextEnabled },
              nextEnabled ? (customization?.ambientLightingId === 'off' ? 'm-tri' : customization?.ambientLightingId) : 'off'
            );
            return true;
          }
          case 'ambient-sync-toggle': {
            const nextSync = curAmb.syncZones === false;
            if (nextSync) {
              const curHex = normalizeHexColor(
                curAmb.zones?.[activeZone.id] || curAmb.globalHex || '#1c69d4'
              );
              const isM = customization?.ambientLightingId === 'm-tri';
              sim.onUpdateAmbient?.({
                syncZones: true,
                globalHex: curHex,
                zones: {
                  dashboard: curHex,
                  frontDoors: curHex,
                  rearDoors: curHex,
                  console: isM ? '#e22718' : curHex,
                  footwells: curHex,
                },
              });
            } else {
              sim.onUpdateAmbient?.({ syncZones: false });
            }
            return true;
          }
          case 'ambient-zone-cycle':
            uiState.ambientZoneIndex = (uiState.ambientZoneIndex + 1) % AMBIENT_ZONES.length;
            if (curAmb.syncZones !== false) {
              sim.onUpdateAmbient?.({ syncZones: false });
            }
            updateLiveDisplays(sim, customization, true);
            return true;
          case 'ambient-brightness-step': {
            const nextB = Math.max(0.1, Math.min(1.0, Number((curAmb.brightness ?? 0.82) + region.payload)));
            sim.onUpdateAmbient?.({ brightness: Number(nextB.toFixed(2)) });
            return true;
          }
          case 'ambient-brightness-set': {
            const uPx = uv.x * 1024;
            const frac = Math.max(0.1, Math.min(1.0, (uPx - region.payload.xStart) / region.payload.width));
            sim.onUpdateAmbient?.({ brightness: Number(frac.toFixed(2)) });
            return true;
          }
          case 'ambient-scroll': {
            const maxScroll = Math.max(0, AMBIENT_SPECTRUM_SWATCHES.length - 5);
            uiState.ambientScrollIdx = Math.max(0, Math.min(maxScroll, uiState.ambientScrollIdx + region.payload));
            updateLiveDisplays(sim, customization, true);
            return true;
          }
          case 'ambient-swatch': {
            const sw = region.payload;
            const presetId =
              sw.id === 'm-tri'
                ? 'm-tri'
                : AMBIENT_LIGHT_PRESETS.find((p) => p.id !== 'm-tri' && p.primaryHex === sw.hex)?.id ||
                  'custom-rgb';
            applyAmbientHexFrom3D(sw.hex, curAmb.syncZones !== false ? presetId : 'custom-rgb');
            return true;
          }
          case 'ambient-hue': {
            const uPx = uv.x * 1024;
            const frac = Math.max(0, Math.min(1, (uPx - region.payload.xStart) / region.payload.width));
            const { r, g, b } = hsvToRgb(frac * 360, 0.94, 0.98);
            applyAmbientHexFrom3D(rgbToHex(r, g, b), 'custom-rgb');
            return true;
          }
          case 'ambient-reset':
            sim.onUpdateAmbient?.(DEFAULT_AMBIENT_SETTINGS, 'motorsport-red');
            return true;
          case 'open-ambient-ui':
            sim.onOpenInfotainmentAmbient?.();
            return true;
          default:
            return false;
        }
      }
    }
    return false;
  }

  const allTextures = [
    curvedDisplayMap,
    consoleDeckMap,
    rearClimateMap,
    m5HeadrestMap,
    hudMap,
  ];

  return {
    curvedDisplayMap,
    consoleDeckMap,
    rearClimateMap,
    m5HeadrestMap,
    hudMap,
    allTextures,
    updateLiveDisplays,
    handleDisplayClick,
    dispose() {
      for (const tex of allTextures) {
        tex?.dispose();
      }
    },
  };
}
