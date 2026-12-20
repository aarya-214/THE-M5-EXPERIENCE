import * as THREE from 'three';

/**
 * Extracts exact contoured mirror glass triangles from the loaded BMW M5 G90 scene
 * (`Object_126_interiorRearviewMirror`, `Object_321`, `Object_453`), nudges the glass surface
 * slightly outward along its normal to avoid Z-fighting, and projects optically accurate planar UVs
 * (`u` increasing toward +X so a -Z rear-facing virtual camera gives true left/right mirror parity).
 */
function buildContouredMirrorGeometry(srcMesh, rootWorldInv, targetParentInv, facePred) {
  if (!srcMesh?.geometry?.attributes?.position) return null;
  srcMesh.updateMatrixWorld(true);

  const pos = srcMesh.geometry.attributes.position;
  const norm = srcMesh.geometry.attributes.normal;
  const idx = srcMesh.geometry.index;
  const triCount = idx ? idx.count / 3 : pos.count / 3;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fNorm = new THREE.Vector3();
  const cen = new THREE.Vector3();

  const selectedTris = [];
  const rootBox = new THREE.Box3();
  const avgNorm = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    vA.fromBufferAttribute(pos, i0).applyMatrix4(srcMesh.matrixWorld).applyMatrix4(rootWorldInv);
    vB.fromBufferAttribute(pos, i1).applyMatrix4(srcMesh.matrixWorld).applyMatrix4(rootWorldInv);
    vC.fromBufferAttribute(pos, i2).applyMatrix4(srcMesh.matrixWorld).applyMatrix4(rootWorldInv);

    cen.copy(vA).add(vB).add(vC).multiplyScalar(1 / 3);
    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    fNorm.crossVectors(e1, e2).normalize();

    if (facePred(cen, fNorm)) {
      selectedTris.push([i0, i1, i2]);
      rootBox.expandByPoint(vA).expandByPoint(vB).expandByPoint(vC);
      avgNorm.add(fNorm);
    }
  }

  if (!selectedTris.length) return null;
  avgNorm.normalize();

  const spanX = Math.max(0.02, rootBox.max.x - rootBox.min.x);
  const spanY = Math.max(0.02, rootBox.max.y - rootBox.min.y);
  // Small inset padding so mirror UVs avoid extreme edge texel clamp seams
  const padX = spanX * 0.04;
  const padY = spanY * 0.04;

  const vertMap = new Map();
  const newIndices = [];
  const worldPositions = [];
  const localNormals = [];
  const uvCoords = [];

  const nMatWorld = new THREE.Matrix3().getNormalMatrix(srcMesh.matrixWorld);
  const rootNMat = new THREE.Matrix3().getNormalMatrix(rootWorldInv);
  const parentNMat = new THREE.Matrix3().getNormalMatrix(targetParentInv);
  const worldToParent = new THREE.Matrix4().copy(targetParentInv).multiply(srcMesh.matrixWorld);
  const rootToWorld = new THREE.Matrix4().copy(rootWorldInv).invert();
  const pLocal = new THREE.Vector3();
  const nTemp = new THREE.Vector3();

  for (const tri of selectedTris) {
    for (const oi of tri) {
      let ni = vertMap.get(oi);
      if (ni === undefined) {
        ni = worldPositions.length / 3;
        vertMap.set(oi, ni);

        // Compute grounded root position for UVs + 1.2mm offset along surface normal
        vA.fromBufferAttribute(pos, oi).applyMatrix4(srcMesh.matrixWorld).applyMatrix4(rootWorldInv);
        vA.addScaledVector(avgNorm, 0.0012);

        const u = THREE.MathUtils.clamp((vA.x - (rootBox.min.x + padX)) / (spanX - 2 * padX), 0.01, 0.99);
        const v = THREE.MathUtils.clamp((vA.y - (rootBox.min.y + padY)) / (spanY - 2 * padY), 0.01, 0.99);
        uvCoords.push(u, v);

        // Convert to target parent local space (e.g., DoorPivot_LF/RF or gltf.scene)
        pLocal.copy(vA).applyMatrix4(rootToWorld).applyMatrix4(targetParentInv);
        worldPositions.push(pLocal.x, pLocal.y, pLocal.z);

        if (norm) {
          nTemp.fromBufferAttribute(norm, oi).applyMatrix3(nMatWorld).applyMatrix3(rootNMat);
        } else {
          nTemp.copy(avgNorm);
        }
        nTemp.applyMatrix4(rootToWorld).sub(new THREE.Vector3().setFromMatrixPosition(rootToWorld));
        // Simpler: use avgNorm in root -> parent rotation
        nTemp.copy(avgNorm).transformDirection(rootToWorld).applyMatrix3(parentNMat).normalize();
        localNormals.push(nTemp.x, nTemp.y, nTemp.z);
      }
      newIndices.push(ni);
    }
  }

  // Fallback unused ref silencing
  void worldToParent;

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(worldPositions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(localNormals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvCoords, 2));
  geom.setIndex(newIndices);
  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  const centerRoot = rootBox.getCenter(new THREE.Vector3());
  const sizeRoot = rootBox.getSize(new THREE.Vector3());

  return {
    geometry: geom,
    centerRoot,
    sizeRoot,
    normalRoot: avgNorm.clone(),
    triCount: selectedTris.length,
  };
}

