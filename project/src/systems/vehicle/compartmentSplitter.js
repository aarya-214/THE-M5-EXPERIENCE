import * as THREE from 'three';

export const COMPARTMENT_SPECS = {
  hood: {
    id: 'hood',
    label: 'Front Bonnet',
    hinge: [0.0, 1.046, 0.942],
    openAngle: -0.72, // Negative X rotation lifts front nose (+Z) upward ~41° around rear cowl hinges
  },
  boot: {
    id: 'boot',
    label: 'Rear Boot (Dikki)',
    hinge: [0.0, 1.145, -1.888],
    openAngle: 0.92, // Positive X rotation lifts rear trunk tail (-Z) upward ~53° around top hinges
  },
};

const HOOD_WHOLE_NODES = new Set([
  'Object_4459', // Main vented BMW M5 bonnet assembly
  'Object_64', // Front hood BMW roundel emblem layer A
  'Object_4344', // Front hood BMW roundel emblem layer B
]);

const BOOT_WHOLE_NODES = new Set([
  'Object_4579', // Rear M Carbon decklid spoiler
  'Object_4330', // Rear number plate plinth
  'Object_4469', // Rear number plate surround frame
  'Object_149',
  'Object_153',
  'Object_157',
  'Object_161',
  'Object_165',
  'Object_169',
  'Object_173',
  'Object_177',
  'Object_181',
  'Object_185',
  'Object_189',
  'Object_193',
  'Object_197',
  'Object_201',
  'Object_3893',
]);

// Sparse placeholder rods & z-fighting cowl duplicates inside the hollow GLB under-bonnet bay
// (replaced cleanly by the structured BMW M5 G90 S68 engine compartment assembly)
const STRAY_ENGINE_BAY_NODES = new Set([
  'Object_122', // Floating loose bay tubes/rods (z: 1.32..1.96)
  'Object_114', // Asymmetric floating bay vent block (x: +0.265, y: 0.92)
  'Object_4374', // Duplicate of Object_114
  'Object_76', // Z-fighting duplicate of Object_118 cowl honeycomb grille
  'Object_4337', // Duplicate of Object_118 cowl honeycomb grille
  'Object_4379', // Duplicate of Object_118 cowl honeycomb grille
]);

function partitionCompartmentIslands(geometry, matrixWorld, { weldSpatial = true } = {}) {
  const posAttr = geometry.attributes.position;
  const indexAttr = geometry.index;
  if (!posAttr || !indexAttr) return null;

  const vCount = posAttr.count;
  const indices = indexAttr.array;
  const parent = new Int32Array(vCount).fill(-1);

  const find = (x) => {
    let r = x;
    while (parent[r] >= 0) r = parent[r];
    let c = x;
    while (c !== r) {
      const n = parent[c];
      parent[c] = r;
      c = n;
    }
    return r;
  };

  const unite = (a, b) => {
    let ra = find(a);
    let rb = find(b);
    if (ra === rb) return;
    if (parent[ra] > parent[rb]) {
      const t = ra;
      ra = rb;
      rb = t;
    }
    parent[ra] += parent[rb];
    parent[rb] = ra;
  };

  const posMap = new Map();
  const worldPos = new Float32Array(vCount * 3);
  const v = new THREE.Vector3();

  for (let i = 0; i < vCount; i++) {
    v.fromBufferAttribute(posAttr, i).applyMatrix4(matrixWorld);
    worldPos[i * 3] = v.x;
    worldPos[i * 3 + 1] = v.y;
    worldPos[i * 3 + 2] = v.z;
    if (weldSpatial) {
      const key = `${Math.round(v.x * 1500)}_${Math.round(v.y * 1500)}_${Math.round(v.z * 1500)}`;
      const prev = posMap.get(key);
      if (prev !== undefined) unite(prev, i);
      else posMap.set(key, i);
    }
  }

  for (let i = 0; i < indices.length; i += 3) {
    unite(indices[i], indices[i + 1]);
    unite(indices[i + 1], indices[i + 2]);
  }

  const buckets = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i];
    const b = indices[i + 1];
    const c = indices[i + 2];
    const root = find(a);
    let entry = buckets.get(root);
    if (!entry) {
      entry = { triIndices: [], box: new THREE.Box3() };
      buckets.set(root, entry);
    }
    entry.triIndices.push(a, b, c);
    for (const vi of [a, b, c]) {
      v.set(worldPos[vi * 3], worldPos[vi * 3 + 1], worldPos[vi * 3 + 2]);
      entry.box.expandByPoint(v);
    }
  }

  return buckets;
}

