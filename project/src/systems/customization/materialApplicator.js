import * as THREE from 'three';
import {
  CALIPER_COLOR_PRESETS,
  DISC_STYLE_PRESETS,
  INTERIOR_ACCENT_PRESETS,
  INTERIOR_SEAT_PRESETS,
  PAINT_FINISHES,
  PAINT_PRESETS,
  WHEEL_COLOR_PRESETS,
  WHEEL_FINISHES,
} from '../../data/customizationCatalog.js';

const _tempColor = new THREE.Color();

/**
 * Calibrates metalness gently for very bright colours (e.g., Alpine White / Silver)
 * so PBR metallic reflection doesn't darken high-luminance paints into dull grey.
 */
function getCalibratedMetalness(baseMetalness, hexColor) {
  _tempColor.set(hexColor);
  const luminance = 0.2126 * _tempColor.r + 0.7152 * _tempColor.g + 0.0722 * _tempColor.b;
  if (luminance > 0.65 && baseMetalness > 0.45) {
    return 0.42;
  }
  if (luminance > 0.45 && baseMetalness > 0.6) {
    return 0.56;
  }
  return baseMetalness;
}

function applyPbrFinish(mat, finishConfig, hexColor) {
  if (!mat) return;
  const targetMetalness = getCalibratedMetalness(finishConfig.metalness, hexColor);

  if ('metalness' in mat) mat.metalness = targetMetalness;
  if ('roughness' in mat) mat.roughness = finishConfig.roughness;
  if ('clearcoat' in mat) mat.clearcoat = finishConfig.clearcoat;
  if ('clearcoatRoughness' in mat) mat.clearcoatRoughness = finishConfig.clearcoatRoughness;
  if ('specularIntensity' in mat) mat.specularIntensity = finishConfig.specularIntensity;
  mat.envMapIntensity = finishConfig.envMapIntensity;
}

/**
 * Applies exterior paint colour & finish to `exteriorPaint`
 * (BMW_M5SedanRewardRecycled_2024Paint_Material.001) and `mirrorLowerHousing`
 * (lower painted section of both side mirrors), keeping glass, lights,
 * black trim, carbon fibre, badges, wheels, and interior completely isolated.
 */
export function applyExteriorPaint(registry, { paintId, customPaintHex, paintFinish }) {
  if (!registry) return;
  const zoneEntry = registry.zones.get('exteriorPaint');
  const mirrorLowerZone = registry.zones.get('mirrorLowerHousing');
  if (!zoneEntry) return;

  const isOriginalColor = paintId === 'original';
  const isOriginalFinish = paintFinish === 'original';

  if (isOriginalColor && isOriginalFinish) {
    registry.restoreZone('exteriorPaint');
    if (mirrorLowerZone) {
      for (const mat of mirrorLowerZone.materials) {
        mat.color.set('#575a60');
        mat.metalness = 0.81;
        mat.roughness = 0.3;
        if ('clearcoat' in mat) {
          mat.clearcoat = 0.89;
          mat.clearcoatRoughness = 0.04;
        }
        mat.envMapIntensity = 1.25;
      }
    }
    return;
  }

  const paintPreset = PAINT_PRESETS.find((p) => p.id === paintId);
  const finishConfig = PAINT_FINISHES.find((f) => f.id === paintFinish) || PAINT_FINISHES[0];

  let resolvedHex = '#575a60';
  for (const mat of zoneEntry.materials) {
    const orig = registry.originals.get(mat.userData?.sourceMaterialUuid);

    let targetHex;
    if (paintId === 'custom') {
      targetHex = customPaintHex || '#1c4d8f';
    } else if (!isOriginalColor && paintPreset?.hex) {
      targetHex = paintPreset.hex;
    } else if (orig?.snapshot?.colorHex !== null && orig?.snapshot?.colorHex !== undefined) {
      _tempColor.setHex(orig.snapshot.colorHex);
      targetHex = `#${_tempColor.getHexString()}`;
    } else {
      targetHex = '#575a60';
    }
    resolvedHex = targetHex;

    mat.color.set(targetHex);

    // Disable dark baked vertex AO on the body shell during custom paints so
    // colours like Toronto Red and Alpine White render uniformly and vividly.
    const wantVertexColors = isOriginalColor ? Boolean(orig?.snapshot?.vertexColors) : false;
    if (mat.vertexColors !== wantVertexColors) {
      mat.vertexColors = wantVertexColors;
      mat.needsUpdate = true;
    }

    if (isOriginalFinish && orig?.snapshot) {
      mat.metalness = orig.snapshot.metalness;
      mat.roughness = orig.snapshot.roughness;
      if ('clearcoat' in mat && orig.snapshot.clearcoat !== undefined) {
        mat.clearcoat = orig.snapshot.clearcoat;
      }
      if ('clearcoatRoughness' in mat && orig.snapshot.clearcoatRoughness !== undefined) {
        mat.clearcoatRoughness = orig.snapshot.clearcoatRoughness;
      }
      if ('specularIntensity' in mat && orig.snapshot.specularIntensity !== undefined) {
        mat.specularIntensity = orig.snapshot.specularIntensity;
      }
      mat.envMapIntensity = 1.25;
    } else {
      applyPbrFinish(mat, finishConfig, targetHex);
    }
  }

  // Sync lower mirror housing with the active exterior paint colour & finish
  if (mirrorLowerZone) {
    const mirrorFinish =
      isOriginalFinish
        ? PAINT_FINISHES.find((f) => f.id === 'metallic')
        : finishConfig;
    for (const mat of mirrorLowerZone.materials) {
      mat.color.set(resolvedHex);
      applyPbrFinish(mat, mirrorFinish, resolvedHex);
    }
  }
}

