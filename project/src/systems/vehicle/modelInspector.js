import * as THREE from 'three';

const WHEEL_GROUP_NAMES = ['WHEEL_LF', 'WHEEL_LR', 'WHEEL_RF', 'WHEEL_RR'];
const CALIPER_GROUP_NAMES = ['SUSP_LF', 'SUSP_LR', 'SUSP_RF', 'SUSP_RR'];
// Creator branding meshes ("CARBONPRO") on plates, overlapping duplicate mirror shell (`Object_90`),
// and single-triangle stray floating fragment (`int_misc-material006`) inside RF doorway
const HIDDEN_MESH_NAMES = new Set(['Object_4469', 'Object_4474', 'Object_90', 'int_misc-material006']);

/**
 * Inspects the loaded BMW M5 G90 scene graph, computes exact ground-aligned
 * dimensions, tunes shadow flags for integrated GPU efficiency, and catalogs
 * semantic assemblies for future phases.
 */
export function inspectAndPrepareVehicle(scene) {
  scene.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(center);

  // Offset needed to center X/Z at 0 and rest tyres flush on y = 0
  const groundOffset = new THREE.Vector3(-center.x, -bounds.min.y, -center.z);

  let meshCount = 0;
  let totalVertices = 0;
  let shadowCasters = 0;
  const materialNames = new Set();
  const wheelGroups = {};
  const caliperGroups = {};

  scene.traverse((obj) => {
    if (WHEEL_GROUP_NAMES.includes(obj.name)) {
      wheelGroups[obj.name] = obj;
    }
    if (CALIPER_GROUP_NAMES.includes(obj.name)) {
      caliperGroups[obj.name] = obj;
    }

    if (!obj.isMesh) return;
    if (HIDDEN_MESH_NAMES.has(obj.name)) {
      obj.visible = false;
      obj.castShadow = false;
      return;
    }
    meshCount += 1;

    const posAttr = obj.geometry?.attributes?.position;
    const vertCount = posAttr ? posAttr.count : 0;
    totalVertices += vertCount;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      if (m?.name) materialNames.add(m.name);
    });

    // Performance optimization for integrated GPUs:
    // Cast shadows only from exterior, wheels, aero, and larger body meshes;
    // skip tiny micro-parts and interior meshes from the directional shadow pass.
    const matName = mats[0]?.name || '';
    const isInterior =
      matName.includes('Interior') ||
      matName.includes('hud_f_w') ||
      matName.includes('material_9') ||
      matName === 'Material.001';
    const isTiny = vertCount < 80;

    // Skip directional shadow sampling on deep dark cabin headliner/carpets/trims inside closed roof
    const receivesDirectionalShadow =
      !isInterior ||
      matName.includes('InteriorTilling') ||
      matName.includes('Seat') ||
      matName.includes('Wood');
    const isWindowOrBrake =
      matName.includes('Window') ||
      matName.includes('Calliper') ||
      matName === 'Material_25';
    const shouldCastShadow = !isInterior && !isTiny && !isWindowOrBrake;
    obj.castShadow = shouldCastShadow;
    obj.receiveShadow = receivesDirectionalShadow;
    if (shouldCastShadow) shadowCasters += 1;

    // Ensure geometry bounding sphere exists for reliable frustum culling
    if (obj.geometry && !obj.geometry.boundingSphere) {
      obj.geometry.computeBoundingSphere();
    }
  });

  return {
    bounds: {
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
      size: size.toArray(),
      center: center.toArray(),
    },
    groundOffset: groundOffset.toArray(),
    stats: {
      meshCount,
      totalVertices,
      uniqueMaterialCount: materialNames.size,
      shadowCasters,
    },
    assemblies: {
      wheelGroups: Object.keys(wheelGroups),
      caliperGroups: Object.keys(caliperGroups),
    },
  };
}

