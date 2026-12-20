import * as THREE from 'three';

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
    const key = `${Math.round(v.x * 1400)}_${Math.round(v.y * 1400)}_${Math.round(v.z * 1400)}`;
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
      entry = { triIndices: [], box: new THREE.Box3(), vertCount: 0 };
      buckets.set(root, entry);
    }
    entry.triIndices.push(a, b, c);
    for (const vi of [a, b, c]) {
      v.set(worldPos[vi * 3], worldPos[vi * 3 + 1], worldPos[vi * 3 + 2]);
      entry.box.expandByPoint(v);
    }
  }

  for (const entry of buckets.values()) {
    entry.vertCount = new Set(entry.triIndices).size;
  }

  return buckets;
}

function createSubGeometry(sourceGeom, triIndices) {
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
 * Precise optical element classification so shrouds stay dark Shadowline chrome/graphite
 * while actual BMW G90 DRL blades, projector pupils, tail bars, brake blades, and indicators glow crisply:
 *
 * FRONT (`z > 1.8`):
 * - `lightHousingInner`     : Huge outer shroud/bucket (`v=2519, 939, 1032, 845`) -> keeps headlight dark depth!
 * - `lightKidneyGlow`       : Kidney Iconic Glow border (`v=138, z > 2.40`)
 * - `lightDrlFront`         : Inner angular LED DRL strips (`v=212, 56` @ |x|~0.625, y~0.68)
 * - `lightIndFrontL / R`    : Outer eyebrow DRL + Amber turn indicator (`v=226, 56` @ |x|~0.763, y~0.70)
 * - `lightLowBeamFront`     : Outer Low Beam projector optic disc (`v=63` @ |x|~0.756, y~0.744, z~2.159)
 * - `lightHighBeamFront`    : Inner High Beam / Laser projector discs (`v=72` @ |x|~0.619 + `v=25` @ |x|~0.558)
 *
 * SIDE MIRRORS:
 * - `lightIndMirrorL / R`   : Wing mirror turn signal strips (`v=258/259` @ |x|~1.009)
 *
 * REAR (`z < -1.2`):
 * - `lightTaillightBucket`  : Dark smoked internal reflector cavity behind blades (`v=860, 523, 410, 306` in Object_145)
 * - `lightTaillightUpper`   : Sculpted upper LED light-guide blades (`Object_4384` `v=89, 48`)
 * - `lightBrakeInner`       : Inner lower boot-lid brake strips (`Object_4384` `v=37`)
 * - `lightIndRearL / R`     : Outer lower dynamic brake/indicator blades (`Object_4384` `v=76` + lower bumper reflectors `v=50/40`)
 * - `lightBrakeCenter`      : High-mount 3rd brake bar (`v=60` @ [0, 1.382, -1.369])
 * - `lightReverseRear`      : Reverse white lamps (`v=12` @ [±0.135, 0.898, -2.409] + diffuser center `v=30`)
 */
function classifyLightIsland(box, vertCount, isMat003) {
  const c = new THREE.Vector3();
  const sz = new THREE.Vector3();
  box.getCenter(c);
  box.getSize(sz);

  // Side mirror turn indicators (`c=[±1.009, 1.069, 0.584]`)
  if (Math.abs(c.x) > 0.85 && c.z > 0.35 && c.z < 0.85 && c.y > 0.98) {
    return c.x > 0 ? 'lightIndMirrorL' : 'lightIndMirrorR';
  }

  // Front Headlights & Iconic Glow Kidney Grille (`z > 1.8`)
  if (c.z > 1.8) {
    // BMW Iconic Glow Kidney contour (`z > 2.40, |x| < 0.50`)
    if (c.z > 2.40 && Math.abs(c.x) < 0.50) {
      return 'lightKidneyGlow';
    }
    // Thin twin angular bottom blades (`y < 0.708, sz.y < 0.025`): outer blinks amber, inner stays DRL white
    if (c.y < 0.708 && sz.y < 0.025) {
      return Math.abs(c.x) > 0.69 ? (c.x > 0 ? 'lightIndFrontL' : 'lightIndFrontR') : 'lightDrlFront';
    }
    // Outer projector core (`v=63`, z~2.159, |x|~0.756, thin front disc sz.z < 0.03)
    if (Math.abs(c.x) > 0.68 && sz.z < 0.04 && vertCount < 200) {
      return 'lightLowBeamFront';
    }
    // Inner projector & laser auxiliary module (`v=72` @ 0.619, `v=25` @ 0.558, compact front optic)
    if (Math.abs(c.x) <= 0.68 && sz.z < 0.05 && vertCount < 200) {
      return 'lightHighBeamFront';
    }
    // Exclude coarse legacy F90 round shroud barrels (`v=1032, 845`) inside the headlight pocket
    // so the photorealistic G90 optical projector & twin chevron light-guides fit cleanly without overlap
    if (
      Math.abs(c.x) > 0.50 &&
      Math.abs(c.x) < 0.85 &&
      c.y > 0.65 &&
      c.y < 0.82 &&
      c.z > 2.05 &&
      c.z < 2.35 &&
      sz.x < 0.16
    ) {
      return null;
    }
    // Main Shadowline body-sealing headlight buckets (`v=2519, 939`)
    return 'lightHousingInner';
  }

  // Rear Windshield 3rd High-Mount Brake Light (`[0, 1.382, -1.369]`)
  if (Math.abs(c.x) < 0.25 && c.y > 1.25 && c.z < -1.2) {
    return 'lightBrakeCenter';
  }

  // Rear Lamps (`z < -2.0`)
  // Inner reverse lamps & low rear reflector
  if ((Math.abs(c.x) < 0.22 && c.y > 0.80 && c.z < -2.35) || (Math.abs(c.x) < 0.15 && c.y < 0.42)) {
    return 'lightReverseRear';
  }

  // Sculpted LED signature blades (`Object_4384` `Material.003`)
  if (isMat003) {
    if (c.y >= 0.915) {
      return 'lightTaillightUpper'; // Upper outer & inner G90 LED light-guide blades
    }
    if (Math.abs(c.x) < 0.61) {
      return 'lightBrakeInner'; // Lower inner brake strips (`v=37`)
    }
    return c.x > 0 ? 'lightIndRearL' : 'lightIndRearR'; // Outer lower brake/indicator blades (`v=76`)
  }

  // Lower bumper vertical reflectors (`[±0.867, 0.559, -2.244]`)
  if (c.y < 0.72) {
    return 'lightTaillightBucket';
  }

  // Deep smoked reflector buckets inside rear lights (`Object_145` large `v=860, 523, 410, 306`)
  return 'lightTaillightBucket';
}

/**
 * Separates optical light emitters, internal reflector buckets, and clear front/rear light lenses
 * non-destructively at runtime so headlights & taillights render with true 3D automotive depth.
 */
export function prepareSplitExteriorLights(root, doorPivots = {}) {
  if (!root) return { createdMeshes: [], restore: () => {} };

  root.updateMatrixWorld(true);
  const targets = [];
  root.traverse((obj) => {
    if (
      obj.isMesh &&
      obj.visible &&
      (obj.name === 'Object_141' ||
        obj.name === 'Object_145' ||
        obj.name === 'Object_4384' ||
        obj.name.startsWith('Object_4301_Body'))
    ) {
      targets.push(obj);
    }
  });

  // Also grab raw Object_4301 if Body wasn't split (fallback safety)
  if (!targets.some((o) => o.name.startsWith('Object_4301'))) {
    root.traverse((obj) => {
      if (obj.isMesh && obj.visible && obj.name === 'Object_4301') targets.push(obj);
    });
  }

  const createdGeoms = [];
  const createdMeshes = [];
  const hiddenOriginals = [];
  const cTemp = new THREE.Vector3();

  for (const srcMesh of targets) {
    if (!srcMesh.parent || !srcMesh.geometry) continue;
    const isLightHousing = srcMesh.name === 'Object_141';
    const isMat003 = srcMesh.name === 'Object_4384';
    const isWindowBody = srcMesh.name.startsWith('Object_4301');
    const buckets = partitionConnectedIslands(srcMesh.geometry, srcMesh.matrixWorld);
    if (!buckets) continue;

    const groupedTris = new Map();
    for (const bucket of buckets.values()) {
      bucket.box.getCenter(cTemp);

      let partKey = null;
      if (isWindowBody) {
        if (cTemp.z > 1.85 && Math.abs(cTemp.x) > 0.45) {
          partKey = 'lightFrontLens'; // Front clear polycarbonate headlight cover
        } else if (cTemp.z < -1.95 && cTemp.y < 1.05 && Math.abs(cTemp.x) > 0.25) {
          partKey = 'lightRearLens'; // Rear smoked ruby acrylic taillight lens
        } else {
          partKey = 'exteriorGlass'; // Keep windshield & rear cabin glass smoked as before
        }
      } else if (isLightHousing) {
        const cls = classifyLightIsland(bucket.box, bucket.vertCount, false);
        // Object_141 contains identical co-planar duplicates of Object_145 LEDs/projectors & rear buckets;
        // omit those rear bucket islands as well so Object_145_lightTaillightBucket never z-fights.
        if (cls !== 'lightHousingInner') {
          partKey = null;
        } else if (Math.abs(cTemp.x) > 0.85 && cTemp.z > 0.35 && cTemp.z < 0.85 && cTemp.y > 0.98) {
          partKey = cTemp.x > 0 ? 'housingMirrorL' : 'housingMirrorR';
        } else {
          partKey = 'lightsHousing';
        }
      } else {
        partKey = classifyLightIsland(bucket.box, bucket.vertCount, isMat003);
      }

      if (!partKey) continue;

      if (!groupedTris.has(partKey)) groupedTris.set(partKey, []);
      groupedTris.get(partKey).push(...bucket.triIndices);
    }

    for (const [partKey, triIndices] of groupedTris.entries()) {
      if (!triIndices.length) continue;
      const geom = createSubGeometry(srcMesh.geometry, triIndices);
      createdGeoms.push(geom);

      let zone = partKey;
      let targetParent = srcMesh.parent;
      let doorId = null;
      if (partKey === 'housingMirrorL') {
        zone = 'lightsHousing';
        if (doorPivots.lf) {
          targetParent = doorPivots.lf;
          doorId = 'lf';
        }
      } else if (partKey === 'housingMirrorR') {
        zone = 'lightsHousing';
        if (doorPivots.rf) {
          targetParent = doorPivots.rf;
          doorId = 'rf';
        }
      } else if (partKey === 'lightIndMirrorL' && doorPivots.lf) {
        targetParent = doorPivots.lf;
        doorId = 'lf';
      } else if (partKey === 'lightIndMirrorR' && doorPivots.rf) {
        targetParent = doorPivots.rf;
        doorId = 'rf';
      }

      const mesh = new THREE.Mesh(geom, srcMesh.userData.__originalMaterial || srcMesh.material);
      mesh.name = `${srcMesh.name}_${partKey}`;
      mesh.userData = {
        ...srcMesh.userData,
        zoneOverride: zone,
        isRuntimeLightPart: true,
        ...(doorId ? { doorId } : {}),
      };

      targetParent.updateMatrixWorld(true);
      const relMatrix = new THREE.Matrix4()
        .copy(targetParent.matrixWorld)
        .invert()
        .multiply(srcMesh.matrixWorld);
      mesh.applyMatrix4(relMatrix);

      targetParent.add(mesh);
      createdMeshes.push(mesh);
    }

    srcMesh.userData.__preLightSplitVisible = srcMesh.visible;
    srcMesh.visible = false;
    hiddenOriginals.push(srcMesh);
  }

  root.updateMatrixWorld(true);

  return {
    createdMeshes,
    restore() {
      for (const m of hiddenOriginals) {
        m.visible =
          m.userData.__preLightSplitVisible !== undefined ? m.userData.__preLightSplitVisible : true;
      }
      for (const m of createdMeshes) {
        m.parent?.remove(m);
      }
      for (const g of createdGeoms) {
        g.dispose();
      }
    },
  };
}