/**
 * Shared helper for carbon-fibre or body-painted panels (bonnet & mirror caps).
 */
function applyCarbonOrBodyFinish(zoneEntry, textureSet, styleId, paintState) {
  if (!zoneEntry) return;
  const { paintId, customPaintHex, paintFinish } = paintState;

  for (const mat of zoneEntry.materials) {
    if (styleId === 'body-paint') {
      let needsUpdate = false;
      if (mat.map !== null) {
        mat.map = null;
        needsUpdate = true;
      }
      if (mat.normalMap !== null) {
        mat.normalMap = null;
        needsUpdate = true;
      }
      if (mat.roughnessMap !== null) {
        mat.roughnessMap = null;
        needsUpdate = true;
      }
      if (needsUpdate) mat.needsUpdate = true;

      let targetHex = '#575a60';
      if (paintId === 'custom') {
        targetHex = customPaintHex || '#1c4d8f';
      } else if (paintId !== 'original') {
        const preset = PAINT_PRESETS.find((p) => p.id === paintId);
        if (preset?.hex) targetHex = preset.hex;
      }

      const finishConfig =
        PAINT_FINISHES.find((f) => f.id === paintFinish && f.id !== 'original') ||
        PAINT_FINISHES.find((f) => f.id === 'metallic');

      mat.color.set(targetHex);
      applyPbrFinish(mat, finishConfig, targetHex);
      continue;
    }

    const isGloss = styleId !== 'matte-carbon';
    if (textureSet) {
      let needsUpdate = false;
      if (mat.map !== textureSet.map) {
        mat.map = textureSet.map;
        needsUpdate = true;
      }
      if (mat.normalMap !== textureSet.normalMap) {
        mat.normalMap = textureSet.normalMap;
        needsUpdate = true;
      }
      if (mat.roughnessMap !== textureSet.roughnessMap) {
        mat.roughnessMap = textureSet.roughnessMap;
        needsUpdate = true;
      }
      if (needsUpdate) mat.needsUpdate = true;
    }

    mat.color.set(isGloss ? '#ffffff' : '#dce1e8');
    mat.metalness = isGloss ? 0.24 : 0.16;
    mat.roughness = isGloss ? 0.52 : 0.86;
    if (mat.normalScale) {
      mat.normalScale.set(isGloss ? 0.32 : 0.38, isGloss ? 0.32 : 0.38);
    }
    if ('clearcoat' in mat) {
      mat.clearcoat = isGloss ? 1.0 : 0.08;
      mat.clearcoatRoughness = isGloss ? 0.045 : 0.45;
    }
    if ('specularIntensity' in mat) {
      mat.specularIntensity = isGloss ? 1.0 : 0.32;
    }
    mat.envMapIntensity = isGloss ? 1.42 : 0.92;
  }
}

/**
 * Applies bonnet appearance exclusively to the isolated `bonnet` zone (`Object_4459` / Hood 3).
 */
