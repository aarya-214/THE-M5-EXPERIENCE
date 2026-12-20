import * as THREE from 'three';

const mirrorX = (pts) => pts.map(([x, y, z]) => [-x, y, z]);
const mirrorNormalX = ([nx, ny, nz]) => [-nx, ny, nz];

/**
 * Precision CAD groove-traced BMW M5 G90 ambient LED light-channel contours.
 * Front and rear door channels trace the exact overhanging black-leather-to-carbon
 * upper beltline groove (`ny < -0.65` undercut), keeping completely clear of red upholstery.
 */
export const AMBIENT_STRIP_SPECS = {
  // Dashboard Interaction Bar contours (Driver left vent, Centre HVAC, Passenger shelf overhang)
  dashDriver: {
    zone: 'dashboard',
    radius: 0.0011,
    channelWidth: 0.0028,
    lensWidth: 0.00125,
    outNormal: [0, -0.2, -0.98],
    segments: 16,
    points: [
      [0.665, 0.9, 0.6015],
      [0.644, 0.9, 0.6052],
      [0.623, 0.9, 0.6088],
      [0.602, 0.9, 0.6125],
      [0.581, 0.9, 0.6161],
      [0.56, 0.9, 0.6198],
    ],
  },
  dashCentreLeft: {
    zone: 'dashboard',
    radius: 0.0011,
    channelWidth: 0.0028,
    lensWidth: 0.00125,
    outNormal: [0, -0.2, -0.98],
    segments: 16,
    points: [
      [0.145, 0.8545, 0.5472],
      [0.11, 0.8545, 0.5432],
      [0.075, 0.8545, 0.5392],
      [0.04, 0.8545, 0.5346],
      [0.0, 0.8545, 0.5295],
    ],
  },
  dashCentreRight: {
    zone: 'dashboard',
    radius: 0.0011,
    channelWidth: 0.0028,
    lensWidth: 0.00125,
    outNormal: [0, -0.2, -0.98],
    segments: 16,
    points: [
      [0.0, 0.8545, 0.5295],
      [-0.035, 0.8545, 0.5249],
      [-0.07, 0.8545, 0.5204],
      [-0.105, 0.8545, 0.5158],
      [-0.135, 0.8545, 0.5116],
    ],
  },
  dashPassenger: {
    zone: 'dashboard',
    radius: 0.0011,
    channelWidth: 0.0028,
    lensWidth: 0.00125,
    outNormal: [0, -0.22, -0.975],
    segments: 28,
    points: [
      [-0.22, 0.903, 0.5635],
      [-0.26, 0.9027, 0.565],
      [-0.3, 0.9024, 0.5666],
      [-0.34, 0.9021, 0.5682],
      [-0.38, 0.9018, 0.57],
      [-0.42, 0.9015, 0.5721],
      [-0.46, 0.9012, 0.5742],
      [-0.5, 0.9009, 0.5764],
      [-0.54, 0.9006, 0.5786],
      [-0.58, 0.9002, 0.5808],
      [-0.605, 0.9, 0.5821],
    ],
  },

  // Front Doors: Sculpted upper bolster-to-carbon undercut groove (`y = 0.9035 -> 0.9286`),
  // rising along the real door beltline architecture completely clear of red upholstery.
  frontDoorUpperLeft: {
    zone: 'frontDoors',
    door: 'lf',
    radius: 0.0011,
    channelWidth: 0.0028,
    lensWidth: 0.00125,
    outNormal: [-0.96, -0.28, 0],
    segments: 34,
    points: [
      [0.7476, 0.9035, -0.06],
      [0.7506, 0.9052, -0.02],
      [0.7532, 0.9068, 0.02],
      [0.7545, 0.9092, 0.06],
      [0.7556, 0.9112, 0.1],
      [0.7558, 0.9128, 0.14],
      [0.7554, 0.9152, 0.18],
      [0.7548, 0.9172, 0.22],
      [0.7544, 0.9188, 0.26],
      [0.7538, 0.9212, 0.3],
      [0.753, 0.9232, 0.34],
      [0.752, 0.9255, 0.38],
      [0.751, 0.9272, 0.415],
      [0.7505, 0.9286, 0.45],
    ],
  },

  // Rear Doors: Matching upper bolster-to-carbon undercut groove (`y = 0.9255 -> 0.9550`)
  rearDoorUpperLeft: {
    zone: 'rearDoors',
    door: 'lr',
    radius: 0.0011,
    channelWidth: 0.0028,
    lensWidth: 0.00125,
    outNormal: [-0.96, -0.28, 0],
    segments: 34,
    points: [
      [0.7204, 0.9255, -1.04],
      [0.7232, 0.9282, -1.0],
      [0.7262, 0.9302, -0.96],
      [0.728, 0.9324, -0.92],
      [0.728, 0.9344, -0.88],
      [0.7268, 0.9368, -0.84],
      [0.7265, 0.9388, -0.8],
      [0.7262, 0.941, -0.76],
      [0.7258, 0.943, -0.72],
      [0.725, 0.945, -0.68],
      [0.7242, 0.947, -0.64],
      [0.7228, 0.949, -0.6],
      [0.7212, 0.951, -0.56],
      [0.7205, 0.953, -0.52],
      [0.7185, 0.955, -0.48],
    ],
  },

  // Centre Console Knee-Pad Trim Channels (recessed along trim-to-leather bolster seam)
  consoleLeft: {
    zone: 'console',
    radius: 0.00105,
    channelWidth: 0.0026,
    lensWidth: 0.00115,
    outNormal: [0.97, 0.24, 0],
    segments: 24,
    points: [
      [0.1145, 0.718, 0.14],
      [0.1172, 0.7136, 0.172],
      [0.1202, 0.7092, 0.204],
      [0.1238, 0.7048, 0.236],
      [0.1272, 0.7004, 0.268],
      [0.1296, 0.696, 0.3],
      [0.1308, 0.6916, 0.332],
      [0.1364, 0.6872, 0.364],
      [0.1422, 0.6828, 0.396],
      [0.1478, 0.6784, 0.428],
      [0.1532, 0.674, 0.46],
    ],
  },
};

