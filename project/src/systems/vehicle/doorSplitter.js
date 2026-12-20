import * as THREE from 'three';

export const DOOR_SPECS = {
  lf: {
    id: 'lf',
    label: 'Front Left (Driver)',
    side: 1,
    isFront: true,
    // Hinge placed cleanly at outer fender-to-door leading seam so opening never clips the fender
    hinge: [0.936, 0.0, 0.924],
    openAngle: -0.96, // Swings outward toward +X
  },
  rf: {
    id: 'rf',
    label: 'Front Right (Passenger)',
    side: -1,
    isFront: true,
    hinge: [-0.936, 0.0, 0.924],
    openAngle: 0.96, // Swings outward toward -X
  },
  lr: {
    id: 'lr',
    label: 'Rear Left',
    side: 1,
    isFront: false,
    // Hinge placed cleanly at outer B-pillar seam
    hinge: [0.940, 0.0, -0.196],
    openAngle: -0.92,
  },
  rr: {
    id: 'rr',
    label: 'Rear Right',
    side: -1,
    isFront: false,
    hinge: [-0.940, 0.0, -0.196],
    openAngle: 0.92,
  },
};

// Fixed windshield/A-pillar cowl clips & C-pillar trims that must remain on stationary body
const BODY_ONLY_MESHES = new Set([
  'Object_3137',
  'Object_3265',
  'Object_3317',
  'Object_3365',
  'Object_3369',
  'Object_3433',
  'Object_637',
  'Object_641',
  'Object_649',
  'int_misc-material006',
]);

function partitionConnectedIslands(geometry, matrixWorld) {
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
    const key = `${Math.round(v.x * 1500)}_${Math.round(v.y * 1500)}_${Math.round(v.z * 1500)}`;
    const prev = posMap.get(key);
    if (prev !== undefined) unite(prev, i);
    else posMap.set(key, i);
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

  return { buckets, worldPos };
}