export function applyBonnetCustomization(registry, customization) {
  if (!registry) return;
  applyCarbonOrBodyFinish(
    registry.zones.get('bonnet'),
    registry.bonnetTextures || null,
    customization.bonnetStyleId || 'gloss-carbon',
    customization
  );
}

/**
 * Applies upper side mirror cap appearance exclusively to `mirrorCaps` (`Object_4479`, both L & R).
 */
export function applyMirrorCapCustomization(registry, customization) {
  if (!registry) return;
  applyCarbonOrBodyFinish(
    registry.zones.get('mirrorCaps'),
    registry.mirrorTextures || null,
    customization.mirrorCapStyleId || 'gloss-carbon',
    customization
  );
}

/**
 * Applies wheel rim colour & finish to `wheelRimPrimary`.
 * Handles the GLB's flat 64x64 charcoal texture (`Image_26` on `paint_orange_D72A03FF`)
 * by unbinding `map` during custom finishes so colours are true and restoring `map` on reset.
 */
export function applyWheelCustomization(registry, { wheelColorId, wheelFinish }) {
  if (!registry) return;
  const zoneEntry = registry.zones.get('wheelRimPrimary');
  if (!zoneEntry) return;

  const isOriginalColor = wheelColorId === 'original';
  const isOriginalFinish = wheelFinish === 'original';

  if (isOriginalColor && isOriginalFinish) {
    registry.restoreZone('wheelRimPrimary');
    // Subtle metallic studio polish so the stock bi-tone wheel reads sharply
    for (const mat of zoneEntry.materials) {
      const matName = mat.userData?.sourceMaterialName || mat.name || '';
      if (matName.includes('metalicpaint_lightsilver')) {
        mat.metalness = 0.82;
        mat.roughness = 0.24;
        mat.envMapIntensity = 1.35;
      } else {
        mat.metalness = 0.45;
        mat.roughness = 0.28;
        if ('specularIntensity' in mat) mat.specularIntensity = 0.75;
        mat.envMapIntensity = 1.25;
      }
    }
    return;
  }

  const wheelPreset = WHEEL_COLOR_PRESETS.find((w) => w.id === wheelColorId) || WHEEL_COLOR_PRESETS[0];
  const finishConfig = WHEEL_FINISHES.find((f) => f.id === wheelFinish) || WHEEL_FINISHES[0];

  for (const mat of zoneEntry.materials) {
    const orig = registry.originals.get(mat.userData?.sourceMaterialUuid);
    const matName = mat.userData?.sourceMaterialName || mat.name || '';
    const isMachinedAccent = matName.includes('metalicpaint_lightsilver');

    if (isMachinedAccent && wheelPreset.biTone) {
      // Keep the brushed silver accent face crisp in Bi-Tone configurations
      if (orig?.snapshot && mat.map !== orig.snapshot.map) {
        mat.map = orig.snapshot.map;
        mat.needsUpdate = true;
      }
      mat.color.set(isOriginalColor ? '#ffffff' : '#eef3f9');
      mat.metalness = 0.88;
      mat.roughness = isOriginalFinish ? 0.25 : Math.min(finishConfig.roughness, 0.28);
      mat.envMapIntensity = 1.38;
      continue;
    }

    // Clear flat dark base texture when applying a custom wheel paint so colour isn't darkened
    if (!isOriginalColor) {
      if (mat.map !== null) {
        mat.map = null;
        mat.needsUpdate = true;
      }
      const targetHex = wheelPreset.hex || '#3a3d42';
      mat.color.set(targetHex);
      applyPbrFinish(mat, finishConfig, targetHex);
    } else {
      // Original colour with custom finish override
      if (orig?.snapshot && mat.map !== orig.snapshot.map) {
        mat.map = orig.snapshot.map;
        mat.needsUpdate = true;
      }
      if (orig?.snapshot?.colorHex !== null && orig?.snapshot?.colorHex !== undefined) {
        mat.color.setHex(orig.snapshot.colorHex);
      }
      applyPbrFinish(mat, finishConfig, '#4a4e54');
    }
  }
}

/**
 * Applies brake caliper colour (`0.005` on SUSP_LF/LR/RF/RR + caliper zone materials)
 * and brake disc appearance (`Brake_Disk`, `rotor_edgecarbonceramic_001_191919FF`, `brass_matte_9F6C35FF`).
 */