/**
 * Prepares live reflective mirror surfaces + virtual rear-facing camera anchors for all 3 mirrors:
 * - `interior`: Rearview mirror (`Object_126_interiorRearviewMirror`)
 * - `left`: Driver side wing mirror (`Object_321` inside `DoorPivot_LF`)
 * - `right`: Passenger side wing mirror (`Object_453` inside `DoorPivot_RF`)
 */
export function prepareLiveMirrors(root, doorPivots = {}) {
  if (!root) return { mirrors: {}, restore: () => {} };
  root.updateMatrixWorld(true);

  const rootWorldInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const findMesh = (name) => {
    let hit = null;
    root.traverse((o) => {
      if (o.isMesh && o.visible && o.name === name) hit = o;
    });
    return hit;
  };

  const specs = [
    {
      id: 'interior',
      meshName: 'Object_126_interiorRearviewMirror',
      targetParent: root,
      aspect: 3.4,
      fov: 38,
      lookOffset: new THREE.Vector3(0, 0.02, -4.5),
      camLocalOffset: new THREE.Vector3(0, 0.012, -0.05),
      pred: (p, n) =>
        n.z < -0.85 && Math.abs(p.x) < 0.122 && p.y > 1.225 && p.y < 1.298 && p.z < 0.43,
    },
    {
      id: 'left',
      meshName: 'Object_321',
      targetParent: doorPivots.lf || root,
      doorId: 'lf',
      aspect: 1.32,
      fov: 46,
      lookOffset: new THREE.Vector3(0.38, -0.08, -4.5),
      camLocalOffset: new THREE.Vector3(0.0, 0.0, -0.065),
      pred: (p, n) => n.z < -0.82 && p.x > 0.88 && p.z < 0.562,
    },
    {
      id: 'right',
      meshName: 'Object_453',
      targetParent: doorPivots.rf || root,
      doorId: 'rf',
      aspect: 1.32,
      fov: 46,
      lookOffset: new THREE.Vector3(-0.38, -0.08, -4.5),
      camLocalOffset: new THREE.Vector3(0.0, 0.0, -0.065),
      pred: (p, n) => n.z < -0.82 && p.x < -0.88 && p.z < 0.562,
    },
  ];

  const mirrors = {};
  const createdGeoms = [];
  const createdMats = [];
  const createdMeshes = [];

  for (const spec of specs) {
    const srcMesh = findMesh(spec.meshName);
    if (!srcMesh || !spec.targetParent) continue;

    spec.targetParent.updateMatrixWorld(true);
    const parentInv = new THREE.Matrix4().copy(spec.targetParent.matrixWorld).invert();

    const built = buildContouredMirrorGeometry(srcMesh, rootWorldInv, parentInv, spec.pred);
    if (!built) continue;

    const mat = new THREE.MeshPhysicalMaterial({
      name: `LiveMirrorMaterial_${spec.id}`,
      color: '#cdd8e6',
      metalness: 0.12,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 0.45,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.FrontSide,
    });

    const mirrorMesh = new THREE.Mesh(built.geometry, mat);
    mirrorMesh.name = `MirrorGlass_${spec.id}`;
    mirrorMesh.castShadow = false;
    mirrorMesh.receiveShadow = false;
    mirrorMesh.userData = {
      isLiveMirror: true,
      mirrorId: spec.id,
      ...(spec.doorId ? { doorId: spec.doorId } : {}),
    };

    // Anchor virtual camera position & target directly in `targetParent` local space so door-mounted
    // wing mirrors automatically move & rotate with DoorPivot_LF / DoorPivot_RF!
    const rootToParent = new THREE.Matrix4().copy(parentInv).multiply(new THREE.Matrix4().copy(rootWorldInv).invert());
    const camPosLocal = built.centerRoot.clone().add(spec.camLocalOffset).applyMatrix4(rootToParent);
    const camTargetLocal = built.centerRoot.clone().add(spec.lookOffset).applyMatrix4(rootToParent);

    spec.targetParent.add(mirrorMesh);
    createdGeoms.push(built.geometry);
    createdMats.push(mat);
    createdMeshes.push(mirrorMesh);

    mirrors[spec.id] = {
      id: spec.id,
      mesh: mirrorMesh,
      material: mat,
      parent: spec.targetParent,
      camPosLocal,
      camTargetLocal,
      fov: spec.fov,
      aspect: spec.aspect,
      centerRoot: built.centerRoot,
      sizeRoot: built.sizeRoot,
      triCount: built.triCount,
    };
  }

  root.updateMatrixWorld(true);

  return {
    mirrors,
    restore() {
      for (const m of createdMeshes) m.parent?.remove(m);
      for (const g of createdGeoms) g.dispose();
      for (const mt of createdMats) mt.dispose();
    },
  };
}
