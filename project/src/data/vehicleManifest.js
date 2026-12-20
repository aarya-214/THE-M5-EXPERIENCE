export const BMW_M5_MODEL_PATH = '/models/bmw-m5-g90/bmw_m5_g90_2024.glb';

export const VEHICLE_SPEC = {
  brand: 'BMW M',
  model: 'M5 Sedan (G90)',
  year: '2024',
  powertrain: 'M Hybrid V8 TwinPower Turbo',
  output: '727 PS / 1,000 Nm',
  drivetrain: 'M xDrive',
};

export const STUDIO_THEMES = {
  light: {
    id: 'light',
    label: 'Light Studio',
    background: '#eaedf2',
    floorColor: '#e2e5eb',
    ringColor: '#cfd5df',
    shadowColor: '#161a22',
    shadowOpacity: 0.48,
  },
  dark: {
    id: 'dark',
    label: 'Studio Obsidian',
    background: '#090b10',
    floorColor: '#101319',
    ringColor: '#3c4c68',
    shadowColor: '#040507',
    shadowOpacity: 0.65,
  },
};

/**
 * Graphics presets tuned for integrated GPUs (e.g., Intel UHD with shared system memory).
 * Caps default DPR at 1.0 in Balanced so 125%-150% DPI laptops avoid excessive pixel over-shading
 * while preserving full clearcoat reflections, dynamic shadows, and crisp LED optics.
 */
export const QUALITY_PRESETS = {
  eco: {
    id: 'eco',
    label: 'Eco',
    dpr: [0.72, 0.88],
    shadowMapSize: 512,
    envResolution: 128,
    shadowsEnabled: true,
    contactShadows: false,
    maxCabinLights: 1,
    mirrorUpdateInterval: 6,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    dpr: [0.8, 1.0],
    shadowMapSize: 1024,
    envResolution: 128,
    shadowsEnabled: true,
    contactShadows: true,
    maxCabinLights: 3,
    mirrorUpdateInterval: 3,
  },
  high: {
    id: 'high',
    label: 'High',
    dpr: [0.9, 1.25],
    shadowMapSize: 1024,
    envResolution: 256,
    shadowsEnabled: true,
    contactShadows: true,
    maxCabinLights: 4,
    mirrorUpdateInterval: 2,
  },
};

/**
 * Camera viewpoints calibrated to the centered G90 bounding box
 * (Car faces +Z, length ~5.12m, width ~2.16m, height ~1.52m, grounded at y=0).
 */
export const CAMERA_PRESETS = [
  {
    id: 'front',
    label: 'Front Studio',
    position: [0.0, 1.52, 5.05],
    target: [0, 0.72, 0.18],
  },
  {
    id: 'hero',
    label: 'Front 3/4',
    position: [3.92, 1.92, 4.18],
    target: [0, 0.68, 0.0],
  },
  {
    id: 'bonnet',
    label: 'Bonnet',
    position: [0.62, 1.54, 2.78],
    target: [0.0, 0.88, 1.48],
  },
  {
    id: 'mirror',
    label: 'Mirror',
    position: [1.82, 1.24, 1.32],
    target: [0.97, 1.09, 0.59],
  },
  {
    id: 'side',
    label: 'Profile',
    position: [5.55, 1.18, 0.0],
    target: [0, 0.68, 0.0],
  },
  {
    id: 'rear',
    label: 'Rear',
    position: [0.0, 1.38, -5.05],
    target: [0, 0.74, -0.15],
  },
  {
    id: 'wheel',
    label: 'Wheel & Brake',
    group: 'exterior',
    position: [2.45, 0.68, 2.25],
    target: [0.82, 0.38, 1.55],
  },
  // Phase 3: Calibrated Interior Cabin Camera Viewpoints (safely inside headliner & pillars)
  {
    id: 'cockpit',
    label: 'Driver Cockpit',
    group: 'interior',
    position: [0.33, 1.13, -0.16],
    target: [0.22, 0.92, 0.54],
  },
  {
    id: 'displays',
    label: 'Curved Display',
    group: 'interior',
    position: [0.16, 1.03, 0.08],
    target: [0.18, 0.985, 0.585],
  },
  {
    id: 'console',
    label: 'Centre Console',
    group: 'interior',
    position: [0.23, 1.07, -0.02],
    target: [0.0, 0.76, 0.26],
  },
  {
    id: 'passenger',
    label: 'Front Cabin',
    group: 'interior',
    position: [-0.36, 1.11, 0.14],
    target: [0.08, 0.91, 0.42],
  },
  {
    id: 'rear-cabin',
    label: 'Rear Cabin',
    group: 'interior',
    position: [0.0, 1.08, -0.88],
    target: [0.0, 0.80, 0.08],
  },
  {
    id: 'door-trim',
    label: 'Door & Trim',
    group: 'interior',
    position: [-0.22, 1.02, -0.12],
    target: [0.58, 0.83, 0.22],
  },
];

/**
 * Calibrated 4-seat cabin viewpoints corresponding strictly to the GLB seat geometry.
 * Targets sit slightly forward of eye point along seat sightlines so in-seat look-around rotates cleanly.
 */