export function applyBrakeCustomization(registry, { caliperColorId, discStyleId }) {
  if (!registry) return;

  // 1. Calipers
  const caliperZone = registry.zones.get('brakeCalipers');
  if (caliperZone) {
    if (caliperColorId === 'original') {
      registry.restoreZone('brakeCalipers');
    } else {
      const caliperPreset = CALIPER_COLOR_PRESETS.find((c) => c.id === caliperColorId);
      if (caliperPreset?.hex) {
        for (const mat of caliperZone.materials) {
          mat.color.set(caliperPreset.hex);
          mat.metalness = 0.36;
          mat.roughness = 0.22;
          if ('clearcoat' in mat) {
            mat.clearcoat = 0.9;
            mat.clearcoatRoughness = 0.06;
          }
          mat.envMapIntensity = 1.28;
        }
      }
    }
  }

  // 2. Brake Discs / Rotors
  const discZone = registry.zones.get('brakeDiscs');
  if (discZone) {
    if (discStyleId === 'original') {
      registry.restoreZone('brakeDiscs');
    } else {
      const discPreset = DISC_STYLE_PRESETS.find((d) => d.id === discStyleId);
      if (discPreset) {
        for (const mat of discZone.materials) {
          const orig = registry.originals.get(mat.userData?.sourceMaterialUuid);
          const name = mat.userData?.sourceMaterialName || mat.name || '';

          if (name === 'Brake_Disk') {
            // Preserve drilled/slotted disc texture (`Image_23`)
            if (orig?.snapshot && mat.map !== orig.snapshot.map) {
              mat.map = orig.snapshot.map;
              mat.needsUpdate = true;
            }
            mat.color.set(discPreset.discHex);
            mat.metalness = discPreset.metalness;
            mat.roughness = discPreset.roughness;
            mat.envMapIntensity = discPreset.envMapIntensity;
          } else if (name.includes('rotor_edge')) {
            if (mat.map !== null) {
              mat.map = null;
              mat.needsUpdate = true;
            }
            mat.color.set(discPreset.edgeHex);
            mat.metalness = discPreset.metalness * 0.85;
            mat.roughness = Math.min(0.85, discPreset.roughness + 0.15);
            mat.envMapIntensity = discPreset.envMapIntensity;
          } else if (name.includes('brass_matte')) {
            if (mat.map !== null) {
              mat.map = null;
              mat.needsUpdate = true;
            }
            mat.color.set(discPreset.hatHex);
            mat.metalness = 0.72;
            mat.roughness = 0.34;
            mat.envMapIntensity = 1.15;
          }
        }
      }
    }
  }
}

function bindMaterialMaps(mat, textureSet, normalScale = 0.42) {
  if (!mat) return;
  const nextMap = textureSet?.map ?? null;
  const nextNorm = textureSet?.normalMap ?? null;
  const nextRough = textureSet?.roughnessMap ?? null;
  let dirty = false;

  if (mat.map !== nextMap) {
    mat.map = nextMap;
    dirty = true;
  }
  if ('normalMap' in mat && mat.normalMap !== nextNorm) {
    mat.normalMap = nextNorm;
    dirty = true;
  }
  if ('roughnessMap' in mat && mat.roughnessMap !== nextRough) {
    mat.roughnessMap = nextRough;
    dirty = true;
  }
  if (mat.normalScale && nextNorm) {
    mat.normalScale.set(normalScale, normalScale);
  }
  if (dirty) {
    mat.needsUpdate = true;
  }
}

/**
 * Applies all Phase 3 interior customizations independently of the exterior body zones:
 * - Seat Upholstery (`interiorSeatBolsters`, `interiorSeatCenters`, `interiorSeatHeadrests`, `interiorSeatShells`)
 * - Door Armrests & Center Console Armrest (`interiorDoorLeather`, `interiorArmrest`)
 * - Dashboard, Console & Door Fascia Trim (`interiorDashboardTrim`, `interiorConsoleTrim`, `interiorDoorTrim`)
 */
