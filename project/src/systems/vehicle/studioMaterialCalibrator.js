import { createBadgeAtlasTextures } from './badgeTextureFactory.js';
import { createCarbonWeaveTextures } from './carbonTextureFactory.js';
import { createInteriorTextureSets } from './interiorTextureFactory.js';

function applyTextureSetToMaterial(mat, textureSet, normalScale = 0.45) {
  if (!mat) return;
  let needsUpdate = false;
  const nextMap = textureSet?.map ?? null;
  const nextNormal = textureSet?.normalMap ?? null;
  const nextRough = textureSet?.roughnessMap ?? null;
  if (mat.map !== nextMap) {
    mat.map = nextMap;
    needsUpdate = true;
  }
  if ('normalMap' in mat && mat.normalMap !== nextNormal) {
    mat.normalMap = nextNormal;
    needsUpdate = true;
  }
  if ('roughnessMap' in mat && mat.roughnessMap !== nextRough) {
    mat.roughnessMap = nextRough;
    needsUpdate = true;
  }
  if (mat.normalScale && nextNormal) {
    mat.normalScale.set(normalScale, normalScale);
  }
  if (needsUpdate) {
    mat.needsUpdate = true;
  }
}

/**
 * Calibrates un-textured or un-calibrated GLB materials (carbon bonnet/aero,
 * black kidney grille, smoked glass, headlight housings/DRLs, badges, interior)
 * so the G90 reads like a real studio-lit BMW without mutating raw GLB assets.
 */