function createIndexedSubGeometry(sourceGeom, triIndices) {
  const attributes = sourceGeom.attributes;
  const attrNames = Object.keys(attributes);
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

  for (const name of attrNames) {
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
 * Classifies a whole world-space island or mesh into one of the four doors (`lf`, `rf`, `lr`, `rr`) or `body`.
 */
function classifyDoorForBounds(center, box, triCount = 0) {
  const cx = center.x;
  const cz = center.z;
  const cy = center.y;
  const minAbsX = Math.min(Math.abs(box.min.x), Math.abs(box.max.x));
  const sz = new THREE.Vector3();
  box.getSize(sz);

  // Full chassis or cross-car compound islands never rotate
  if (triCount > 8000 || sz.x > 0.60 || sz.z > 1.38 || minAbsX < 0.56) {
    return 'body';
  }

  // Exclude stationary windshield lower cowl clips at z > 0.85, y > 1.00 inside A-pillar
  if (box.min.z > 0.78 && box.min.y > 0.99 && Math.abs(cx) < 0.80) {
    return 'body';
  }

  // Exclude stationary A-pillar tweeter grilles inside cabin (`|x| ~ 0.65..0.71, y > 1.03, z > 0.52`)
  if (cy > 1.03 && box.min.z > 0.52 && minAbsX < 0.715) {
    return 'body';
  }

  // Side Mirror Assembly (Front Doors Only: |x| > 0.78, y: 0.95..1.19, z: 0.43..0.76)
  if (Math.abs(cx) > 0.78 && cy > 0.95 && cy < 1.19 && cz > 0.43 && cz < 0.76 && sz.z < 0.45) {
    return cx > 0 ? 'lf' : 'rf';
  }

  // Front Door Skin, Frame, Window, Handles, Speakers & B-pillar sash (`Object_205`/`525` max.z >= -0.17)
  if (
    Math.abs(cx) > 0.64 &&
    cy > 0.33 &&
    cy < 1.44 &&
    box.min.z >= -0.365 &&
    box.max.z <= 0.95 &&
    (cz >= -0.22 || box.max.z >= -0.17) &&
    sz.z <= 1.32
  ) {
    return cx > 0 ? 'lf' : 'rf';
  }

  // Rear Door Skin, Frame, Window, Handles & Speakers (`min.y > 0.27` avoids wheel/brake parts)
  // Exclude fixed B-pillar inner trims/seals (`min.z >= -0.36 && max.z <= -0.22 && minAbsX < 0.72`)
  if (
    Math.abs(cx) > 0.64 &&
    box.min.y > 0.27 &&
    cy > 0.34 &&
    cy < 1.45 &&
    box.min.z >= -1.395 &&
    box.max.z <= -0.175 &&
    cz < -0.22 &&
    sz.z <= 1.24 &&
    !(box.min.z >= -0.36 && box.max.z <= -0.22 && minAbsX < 0.72)
  ) {
    return cx > 0 ? 'lr' : 'rr';
  }

  return 'body';
}

/**
 * Splits all four doors (`lf`, `rf`, `lr`, `rr`) non-destructively at runtime into four
 * articulated hinge groups (`THREE.Group`) with zero triangle tearing across cabin shells.
 */
export function prepareSplitDoors(root) {
  if (!root) {
    return { pivots: {}, windowGroups: {}, doorMeshesById: {}, restore: () => {} };
  }

  root.updateMatrixWorld(true);

  const pivots = {};
  const windowGroups = {};
  const invRootMatrix = new THREE.Matrix4().copy(root.matrixWorld).invert();

  for (const spec of Object.values(DOOR_SPECS)) {
    const pivot = new THREE.Group();
    pivot.name = `DoorPivot_${spec.id.toUpperCase()}`;
    const localHinge = new THREE.Vector3(...spec.hinge).applyMatrix4(invRootMatrix);
    pivot.position.copy(localHinge);
    pivot.userData.doorId = spec.id;
    pivot.userData.openAngle = spec.openAngle;
    root.add(pivot);
    pivots[spec.id] = pivot;

    const winGroup = new THREE.Group();
    winGroup.name = `DoorWindows_${spec.id.toUpperCase()}`;
    pivot.add(winGroup);
    windowGroups[spec.id] = winGroup;
  }

  root.updateMatrixWorld(true);

  const createdGeometries = [];
  const createdMeshes = [];
  const hiddenOriginals = [];
  const movedOriginalMeshes = [];
  const doorMeshesById = { lf: [], rf: [], lr: [], rr: [] };

  const reparentExistingMesh = (srcMesh, targetParent, dId) => {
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
    srcMesh.userData.doorId = dId;
    targetParent.add(srcMesh);
    doorMeshesById[dId].push(srcMesh);

    movedOriginalMeshes.push({
      mesh: srcMesh,
      origParent,
      origPos,
      origQuat,
      origScale,
    });
  };

  const spawnPartUnderParent = (srcMesh, targetParent, triIndices, nameSuffix, extraUserData = {}) => {
    const geom = createIndexedSubGeometry(srcMesh.geometry, triIndices);
    createdGeometries.push(geom);

    const mesh = new THREE.Mesh(geom, srcMesh.userData.__originalMaterial || srcMesh.material);
    mesh.name = `${srcMesh.name}_${nameSuffix}`;
    mesh.castShadow = srcMesh.castShadow;
    mesh.receiveShadow = srcMesh.receiveShadow;
    mesh.userData = {
      ...srcMesh.userData,
      ...extraUserData,
      isRuntimeDoorSplitPart: true,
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

  // Collect candidate meshes BEFORE modifying tree
  const allMeshes = [];
  root.traverse((obj) => {
    if (obj.isMesh && obj.visible) allMeshes.push(obj);
  });

  const ISLAND_SPLIT_MESHES = new Set([
    'Object_58', // Door-end / dash-corner trim bezel variant A
    'Object_70', // Exterior body + door paint panels
    'Object_86', // Base matte handles, mirror stalks, window frames & seals
    'Object_94', // Door-end / dash-corner carbon trim bezel variant B
    'Object_110', // Bowers & Wilkins speaker grilles
    'Object_4301', // Exterior window & mirror lens glass
    'Object_4305', // Interior window glass
    'Object_4355', // Door-end / dash-corner trim bezel variant C
    'Object_4625', // Door-end / dash-corner trim bezel variant D
  ]);

  for (const srcMesh of allMeshes) {
    if (!srcMesh.parent || !srcMesh.geometry) continue;
    const matName = srcMesh.material?.name || '';

    // 1. Pre-isolated door interior meshes from interiorSplitter (whole coherent door islands only!)
    const taggedDoorId = srcMesh.userData?.doorIslandId;
    if (taggedDoorId && pivots[taggedDoorId]) {
      reparentExistingMesh(srcMesh, pivots[taggedDoorId], taggedDoorId);
      continue;
    }

    // Never split stationary cabin interior meshes (`!doorIslandId`), seatbelts, lights, wheels, brakes
    if (
      srcMesh.userData?.isRuntimeInteriorPart ||
      srcMesh.userData?.interiorZoneOverride ||
      BODY_ONLY_MESHES.has(srcMesh.name) ||
      srcMesh.name === 'Object_90' ||
      matName.includes('Interior') ||
      matName === '0.005' ||
      matName.includes('Brake') ||
      matName.includes('rotor') ||
      matName.includes('brass') ||
      matName.includes('Material_25') ||
      matName.includes('paint_') ||
      matName.includes('metalicpaint') ||
      matName.includes('badge') ||
      (srcMesh.parent?.name || '').includes('wheel') ||
      (srcMesh.parent?.name || '').includes('SUSP')
    ) {
      continue;
    }

    // 2. Front mirror caps (`Object_4479`) and lower painted housings (`Object_4351`)
    if (srcMesh.name === 'Object_4479' || srcMesh.name === 'Object_4351') {
      const partData = partitionConnectedIslands(srcMesh.geometry, srcMesh.matrixWorld);
      if (!partData) continue;
      const leftTris = [];
      const rightTris = [];
      const cTmp = new THREE.Vector3();
      for (const bucket of partData.buckets.values()) {
        bucket.box.getCenter(cTmp);
        if (cTmp.x >= 0) leftTris.push(...bucket.triIndices);
        else rightTris.push(...bucket.triIndices);
      }
      const zoneName = srcMesh.name === 'Object_4479' ? 'mirrorCaps' : 'mirrorLowerHousing';
      if (leftTris.length) {
        doorMeshesById.lf.push(
          spawnPartUnderParent(srcMesh, pivots.lf, leftTris, 'LF', {
            doorId: 'lf',
            zoneOverride: zoneName,
          })
        );
      }
      if (rightTris.length) {
        doorMeshesById.rf.push(
          spawnPartUnderParent(srcMesh, pivots.rf, rightTris, 'RF', {
            doorId: 'rf',
            zoneOverride: zoneName,
          })
        );
      }
      srcMesh.userData.__preDoorSplitVisible = srcMesh.visible;
      srcMesh.visible = false;
      hiddenOriginals.push(srcMesh);
      continue;
    }

    // 3. Connected-island split for Object_70, Object_86, Object_110, Object_4301, Object_4305
    if (ISLAND_SPLIT_MESHES.has(srcMesh.name)) {
      const isGlass = srcMesh.name === 'Object_4301' || srcMesh.name === 'Object_4305';
      const partData = partitionConnectedIslands(srcMesh.geometry, srcMesh.matrixWorld);
      if (!partData) continue;

      const bucketsByGroup = {
        body: [],
        lf: [],
        lfWin: [],
        rf: [],
        rfWin: [],
        lr: [],
        lrWin: [],
        rr: [],
        rrWin: [],
      };
      const cTemp = new THREE.Vector3();

      for (const bucket of partData.buckets.values()) {
        bucket.box.getCenter(cTemp);
        const triCount = bucket.triIndices.length / 3;
        const cls = classifyDoorForBounds(cTemp, bucket.box, triCount);
        if (cls === 'body') {
          bucketsByGroup.body.push(...bucket.triIndices);
        } else {
          // Only side-door window panes (not mirror glass lenses at |x| > 0.88) roll down
          const isRollableGlass = isGlass && Math.abs(cTemp.x) < 0.85 && cTemp.y > 0.86;
          const key = isRollableGlass ? `${cls}Win` : cls;
          bucketsByGroup[key].push(...bucket.triIndices);
        }
      }

      if (
        bucketsByGroup.lf.length ||
        bucketsByGroup.lfWin.length ||
        bucketsByGroup.rf.length ||
        bucketsByGroup.rfWin.length ||
        bucketsByGroup.lr.length ||
        bucketsByGroup.lrWin.length ||
        bucketsByGroup.rr.length ||
        bucketsByGroup.rrWin.length
      ) {
        if (bucketsByGroup.body.length) {
          spawnPartUnderParent(srcMesh, srcMesh.parent, bucketsByGroup.body, 'Body');
        }
        for (const dId of ['lf', 'rf', 'lr', 'rr']) {
          if (bucketsByGroup[dId].length) {
            const m = spawnPartUnderParent(srcMesh, pivots[dId], bucketsByGroup[dId], dId.toUpperCase(), {
              doorId: dId,
            });
            doorMeshesById[dId].push(m);
          }
          if (bucketsByGroup[`${dId}Win`].length) {
            const mw = spawnPartUnderParent(
              srcMesh,
              windowGroups[dId],
              bucketsByGroup[`${dId}Win`],
              `${dId.toUpperCase()}_Win`,
              { doorId: dId, isDoorWindowMesh: true }
            );
            doorMeshesById[dId].push(mw);
          }
        }
        srcMesh.userData.__preDoorSplitVisible = srcMesh.visible;
        srcMesh.visible = false;
        hiddenOriginals.push(srcMesh);
      }
      continue;
    }

    // 4. Standalone small door hardware meshes (window frames, seals, latches, handles)
    const box = new THREE.Box3().setFromObject(srcMesh);
    const center = new THREE.Vector3();
    box.getCenter(center);
    const triCount = srcMesh.geometry.index ? srcMesh.geometry.index.count / 3 : 0;
    const doorTarget = classifyDoorForBounds(center, box, triCount);

    if (doorTarget !== 'body') {
      reparentExistingMesh(srcMesh, pivots[doorTarget], doorTarget);
    }
  }

  root.updateMatrixWorld(true);

  return {
    pivots,
    windowGroups,
    doorMeshesById,
    restore() {
      for (const item of movedOriginalMeshes) {
        item.mesh.parent?.remove(item.mesh);
        item.mesh.position.copy(item.origPos);
        item.mesh.quaternion.copy(item.origQuat);
        item.mesh.scale.copy(item.origScale);
        delete item.mesh.userData.doorId;
        item.origParent.add(item.mesh);
      }
      for (const m of hiddenOriginals) {
        m.visible =
          m.userData.__preDoorSplitVisible !== undefined ? m.userData.__preDoorSplitVisible : true;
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