export function applyInteriorCustomization(
  registry,
  { interiorSeatId, interiorTrimId, interiorAccentId }
) {
  if (!registry) return;
  const intTex = registry.interiorTextures || {};

  const seatPreset =
    INTERIOR_SEAT_PRESETS.find((s) => s.id === interiorSeatId) || INTERIOR_SEAT_PRESETS[0];

  const applySeatZone = (zoneName, hex, textureSet, roughness = 0.56, normalScale = 0.52) => {
    const entry = registry.zones.get(zoneName);
    if (!entry) return;
    for (const mat of entry.materials) {
      bindMaterialMaps(mat, textureSet, normalScale);
      mat.color.set(hex);
      mat.metalness = 0.04;
      mat.roughness = roughness;
      if ('clearcoat' in mat) {
        mat.clearcoat = 0.08;
        mat.clearcoatRoughness = 0.48;
      }
      mat.envMapIntensity = 0.88;
    }
  };

  applySeatZone('interiorSeatBolsters', seatPreset.bolsterHex, intTex.leather, 0.54, 0.52);
  applySeatZone('interiorSeatCenters', seatPreset.centerHex, intTex.perforatedLeather, 0.62, 0.62);
  applySeatZone('interiorSeatHeadrests', seatPreset.headrestHex, intTex.leather, 0.54, 0.48);
  applySeatZone('interiorSeatShells', seatPreset.shellHex, intTex.leather, 0.62, 0.45);

  // Door padded leather armrests & split console armrest
  const accentPreset =
    INTERIOR_ACCENT_PRESETS.find((a) => a.id === interiorAccentId) || INTERIOR_ACCENT_PRESETS[0];
  const resolvedAccentHex =
    accentPreset.id === 'match-seats' ? seatPreset.bolsterHex : accentPreset.hex || '#1b1e24';

  applySeatZone('interiorDoorLeather', resolvedAccentHex, intTex.leather, 0.56, 0.48);
  applySeatZone('interiorArmrest', resolvedAccentHex, intTex.leather, 0.56, 0.48);

  // Dashboard, console surround & upper door decorative trim
  const trimZones = ['interiorDashboardTrim', 'interiorConsoleTrim', 'interiorDoorTrim'];
  for (const zName of trimZones) {
    const entry = registry.zones.get(zName);
    if (!entry) continue;
    for (const mat of entry.materials) {
      if (interiorTrimId === 'piano-black') {
        bindMaterialMaps(mat, null);
        mat.color.set('#0b0d12');
        mat.metalness = 0.16;
        mat.roughness = 0.09;
        if ('clearcoat' in mat) {
          mat.clearcoat = 1.0;
          mat.clearcoatRoughness = 0.04;
        }
        mat.envMapIntensity = 1.45;
      } else if (interiorTrimId === 'brushed-titanium') {
        bindMaterialMaps(mat, intTex.brushedMetal, 0.34);
        mat.color.set('#8f97a3');
        mat.metalness = 0.82;
        mat.roughness = 0.28;
        if ('clearcoat' in mat) {
          mat.clearcoat = 0.42;
          mat.clearcoatRoughness = 0.18;
        }
        mat.envMapIntensity = 1.38;
      } else if (interiorTrimId === 'dark-oak') {
        bindMaterialMaps(mat, intTex.brushedMetal, 0.22);
        mat.color.set('#382419');
        mat.metalness = 0.08;
        mat.roughness = 0.52;
        if ('clearcoat' in mat) {
          mat.clearcoat = 0.26;
          mat.clearcoatRoughness = 0.34;
        }
        mat.envMapIntensity = 0.96;
      } else {
        // Default: M Gloss Carbon-Fibre interior weave
        const carbonSet = registry.bonnetTextures?.mirrorSet || registry.bonnetTextures || null;
        bindMaterialMaps(mat, carbonSet, 0.32);
        mat.color.set('#eef2f8');
        mat.metalness = 0.24;
        mat.roughness = 0.46;
        if ('clearcoat' in mat) {
          mat.clearcoat = 0.94;
          mat.clearcoatRoughness = 0.06;
        }
        mat.envMapIntensity = 1.4;
      }
    }
  }
}

export function applyAllCustomizations(registry, customization) {
  if (!registry || !customization) return;
  applyExteriorPaint(registry, customization);
  applyBonnetCustomization(registry, customization);
  applyMirrorCapCustomization(registry, customization);
  applyWheelCustomization(registry, customization);
  applyBrakeCustomization(registry, customization);
  applyInteriorCustomization(registry, customization);
}
