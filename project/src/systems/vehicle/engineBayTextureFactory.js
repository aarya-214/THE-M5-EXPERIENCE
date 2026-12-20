import * as THREE from 'three';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function finalizeTexture(canvas, { repeat = [1, 1], srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function seededNoise(x, y, seed = 1337) {
  let n = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + seed, 1274126177);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Generates high-detail photorealistic PBR surface maps & OEM decals for the BMW M5 G90 S68 engine bay:
 * - Diagonal 2x2 carbon twill + bump heightmap
 * - Injection-molded PA66-GF30 pebble plastic color, bump & roughness variation maps
 * - Sand-cast aluminum/magnesium micro-pitting bump & roughness maps
 * - Woven metallic crossover thermal sleeve & ribbed wiring conduit maps
 * - Crisp BMW M Power emblem plaque, oil cap, coolant pressure cap & M Hybrid caution decal
 */
export function createEngineBayTextures() {
  if (typeof document === 'undefined') return null;

  // 1. Diagonal 2x2 Carbon Twill + Bump Map for Engine Cover Center Insert
  const weave = makeCanvas(256, 256);
  const weaveBump = makeCanvas(256, 256);
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 8) {
      const band = ((x + y) / 8) % 4;
      const diag = band < 2;
      weave.ctx.fillStyle = diag ? '#252a33' : '#13161b';
      weave.ctx.fillRect(x, y, 8, 8);
      weave.ctx.fillStyle = diag ? '#313742' : '#1b1f27';
      weave.ctx.fillRect(x + 1, y + 1, 6, 4);

      weaveBump.ctx.fillStyle = diag ? '#b8b8b8' : '#707070';
      weaveBump.ctx.fillRect(x, y, 8, 8);
    }
  }
  const compositeWeaveMap = finalizeTexture(weave.canvas, { repeat: [5, 5], srgb: true });
  const compositeBumpMap = finalizeTexture(weaveBump.canvas, { repeat: [5, 5], srgb: false });

  // 2. Injection-Molded PA66-GF30 Pebble Grain Plastic Maps (Color, Bump, Roughness)
  const paCol = makeCanvas(256, 256);
  const paBump = makeCanvas(256, 256);
  const paRough = makeCanvas(256, 256);
  const paColImg = paCol.ctx.createImageData(256, 256);
  const paBumpImg = paBump.ctx.createImageData(256, 256);
  const paRoughImg = paRough.ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const idx = (y * 256 + x) * 4;
      const g1 = seededNoise(x, y, 17);
      const g2 = seededNoise(x >> 1, y >> 1, 91);
      const cell = g1 * 0.55 + g2 * 0.45;
      const colV = Math.round(24 + cell * 11);
      paColImg.data[idx] = colV;
      paColImg.data[idx + 1] = colV + 2;
      paColImg.data[idx + 2] = colV + 5;
      paColImg.data[idx + 3] = 255;

      const bV = Math.round(95 + cell * 115);
      paBumpImg.data[idx] = bV;
      paBumpImg.data[idx + 1] = bV;
      paBumpImg.data[idx + 2] = bV;
      paBumpImg.data[idx + 3] = 255;

      // Pebble peaks slightly shinier (lower roughness), valleys matte
      const rV = Math.round(138 + (1 - cell) * 62);
      paRoughImg.data[idx] = rV;
      paRoughImg.data[idx + 1] = rV;
      paRoughImg.data[idx + 2] = rV;
      paRoughImg.data[idx + 3] = 255;
    }
  }
  paCol.ctx.putImageData(paColImg, 0, 0);
  paBump.ctx.putImageData(paBumpImg, 0, 0);
  paRough.ctx.putImageData(paRoughImg, 0, 0);
  const pa66GrainMap = finalizeTexture(paCol.canvas, { repeat: [6, 6], srgb: true });
  const pa66BumpMap = finalizeTexture(paBump.canvas, { repeat: [6, 6], srgb: false });
  const pa66RoughMap = finalizeTexture(paRough.canvas, { repeat: [6, 6], srgb: false });

  // 3. Sand-Cast Aluminum & Magnesium Micro-Pitting Maps
  const castBump = makeCanvas(256, 256);
  const castRough = makeCanvas(256, 256);
  const cbImg = castBump.ctx.createImageData(256, 256);
  const crImg = castRough.ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const idx = (y * 256 + x) * 4;
      const micro = seededNoise(x, y, 409) * 0.65 + seededNoise(x >> 2, y >> 2, 701) * 0.35;
      const bv = Math.round(100 + micro * 110);
      cbImg.data[idx] = bv;
      cbImg.data[idx + 1] = bv;
      cbImg.data[idx + 2] = bv;
      cbImg.data[idx + 3] = 255;

      const rv = Math.round(88 + (1 - micro) * 58);
      crImg.data[idx] = rv;
      crImg.data[idx + 1] = rv;
      crImg.data[idx + 2] = rv;
      crImg.data[idx + 3] = 255;
    }
  }
  castBump.ctx.putImageData(cbImg, 0, 0);
  castRough.ctx.putImageData(crImg, 0, 0);
  const castMetalBumpMap = finalizeTexture(castBump.canvas, { repeat: [4, 4], srgb: false });
  const castMetalRoughMap = finalizeTexture(castRough.canvas, { repeat: [4, 4], srgb: false });

  // 4. Braided Metallic Thermal Crossover Sleeve
  const braid = makeCanvas(128, 128);
  const braidBump = makeCanvas(128, 128);
  braid.ctx.fillStyle = '#7e8694';
  braid.ctx.fillRect(0, 0, 128, 128);
  braidBump.ctx.fillStyle = '#686868';
  braidBump.ctx.fillRect(0, 0, 128, 128);
  for (let i = -128; i < 256; i += 10) {
    braid.ctx.strokeStyle = '#aeb6c4';
    braid.ctx.lineWidth = 4;
    braid.ctx.beginPath();
    braid.ctx.moveTo(i, 0);
    braid.ctx.lineTo(i + 128, 128);
    braid.ctx.stroke();

    braid.ctx.strokeStyle = '#585f6b';
    braid.ctx.lineWidth = 3;
    braid.ctx.beginPath();
    braid.ctx.moveTo(i + 128, 0);
    braid.ctx.lineTo(i, 128);
    braid.ctx.stroke();

    braidBump.ctx.strokeStyle = '#e0e0e0';
    braidBump.ctx.lineWidth = 4;
    braidBump.ctx.beginPath();
    braidBump.ctx.moveTo(i, 0);
    braidBump.ctx.lineTo(i + 128, 128);
    braidBump.ctx.stroke();
  }
  const braidedSleeveMap = finalizeTexture(braid.canvas, { repeat: [4, 3], srgb: true });
  const braidedSleeveBumpMap = finalizeTexture(braidBump.canvas, { repeat: [4, 3], srgb: false });

  // 5. Corrugated Conduit Ribbing for Wiring Looms
  const conduit = makeCanvas(128, 128);
  for (let x = 0; x < 128; x += 8) {
    conduit.ctx.fillStyle = x % 16 === 0 ? '#e8e8e8' : '#303030';
    conduit.ctx.fillRect(x, 0, 5, 128);
  }
  const corrugatedConduitBumpMap = finalizeTexture(conduit.canvas, { repeat: [14, 1], srgb: false });

  // 6. Crisp "BMW M Power" + M Tricolor Center Plaque (matching G90 photo styling)
  const plaque = makeCanvas(512, 256);
  const pCtx = plaque.ctx;
  pCtx.fillStyle = '#14171c';
  pCtx.fillRect(0, 0, 512, 256);
  // Subtle micro carbon sheen behind plaque
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 512; x += 8) {
      if (((x + y) / 8) % 2 === 0) {
        pCtx.fillStyle = '#1c2028';
        pCtx.fillRect(x, y, 4, 4);
      }
    }
  }
  pCtx.strokeStyle = '#2f3540';
  pCtx.lineWidth = 4;
  pCtx.strokeRect(8, 8, 496, 240);

  pCtx.textAlign = 'center';
  pCtx.textBaseline = 'middle';
  pCtx.fillStyle = '#07080a';
  pCtx.font = '800 44px "Segoe UI", Arial, sans-serif';
  pCtx.fillText('BMW M Power', 258, 88);
  pCtx.fillStyle = '#cbd3df';
  pCtx.fillText('BMW M Power', 256, 86);

  const stripeW = 24;
  const stripeH = 54;
  pCtx.save();
  pCtx.translate(164, 146);
  pCtx.transform(1, 0, -0.34, 1, 0, 0);
  ['#0088d6', '#152e7a', '#dc1f26'].forEach((hex, idx) => {
    pCtx.fillStyle = hex;
    pCtx.fillRect(idx * (stripeW + 4), 0, stripeW, stripeH);
  });
  pCtx.restore();

  pCtx.fillStyle = '#e5eaf2';
  pCtx.font = '800 italic 62px "Segoe UI", Arial, sans-serif';
  pCtx.textAlign = 'left';
  pCtx.fillText('M', 258, 175);

  const enginePlaqueMap = finalizeTexture(plaque.canvas, { srgb: true });
  enginePlaqueMap.wrapS = THREE.ClampToEdgeWrapping;
  enginePlaqueMap.wrapT = THREE.ClampToEdgeWrapping;

  // 7. Aluminum Radiator Condenser Cooling Core
  const rad = makeCanvas(256, 256);
  rad.ctx.fillStyle = '#1b1f25';
  rad.ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 5) {
    rad.ctx.fillStyle = y % 10 === 0 ? '#697280' : '#3a414c';
    rad.ctx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 22) {
    rad.ctx.fillStyle = '#101216';
    rad.ctx.fillRect(x, 0, 3, 256);
  }
  const radiatorFinMap = finalizeTexture(rad.canvas, { repeat: [7, 4], srgb: true });

  // 8. Quilted Aluminum Acoustic Heat-Shield Wrap
  const foil = makeCanvas(128, 128);
  foil.ctx.fillStyle = '#68707c';
  foil.ctx.fillRect(0, 0, 128, 128);
  for (let y = 4; y < 128; y += 10) {
    for (let x = 4; x < 128; x += 10) {
      foil.ctx.fillStyle = '#9ca5b2';
      foil.ctx.beginPath();
      foil.ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      foil.ctx.fill();
      foil.ctx.fillStyle = '#434952';
      foil.ctx.beginPath();
      foil.ctx.arc(x + 1, y + 1, 2, 0, Math.PI * 2);
      foil.ctx.fill();
    }
  }
  const heatshieldMap = finalizeTexture(foil.canvas, { repeat: [4, 2], srgb: true });

  // 9. BMW Oil Filler Cap Graphic
  const oil = makeCanvas(256, 256);
  const oCtx = oil.ctx;
  oCtx.fillStyle = '#171a1f';
  oCtx.fillRect(0, 0, 256, 256);
  oCtx.strokeStyle = '#7e8694';
  oCtx.lineWidth = 6;
  oCtx.beginPath();
  oCtx.arc(128, 128, 106, 0, Math.PI * 2);
  oCtx.stroke();
  oCtx.fillStyle = '#dde2eb';
  oCtx.font = '700 24px "Segoe UI", Arial, sans-serif';
  oCtx.textAlign = 'center';
  oCtx.fillText('BMW TWINPOWER', 128, 92);
  oCtx.fillStyle = '#f59e0b';
  oCtx.font = '700 22px "Segoe UI", Arial, sans-serif';
  oCtx.fillText('ENGINE OIL', 128, 134);
  oCtx.fillStyle = '#a2aab8';
  oCtx.font = '600 19px "Segoe UI", Arial, sans-serif';
  oCtx.fillText('SAE 0W-30', 128, 172);
  const oilCapMap = finalizeTexture(oil.canvas, { srgb: true });
  oilCapMap.wrapS = THREE.ClampToEdgeWrapping;
  oilCapMap.wrapT = THREE.ClampToEdgeWrapping;

  // 10. Fluted Coolant Expansion Pressure Cap Graphic (140 kPa + warning icon)
  const cCap = makeCanvas(256, 256);
  const ccCtx = cCap.ctx;
  ccCtx.fillStyle = '#171a1f';
  ccCtx.fillRect(0, 0, 256, 256);
  ccCtx.strokeStyle = '#5c636e';
  ccCtx.lineWidth = 5;
  ccCtx.beginPath();
  ccCtx.arc(128, 128, 106, 0, Math.PI * 2);
  ccCtx.stroke();
  // Caution triangle
  ccCtx.fillStyle = '#facc15';
  ccCtx.beginPath();
  ccCtx.moveTo(128, 52);
  ccCtx.lineTo(176, 136);
  ccCtx.lineTo(80, 136);
  ccCtx.closePath();
  ccCtx.fill();
  ccCtx.fillStyle = '#111111';
  ccCtx.font = '900 44px Arial, sans-serif';
  ccCtx.textAlign = 'center';
  ccCtx.fillText('!', 128, 122);
  ccCtx.fillStyle = '#cbd2de';
  ccCtx.font = '700 24px "Segoe UI", Arial, sans-serif';
  ccCtx.fillText('140 kPa // MAX', 128, 180);
  const coolantCapMap = finalizeTexture(cCap.canvas, { srgb: true });
  coolantCapMap.wrapS = THREE.ClampToEdgeWrapping;
  coolantCapMap.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Slam Panel High-Voltage / Refrigerant OEM Warning Sticker
  const warn = makeCanvas(512, 160);
  const wCtx = warn.ctx;
  wCtx.fillStyle = '#14171c';
  wCtx.fillRect(0, 0, 512, 160);
  wCtx.strokeStyle = '#383e48';
  wCtx.lineWidth = 4;
  wCtx.strokeRect(4, 4, 504, 152);
  wCtx.fillStyle = '#facc15';
  wCtx.beginPath();
  wCtx.moveTo(70, 26);
  wCtx.lineTo(112, 118);
  wCtx.lineTo(28, 118);
  wCtx.closePath();
  wCtx.fill();
  wCtx.fillStyle = '#111111';
  wCtx.font = '900 48px Arial, sans-serif';
  wCtx.textAlign = 'center';
  wCtx.fillText('!', 70, 104);
  wCtx.textAlign = 'left';
  wCtx.fillStyle = '#e5e7eb';
  wCtx.font = '700 24px "Segoe UI", Arial, sans-serif';
  wCtx.fillText('BMW M HYBRID // S68B44T0', 138, 52);
  wCtx.fillStyle = '#facc15';
  wCtx.font = '600 20px "Segoe UI", Arial, sans-serif';
  wCtx.fillText('HIGH VOLTAGE — DO NOT OPEN ORANGE CONDUIT', 138, 92);
  wCtx.fillStyle = '#9ca3af';
  wCtx.font = '500 18px "Segoe UI", Arial, sans-serif';
  wCtx.fillText('R1234yf  0.54kg  //  BMW Group Munich', 138, 126);
  const cautionStickerMap = finalizeTexture(warn.canvas, { srgb: true });
  cautionStickerMap.wrapS = THREE.ClampToEdgeWrapping;
  cautionStickerMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    compositeWeaveMap,
    compositeBumpMap,
    pa66GrainMap,
    pa66BumpMap,
    pa66RoughMap,
    castMetalBumpMap,
    castMetalRoughMap,
    braidedSleeveMap,
    braidedSleeveBumpMap,
    corrugatedConduitBumpMap,
    enginePlaqueMap,
    radiatorFinMap,
    heatshieldMap,
    oilCapMap,
    coolantCapMap,
    cautionStickerMap,
    dispose() {
      compositeWeaveMap.dispose();
      compositeBumpMap.dispose();
      pa66GrainMap.dispose();
      pa66BumpMap.dispose();
      pa66RoughMap.dispose();
      castMetalBumpMap.dispose();
      castMetalRoughMap.dispose();
      braidedSleeveMap.dispose();
      braidedSleeveBumpMap.dispose();
      corrugatedConduitBumpMap.dispose();
      enginePlaqueMap.dispose();
      radiatorFinMap.dispose();
      heatshieldMap.dispose();
      oilCapMap.dispose();
      coolantCapMap.dispose();
      cautionStickerMap.dispose();
    },
  };
}
