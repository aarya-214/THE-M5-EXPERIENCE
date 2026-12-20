import * as THREE from 'three';
import { MATERIAL_ZONE_RULES } from '../../data/vehicleManifest.js';

const M5_LETTER_NODE_NAMES = new Set([
  'Object_193',
  'Object_201',
  'Object_1737',
  'Object_1741',
  'Object_1745',
  'Object_1749',
]);

// Hood 3 vented bonnet mesh node (shares MAT_CarbonFiberMatte.024 with Mirror covers in raw GLB)
const BONNET_NODE_NAMES = new Set(['Object_4459']);

// Left & Right upper carbon mirror caps (Object_4479) and lower body-painted mirror housing (Object_4351, Object_90)
const MIRROR_CAP_NODE_NAMES = new Set(['Object_4479']);
const MIRROR_HOUSING_NODE_NAMES = new Set(['Object_4351', 'Object_90']);

/**
 * Resolves a material name (plus optional mesh node name / object userData override)
 * to its semantic customization zone id.
 */
export function resolveMaterialZone(materialName = '', nodeName = '', meshObj = null) {
  if (meshObj?.userData?.zoneOverride) {
    return meshObj.userData.zoneOverride;
  }
  if (meshObj?.userData?.interiorZoneOverride) {
    return meshObj.userData.interiorZoneOverride;
  }
  if (meshObj?.userData?.nodeNameOverride) {
    nodeName = meshObj.userData.nodeNameOverride;
  }
  if (M5_LETTER_NODE_NAMES.has(nodeName)) {
    return 'm5Lettering';
  }
  if (BONNET_NODE_NAMES.has(nodeName)) {
    return 'bonnet';
  }
  if (MIRROR_CAP_NODE_NAMES.has(nodeName)) {
    return 'mirrorCaps';
  }
  if (MIRROR_HOUSING_NODE_NAMES.has(nodeName)) {
    return 'mirrorLowerHousing';
  }
  if (materialName === 'BMW_M5SedanRewardRecycled_2024InteriorTillingA_Material') {
    return 'interiorSeatCenters';
  }
  if (materialName === 'BMW_M5SedanRewardRecycled_2024InteriorTillingColourZone_7b4ea14') {
    return 'interiorSeatBolsters';
  }
  for (const rule of MATERIAL_ZONE_RULES) {
    if (rule.exactNames?.includes(materialName)) {
      return rule.zone;
    }
    if (rule.prefixes?.some((prefix) => materialName.startsWith(prefix))) {
      return rule.zone;
    }
  }
  return 'unclassified';
}

/**
 * Snapshot full PBR properties and map reference so reset restores exact factory look.
 */
function captureMaterialSnapshot(material) {
  return {
    name: material.name || '',
    type: material.type,
    colorHex: material.color ? material.color.getHex() : null,
    metalness: material.metalness ?? 0,
    roughness: material.roughness ?? 0.5,
    clearcoat: 'clearcoat' in material ? material.clearcoat : undefined,
    clearcoatRoughness: 'clearcoatRoughness' in material ? material.clearcoatRoughness : undefined,
    specularIntensity: 'specularIntensity' in material ? material.specularIntensity : undefined,
    envMapIntensity: material.envMapIntensity ?? 1,
    emissiveHex: material.emissive ? material.emissive.getHex() : null,
    emissiveIntensity: material.emissiveIntensity ?? 1,
    opacity: material.opacity ?? 1,
    transparent: Boolean(material.transparent),
    vertexColors: Boolean(material.vertexColors),
    map: material.map ?? null,
    normalMap: material.normalMap ?? null,
    roughnessMap: material.roughnessMap ?? null,
  };
}

/**
 * Restores a cloned material back to its pristine captured snapshot.
 */
export function restoreMaterialFromSnapshot(material, snapshot) {
  if (!material || !snapshot) return;

  if (material.color && snapshot.colorHex !== null) {
    material.color.setHex(snapshot.colorHex);
  }
  if ('metalness' in material) material.metalness = snapshot.metalness;
  if ('roughness' in material) material.roughness = snapshot.roughness;
  if ('clearcoat' in material && snapshot.clearcoat !== undefined) {
    material.clearcoat = snapshot.clearcoat;
  }
  if ('clearcoatRoughness' in material && snapshot.clearcoatRoughness !== undefined) {
    material.clearcoatRoughness = snapshot.clearcoatRoughness;
  }
  if ('specularIntensity' in material && snapshot.specularIntensity !== undefined) {
    material.specularIntensity = snapshot.specularIntensity;
  }
  material.envMapIntensity = snapshot.envMapIntensity;

  let needsShaderUpdate = false;
  if (material.map !== snapshot.map) {
    material.map = snapshot.map;
    needsShaderUpdate = true;
  }
  if ('normalMap' in material && material.normalMap !== snapshot.normalMap) {
    material.normalMap = snapshot.normalMap;
    needsShaderUpdate = true;
  }
  if ('roughnessMap' in material && material.roughnessMap !== snapshot.roughnessMap) {
    material.roughnessMap = snapshot.roughnessMap;
    needsShaderUpdate = true;
  }
  if (material.vertexColors !== snapshot.vertexColors) {
    material.vertexColors = snapshot.vertexColors;
    needsShaderUpdate = true;
  }
  if (needsShaderUpdate) {
    material.needsUpdate = true;
  }
}

