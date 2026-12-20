import * as THREE from 'three';

const SOURCE_INTERIOR_NODES = new Set(['Object_126', 'Object_129']);
const CABIN_SEATBELT_NODES = new Set([
  'SeatBelt_Geo_lodA',
  'Object_3789',
  'Object_3793',
  'Object_3797',
  'Object_3801',
  'Object_3881',
  'Object_3885',
  'Object_3889',
  'Object_4297',
]);

/**
 * Union-Find over spatially welded vertex positions so hard-edged GLB islands
 * connected by shared 3D coordinates stay together as one coherent physical part.
 */
function partitionGeometryIslands(geometry, localToGroundedMatrix) {
  const posAttr = geometry.attributes.position;
  const indexAttr = geometry.index;
  if (!posAttr || !indexAttr) return null;

  const vCount = posAttr.count;
  const indices = indexAttr.array;
  const parent = new Int32Array(vCount).fill(-1);

  const find = (x) => {
    let r = x;
    while (parent[r] >= 0) r = parent[r];
    let curr = x;
    while (curr !== r) {
      const next = parent[curr];
      parent[curr] = r;
      curr = next;
    }
    return r;
  };

  const unite = (a, b) => {
    let ra = find(a);
    let rb = find(b);
    if (ra === rb) return;
    if (parent[ra] > parent[rb]) {
      const tmp = ra;
      ra = rb;
      rb = tmp;
    }
    parent[ra] += parent[rb];
    parent[rb] = ra;
  };

  const posMap = new Map();
  const groundedPositions = new Float32Array(vCount * 3);
  const vTemp = new THREE.Vector3();

  for (let i = 0; i < vCount; i++) {
    vTemp.fromBufferAttribute(posAttr, i).applyMatrix4(localToGroundedMatrix);
    groundedPositions[i * 3] = vTemp.x;
    groundedPositions[i * 3 + 1] = vTemp.y;
    groundedPositions[i * 3 + 2] = vTemp.z;

    const key = `${Math.round(vTemp.x * 1500)}_${Math.round(vTemp.y * 1500)}_${Math.round(
      vTemp.z * 1500
    )}`;
    const existing = posMap.get(key);
    if (existing !== undefined) {
      unite(existing, i);
    } else {
      posMap.set(key, i);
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
    let bucket = buckets.get(root);
    if (!bucket) {
      bucket = {
        triIndices: [],
        box: new THREE.Box3(),
      };
      buckets.set(root, bucket);
    }
    bucket.triIndices.push(a, b, c);
    for (const vi of [a, b, c]) {
      vTemp.set(
        groundedPositions[vi * 3],
        groundedPositions[vi * 3 + 1],
        groundedPositions[vi * 3 + 2]
      );
      bucket.box.expandByPoint(vTemp);
    }
  }

  return { buckets, groundedPositions };
}

/**
 * Determines whether a WHOLE connected interior island inside `Object_126` / `Object_129`
 * belongs completely to one of the four swinging doors (`lf`, `rf`, `lr`, `rr`), or belongs
 * to the stationary cabin (`null`). Whole-island classification prevents any torn triangles
 * or spikes across the cabin-to-door boundary.
 */
function classifyInteriorDoorIsland(center, box, size, triCount) {
  // Huge multi-region cabin shells (dashboard/floor/pillars/seats) never belong to a door
  if (triCount > 7000 || size.x > 0.55 || size.z > 1.38) {
    return null;
  }

  const absX = Math.abs(center.x);
  const minAbsX = Math.min(Math.abs(box.min.x), Math.abs(box.max.x));
  const maxAbsX = Math.max(Math.abs(box.min.x), Math.abs(box.max.x));

  // Door islands must stay strictly on the side outer envelope (never bridge into seats/tunnel)
  if (absX < 0.65 || minAbsX < 0.575) {
    return null;
  }

  // Exclude stationary M5 door-sill scuff plates (`max|x| < 0.86`), while keeping the outer front-door bottom seal (`max|x| > 0.86`)
  if (box.max.y < 0.415 && size.y < 0.06 && maxAbsX < 0.86) {
    return null;
  }

  // Exclude outer front seat side switch packs (`x ~ ±0.68, y ~ 0.44..0.50, z ~ 0.08..0.19`) attached to the front seat rails
  if (minAbsX < 0.692 && box.max.y < 0.54 && size.x < 0.06) {
    return null;
  }

  // Exclude stationary B-pillar seatbelt retractors / belt webbing (`x ~ ±0.66, z in -0.35..-0.02`)
  if (minAbsX < 0.70 && box.min.z >= -0.36 && box.max.z <= -0.02 && size.x < 0.09) {
    return null;
  }

  // Exclude stationary dashboard-corner trim & stitching islands (`|x| <= 0.73, y in 0.80..0.96, z >= 0.53`)
  if (box.min.z >= 0.53 && maxAbsX <= 0.73 && box.min.y >= 0.80 && box.max.y <= 0.96) {
    return null;
  }

  // Exclude stationary front fender-jamb weatherstrips (`z >= 0.868, y in 0.65..0.75, max|x| < 0.89`) flush on body A-pillar
  if (box.min.z >= 0.868 && box.min.y >= 0.65 && box.max.y <= 0.75 && size.x < 0.04 && maxAbsX < 0.89) {
    return null;
  }

  // Front door interior assemblies (`z` within front door span -0.37 .. +0.92)
  if (
    box.min.z >= -0.37 &&
    box.max.z <= 0.92 &&
    center.z >= -0.215 &&
    box.max.y <= 1.44 &&
    box.min.y >= 0.295
  ) {
    return center.x > 0 ? 'lf' : 'rf';
  }

  // Rear door interior assemblies (`z` within rear door span -1.405 .. -0.195),
  // excluding stationary B-pillar rear-edge clips/trims (`z in -0.36..-0.265, y in 0.74..0.99`)
  if (
    box.min.z >= -1.405 &&
    box.max.z <= -0.195 &&
    center.z < -0.215 &&
    box.max.y <= 1.445 &&
    box.min.y >= 0.30 &&
    !(box.min.z >= -0.36 && box.max.z <= -0.265 && box.min.y >= 0.74 && box.max.y <= 0.99 && maxAbsX <= 0.85)
  ) {
    return center.x > 0 ? 'lr' : 'rr';
  }

  return null;
}

/**
 * Classifies a 3D point/region inside isolated door islands into semantic door zones
 * (`interiorDoorTrim`, `interiorDoorLeather`, `interiorDoorCards`) so upholstery colors update cleanly.
 */
function classifyDoorSubZone(cx, cy, size, isCompound) {
  const absX = Math.abs(cx);
  if (cy > 0.78 && cy < 0.96 && (isCompound || size.y < 0.14)) {
    return 'interiorDoorTrim';
  }
  if (cy >= 0.56 && cy <= 0.80 && absX > 0.63) {
    return 'interiorDoorLeather';
  }
  return 'interiorDoorCards';
}

/**
 * Classifies stationary cabin points/islands into semantic interior zones.
 * Guaranteed never to be tagged as rotating door parts.
 */
function classifyCabinInteriorRegion(cx, cy, cz, min, max, size, isCompoundTriangle = false) {
  const absX = Math.abs(cx);

  // 1. BMW Curved Display bezel/housing
  if (
    min.x >= -0.24 &&
    max.x <= 0.62 &&
    min.y >= 0.905 &&
    max.y <= 1.09 &&
    min.z >= 0.525 &&
    max.z <= 0.665 &&
    size.x < 0.88
  ) {
    return 'interiorDisplayBezel';
  }

  // 2. Steering Wheel Assembly
  if (cx > 0.18 && cx < 0.60 && cy > 0.76 && cy < 1.03 && cz > 0.27 && cz < 0.51) {
    if (
      Math.abs(cx - 0.395) > 0.085 &&
      Math.abs(cx - 0.395) < 0.145 &&
      cz > 0.395 &&
      cz < 0.45 &&
      cy > 0.85 &&
      cy < 0.98 &&
      (isCompoundTriangle || size.x < 0.08)
    ) {
      return 'interiorSteeringPaddles';
    }
    if (!isCompoundTriangle && size.x < 0.13 && size.y < 0.15 && cz > 0.32) {
      return 'interiorSteeringTrim';
    }
    return 'interiorSteeringWheel';
  }

  // 3. Frameless Auto-Dimming Rearview Mirror
  if (absX < 0.18 && cy > 1.20 && cy < 1.40 && cz > 0.36 && cz < 0.58) {
    return 'interiorRearviewMirror';
  }

  // 4. Front Seat Headrests
  if (Math.abs(absX - 0.40) < 0.21 && cy > 1.00 && cy < 1.29 && cz > -0.56 && cz < -0.16) {
    return 'interiorSeatHeadrests';
  }

  // 5. Anthracite Headliner & Upper A/B/C Pillars
  if (cy > 1.21 || (cy > 1.09 && absX > 0.56)) {
    return 'interiorHeadliner';
  }

  // 6. M Sport Pedals
  if (cx > 0.16 && cx < 0.48 && cy < 0.53 && cz > 0.70 && cz < 1.05) {
    return 'interiorPedals';
  }

  // 7. Floor Carpets & Lower Tunnel Velour
  if (cy < 0.45 && absX < 0.78 && cz > -1.45 && cz < 1.05) {
    return 'interiorCarpets';
  }

  // 8. Centre Tunnel & Console
  if (absX < 0.185 && cz > -0.38 && cz < 0.69 && cy > 0.43 && cy < 0.83) {
    if (cz > 0.22 && cz < 0.35 && absX < 0.085 && cy > 0.735 && size.x < 0.08) {
      return 'interiorIdriveControls';
    }
    if (cz < -0.16 && cy < 0.70 && absX < 0.14) {
      return 'interiorRearPod';
    }
    if (cz >= -0.22 && cz <= 0.12 && cy >= 0.675 && cy <= 0.80 && absX < 0.145) {
      return 'interiorArmrest';
    }
    if (cz > 0.10 && cz < 0.67 && cy > 0.655 && cy < 0.765) {
      return 'interiorConsoleTrim';
    }
    return 'interiorDashboardLower';
  }

  // 9. Fixed B-pillar / door sill trim accents (`|x| > 0.60`) stay stationary on body
  if (absX > 0.60 && cy > 0.42 && cy < 1.16 && cz > -1.35 && cz < 0.78) {
    return 'interiorDoorCards';
  }

  // 10. Dashboard Assembly (`z > 0.44`)
  if (cz > 0.44 && cy > 0.45 && cy < 1.15) {
    if (cy >= 0.935 && cz > 0.48) {
      return 'interiorDashboardUpper';
    }
    if (cy >= 0.765 && cy < 0.935 && cz >= 0.45 && cz < 0.72) {
      return 'interiorDashboardTrim';
    }
    return 'interiorDashboardLower';
  }

  // 11. Front & Rear Seat shells, backs, cushions & bolsters
  return 'interiorSeatShells';
}

/**
 * Generates compact indexed geometry with box-projected world-scale UVs (`uv`).
 */
function buildPartitionedGeometry(sourceGeometry, groundedPositions, triIndices) {
  const srcPos = sourceGeometry.attributes.position;
  const srcNorm = sourceGeometry.attributes.normal;

  const vertMap = new Map();
  const newIndices = new Uint32Array(triIndices.length);
  const compactOldVerts = [];

  for (let i = 0; i < triIndices.length; i++) {
    const oldIdx = triIndices[i];
    let newIdx = vertMap.get(oldIdx);
    if (newIdx === undefined) {
      newIdx = compactOldVerts.length;
      vertMap.set(oldIdx, newIdx);
      compactOldVerts.push(oldIdx);
    }
    newIndices[i] = newIdx;
  }

  const vCount = compactOldVerts.length;
  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const uvScale = 2.4;

  for (let i = 0; i < vCount; i++) {
    const oi = compactOldVerts[i];
    positions[i * 3] = srcPos.getX(oi);
    positions[i * 3 + 1] = srcPos.getY(oi);
    positions[i * 3 + 2] = srcPos.getZ(oi);

    let nx = 0;
    let ny = 1;
    let nz = 0;
    if (srcNorm) {
      nx = srcNorm.getX(oi);
      ny = srcNorm.getY(oi);
      nz = srcNorm.getZ(oi);
    }
    normals[i * 3] = nx;
    normals[i * 3 + 1] = ny;
    normals[i * 3 + 2] = nz;

    const wx = groundedPositions[oi * 3];
    const wy = groundedPositions[oi * 3 + 1];
    const wz = groundedPositions[oi * 3 + 2];

    const anx = Math.abs(nx);
    const any = Math.abs(ny);
    const anz = Math.abs(nz);

    if (anx >= any && anx >= anz) {
      uvs[i * 2] = wz * uvScale;
      uvs[i * 2 + 1] = wy * uvScale;
    } else if (any >= anx && any >= anz) {
      uvs[i * 2] = wx * uvScale;
      uvs[i * 2 + 1] = wz * uvScale;
    } else {
      uvs[i * 2] = wx * uvScale;
      uvs[i * 2 + 1] = wy * uvScale;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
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
 * Splits `Interior_Geo_lodA` (`Object_126` and `Object_129`) non-destructively at runtime
 * into semantically named, UV-mapped zone meshes.
 * Crucially, self-contained door interior islands are partitioned cleanly per door (`lf`, `rf`,
 * `lr`, `rr`) without ever sharing triangles or vertices with the stationary cabin shell.
 */
export function prepareSplitInteriorMeshes(root) {
  if (!root) return { splitMeshes: [], restore: () => {} };

  root.updateMatrixWorld(true);

  const sourceMeshes = [];
  root.traverse((obj) => {
    if (obj.isMesh && SOURCE_INTERIOR_NODES.has(obj.name)) {
      sourceMeshes.push(obj);
    }
    if (obj.isMesh && CABIN_SEATBELT_NODES.has(obj.name)) {
      obj.userData.interiorZoneOverride = 'interiorSeatBelts';
    }
  });

  const createdMeshes = [];
  const createdGeometries = [];
  const hiddenOriginals = [];
  const islandCenter = new THREE.Vector3();
  const islandSize = new THREE.Vector3();
  const tinyBoxMin = new THREE.Vector3();
  const tinyBoxMax = new THREE.Vector3();
  const tinySize = new THREE.Vector3(0.06, 0.06, 0.06);

  for (const srcMesh of sourceMeshes) {
    if (!srcMesh.parent || !srcMesh.geometry) continue;

    const { buckets, groundedPositions } = partitionGeometryIslands(
      srcMesh.geometry,
      srcMesh.matrixWorld
    );

    // Key: `${zone}|${doorId || 'cabin'}` -> triIndices[]
    const partitionedBuckets = new Map();
    const pushTri = (zone, doorId, a, b, c) => {
      const key = `${zone}|${doorId || 'cabin'}`;
      let entry = partitionedBuckets.get(key);
      if (!entry) {
        entry = { zone, doorId: doorId || null, triIndices: [] };
        partitionedBuckets.set(key, entry);
      }
      entry.triIndices.push(a, b, c);
    };

    for (const bucket of buckets.values()) {
      bucket.box.getCenter(islandCenter);
      bucket.box.getSize(islandSize);
      const triCount = bucket.triIndices.length / 3;

      const doorId = classifyInteriorDoorIsland(islandCenter, bucket.box, islandSize, triCount);

      if (doorId) {
        // Isolated door card island: split ONLY semantic upholstery/trim sub-zones cleanly inside this door!
        const isLargeDoorShell = triCount > 600 || islandSize.y > 0.34;
        if (!isLargeDoorShell) {
          const zone = classifyDoorSubZone(islandCenter.x, islandCenter.y, islandSize, false);
          const key = `${zone}|${doorId}`;
          let entry = partitionedBuckets.get(key);
          if (!entry) {
            entry = { zone, doorId, triIndices: [] };
            partitionedBuckets.set(key, entry);
          }
          entry.triIndices.push(...bucket.triIndices);
        } else {
          const tris = bucket.triIndices;
          for (let t = 0; t < tris.length; t += 3) {
            const a = tris[t];
            const b = tris[t + 1];
            const c = tris[t + 2];
            const tcx =
              (groundedPositions[a * 3] + groundedPositions[b * 3] + groundedPositions[c * 3]) / 3;
            const tcy =
              (groundedPositions[a * 3 + 1] +
                groundedPositions[b * 3 + 1] +
                groundedPositions[c * 3 + 1]) /
              3;
            const zone = classifyDoorSubZone(tcx, tcy, tinySize, true);
            pushTri(zone, doorId, a, b, c);
          }
        }
        continue;
      }

      // Stationary cabin islands (zero overlap with swinging doors!)
      const isCompoundShell =
        bucket.triIndices.length > 1500 ||
        islandSize.x > 0.50 ||
        islandSize.z > 0.52 ||
        islandSize.y > 0.34;

      if (!isCompoundShell) {
        const zone = classifyCabinInteriorRegion(
          islandCenter.x,
          islandCenter.y,
          islandCenter.z,
          bucket.box.min,
          bucket.box.max,
          islandSize,
          false
        );
        const key = `${zone}|cabin`;
        let entry = partitionedBuckets.get(key);
        if (!entry) {
          entry = { zone, doorId: null, triIndices: [] };
          partitionedBuckets.set(key, entry);
        }
        entry.triIndices.push(...bucket.triIndices);
      } else {
        const tris = bucket.triIndices;
        for (let t = 0; t < tris.length; t += 3) {
          const a = tris[t];
          const b = tris[t + 1];
          const c = tris[t + 2];
          const tcx =
            (groundedPositions[a * 3] + groundedPositions[b * 3] + groundedPositions[c * 3]) / 3;
          const tcy =
            (groundedPositions[a * 3 + 1] +
              groundedPositions[b * 3 + 1] +
              groundedPositions[c * 3 + 1]) /
            3;
          const tcz =
            (groundedPositions[a * 3 + 2] +
              groundedPositions[b * 3 + 2] +
              groundedPositions[c * 3 + 2]) /
            3;
          tinyBoxMin.set(tcx - 0.03, tcy - 0.03, tcz - 0.03);
          tinyBoxMax.set(tcx + 0.03, tcy + 0.03, tcz + 0.03);
          const zone = classifyCabinInteriorRegion(
            tcx,
            tcy,
            tcz,
            tinyBoxMin,
            tinyBoxMax,
            tinySize,
            true
          );
          pushTri(zone, null, a, b, c);
        }
      }
    }

    const baseMaterial = srcMesh.userData.__originalMaterial || srcMesh.material;
    const runtimeGroup = new THREE.Group();
    runtimeGroup.name = `${srcMesh.name}_RuntimeInteriorSplit`;
    runtimeGroup.position.copy(srcMesh.position);
    runtimeGroup.rotation.copy(srcMesh.rotation);
    runtimeGroup.scale.copy(srcMesh.scale);
    runtimeGroup.userData.isRuntimeInteriorSplitGroup = true;

    for (const entry of partitionedBuckets.values()) {
      if (entry.triIndices.length === 0) continue;
      const geom = buildPartitionedGeometry(srcMesh.geometry, groundedPositions, entry.triIndices);
      createdGeometries.push(geom);

      const partMesh = new THREE.Mesh(geom, baseMaterial);
      partMesh.name = entry.doorId
        ? `${srcMesh.name}_${entry.zone}_${entry.doorId.toUpperCase()}`
        : `${srcMesh.name}_${entry.zone}`;
      partMesh.castShadow = srcMesh.castShadow;
      partMesh.receiveShadow = srcMesh.receiveShadow;
      partMesh.userData.interiorZoneOverride = entry.zone;
      partMesh.userData.isRuntimeInteriorPart = true;
      if (entry.doorId) {
        partMesh.userData.doorIslandId = entry.doorId;
      }
      runtimeGroup.add(partMesh);
      createdMeshes.push(partMesh);
    }

    srcMesh.userData.__preSplitVisible = srcMesh.visible;
    srcMesh.visible = false;
    hiddenOriginals.push(srcMesh);
    srcMesh.parent.add(runtimeGroup);
  }

  root.updateMatrixWorld(true);

  return {
    splitMeshes: createdMeshes,
    restore() {
      for (const srcMesh of hiddenOriginals) {
        srcMesh.visible =
          srcMesh.userData.__preSplitVisible !== undefined
            ? srcMesh.userData.__preSplitVisible
            : true;
      }
      const removedParents = new Set();
      for (const m of createdMeshes) {
        if (m.parent && !removedParents.has(m.parent)) {
          const grp = m.parent;
          grp.parent?.remove(grp);
          removedParents.add(grp);
        }
      }
      for (const g of createdGeometries) {
        g.dispose();
      }
    },
  };
}
