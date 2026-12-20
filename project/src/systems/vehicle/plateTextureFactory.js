import * as THREE from 'three';

/**
 * Generates a realistic 1024x256 physical automotive show-plate texture set
 * (sRGB albedo map + linear roughnessMap) displaying "THE M5 EXPERIENCE"
 * with brushed anodized texture, subtle beveled border, M tri-colour accent,
 * and embossed letter relief.
 */
export function createNumberPlateTextures() {
  const width = 1024;
  const height = 256;

  // 1. Albedo Canvas
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Satin anodized obsidian background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#181c24');
  bgGrad.addColorStop(0.5, '#101319');
  bgGrad.addColorStop(1, '#0b0d12');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal brushed-metal micro-grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
  for (let y = 0; y < height; y += 3) {
    ctx.fillRect(0, y, width, 1);
  }

  // Beveled metallic outer border highlight + inner recess shadow
  ctx.strokeStyle = 'rgba(215, 224, 238, 0.45)';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, width - 32, height - 32);

  // Left BMW M show-plate vertical accent band
  ctx.fillStyle = 'rgba(18, 24, 36, 0.92)';
  ctx.fillRect(18, 18, 84, height - 36);

  ctx.strokeStyle = 'rgba(215, 224, 238, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(102, 18);
  ctx.lineTo(102, height - 18);
  ctx.stroke();

  // Three crisp diagonal-styled M tri-colour bars inside the left band
  const barX = 40;
  const barY = 58;
  const barH = height - 116;
  const barW = 11;
  ctx.save();
  ctx.transform(1, 0, -0.18, 1, 22, 0);
  ctx.fillStyle = '#009ada';
  ctx.fillRect(barX, barY, barW, barH);
  ctx.fillStyle = '#172973';
  ctx.fillRect(barX + 15, barY, barW, barH);
  ctx.fillStyle = '#e22718';
  ctx.fillRect(barX + 30, barY, barW, barH);
  ctx.restore();

  // Helper to draw embossed, properly spaced "THE M5 EXPERIENCE" text
  const text = 'THE M5 EXPERIENCE';
  const fontSpec = '700 56px "Segoe UI", Arial, Helvetica, sans-serif';
  const letterSpacing = 4;
  const centerX = 102 + (width - 120) / 2;
  const centerY = height / 2 + 2;

  const drawPlateText = (targetCtx, fillStyle, offsetX = 0, offsetY = 0) => {
    targetCtx.font = fontSpec;
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillStyle = fillStyle;
    const chars = [...text];
    const widths = chars.map((ch) => targetCtx.measureText(ch).width);
    const totalWidth =
      widths.reduce((sum, w) => sum + w, 0) + letterSpacing * (chars.length - 1);
    let cursorX = centerX - totalWidth / 2 + offsetX;
    for (let i = 0; i < chars.length; i++) {
      const w = widths[i];
      targetCtx.fillText(chars[i], cursorX + w / 2, centerY + offsetY);
      cursorX += w + letterSpacing;
    }
  };

  // Subtle drop shadow + bright crisp letter face for physical embossed relief
  drawPlateText(ctx, 'rgba(0, 0, 0, 0.85)', 0, 3);
  drawPlateText(ctx, '#f2f5fa', 0, 0);

  // 2. Roughness Map Canvas (letters & border glossier than satin anodized base)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d');
  rCtx.fillStyle = '#787878'; // Satin base
  rCtx.fillRect(0, 0, width, height);
  rCtx.strokeStyle = '#383838';
  rCtx.lineWidth = 6;
  rCtx.strokeRect(10, 10, width - 20, height - 20);
  drawPlateText(rCtx, '#2a2a2a', 0, 0); // Raised letters glossier

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  return {
    map,
    roughnessMap,
    dispose() {
      map.dispose();
      roughnessMap.dispose();
    },
  };
}