/**
 * Builds an isolated material registry for a loaded GLTF scene.
 * - Preserves references and snapshots of the pristine original materials.
 * - Creates independent cloned material instances grouped by (zone + original uuid)
 *   so per-zone customization cannot leak onto unrelated vehicle meshes.
 */
export function buildMaterialRegistry(root) {
  const originals = new Map();
  const isolatedByZoneAndSource = new Map();
  const zones = new Map();

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    // Skip monolithic source meshes replaced by runtime interior, door, or light splitters
    if (
      !obj.visible &&
      (obj.userData.__preSplitVisible !== undefined ||
        obj.userData.__preDoorSplitVisible !== undefined ||
        obj.userData.__preLightSplitVisible !== undefined ||
        obj.userData.__preCompartmentSplitVisible !== undefined)
    ) {
      return;
    }

    if (!obj.userData.__originalMaterial) {
      obj.userData.__originalMaterial = obj.material;
    }

    const sourceRef = obj.userData.__originalMaterial;
    const meshMaterials = Array.isArray(sourceRef) ? sourceRef : [sourceRef];
    const updatedMaterials = meshMaterials.map((srcMat) => {
      if (!srcMat) return srcMat;

      if (!originals.has(srcMat.uuid)) {
        originals.set(srcMat.uuid, {
          material: srcMat,
          snapshot: captureMaterialSnapshot(srcMat),
        });
      }

      const zone = resolveMaterialZone(srcMat.name, obj.name, obj);
      const cloneKey = `${zone}::${srcMat.uuid}`;

      let activeMat = isolatedByZoneAndSource.get(cloneKey);
      if (!activeMat) {
        const needsPhysical =
          (zone === 'bonnet' ||
            zone === 'mirrorCaps' ||
            zone === 'mirrorLowerHousing' ||
            zone === 'lightFrontLens' ||
            zone === 'lightRearLens' ||
            zone === 'interiorTrim' ||
            zone === 'interiorDisplayBezel' ||
            zone === 'interiorSteeringPaddles' ||
            zone === 'interiorSteeringTrim' ||
            zone === 'interiorMetalHardware') &&
          !srcMat.isMeshPhysicalMaterial;
        if (needsPhysical) {
          // Upgrade bonnet, mirror & interior trim materials to MeshPhysicalMaterial for clearcoat
          activeMat = new THREE.MeshPhysicalMaterial({
            name: srcMat.name,
            color: srcMat.color ? srcMat.color.clone() : new THREE.Color('#242830'),
            metalness: srcMat.metalness ?? 0.15,
            roughness: srcMat.roughness ?? 0.55,
            side: srcMat.side,
          });
        } else {
          activeMat = srcMat.clone();
        }
        activeMat.userData = {
          ...activeMat.userData,
          zone,
          sourceMaterialUuid: srcMat.uuid,
          sourceMaterialName: srcMat.name,
        };
        isolatedByZoneAndSource.set(cloneKey, activeMat);
      }

      if (!zones.has(zone)) {
        zones.set(zone, {
          zone,
          materials: new Set(),
          meshes: new Set(),
        });
      }
      const zoneEntry = zones.get(zone);
      zoneEntry.materials.add(activeMat);
      zoneEntry.meshes.add(obj);

      return activeMat;
    });

    obj.material = Array.isArray(sourceRef) ? updatedMaterials : updatedMaterials[0];
  });

  const zoneSummary = {};
  for (const [zone, entry] of zones.entries()) {
    zoneSummary[zone] = {
      materialCount: entry.materials.size,
      meshCount: entry.meshes.size,
      materialNames: [...entry.materials].map((m) => m.name || '(unnamed)'),
    };
  }

  function restoreZone(zone) {
    const entry = zones.get(zone);
    if (!entry) return;
    for (const mat of entry.materials) {
      const orig = originals.get(mat.userData?.sourceMaterialUuid);
      if (orig) restoreMaterialFromSnapshot(mat, orig.snapshot);
    }
  }

  const disposableTextures = new Set();

  function registerDisposableTexture(tex) {
    if (tex) disposableTextures.add(tex);
  }

  return {
    originals,
    isolatedMaterials: isolatedByZoneAndSource,
    zones,
    zoneSummary,
    registerDisposableTexture,
    restoreZone,
    restoreAll() {
      for (const zone of zones.keys()) {
        restoreZone(zone);
      }
    },
    dispose() {
      root.traverse((obj) => {
        if (obj.isMesh && obj.userData.__originalMaterial) {
          obj.material = obj.userData.__originalMaterial;
        }
      });
      for (const tex of disposableTextures) {
        tex.dispose();
      }
      for (const mat of isolatedByZoneAndSource.values()) {
        mat.dispose();
      }
    },
  };
}
