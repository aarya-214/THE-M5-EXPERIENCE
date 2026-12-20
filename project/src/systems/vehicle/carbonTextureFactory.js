import * as THREE from 'three';

/**
 * Generates seamless 512x512 PBR textures (albedo map, tangent-space normalMap, roughnessMap)
 * representing an authentic automotive 2x2 twill carbon-fibre weave.
 * - Uses 8x8 twill cells per tile (64px per 4-tow twill period) with micro-filament striations
 *   along warp/weft directions and recessed tow crossings.
 * - Keeps VRAM footprint minimal (~3 MB total) for integrated GPUs.
 */
export function createCarbonWeaveTextures() {
  const size = 512;
  const cellsAcross = 8; // 8 twill periods -> 16 tow bands per axis (32px per tow)
  const period = size / cellsAcross; // 64px
  const towWidth = period / 4; // 16px per tow

  const heightField = new Float32Array(size * size);
  const isWarpField = new Uint8Array(size * size);

  // Simple deterministic hash for subtle micro-filament strand texture
  const strandNoise = (idx) => {
    const x = Math.sin(idx * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  };

  for (let y = 0; y < size; y++) {
    const towRow = Math.floor(y / towWidth);
    const ty = (y % towWidth) / towWidth; // 0..1 across row tow

    for (let x = 0; x < size; x++) {
      const towCol = Math.floor(x / towWidth);
      const tx = (x % towWidth) / towWidth; // 0..1 across col tow

      // 2x2 twill rule: shifts by 1 tow each row
      const phase = ((towCol - towRow) % 4 + 4) % 4;
      const isWarp = phase < 2;

      // Cross-section arch across the active tow width (tuck edges dip gently)
      const uAcross = isWarp ? tx : ty;
      const arch = Math.pow(Math.sin(Math.PI * uAcross), 0.55);

      // Gentle longitudinal undulation along the 2-cell over / 2-cell under span
      const uAlong = isWarp
        ? (((phase * towWidth + (y % towWidth)) / (2 * towWidth)))
        : (((((phase - 2) * towWidth) + (x % towWidth)) / (2 * towWidth)));
      const crown = 0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, Math.max(0, uAlong)));

      // Fine longitudinal carbon filaments along the tow axis
      const filamentPos = isWarp ? x : y;
      const filament = 0.88 + 0.12 * Math.sin(filamentPos * 1.45 + strandNoise(filamentPos) * 1.8);

      const h = arch * crown * filament;
      const idx = y * size + x;
      heightField[idx] = h;
      isWarpField[idx] = isWarp ? 1 : 0;
    }
  }

  // 1. Albedo (sRGB) + Roughness (Linear) canvases
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext('2d');
  const colorImg = colorCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d');
  const roughImg = roughCtx.createImageData(size, size);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const normalCtx = normalCanvas.getContext('2d');
  const normalImg = normalCtx.createImageData(size, size);

  const normalStrength = 2.6;

  for (let y = 0; y < size; y++) {
    const yPrev = (y - 1 + size) % size;
    const yNext = (y + 1) % size;

    for (let x = 0; x < size; x++) {
      const xPrev = (x - 1 + size) % size;
      const xNext = (x + 1) % size;
      const idx = y * size + x;
      const p = idx * 4;

      const h = heightField[idx];
      const isWarp = isWarpField[idx] === 1;

      // Subtle directional tone difference between warp and weft tows -> real twill depth
      const baseTone = isWarp ? 18 + h * 46 : 12 + h * 30;
      const v = Math.min(255, Math.max(0, Math.round(baseTone)));
      colorImg.data[p] = v;
      colorImg.data[p + 1] = Math.min(255, v + 1);
      colorImg.data[p + 2] = Math.min(255, v + 4);
      colorImg.data[p + 3] = 255;

      // Roughness map: warp crowns slightly glossier than weft & crevices
      const roughVal = isWarp ? 115 - h * 45 : 152 - h * 40;
      const rv = Math.min(255, Math.max(40, Math.round(roughVal)));
      roughImg.data[p] = rv;
      roughImg.data[p + 1] = rv;
      roughImg.data[p + 2] = rv;
      roughImg.data[p + 3] = 255;

      // Tangent-space normal via wrapped central differences
      const dX = (heightField[y * size + xNext] - heightField[y * size + xPrev]) * normalStrength;
      const dY = (heightField[yNext * size + x] - heightField[yPrev * size + x]) * normalStrength;
      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      normalImg.data[p] = Math.round((nx * 0.5 + 0.5) * 255);
      normalImg.data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalImg.data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalImg.data[p + 3] = 255;
    }
  }

  colorCtx.putImageData(colorImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  normalCtx.putImageData(normalImg, 0, 0);

  const configureTex = (tex, isSRGB, repeatX = 2.2, repeatY = 2.2) => {
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  // Bonnet set (calibrated for Hood 3's ~7.9 x 6.2 UV span)
  const map = configureTex(new THREE.CanvasTexture(colorCanvas), true, 2.2, 2.2);
  const normalMap = configureTex(new THREE.CanvasTexture(normalCanvas), false, 2.2, 2.2);
  const roughnessMap = configureTex(new THREE.CanvasTexture(roughCanvas), false, 2.2, 2.2);

  // Mirror cap set sharing the same generated canvases with finer repeat for Mirror covers' ~0.88 x 1.40 UV span
  const mirrorMap = configureTex(new THREE.CanvasTexture(colorCanvas), true, 5.2, 5.2);
  const mirrorNormalMap = configureTex(new THREE.CanvasTexture(normalCanvas), false, 5.2, 5.2);
  const mirrorRoughnessMap = configureTex(new THREE.CanvasTexture(roughCanvas), false, 5.2, 5.2);

  return {
    map,
    normalMap,
    roughnessMap,
    mirrorSet: {
      map: mirrorMap,
      normalMap: mirrorNormalMap,
      roughnessMap: mirrorRoughnessMap,
    },
    dispose() {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      mirrorMap.dispose();
      mirrorNormalMap.dispose();
      mirrorRoughnessMap.dispose();
    },
  };
}