// Mirror symmetrical Right-hand contours for Front Doors, Rear Doors, and Centre Console
for (const [leftKey, rightKey, doorRight] of [
  ['frontDoorUpperLeft', 'frontDoorUpperRight', 'rf'],
  ['rearDoorUpperLeft', 'rearDoorUpperRight', 'rr'],
  ['consoleLeft', 'consoleRight', null],
]) {
  const src = AMBIENT_STRIP_SPECS[leftKey];
  AMBIENT_STRIP_SPECS[rightKey] = {
    zone: src.zone,
    ...(doorRight ? { door: doorRight } : {}),
    radius: src.radius,
    channelWidth: src.channelWidth,
    lensWidth: src.lensWidth,
    outNormal: mirrorNormalX(src.outNormal),
    segments: src.segments,
    points: mirrorX(src.points),
  };
}

// Recessed cupholder well bottom diffuser rings (inside real circular well floors)
export const CUPHOLDER_WELL_POSITIONS = [
  [0.0525, 0.597, 0.427],
  [-0.0525, 0.597, 0.427],
];

/**
 * Builds a tapered beveled optical ribbon oriented along `outNormal` with a backing flange,
 * so the strip looks recessed into dark interior trim rather than protruding as a bare cylinder wire.
 */
function buildTaperedChannelMesh(curve, segments, halfHeight, depthOffset, outNormalArr) {
  const outNormal = new THREE.Vector3(...outNormalArr).normalize();
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const tangent = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const localOut = new THREE.Vector3();
  const pt = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPoint(t, pt);
    curve.getTangent(t, tangent).normalize();

    // Re-orthogonalize outNormal perpendicular to spline tangent
    localOut.copy(outNormal).addScaledVector(tangent, -outNormal.dot(tangent));
    if (localOut.lengthSq() < 1e-5) localOut.set(0, 1, 0);
    localOut.normalize();
    binormal.crossVectors(tangent, localOut).normalize();

    // Smoothly taper width to zero at both ends over ~8% of length so ends tuck into trim seamlessly
    const edgeTaper = Math.min(1, t / 0.08, (1 - t) / 0.08);
    const hw = halfHeight * (0.18 + 0.82 * Math.sin(edgeTaper * Math.PI * 0.5));

    // 3-vertex convex optical bevel cross-section: bottom edge -> apex facing cabin -> top edge
    const pBot = pt.clone().addScaledVector(binormal, -hw).addScaledVector(localOut, depthOffset - hw * 0.35);
    const pMid = pt.clone().addScaledVector(localOut, depthOffset + hw * 0.3);
    const pTop = pt.clone().addScaledVector(binormal, hw).addScaledVector(localOut, depthOffset - hw * 0.35);

    for (const p of [pBot, pMid, pTop]) {
      positions.push(p.x, p.y, p.z);
      normals.push(localOut.x, localOut.y, localOut.z);
    }
    uvs.push(t, 0, t, 0.5, t, 1);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 3;
    const b = (i + 1) * 3;
    // Lower face & Upper face
    indices.push(a, a + 1, b + 1, a, b + 1, b);
    indices.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

export function buildAmbientStripGeometries() {
  const channels = {};
  for (const [id, spec] of Object.entries(AMBIENT_STRIP_SPECS)) {
    const curve = new THREE.CatmullRomCurve3(
      spec.points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      false,
      'centripetal'
    );
    channels[id] = {
      housing: buildTaperedChannelMesh(curve, spec.segments, spec.channelWidth * 0.5, -0.00025, spec.outNormal),
      lens: buildTaperedChannelMesh(curve, spec.segments, spec.lensWidth * 0.5, 0.0002, spec.outNormal),
    };
  }
  return channels;
}
