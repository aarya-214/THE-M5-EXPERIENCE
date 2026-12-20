import * as THREE from 'three';

/**
 * Generates a high-resolution (1024x1024) BMW badge & M-stripe atlas matching
 * the exact UV layout of Badge_Geo_lodA and Badge_Geo_lodA.001 in bmw_m5_g90_2024.glb:
 * - Center circle (0.5, 0.5, r=0.467): Authentic BMW roundel (chrome rim, black ring,
 *   BMW lettering B-M-W left-to-right, silver inner ring/crosshairs, blue & white quarters)
 * - Outer field: Polished chrome silver for roundel bezels
 * - Corner UV patches (flipY=true):
 *     Top-Left     (u<0.16, v>0.84) -> BMW M Light Blue (#009ADA)
 *     Top-Right    (u>0.84, v>0.84) -> BMW M Dark Blue / Violet (#172973)
 *     Bottom-Right (u>0.84, v<0.16) -> BMW M Red (#E22718)
 */
export function createBadgeAtlasTextures() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // 1. Base polished chrome/silver fill (used by roundel outer bezels)
  ctx.fillStyle = '#d4dbe4';
  ctx.fillRect(0, 0, size, size);

  // 2. BMW M Tri-Colour stripe corner blocks (isolated from the center circle)
  const cornerPad = Math.round(size * 0.16);
  ctx.fillStyle = '#009ada';
  ctx.fillRect(0, 0, cornerPad, cornerPad);

  ctx.fillStyle = '#172973';
  ctx.fillRect(size - cornerPad, 0, cornerPad, cornerPad);

  ctx.fillStyle = '#e22718';
  ctx.fillRect(size - cornerPad, size - cornerPad, cornerPad, cornerPad);

  // 3. BMW Roundel centered at (512, 512)
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 478;
  const blackR = 452;
  const innerRimR = 304;
  const coreR = 290;

  // Outer metallic chrome bezel
  const rimGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
  rimGrad.addColorStop(0, '#f2f5f8');
  rimGrad.addColorStop(0.5, '#b6bec9');
  rimGrad.addColorStop(1, '#e6ebf2');
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fillStyle = rimGrad;
  ctx.fill();

  // Glossy black outer ring
  ctx.beginPath();
  ctx.arc(cx, cy, blackR, 0, Math.PI * 2);
  ctx.fillStyle = '#0a0c10';
  ctx.fill();

  // Inner white/silver border ring
  ctx.beginPath();
  ctx.arc(cx, cy, innerRimR, 0, Math.PI * 2);
  ctx.fillStyle = '#edf1f7';
  ctx.fill();

  // Quartered Blue & White center (Top-Left Blue, Top-Right White, Bottom-Left White, Bottom-Right Blue)
  const drawQuadrant = (startAngle, endAngle, fill) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, coreR, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };

  drawQuadrant(Math.PI, Math.PI * 1.5, '#008ad6');
  drawQuadrant(Math.PI * 1.5, Math.PI * 2, '#f8fafd');
  drawQuadrant(Math.PI * 0.5, Math.PI, '#f8fafd');
  drawQuadrant(0, Math.PI * 0.5, '#008ad6');

  // Crisp silver/white crosshair dividers between quadrants
  ctx.strokeStyle = '#edf1f7';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(cx - coreR, cy);
  ctx.lineTo(cx + coreR, cy);
  ctx.moveTo(cx, cy - coreR);
  ctx.lineTo(cx, cy + coreR);
  ctx.stroke();

  // Bold "B M W" lettering along the upper black ring (B left, M top, W right)
  const textRadius = (blackR + innerRimR) / 2;
  ctx.fillStyle = '#f4f7fb';
  ctx.font = '700 84px "Segoe UI", Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const letters = [
    { char: 'B', angle: -0.66 },
    { char: 'M', angle: 0 },
    { char: 'W', angle: 0.66 },
  ];
  for (const { char, angle } of letters) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.translate(0, -textRadius);
    ctx.fillText(char, 0, 2);
    ctx.restore();
  }

  // Both front bonnet (Badge_Geo_lodA.001) and rear boot (Badge_Geo_lodA) already map
  // screen-left to u~0.03 and screen-right to u~0.97; no horizontal flip needed.
  const standardTexture = new THREE.CanvasTexture(canvas);
  standardTexture.colorSpace = THREE.SRGBColorSpace;
  standardTexture.flipY = true;
  standardTexture.anisotropy = 4;
  standardTexture.needsUpdate = true;

  return {
    standardTexture,
    dispose() {
      standardTexture.dispose();
    },
  };
}
