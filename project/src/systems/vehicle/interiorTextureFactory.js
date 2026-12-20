import * as THREE from 'three';

function hash2D(x, y, seed = 13.7) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeCanvasPair(size = 256) {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  return { colorCanvas, roughCanvas, normalCanvas };
}

function heightFieldToNormalImage(heightField, size, strength, ctx) {
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const yPrev = (y - 1 + size) % size;
    const yNext = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xPrev = (x - 1 + size) % size;
      const xNext = (x + 1) % size;
      const idx = y * size + x;
      const dx = (heightField[y * size + xNext] - heightField[y * size + xPrev]) * strength;
      const dy = (heightField[yNext * size + x] - heightField[yPrev * size + x]) * strength;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const p = idx * 4;
      img.data[p] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      img.data[p + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      img.data[p + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function toTexture(canvas, { srgb = false, repeatX = 1, repeatY = 1, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates fine Merino automotive leather grain PBR maps (neutral greyscale albedo
 * so `material.color` controls upholstery hue accurately, plus tangent normal & roughness).
 */
function createLeatherTextureSet(repeat = 4) {
  const size = 256;
  const { colorCanvas, roughCanvas, normalCanvas } = makeCanvasPair(size);
  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const nCtx = normalCanvas.getContext('2d');
  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  // Voronoi-style leather pebble cells
  const cellCount = 24;
  const pts = [];
  for (let cy = 0; cy < cellCount; cy++) {
    for (let cx = 0; cx < cellCount; cx++) {
      pts.push({
        x: cx + 0.18 + hash2D(cx, cy, 1.1) * 0.64,
        y: cy + 0.18 + hash2D(cx, cy, 2.3) * 0.64,
      });
    }
  }

  for (let y = 0; y < size; y++) {
    const gy = (y / size) * cellCount;
    const cy0 = Math.floor(gy);
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * cellCount;
      const cx0 = Math.floor(gx);

      let d1 = 99;
      let d2 = 99;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const wcx = ((cx0 + ox) % cellCount + cellCount) % cellCount;
          const wcy = ((cy0 + oy) % cellCount + cellCount) % cellCount;
          const pt = pts[wcy * cellCount + wcx];
          const px = pt.x + (cx0 + ox - wcx);
          const py = pt.y + (cy0 + oy - wcy);
          const dist = Math.hypot(gx - px, gy - py);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }

      const crease = Math.min(1, (d2 - d1) * 2.1);
      const grain = Math.pow(crease, 0.55) * 0.85 + hash2D(x, y, 7.2) * 0.15;
      const idx = y * size + x;
      height[idx] = grain;

      const p = idx * 4;
      const lum = Math.round(218 + grain * 34);
      cImg.data[p] = lum;
      cImg.data[p + 1] = lum;
      cImg.data[p + 2] = lum;
      cImg.data[p + 3] = 255;

      // Satin leather roughness: crowns smoother (~0.52), creases rougher (~0.84)
      const rVal = Math.round((0.84 - crease * 0.32) * 255);
      rImg.data[p] = rVal;
      rImg.data[p + 1] = rVal;
      rImg.data[p + 2] = rVal;
      rImg.data[p + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  heightFieldToNormalImage(height, size, 1.35, nCtx);

  return {
    map: toTexture(colorCanvas, { srgb: true, repeatX: repeat, repeatY: repeat }),
    normalMap: toTexture(normalCanvas, { srgb: false, repeatX: repeat, repeatY: repeat }),
    roughnessMap: toTexture(roughCanvas, { srgb: false, repeatX: repeat, repeatY: repeat }),
  };
}

/**
 * Generates perforated Merino seat-center texture (dark micro-perforation holes + grain).
 */
function createPerforatedLeatherTextureSet(repeat = 2.6) {
  const size = 256;
  const { colorCanvas, roughCanvas, normalCanvas } = makeCanvasPair(size);
  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const nCtx = normalCanvas.getContext('2d');
  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const pitch = 16; // 16x16 holes per tile
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p = idx * 4;

      const row = Math.floor(y / pitch);
      const sx = (x + (row % 2) * (pitch * 0.5)) % pitch;
      const sy = y % pitch;
      const dist = Math.hypot(sx - pitch * 0.5, sy - pitch * 0.5);
      const holeMask = dist < 2.2 ? 0 : Math.min(1, (dist - 2.2) / 1.4);

      const microGrain = 0.88 + hash2D(x, y, 4.9) * 0.12;
      const h = (0.18 + 0.82 * holeMask) * microGrain;
      height[idx] = h;

      const lum = Math.round((42 + 206 * holeMask) * microGrain);
      cImg.data[p] = lum;
      cImg.data[p + 1] = lum;
      cImg.data[p + 2] = lum;
      cImg.data[p + 3] = 255;

      const rVal = Math.round((0.92 - holeMask * 0.34) * 255);
      rImg.data[p] = rVal;
      rImg.data[p + 1] = rVal;
      rImg.data[p + 2] = rVal;
      rImg.data[p + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  heightFieldToNormalImage(height, size, 1.8, nCtx);

  return {
    map: toTexture(colorCanvas, { srgb: true, repeatX: repeat, repeatY: repeat }),
    normalMap: toTexture(normalCanvas, { srgb: false, repeatX: repeat, repeatY: repeat }),
    roughnessMap: toTexture(roughCanvas, { srgb: false, repeatX: repeat, repeatY: repeat }),
  };
}

/**
 * Generates brushed dark aluminium / titanium grain for trim, dials, vents & paddles.
 */
function createBrushedMetalTextureSet(repeat = 3) {
  const size = 256;
  const { colorCanvas, roughCanvas, normalCanvas } = makeCanvasPair(size);
  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const nCtx = normalCanvas.getContext('2d');
  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const streak = 0.72 + hash2D(0, y, 11.3) * 0.28;
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p = idx * 4;
      const micro = 0.92 + hash2D(x * 0.25, y, 5.1) * 0.08;
      const v = streak * micro;
      height[idx] = v;

      const lum = Math.round(190 + v * 60);
      cImg.data[p] = lum;
      cImg.data[p + 1] = lum;
      cImg.data[p + 2] = Math.min(255, lum + 3);
      cImg.data[p + 3] = 255;

      const rVal = Math.round((0.24 + (1 - v) * 0.22) * 255);
      rImg.data[p] = rVal;
      rImg.data[p + 1] = rVal;
      rImg.data[p + 2] = rVal;
      rImg.data[p + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  heightFieldToNormalImage(height, size, 0.9, nCtx);

  return {
    map: toTexture(colorCanvas, { srgb: true, repeatX: repeat, repeatY: repeat }),
    normalMap: toTexture(normalCanvas, { srgb: false, repeatX: repeat, repeatY: repeat }),
    roughnessMap: toTexture(roughCanvas, { srgb: false, repeatX: repeat, repeatY: repeat }),
  };
}

/**
 * Generates dark woven velour carpet & soft Alcantara textures.
 */
function createFabricTextureSet({ repeat = 6, baseLum = 185, contrast = 55, normalStrength = 1.4 }) {
  const size = 256;
  const { colorCanvas, roughCanvas, normalCanvas } = makeCanvasPair(size);
  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const nCtx = normalCanvas.getContext('2d');
  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p = idx * 4;
      const weave = 0.5 + 0.5 * Math.sin(x * 1.57) * Math.sin(y * 1.57);
      const fuzz = hash2D(x, y, 21.7);
      const h = weave * 0.45 + fuzz * 0.55;
      height[idx] = h;

      const lum = Math.min(255, Math.round(baseLum + h * contrast));
      cImg.data[p] = lum;
      cImg.data[p + 1] = lum;
      cImg.data[p + 2] = lum;
      cImg.data[p + 3] = 255;

      const rVal = Math.round((0.86 + (1 - h) * 0.12) * 255);
      rImg.data[p] = rVal;
      rImg.data[p + 1] = rVal;
      rImg.data[p + 2] = rVal;
      rImg.data[p + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  heightFieldToNormalImage(height, size, normalStrength, nCtx);

  return {
    map: toTexture(colorCanvas, { srgb: true, repeatX: repeat, repeatY: repeat }),
    normalMap: toTexture(normalCanvas, { srgb: false, repeatX: repeat, repeatY: repeat }),
    roughnessMap: toTexture(roughCanvas, { srgb: false, repeatX: repeat, repeatY: repeat }),
  };
}

/**
 * Generates diagonal twill seatbelt webbing with subtle BMW M tricolour edge piping.
 */
function createSeatBeltTextureSet() {
  const size = 256;
  const { colorCanvas, roughCanvas, normalCanvas } = makeCanvasPair(size);
  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const nCtx = normalCanvas.getContext('2d');
  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p = idx * 4;
      const u = x / size;
      const diag = ((x + y) % 16) / 16;
      const rib = 0.72 + 0.28 * Math.sin(diag * Math.PI * 2);
      height[idx] = rib;

      // Clean M stitching edge bands near outer borders
      let r = Math.round(180 + rib * 60);
      let g = r;
      let b = r;
      if (u > 0.06 && u < 0.095) {
        r = 40;
        g = 128;
        b = 235;
      } else if (u >= 0.095 && u < 0.13) {
        r = 25;
        g = 62;
        b = 165;
      } else if (u >= 0.13 && u < 0.165) {
        r = 225;
        g = 38;
        b = 34;
      }

      cImg.data[p] = r;
      cImg.data[p + 1] = g;
      cImg.data[p + 2] = b;
      cImg.data[p + 3] = 255;

      const rVal = Math.round((0.72 - rib * 0.16) * 255);
      rImg.data[p] = rVal;
      rImg.data[p + 1] = rVal;
      rImg.data[p + 2] = rVal;
      rImg.data[p + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  heightFieldToNormalImage(height, size, 1.15, nCtx);

  return {
    map: toTexture(colorCanvas, { srgb: true, repeatX: 1, repeatY: 3 }),
    normalMap: toTexture(normalCanvas, { srgb: false, repeatX: 1, repeatY: 3 }),
    roughnessMap: toTexture(roughCanvas, { srgb: false, repeatX: 1, repeatY: 3 }),
  };
}

/**
 * Generates all interior PBR textures for the BMW M5 G90 cabin.
 */
export function createInteriorTextureSets() {
  const leather = createLeatherTextureSet(4.5);
  const perforatedLeather = createPerforatedLeatherTextureSet(1.6);
  const brushedMetal = createBrushedMetalTextureSet(3);
  const carpet = createFabricTextureSet({ repeat: 7, baseLum: 168, contrast: 72, normalStrength: 1.55 });
  const alcantara = createFabricTextureSet({ repeat: 5.5, baseLum: 192, contrast: 48, normalStrength: 0.95 });
  const seatBelt = createSeatBeltTextureSet();

  const allTextures = [
    leather.map,
    leather.normalMap,
    leather.roughnessMap,
    perforatedLeather.map,
    perforatedLeather.normalMap,
    perforatedLeather.roughnessMap,
    brushedMetal.map,
    brushedMetal.normalMap,
    brushedMetal.roughnessMap,
    carpet.map,
    carpet.normalMap,
    carpet.roughnessMap,
    alcantara.map,
    alcantara.normalMap,
    alcantara.roughnessMap,
    seatBelt.map,
    seatBelt.normalMap,
    seatBelt.roughnessMap,
  ];

  return {
    leather,
    perforatedLeather,
    brushedMetal,
    carpet,
    alcantara,
    seatBelt,
    allTextures,
    dispose() {
      for (const tex of allTextures) {
        tex?.dispose();
      }
    },
  };
}