export function calibrateStudioMaterials(registry) {
  if (!registry) return;

  // 1a. Prepare seamless 2x2 twill carbon-fibre PBR textures for bonnet and mirror caps
  if (typeof document !== 'undefined') {
    const carbonTextures = createCarbonWeaveTextures();
    registry.bonnetTextures = carbonTextures;
    registry.mirrorTextures = carbonTextures.mirrorSet;
    registry.registerDisposableTexture(carbonTextures.map);
    registry.registerDisposableTexture(carbonTextures.normalMap);
    registry.registerDisposableTexture(carbonTextures.roughnessMap);
    registry.registerDisposableTexture(carbonTextures.mirrorSet.map);
    registry.registerDisposableTexture(carbonTextures.mirrorSet.normalMap);
    registry.registerDisposableTexture(carbonTextures.mirrorSet.roughnessMap);
  }

  // 1b. Non-bonnet carbon aero trims (mirror covers, diffusers, skirts, spoiler, plates)
  const carbonZone = registry.zones.get('carbonTrim');
  if (carbonZone) {
    for (const mat of carbonZone.materials) {
      const name = mat.userData?.sourceMaterialName || mat.name || '';
      if (name === 'MAT_CarbonFiberMatte.024') {
        // Metallic dark-grey satin bonnet & mirror covers (matches reference front/3-4)
        mat.color.set('#383c44');
        mat.metalness = 0.52;
        mat.roughness = 0.34;
        if ('clearcoat' in mat) {
          mat.clearcoat = 0.35;
          mat.clearcoatRoughness = 0.22;
        }
        mat.envMapIntensity = 1.4;
      } else {
        // Lower splitter, side skirts, diffusers, spoiler, plates: deep satin-gloss carbon
        mat.color.set('#181b20');
        mat.metalness = 0.38;
        mat.roughness = 0.28;
        if ('clearcoat' in mat) {
          mat.clearcoat = 0.45;
          mat.clearcoatRoughness = 0.18;
        }
        mat.envMapIntensity = 1.25;
      }
    }
  }

  // 2. Kidney & bumper grilles (GLB had undefined baseColor -> white!)
  const grilleZone = registry.zones.get('grilles');
  if (grilleZone) {
    for (const mat of grilleZone.materials) {
      const name = mat.userData?.sourceMaterialName || mat.name || '';
      if (name === 'CSR2_Grille2') {
        mat.color.set('#22252b');
        mat.metalness = 0.45;
        mat.roughness = 0.25;
        mat.envMapIntensity = 1.2;
      } else {
        // Glossy Shadowline black kidney grille & intakes
        mat.color.set('#0c0e12');
        mat.metalness = 0.28;
        mat.roughness = 0.16;
        if ('clearcoat' in mat) {
          mat.clearcoat = 0.85;
          mat.clearcoatRoughness = 0.08;
        }
        mat.envMapIntensity = 1.35;
      }
    }
  }

  // 3. Body secondary trim (window surrounds, mirror stalks, roof accent)
  const trimZone = registry.zones.get('bodySecondaryPaint');
  if (trimZone) {
    for (const mat of trimZone.materials) {
      mat.color.set('#14171c');
      mat.metalness = 0.32;
      mat.roughness = 0.22;
      if ('clearcoat' in mat) {
        mat.clearcoat = 0.72;
        mat.clearcoatRoughness = 0.1;
      }
      mat.envMapIntensity = 1.3;
    }
  }

  // 4. Exterior & interior glass -> realistic smoked clarity revealing M cabin
  const extGlassZone = registry.zones.get('exteriorGlass');
  if (extGlassZone) {
    for (const mat of extGlassZone.materials) {
      mat.color.set('#1a2028');
      mat.transparent = true;
      mat.opacity = 0.42;
      mat.metalness = 0.12;
      mat.roughness = 0.04;
      if ('clearcoat' in mat) {
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.02;
      }
      mat.depthWrite = false;
      mat.envMapIntensity = 1.65;
      mat.needsUpdate = true;
    }
  }

  const intGlassZone = registry.zones.get('interiorGlass');
  if (intGlassZone) {
    for (const mat of intGlassZone.materials) {
      mat.color.set('#1d232b');
      mat.transparent = true;
      mat.opacity = 0.18;
      mat.roughness = 0.05;
      mat.depthWrite = false;
      mat.envMapIntensity = 1.2;
      mat.needsUpdate = true;
    }
  }

  // 4b. Crystal-clear front headlight polycarbonate covers (realistic reflections & optical depth over Shadowline internals)
  const frontLensZone = registry.zones.get('lightFrontLens');
  if (frontLensZone) {
    for (const mat of frontLensZone.materials) {
      mat.color.set('#f3f7fd');
      mat.transparent = true;
      mat.opacity = 0.15;
      mat.metalness = 0.06;
      mat.roughness = 0.018;
      if ('ior' in mat) mat.ior = 1.56;
      if ('reflectivity' in mat) mat.reflectivity = 0.95;
      if ('clearcoat' in mat) {
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.01;
      }
      mat.depthWrite = false;
      mat.envMapIntensity = 2.3;
      mat.needsUpdate = true;
    }
  }

  // 4c. Smoked deep-ruby rear taillight outer polycarbonate covers (high clarity & sharp gloss reflections)
  const rearLensZone = registry.zones.get('lightRearLens');
  if (rearLensZone) {
    for (const mat of rearLensZone.materials) {
      mat.color.set('#3b030c');
      mat.transparent = true;
      mat.opacity = 0.20;
      mat.metalness = 0.08;
      mat.roughness = 0.02;
      if ('ior' in mat) mat.ior = 1.56;
      if ('reflectivity' in mat) mat.reflectivity = 0.95;
      if ('clearcoat' in mat) {
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.012;
      }
      mat.depthWrite = false;
      mat.envMapIntensity = 2.25;
      mat.needsUpdate = true;
    }
  }

  // 5. Headlight housings & optical internal buckets (dark Shadowline contrast -> ZERO solid white block!)
  const lightHousingZone = registry.zones.get('lightsHousing');
  if (lightHousingZone) {
    for (const mat of lightHousingZone.materials) {
      mat.color.set('#14171d');
      mat.metalness = 0.82;
      mat.roughness = 0.2;
      if ('clearcoat' in mat) {
        mat.clearcoat = 0.78;
        mat.clearcoatRoughness = 0.09;
      }
      mat.envMapIntensity = 1.5;
    }
  }

  const innerShroudZone = registry.zones.get('lightHousingInner');
  if (innerShroudZone) {
    for (const mat of innerShroudZone.materials) {
      mat.color.set('#161b24');
      mat.metalness = 0.86;
      mat.roughness = 0.24;
      if (mat.emissive) {
        mat.emissive.set('#0b1018');
        mat.emissiveIntensity = 0.05;
      }
      mat.envMapIntensity = 1.65;
    }
  }

  const rearBucketZone = registry.zones.get('lightTaillightBucket');
  if (rearBucketZone) {
    for (const mat of rearBucketZone.materials) {
      mat.color.set('#120306');
      mat.metalness = 0.62;
      mat.roughness = 0.34;
      if (mat.emissive) {
        mat.emissive.set('#0a0103');
        mat.emissiveIntensity = 0.04;
      }
      mat.envMapIntensity = 1.35;
    }
  }

  const lightEmissiveZone = registry.zones.get('lightsEmissive');
  if (lightEmissiveZone) {
    for (const mat of lightEmissiveZone.materials) {
      mat.color.set('#d8e2ee');
      if (mat.emissive) {
        mat.emissive.set('#dce9ff');
        mat.emissiveIntensity = 0.55;
      }
      mat.metalness = 0.15;
      mat.roughness = 0.12;
      mat.envMapIntensity = 1.3;
    }
  }

  // 6. Badges (Front & Rear BMW Roundels, M5 tri-colour stripes, Wheel Centre Caps)
  const badgeZone = registry.zones.get('badges');
  if (badgeZone) {
    const atlas = typeof document !== 'undefined' ? createBadgeAtlasTextures() : null;
    if (atlas) {
      registry.registerDisposableTexture(atlas.standardTexture);
    }

    for (const mat of badgeZone.materials) {
      const name = mat.userData?.sourceMaterialName || mat.name || '';
      if (name === 'bmw_badge_003_bmw_badge_003_diff') {
        // Reuses embedded GLB Image_20_5.png on all 4 wheel centre caps
        mat.color.set('#ffffff');
        mat.metalness = 0.12;
        mat.roughness = 0.16;
        mat.envMapIntensity = 1.3;
      } else if (name.startsWith('BMW_M5SedanRewardRecycled_2024BadgeA_Material')) {
        if (atlas) {
          mat.map = atlas.standardTexture;
          mat.needsUpdate = true;
        }
        mat.color.set('#ffffff');
        mat.metalness = 0.14;
        mat.roughness = 0.16;
        mat.envMapIntensity = 1.25;
      } else if (name === 'Material.004') {
        // Front & rear CARBONPRO plate lettering
        mat.color.set('#b8bec7');
        mat.metalness = 0.92;
        mat.roughness = 0.14;
        mat.envMapIntensity = 1.55;
      } else {
        mat.color.set('#cfd5de');
        mat.metalness = 0.84;
        mat.roughness = 0.18;
        mat.envMapIntensity = 1.45;
      }
    }
  }

  // 6b. Front & Rear M5 Lettering (isolated from body trim)
  const m5LetterZone = registry.zones.get('m5Lettering');
  if (m5LetterZone) {
    for (const mat of m5LetterZone.materials) {
      mat.color.set('#353b45');
      mat.metalness = 0.92;
      mat.roughness = 0.14;
      mat.envMapIntensity = 1.65;
    }
  }

  // 7. Interior cabin zones: Merino leather, Alcantara headliner, velour carpets,
  // brushed metal hardware, anodized red M shift paddles & seatbelts
  if (typeof document !== 'undefined') {
    const interiorTextures = createInteriorTextureSets();
    registry.interiorTextures = interiorTextures;
    for (const tex of interiorTextures.allTextures) {
      registry.registerDisposableTexture(tex);
    }
  }

  const intTex = registry.interiorTextures || {};

  const setZoneProps = (zoneName, config) => {
    const zEntry = registry.zones.get(zoneName);
    if (!zEntry) return;
    for (const mat of zEntry.materials) {
      if (config.textureSet !== undefined) {
        applyTextureSetToMaterial(mat, config.textureSet, config.normalScale ?? 0.45);
      }
      if (config.color) mat.color.set(config.color);
      if ('metalness' in mat && config.metalness !== undefined) mat.metalness = config.metalness;
      if ('roughness' in mat && config.roughness !== undefined) mat.roughness = config.roughness;
      if ('clearcoat' in mat && config.clearcoat !== undefined) {
        mat.clearcoat = config.clearcoat;
        mat.clearcoatRoughness = config.clearcoatRoughness ?? 0.25;
      }
      if ('specularIntensity' in mat && config.specularIntensity !== undefined) {
        mat.specularIntensity = config.specularIntensity;
      }
      mat.envMapIntensity = config.envMapIntensity ?? 0.9;
    }
  };

  setZoneProps('interiorDisplayBezel', {
    textureSet: null,
    color: '#090b10',
    metalness: 0.14,
    roughness: 0.16,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
  });

  setZoneProps('interiorHeadliner', {
    textureSet: intTex.alcantara,
    normalScale: 0.38,
    color: '#181b21',
    metalness: 0.02,
    roughness: 0.92,
    clearcoat: 0.0,
    envMapIntensity: 0.65,
  });

  setZoneProps('interiorCarpets', {
    textureSet: intTex.carpet,
    normalScale: 0.6,
    color: '#13151a',
    metalness: 0.02,
    roughness: 0.95,
    clearcoat: 0.0,
    envMapIntensity: 0.55,
  });

  setZoneProps('interiorDashboardUpper', {
    textureSet: intTex.leather,
    normalScale: 0.38,
    color: '#171a20',
    metalness: 0.05,
    roughness: 0.68,
    clearcoat: 0.05,
    clearcoatRoughness: 0.55,
    envMapIntensity: 0.8,
  });

  setZoneProps('interiorDashboardLower', {
    textureSet: intTex.leather,
    normalScale: 0.35,
    color: '#1a1d24',
    metalness: 0.05,
    roughness: 0.72,
    clearcoat: 0.04,
    envMapIntensity: 0.78,
  });

  setZoneProps('interiorDoorCards', {
    textureSet: intTex.leather,
    normalScale: 0.42,
    color: '#191c22',
    metalness: 0.06,
    roughness: 0.66,
    clearcoat: 0.06,
    envMapIntensity: 0.82,
  });

  setZoneProps('interiorSteeringWheel', {
    textureSet: intTex.leather,
    normalScale: 0.48,
    color: '#171a20',
    metalness: 0.06,
    roughness: 0.54,
    clearcoat: 0.08,
    clearcoatRoughness: 0.45,
    envMapIntensity: 0.92,
  });

  setZoneProps('interiorSteeringPaddles', {
    textureSet: intTex.brushedMetal,
    normalScale: 0.32,
    color: '#a31b17',
    metalness: 0.74,
    roughness: 0.28,
    clearcoat: 0.35,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.32,
  });

  setZoneProps('interiorSteeringTrim', {
    textureSet: intTex.brushedMetal,
    normalScale: 0.25,
    color: '#2e343e',
    metalness: 0.78,
    roughness: 0.26,
    clearcoat: 0.45,
    envMapIntensity: 1.35,
  });

  setZoneProps('interiorIdriveControls', {
    textureSet: intTex.brushedMetal,
    normalScale: 0.25,
    color: '#282e38',
    metalness: 0.82,
    roughness: 0.24,
    clearcoat: 0.6,
    envMapIntensity: 1.38,
  });

  setZoneProps('interiorMetallicTrim', {
    textureSet: intTex.brushedMetal,
    normalScale: 0.25,
    color: '#49515e',
    metalness: 0.82,
    roughness: 0.26,
    clearcoat: 0.35,
    envMapIntensity: 1.35,
  });

  setZoneProps('interiorPedals', {
    textureSet: intTex.brushedMetal,
    normalScale: 0.4,
    color: '#aeb7c4',
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.3,
    envMapIntensity: 1.45,
  });

  setZoneProps('interiorRearPod', {
    textureSet: null,
    color: '#0e1117',
    metalness: 0.14,
    roughness: 0.2,
    clearcoat: 0.82,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.2,
  });

  setZoneProps('interiorRearviewMirror', {
    textureSet: null,
    color: '#11141b',
    metalness: 0.18,
    roughness: 0.24,
    clearcoat: 0.55,
    envMapIntensity: 1.15,
  });

  setZoneProps('interiorSeatBelts', {
    textureSet: intTex.seatBelt,
    normalScale: 0.42,
    color: '#222630',
    metalness: 0.04,
    roughness: 0.76,
    clearcoat: 0.0,
    envMapIntensity: 0.75,
  });

  // Fallback for any untouched legacy interior zones
  setZoneProps('interiorPrimary', {
    color: '#1d2027',
    metalness: 0.08,
    roughness: 0.62,
    envMapIntensity: 0.85,
  });

  // 8. Tyres -> deep matte rubber (not chalky grey)
  const tireZone = registry.zones.get('wheelTire');
  if (tireZone) {
    for (const mat of tireZone.materials) {
      mat.color.set('#24262b');
      mat.metalness = 0.05;
      mat.roughness = 0.78;
      mat.envMapIntensity = 0.65;
    }
  }

  // 9. Tail-light / reflector glow (`Material.003` in unclassified)
  const unclassifiedZone = registry.zones.get('unclassified');
  if (unclassifiedZone) {
    for (const mat of unclassifiedZone.materials) {
      const name = mat.userData?.sourceMaterialName || mat.name || '';
      if (name === 'Material.003' && mat.emissive) {
        mat.emissiveIntensity = 2.2;
        mat.envMapIntensity = 1.4;
      }
    }
  }
}