function createIndexedSubGeometry(sourceGeom, triIndices) {
  const attributes = sourceGeom.attributes;
  const vertMap = new Map();
  const compactVerts = [];
  const newIndices = new Uint32Array(triIndices.length);

  for (let i = 0; i < triIndices.length; i++) {
    const oi = triIndices[i];
    let ni = vertMap.get(oi);
    if (ni === undefined) {
      ni = compactVerts.length;
      vertMap.set(oi, ni);
      compactVerts.push(oi);
    }
    newIndices[i] = ni;
  }

  const geom = new THREE.BufferGeometry();
  const vCount = compactVerts.length;

  for (const name of Object.keys(attributes)) {
    const srcAttr = attributes[name];
    const itemSize = srcAttr.itemSize;
    const ArrayCtor = srcAttr.array.constructor;
    const arr = new ArrayCtor(vCount * itemSize);
    for (let i = 0; i < vCount; i++) {
      const oi = compactVerts[i];
      for (let k = 0; k < itemSize; k++) {
        arr[i * itemSize + k] = srcAttr.array[oi * itemSize + k];
      }
    }
    geom.setAttribute(name, new THREE.BufferAttribute(arr, itemSize, srcAttr.normalized));
  }

  geom.setIndex(
    vCount > 65535
      ? new THREE.BufferAttribute(newIndices, 1)
      : new THREE.BufferAttribute(Uint16Array.from(newIndices), 1)
  );
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Classifies island bounds inside source meshes for Boot Lid (`boot`) vs stationary Body (`body`).
 */
function classifyBootIsland(box, { kind }) {
  const maxAbsX = Math.max(Math.abs(box.min.x), Math.abs(box.max.x));
  const centerAbsX = Math.abs((box.min.x + box.max.x) * 0.5);
  if (kind === 'paint') {
    // Topology-only painted boot outer & inner decklid panels (never catches bumper or rear fenders)
    return maxAbsX <= 0.67 && box.min.y >= 0.64 && box.max.z <= -1.87 ? 'boot' : 'body';
  }
  if (kind === 'base') {
    return maxAbsX <= 0.64 && box.min.y >= 0.6 && box.max.z <= -2.22 ? 'boot' : 'body';
  }
  if (kind === 'grille') {
    // Boot-mounted grille/trim & latch clip pieces (`z <= -2.10`, cleanly above floor sill `min.y >= 0.68`)
    return maxAbsX <= 0.60 && box.min.y >= 0.68 && box.max.z <= -2.10 ? 'boot' : 'body';
  }
  if (kind === 'liner') {
    // Topology-only inner trunk lid liner + underside rubber bumper stops (`±0.47`) & latch trims (`min.y >= 0.648`),
    // while keeping the stationary trunk floor sill bezel (`min.y <= 0.64`, `z ~ -2.38..-2.26`) anchored to the body.
    return maxAbsX <= 0.67 && box.min.y >= 0.648 && box.max.z <= -1.94 ? 'boot' : 'body';
  }
  if (kind === 'light') {
    // Boot-mounted taillight housings, reflectors, reverse lenses & rear camera lens
    return maxAbsX <= 0.648 && centerAbsX <= 0.635 && box.min.y >= 0.82 && box.max.z <= -2.32 ? 'boot' : 'body';
  }
  return 'body';
}

/**
 * Non-destructively separates the Front Bonnet (`hood`) and Rear Boot (`boot` / Dikki)
 * at runtime around physically accurate cowl/trunk hinges while preserving all four doors,
 * lights, emblems, rear spoiler, paint/carbon customization, and original meshes.
 */
export function prepareSplitCompartments(root) {
  if (!root) {
    return { pivots: {}, restore: () => {} };
  }

  root.updateMatrixWorld(true);

  const pivots = {};
  const invRootMatrix = new THREE.Matrix4().copy(root.matrixWorld).invert();

  for (const spec of Object.values(COMPARTMENT_SPECS)) {
    const pivot = new THREE.Group();
    pivot.name = `CompartmentPivot_${spec.id.toUpperCase()}`;
    const localHinge = new THREE.Vector3(...spec.hinge).applyMatrix4(invRootMatrix);
    pivot.position.copy(localHinge);
    pivot.userData.compartmentId = spec.id;
    pivot.userData.openAngle = spec.openAngle;
    root.add(pivot);
    pivots[spec.id] = pivot;
  }

  root.updateMatrixWorld(true);

  const createdGeometries = [];
  const createdMeshes = [];
  const hiddenOriginals = [];
  const movedOriginalMeshes = [];

  const reparentWholeMesh = (srcMesh, targetParent, compId) => {
    const origParent = srcMesh.parent;
    const origPos = srcMesh.position.clone();
    const origQuat = srcMesh.quaternion.clone();
    const origScale = srcMesh.scale.clone();

    targetParent.updateMatrixWorld(true);
    const relMatrix = new THREE.Matrix4()
      .copy(targetParent.matrixWorld)
      .invert()
      .multiply(srcMesh.matrixWorld);

    origParent.remove(srcMesh);
    srcMesh.position.set(0, 0, 0);
    srcMesh.quaternion.identity();
    srcMesh.scale.set(1, 1, 1);
    srcMesh.applyMatrix4(relMatrix);
    srcMesh.userData.compartmentId = compId;
    targetParent.add(srcMesh);

    movedOriginalMeshes.push({
      mesh: srcMesh,
      origParent,
      origPos,
      origQuat,
      origScale,
    });
  };

  const spawnSplitPart = (srcMesh, targetParent, triIndices, nameSuffix, extraUserData = {}) => {
    const geom = createIndexedSubGeometry(srcMesh.geometry, triIndices);
    createdGeometries.push(geom);

    const mesh = new THREE.Mesh(geom, srcMesh.userData.__originalMaterial || srcMesh.material);
    mesh.name = `${srcMesh.name}_${nameSuffix}`;
    mesh.castShadow = srcMesh.castShadow;
    mesh.receiveShadow = srcMesh.receiveShadow;
    mesh.userData = {
      ...srcMesh.userData,
      ...extraUserData,
      isRuntimeCompartmentSplitPart: true,
    };

    targetParent.updateMatrixWorld(true);
    const relMatrix = new THREE.Matrix4()
      .copy(targetParent.matrixWorld)
      .invert()
      .multiply(srcMesh.matrixWorld);
    mesh.applyMatrix4(relMatrix);

    targetParent.add(mesh);
    createdMeshes.push(mesh);
    return mesh;
  };

  const isFloatingUnderHoodBracket = (box, kind) => {
    if (kind !== 'base') return false;
    const maxAbsX = Math.max(Math.abs(box.min.x), Math.abs(box.max.x));
    return box.min.y >= 0.97 && box.min.z >= 1.30 && box.max.z <= 1.56 && maxAbsX <= 0.42;
  };

  const applyIslandSplit = (srcMesh, { kind, weldSpatial = true }) => {
    const buckets = partitionCompartmentIslands(srcMesh.geometry, srcMesh.matrixWorld, { weldSpatial });
    if (!buckets) return;
    const bootTris = [];
    const bodyTris = [];
    let droppedFloating = false;
    for (const bucket of buckets.values()) {
      if (isFloatingUnderHoodBracket(bucket.box, kind)) {
        droppedFloating = true;
        continue;
      }
      if (classifyBootIsland(bucket.box, { kind }) === 'boot') {
        bootTris.push(...bucket.triIndices);
      } else {
        bodyTris.push(...bucket.triIndices);
      }
    }
    if (!bootTris.length && !droppedFloating) return;
    if (bodyTris.length) {
      spawnSplitPart(srcMesh, srcMesh.parent, bodyTris, 'StayBody');
    }
    if (bootTris.length) {
      spawnSplitPart(srcMesh, pivots.boot, bootTris, 'BOOT', { compartmentId: 'boot' });
    }
    srcMesh.userData.__preCompartmentSplitVisible = srcMesh.visible;
    srcMesh.visible = false;
    hiddenOriginals.push(srcMesh);
  };

  // Collect all active visible meshes BEFORE modifying hierarchy
  const candidateMeshes = [];
  root.traverse((obj) => {
    if (obj.isMesh && obj.visible) {
      candidateMeshes.push(obj);
    }
  });

  for (const srcMesh of candidateMeshes) {
    if (!srcMesh.parent || !srcMesh.geometry) continue;
    // Never touch meshes already attached to swinging doors
    if (srcMesh.userData?.doorId || srcMesh.userData?.doorIslandId) continue;

    // 0. Hide stray GLB placeholder bay rods & z-fighting cowl grille duplicates non-destructively
    if (STRAY_ENGINE_BAY_NODES.has(srcMesh.name)) {
      srcMesh.userData.__preCompartmentSplitVisible = srcMesh.visible;
      srcMesh.visible = false;
      hiddenOriginals.push(srcMesh);
      continue;
    }

    // 1. Whole Front Bonnet meshes (`Object_4459` vented hood + front hood roundel)
    if (HOOD_WHOLE_NODES.has(srcMesh.name)) {
      srcMesh.userData.nodeNameOverride = srcMesh.userData.nodeNameOverride || srcMesh.name;
      reparentWholeMesh(srcMesh, pivots.hood, 'hood');
      continue;
    }

    // 2. Whole Rear Boot meshes (carbon spoiler, plate surround, rear BMW & M5 emblems)
    if (BOOT_WHOLE_NODES.has(srcMesh.name)) {
      srcMesh.userData.nodeNameOverride = srcMesh.userData.nodeNameOverride || srcMesh.name;
      reparentWholeMesh(srcMesh, pivots.boot, 'boot');
      continue;
    }

    // 3. Shared BMW badge mesh (`Object_82`): split front hood roundel -> hood, rear trunk roundel -> boot
    if (srcMesh.name === 'Object_82') {
      const buckets = partitionCompartmentIslands(srcMesh.geometry, srcMesh.matrixWorld, {
        weldSpatial: false,
      });
      if (!buckets) continue;
      const hoodTris = [];
      const bootTris = [];
      const bodyTris = [];
      for (const bucket of buckets.values()) {
        const b = bucket.box;
        if (b.min.z > 2.3 && Math.max(Math.abs(b.min.x), Math.abs(b.max.x)) <= 0.12) {
          hoodTris.push(...bucket.triIndices);
        } else if (
          b.max.z < -2.35 &&
          Math.max(Math.abs(b.min.x), Math.abs(b.max.x)) <= 0.60 &&
          b.min.y >= 0.85
        ) {
          bootTris.push(...bucket.triIndices);
        } else {
          bodyTris.push(...bucket.triIndices);
        }
      }
      if (hoodTris.length || bootTris.length) {
        if (bodyTris.length) {
          spawnSplitPart(srcMesh, srcMesh.parent, bodyTris, 'BadgeBody', {
            nodeNameOverride: 'Object_82',
          });
        }
        if (hoodTris.length) {
          spawnSplitPart(srcMesh, pivots.hood, hoodTris, 'BadgeHood', {
            compartmentId: 'hood',
            nodeNameOverride: 'Object_82',
          });
        }
        if (bootTris.length) {
          spawnSplitPart(srcMesh, pivots.boot, bootTris, 'BadgeBoot', {
            compartmentId: 'boot',
            nodeNameOverride: 'Object_82',
          });
        }
        srcMesh.userData.__preCompartmentSplitVisible = srcMesh.visible;
        srcMesh.visible = false;
        hiddenOriginals.push(srcMesh);
      }
      continue;
    }

    // 4. Painted body mesh (`Object_70_Body` or `Object_70`): topology-only isolation of boot lid & inner flanges
    if (srcMesh.name === 'Object_70_Body' || srcMesh.name === 'Object_70') {
      applyIslandSplit(srcMesh, { kind: 'paint', weldSpatial: false });
      continue;
    }

    // 5. Base trim mesh (`Object_86_Body` or `Object_86`): rear boot camera/handle/lamp trims
    if (srcMesh.name === 'Object_86_Body' || srcMesh.name === 'Object_86') {
      applyIslandSplit(srcMesh, { kind: 'base', weldSpatial: false });
      continue;
    }

    // 5b. Boot-mounted grille/camera housing trim (`Object_106`)
    if (srcMesh.name === 'Object_106') {
      applyIslandSplit(srcMesh, { kind: 'grille', weldSpatial: false });
      continue;
    }

    // 6. Boot-mounted inner carpet/liner, bumper stops & lid latch from Object_126 / Object_129 (topology-only)
    if (
      (srcMesh.name.startsWith('Object_126') || srcMesh.name.startsWith('Object_129')) &&
      srcMesh.userData?.interiorZoneOverride
    ) {
      applyIslandSplit(srcMesh, { kind: 'liner', weldSpatial: false });
      continue;
    }

    // 7. Boot-mounted taillight emitters, buckets, rear lenses & backup camera/reverse lenses
    if (
      srcMesh.userData?.isRuntimeLightPart &&
      (srcMesh.name.startsWith('Object_4384') ||
        srcMesh.name.startsWith('Object_141') ||
        srcMesh.name.startsWith('Object_145') ||
        srcMesh.name.includes('lightRearLens') ||
        srcMesh.name.includes('exteriorGlass'))
    ) {
      applyIslandSplit(srcMesh, { kind: 'light', weldSpatial: false });
    }
  }

  root.updateMatrixWorld(true);

  return {
    pivots,
    restore() {
      for (const item of movedOriginalMeshes) {
        item.mesh.parent?.remove(item.mesh);
        item.mesh.position.copy(item.origPos);
        item.mesh.quaternion.copy(item.origQuat);
        item.mesh.scale.copy(item.origScale);
        delete item.mesh.userData.compartmentId;
        item.origParent.add(item.mesh);
      }
      for (const m of hiddenOriginals) {
        m.visible =
          m.userData.__preCompartmentSplitVisible !== undefined
            ? m.userData.__preCompartmentSplitVisible
            : true;
        delete m.userData.__preCompartmentSplitVisible;
      }
      for (const m of createdMeshes) {
        m.parent?.remove(m);
      }
      for (const g of createdGeometries) {
        g.dispose();
      }
      for (const p of Object.values(pivots)) {
        p.parent?.remove(p);
      }
    },
  };
}