export const SEAT_PRESETS = [
  {
    id: 'driver',
    label: 'Driver Seat',
    shortLabel: 'FL · Driver',
    position: [0.395, 1.08, -0.22],
    target: [0.36, 0.96, 0.56],
    lookRadius: 0.16,
  },
  {
    id: 'front-passenger',
    label: 'Front Passenger',
    shortLabel: 'FR · Pass',
    position: [-0.395, 1.08, -0.22],
    target: [-0.04, 0.93, 0.55],
    lookRadius: 0.16,
  },
  {
    id: 'rear-left',
    label: 'Rear Left Seat',
    shortLabel: 'RL · Rear L',
    position: [0.36, 1.03, -0.92],
    target: [0.14, 0.88, 0.08],
    lookRadius: 0.15,
  },
  {
    id: 'rear-right',
    label: 'Rear Right Seat',
    shortLabel: 'RR · Rear R',
    position: [-0.36, 1.03, -0.92],
    target: [-0.14, 0.88, 0.08],
    lookRadius: 0.15,
  },
];

/**
 * Exact material-name -> semantic customization zone id mapping verified against bmw_m5_g90_2024.glb.
 */
export const MATERIAL_ZONE_RULES = [
  {
    zone: 'exteriorPaint',
    label: 'Exterior Body Paint',
    exactNames: ['BMW_M5SedanRewardRecycled_2024Paint_Material.001'],
  },
  {
    zone: 'bodySecondaryPaint',
    label: 'Body Coloured Trim & Mirrors',
    exactNames: [
      'BMW_M5SedanRewardRecycled_2024Coloured_Material',
      'BMW_M5SedanRewardRecycled_2024Coloured_Material.001',
      'BMW_M5SedanRewardRecycled_2024Coloured_Material.002',
      'BMW_M5SedanRewardRecycled_2024Coloured_Material.003',
      'BMW_M5SedanRewardRecycled_2024Coloured_Material.005',
    ],
  },
  {
    zone: 'carbonTrim',
    label: 'Carbon Aero & Trim',
    prefixes: ['MAT_CarbonFiberMatte'],
  },
  {
    zone: 'wheelRimPrimary',
    label: 'Wheel Spokes / Face',
    exactNames: ['paint_orange_D72A03FF', 'metalicpaint_lightsilver_CDCDD3FF'],
  },
  {
    zone: 'wheelRimBarrel',
    label: 'Wheel Inner Barrel',
    exactNames: ['paint_matteblack_040404FF'],
  },
  {
    zone: 'wheelTire',
    label: 'Tyres',
    exactNames: ['Material_25'],
  },
  {
    zone: 'brakeCalipers',
    label: 'Brake Calipers',
    exactNames: [
      '0.005',
      'BMW_M5SedanReward_2024_CallipersCalliperA_Zone_Material',
      'BMW_M5SedanReward_2024_CallipersCalliperA_Zone_Material.002',
    ],
  },
  {
    zone: 'brakeDiscs',
    label: 'Brake Rotors & Discs',
    exactNames: ['Brake_Disk', 'rotor_edgecarbonceramic_001_191919FF', 'brass_matte_9F6C35FF'],
  },
  {
    zone: 'interiorPrimary',
    label: 'Interior Cabin & Seats',
    exactNames: ['BMW_M5SedanRewardRecycled_2024InteriorA_Material'],
  },
  {
    zone: 'interiorTrim',
    label: 'Interior Tiling & Trim',
    exactNames: ['BMW_M5SedanRewardRecycled_2024InteriorTillingA_Material'],
  },
  {
    zone: 'interiorColorZone',
    label: 'Interior Accent / Ambient Zone',
    exactNames: ['BMW_M5SedanRewardRecycled_2024InteriorTillingColourZone_7b4ea14'],
  },
  {
    zone: 'exteriorGlass',
    label: 'Exterior Glass',
    exactNames: ['BMW_M5SedanRewardRecycled_2024Window_Material', 'window'],
  },
  {
    zone: 'interiorGlass',
    label: 'Interior Glass',
    exactNames: ['Material.001'],
  },
  {
    zone: 'lightsEmissive',
    label: 'Headlight & Taillight Emitters',
    exactNames: ['BMW_M5SedanRewardRecycled_2024LightEmissiveA_Material'],
  },
  {
    zone: 'lightsHousing',
    label: 'Light Housings',
    exactNames: ['BMW_M5SedanRewardRecycled_2024LightA_Material', 'Paint___gray.001', 'Paint___gray.003'],
  },
  {
    zone: 'grilles',
    label: 'Kidney & Bumper Grilles',
    prefixes: ['BMW_M5SedanRewardRecycled_2024GrilleNoAlpha'],
    exactNames: ['CSR2_Grille2'],
  },
  {
    zone: 'badges',
    label: 'BMW & M Badges',
    prefixes: ['BMW_M5SedanRewardRecycled_2024Badge', 'BMW_M5SedanReward_2024_CallipersCalliperBadge'],
    exactNames: ['bmw_badge_003_bmw_badge_003_diff', 'Material.004'],
  },
  {
    zone: 'displays',
    label: 'Cockpit Displays & HUD',
    exactNames: ['hud_f_w', 'material_9', 'st_int'],
  },
];
