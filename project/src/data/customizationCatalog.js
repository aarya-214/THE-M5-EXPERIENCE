export const AMBIENT_ZONES = [
  { id: 'dashboard', label: 'Front Dashboard' },
  { id: 'frontDoors', label: 'Front Doors' },
  { id: 'rearDoors', label: 'Rear Doors' },
  { id: 'console', label: 'Centre Console' },
  { id: 'footwells', label: 'Footwell' },
];

export const AMBIENT_STORAGE_KEY = 'the_m5_g90_ambient_v1';
export const USER_CONFIG_STORAGE_KEY = 'the_m5_g90_user_config_v2';
export const DEFAULT_STUDIO_THEME_ID = 'dark';

export const DEFAULT_AMBIENT_SETTINGS = {
  enabled: true,
  syncZones: true,
  brightness: 1.0,
  globalHex: '#e61e2a',
  zones: {
    dashboard: '#e61e2a',
    frontDoors: '#e61e2a',
    rearDoors: '#e61e2a',
    console: '#e61e2a',
    footwells: '#e61e2a',
  },
};

export const FACTORY_AMBIENT_SETTINGS = {
  enabled: true,
  syncZones: true,
  brightness: 0.72,
  globalHex: '#8ee4ff',
  zones: {
    dashboard: '#8ee4ff',
    frontDoors: '#8ee4ff',
    rearDoors: '#8ee4ff',
    console: '#8ee4ff',
    footwells: '#8ee4ff',
  },
};

export const FACTORY_CUSTOMIZATION = {
  paintId: 'original',
  customPaintHex: '#1c4d8f',
  paintFinish: 'original',
  bonnetStyleId: 'matte-carbon',
  mirrorCapStyleId: 'gloss-carbon',
  wheelColorId: 'original',
  wheelFinish: 'original',
  caliperColorId: 'original',
  discStyleId: 'original',
  interiorSeatId: 'black-merino',
  interiorTrimId: 'piano-black',
  interiorAccentId: 'stealth-black',
  ambientLightingId: 'ice-blue',
  ambientSettings: FACTORY_AMBIENT_SETTINGS,
};

// Permanent Default User Configuration: Black Sapphire Satin + Body Paint + Bi-Tone Black Gloss + M Red Calipers + Fiona Red + Red (#E61E2A) 100% + Studio Obsidian
export const DEFAULT_CUSTOMIZATION = {
  paintId: 'black',
  customPaintHex: '#0b0d11',
  paintFinish: 'satin',
  bonnetStyleId: 'body-paint',
  mirrorCapStyleId: 'body-paint',
  wheelColorId: 'bi-tone-black',
  wheelFinish: 'gloss',
  caliperColorId: 'm-red',
  discStyleId: 'original',
  interiorSeatId: 'fiona-red',
  interiorTrimId: 'carbon-fibre',
  interiorAccentId: 'match-seats',
  ambientLightingId: 'motorsport-red',
  ambientSettings: DEFAULT_AMBIENT_SETTINGS,
};

export const BONNET_STYLE_PRESETS = [
  {
    id: 'gloss-carbon',
    label: 'Gloss Carbon',
  },
  {
    id: 'matte-carbon',
    label: 'Matte Carbon',
  },
  {
    id: 'body-paint',
    label: 'Body Paint',
  },
];

export const MIRROR_CAP_PRESETS = [
  {
    id: 'gloss-carbon',
    label: 'Gloss Carbon',
  },
  {
    id: 'matte-carbon',
    label: 'Matte Carbon',
  },
  {
    id: 'body-paint',
    label: 'Body Paint',
  },
];

export const PAINT_PRESETS = [
  {
    id: 'original',
    label: 'Factory Original',
    swatch: '#575a60',
    recommendedFinish: 'original',
  },
  {
    id: 'champagne-silver',
    label: 'Champagne Silver',
    hex: '#c2b09a',
    swatch: '#c2b09a',
    recommendedFinish: 'metallic',
  },
  {
    id: 'pearl-white',
    label: 'Mineral Pearl White',
    hex: '#eceae4',
    swatch: '#eceae4',
    recommendedFinish: 'metallic',
  },
  {
    id: 'black',
    label: 'Black Sapphire',
    hex: '#0b0d11',
    swatch: '#0b0d11',
    recommendedFinish: 'metallic',
  },
  {
    id: 'alpine-white',
    label: 'Alpine White',
    hex: '#eff2f6',
    swatch: '#eff2f6',
    recommendedFinish: 'gloss',
  },
  {
    id: 'red',
    label: 'Toronto Red',
    hex: '#b8141c',
    swatch: '#b8141c',
    recommendedFinish: 'gloss',
  },
  {
    id: 'metallic-blue',
    label: 'Marina Bay Blue',
    hex: '#10499e',
    swatch: '#10499e',
    recommendedFinish: 'metallic',
  },
  {
    id: 'dark-grey',
    label: 'Brands Hatch Grey',
    hex: '#3b414a',
    swatch: '#3b414a',
    recommendedFinish: 'metallic',
  },
  {
    id: 'silver',
    label: 'Skyscraper Silver',
    hex: '#bcc4ce',
    swatch: '#bcc4ce',
    recommendedFinish: 'metallic',
  },
  {
    id: 'brg',
    label: 'British Racing Green',
    hex: '#0c3b25',
    swatch: '#0c3b25',
    recommendedFinish: 'metallic',
  },
];

export const PAINT_FINISHES = [
  {
    id: 'original',
    label: 'Original',
    metalness: 0.81,
    roughness: 0.3,
    clearcoat: 0.89,
    clearcoatRoughness: 0.04,
    specularIntensity: 0.85,
    envMapIntensity: 1.25,
  },
  {
    id: 'gloss',
    label: 'Gloss',
    metalness: 0.14,
    roughness: 0.11,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    specularIntensity: 1.0,
    envMapIntensity: 1.28,
  },
  {
    id: 'metallic',
    label: 'Metallic',
    metalness: 0.68,
    roughness: 0.22,
    clearcoat: 0.96,
    clearcoatRoughness: 0.045,
    specularIntensity: 1.0,
    envMapIntensity: 1.38,
  },
  {
    id: 'matte',
    label: 'Matte',
    metalness: 0.22,
    roughness: 0.62,
    clearcoat: 0.04,
    clearcoatRoughness: 0.58,
    specularIntensity: 0.3,
    envMapIntensity: 0.85,
  },
  {
    id: 'satin',
    label: 'Satin',
    metalness: 0.45,
    roughness: 0.36,
    clearcoat: 0.34,
    clearcoatRoughness: 0.24,
    specularIntensity: 0.65,
    envMapIntensity: 1.15,
  },
];

export const WHEEL_COLOR_PRESETS = [
  {
    id: 'original',
    label: 'Factory Original',
    swatch: 'linear-gradient(135deg, #2b2f36 50%, #cfd6df 50%)',
    recommendedFinish: 'original',
    biTone: true,
  },
  {
    id: 'bi-tone-black',
    label: 'Bi-Tone Black',
    hex: '#14171c',
    swatch: 'linear-gradient(135deg, #14171c 50%, #cfd6df 50%)',
    recommendedFinish: 'gloss',
    biTone: true,
  },
  {
    id: 'jet-black',
    label: 'Jet Black',
    hex: '#111317',
    swatch: '#111317',
    recommendedFinish: 'satin',
    biTone: false,
  },
  {
    id: 'orbit-grey',
    label: 'Orbit Grey',
    hex: '#4e545e',
    swatch: '#4e545e',
    recommendedFinish: 'metallic',
    biTone: false,
  },
  {
    id: 'brushed-silver',
    label: 'Brushed Silver',
    hex: '#c9d0da',
    swatch: '#c9d0da',
    recommendedFinish: 'metallic',
    biTone: false,
  },
  {
    id: 'frozen-gold',
    label: 'Frozen Gold Bronze',
    hex: '#a9894f',
    swatch: '#a9894f',
    recommendedFinish: 'satin',
    biTone: false,
  },
];

export const WHEEL_FINISHES = [
  {
    id: 'original',
    label: 'Original',
    metalness: 0.55,
    roughness: 0.3,
    clearcoat: 0.45,
    clearcoatRoughness: 0.18,
    specularIntensity: 0.75,
    envMapIntensity: 1.2,
  },
  {
    id: 'gloss',
    label: 'Gloss',
    metalness: 0.45,
    roughness: 0.16,
    clearcoat: 0.9,
    clearcoatRoughness: 0.06,
    specularIntensity: 1.0,
    envMapIntensity: 1.35,
  },
  {
    id: 'metallic',
    label: 'Metallic',
    metalness: 0.86,
    roughness: 0.22,
    clearcoat: 0.7,
    clearcoatRoughness: 0.1,
    specularIntensity: 1.0,
    envMapIntensity: 1.45,
  },
  {
    id: 'matte',
    label: 'Matte',
    metalness: 0.25,
    roughness: 0.68,
    clearcoat: 0.02,
    clearcoatRoughness: 0.6,
    specularIntensity: 0.25,
    envMapIntensity: 0.8,
  },
  {
    id: 'satin',
    label: 'Satin',
    metalness: 0.62,
    roughness: 0.36,
    clearcoat: 0.28,
    clearcoatRoughness: 0.25,
    specularIntensity: 0.65,
    envMapIntensity: 1.18,
  },
];

export const CALIPER_COLOR_PRESETS = [
  {
    id: 'original',
    label: 'Factory Green',
    swatch: '#0b3822',
  },
  {
    id: 'm-blue',
    label: 'M Compound Blue',
    hex: '#0e52b5',
    swatch: '#0e52b5',
  },
  {
    id: 'm-red',
    label: 'M High-Gloss Red',
    hex: '#c9181e',
    swatch: '#c9181e',
  },
  {
    id: 'ccb-gold',
    label: 'M Carbon-Ceramic Gold',
    hex: '#c48f29',
    swatch: '#c48f29',
  },
  {
    id: 'acid-yellow',
    label: 'Speed Yellow',
    hex: '#d9b516',
    swatch: '#d9b516',
  },
  {
    id: 'gloss-black',
    label: 'M Black High-Gloss',
    hex: '#14171c',
    swatch: '#14171c',
  },
  {
    id: 'titanium',
    label: 'Titanium Silver',
    hex: '#9da5b0',
    swatch: '#9da5b0',
  },
];

export const DISC_STYLE_PRESETS = [
  {
    id: 'original',
    label: 'Factory Original',
    description: 'Original GLB rotor finish',
  },
  {
    id: 'steel-vented',
    label: 'Drilled Steel',
    description: 'Bright machined steel rotor',
    discHex: '#dce2ea',
    metalness: 0.9,
    roughness: 0.22,
    envMapIntensity: 1.45,
    edgeHex: '#68707a',
    hatHex: '#7d8590',
  },
  {
    id: 'carbon-ceramic',
    label: 'Carbon-Ceramic',
    description: 'Matte composite disc with gold hat',
    discHex: '#666b73',
    metalness: 0.25,
    roughness: 0.68,
    envMapIntensity: 0.85,
    edgeHex: '#23262c',
    hatHex: '#b88946',
  },
  {
    id: 'track-dark',
    label: 'Track Heat-Treated',
    description: 'Satin smoked motorsport iron',
    discHex: '#8d96a3',
    metalness: 0.82,
    roughness: 0.34,
    envMapIntensity: 1.25,
    edgeHex: '#353942',
    hatHex: '#434852',
  },
];

export const INTERIOR_SEAT_PRESETS = [
  {
    id: 'fiona-red',
    label: 'Fiona Red / Black',
    bolsterHex: '#a31c1c',
    centerHex: '#8f1717',
    shellHex: '#191c22',
    headrestHex: '#9c1a1a',
    swatch: 'linear-gradient(135deg, #a31c1c 56%, #191c22 56%)',
  },
  {
    id: 'kyalami-orange',
    label: 'Kyalami Orange / Black',
    bolsterHex: '#cc4d19',
    centerHex: '#b34114',
    shellHex: '#191c22',
    headrestHex: '#c44a18',
    swatch: 'linear-gradient(135deg, #cc4d19 56%, #191c22 56%)',
  },
  {
    id: 'black-merino',
    label: 'Black Merino',
    bolsterHex: '#1c1f26',
    centerHex: '#17191f',
    shellHex: '#16181e',
    headrestHex: '#1a1d24',
    swatch: '#1c1f26',
  },
  {
    id: 'silverstone',
    label: 'Silverstone / Black',
    bolsterHex: '#c6cbd4',
    centerHex: '#b5bac4',
    shellHex: '#1c1f26',
    headrestHex: '#bfc5ce',
    swatch: 'linear-gradient(135deg, #c6cbd4 56%, #1c1f26 56%)',
  },
  {
    id: 'tartufo',
    label: 'Tartufo Brown Merino',
    bolsterHex: '#734227',
    centerHex: '#633720',
    shellHex: '#231914',
    headrestHex: '#6b3d24',
    swatch: '#734227',
  },
  {
    id: 'cognac',
    label: 'Cognac / Anthracite',
    bolsterHex: '#96592d',
    centerHex: '#844d25',
    shellHex: '#1b1d23',
    headrestHex: '#8e5329',
    swatch: 'linear-gradient(135deg, #96592d 56%, #1b1d23 56%)',
  },
];

export const INTERIOR_TRIM_PRESETS = [
  {
    id: 'carbon-fibre',
    label: 'M Carbon Fibre',
  },
  {
    id: 'piano-black',
    label: 'Piano Black',
  },
  {
    id: 'brushed-titanium',
    label: 'Brushed Titanium',
  },
  {
    id: 'dark-oak',
    label: 'Fineline Dark Oak',
  },
];

export const INTERIOR_ACCENT_PRESETS = [
  {
    id: 'match-seats',
    label: 'Match Seats',
    swatch: 'linear-gradient(135deg, #a31c1c 50%, #1c69d4 50%)',
  },
  {
    id: 'stealth-black',
    label: 'Black Nappa',
    hex: '#1b1e24',
    swatch: '#1b1e24',
  },
  {
    id: 'silver-accent',
    label: 'Silverstone',
    hex: '#a9b0ba',
    swatch: '#a9b0ba',
  },
  {
    id: 'm-red',
    label: 'Motorsport Red',
    hex: '#9c1c1c',
    swatch: '#9c1c1c',
  },
];

export const AMBIENT_LIGHT_PRESETS = [
  {
    id: 'm-tri',
    label: 'BMW M Track',
    primaryHex: '#1c69d4',
    secondaryHex: '#e22718',
    swatch: 'linear-gradient(135deg, #1c69d4 52%, #e22718 52%)',
  },
  {
    id: 'azure-blue',
    label: 'Blue',
    primaryHex: '#1e6bff',
    swatch: '#1e6bff',
  },
  {
    id: 'cyan',
    label: 'Cyan',
    primaryHex: '#00d4ff',
    swatch: '#00d4ff',
  },
  {
    id: 'motorsport-red',
    label: 'Red',
    primaryHex: '#e61e2a',
    swatch: '#e61e2a',
  },
  {
    id: 'purple',
    label: 'Purple',
    primaryHex: '#8c3bff',
    swatch: '#8c3bff',
  },
  {
    id: 'pink',
    label: 'Pink',
    primaryHex: '#ff3b9a',
    swatch: '#ff3b9a',
  },
  {
    id: 'emerald',
    label: 'Green',
    primaryHex: '#18c964',
    swatch: '#18c964',
  },
  {
    id: 'amber-gold',
    label: 'Orange',
    primaryHex: '#ff7315',
    swatch: '#ff7315',
  },
  {
    id: 'yellow',
    label: 'Yellow',
    primaryHex: '#ffd024',
    swatch: '#ffd024',
  },
  {
    id: 'ice-white',
    label: 'White',
    primaryHex: '#f4f7ff',
    swatch: '#f4f7ff',
  },
  {
    id: 'ice-blue',
    label: 'Ice Blue',
    primaryHex: '#8ee4ff',
    swatch: '#8ee4ff',
  },
  {
    id: 'off',
    label: 'Off',
    primaryHex: '#14171e',
    swatch: '#14171e',
  },
];

export const AMBIENT_SPECTRUM_SWATCHES = [
  { id: 'm-tri', label: 'BMW M Track', hex: '#1c69d4', secondaryHex: '#e22718', swatch: 'linear-gradient(135deg, #1c69d4 52%, #e22718 52%)' },
  { id: 'bmw-blue', label: 'BMW Blue', hex: '#1c69d4', swatch: '#1c69d4' },
  { id: 'royal-blue', label: 'Cobalt Blue', hex: '#2855ff', swatch: '#2855ff' },
  { id: 'ice-blue', label: 'Ice Blue', hex: '#8ee4ff', swatch: '#8ee4ff' },
  { id: 'cyan', label: 'Cyan', hex: '#00d4ff', swatch: '#00d4ff' },
  { id: 'teal', label: 'Turquoise', hex: '#00d2a8', swatch: '#00d2a8' },
  { id: 'emerald', label: 'Emerald Green', hex: '#18c964', swatch: '#18c964' },
  { id: 'lime', label: 'Signal Mint', hex: '#76e83a', swatch: '#76e83a' },
  { id: 'yellow', label: 'Gold Yellow', hex: '#ffd024', swatch: '#ffd024' },
  { id: 'amber', label: 'Bronze Amber', hex: '#ff9c1a', swatch: '#ff9c1a' },
  { id: 'orange', label: 'BMW Orange', hex: '#ff6610', swatch: '#ff6610' },
  { id: 'red', label: 'Motorsport Red', hex: '#e61e2a', swatch: '#e61e2a' },
  { id: 'coral', label: 'Coral Rose', hex: '#ff4f6e', swatch: '#ff4f6e' },
  { id: 'pink', label: 'Flamingo Pink', hex: '#ff3b9a', swatch: '#ff3b9a' },
  { id: 'magenta', label: 'Magenta', hex: '#d92eff', swatch: '#d92eff' },
  { id: 'purple', label: 'Royal Purple', hex: '#8c3bff', swatch: '#8c3bff' },
  { id: 'indigo', label: 'Deep Indigo', hex: '#5446ff', swatch: '#5446ff' },
  { id: 'ice-white', label: 'Pure White', hex: '#f4f7ff', swatch: '#f4f7ff' },
];

export function hsvToRgb(h, s, v) {
  const hue = (((Number(h) || 0) % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, Number(s) || 0));
  const val = Math.max(0, Math.min(1, Number(v) || 0));
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) [r1, g1, b1] = [c, x, 0];
  else if (hue < 120) [r1, g1, b1] = [x, c, 0];
  else if (hue < 180) [r1, g1, b1] = [0, c, x];
  else if (hue < 240) [r1, g1, b1] = [0, x, c];
  else if (hue < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function rgbToHsv(r, g, b) {
  const rn = Math.max(0, Math.min(255, Number(r) || 0)) / 255;
  const gn = Math.max(0, Math.min(255, Number(g) || 0)) / 255;
  const bn = Math.max(0, Math.min(255, Number(b) || 0)) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export function cloneDefaultCustomization() {
  return {
    ...DEFAULT_CUSTOMIZATION,
    ambientSettings: {
      ...DEFAULT_AMBIENT_SETTINGS,
      zones: { ...DEFAULT_AMBIENT_SETTINGS.zones },
    },
  };
}

export function sanitizeCustomization(raw) {
  const base = cloneDefaultCustomization();
  if (!raw || typeof raw !== 'object') return base;

  const pick = (list, val, fallback, allowIds = []) =>
    allowIds.includes(val) || list.some((item) => item.id === val) ? val : fallback;

  const paintId = pick(PAINT_PRESETS, raw.paintId, base.paintId, ['custom']);
  const paintFinish = pick(PAINT_FINISHES, raw.paintFinish, base.paintFinish);
  const bonnetStyleId = pick(BONNET_STYLE_PRESETS, raw.bonnetStyleId, base.bonnetStyleId);
  const mirrorCapStyleId = pick(MIRROR_CAP_PRESETS, raw.mirrorCapStyleId, base.mirrorCapStyleId);
  const wheelColorId = pick(WHEEL_COLOR_PRESETS, raw.wheelColorId, base.wheelColorId);
  const wheelFinish = pick(WHEEL_FINISHES, raw.wheelFinish, base.wheelFinish);
  const caliperColorId = pick(CALIPER_COLOR_PRESETS, raw.caliperColorId, base.caliperColorId);
  const discStyleId = pick(DISC_STYLE_PRESETS, raw.discStyleId, base.discStyleId);
  const interiorSeatId = pick(INTERIOR_SEAT_PRESETS, raw.interiorSeatId, base.interiorSeatId);
  const interiorTrimId = pick(INTERIOR_TRIM_PRESETS, raw.interiorTrimId, base.interiorTrimId);
  const interiorAccentId = pick(INTERIOR_ACCENT_PRESETS, raw.interiorAccentId, base.interiorAccentId);
  const ambientLightingId = pick(AMBIENT_LIGHT_PRESETS, raw.ambientLightingId, base.ambientLightingId, [
    'custom-rgb',
  ]);

  const rawAmb = raw.ambientSettings || {};
  const globalHex = normalizeHexColor(rawAmb.globalHex, base.ambientSettings.globalHex);
  const zones = {};
  for (const z of AMBIENT_ZONES) {
    zones[z.id] = normalizeHexColor(rawAmb.zones?.[z.id], globalHex);
  }
  const rawBrightness = Number(rawAmb.brightness);

  return {
    paintId,
    customPaintHex: normalizeHexColor(raw.customPaintHex, base.customPaintHex),
    paintFinish,
    bonnetStyleId,
    mirrorCapStyleId,
    wheelColorId,
    wheelFinish,
    caliperColorId,
    discStyleId,
    interiorSeatId,
    interiorTrimId,
    interiorAccentId,
    ambientLightingId,
    ambientSettings: {
      enabled: rawAmb.enabled !== false && ambientLightingId !== 'off',
      syncZones: rawAmb.syncZones !== false,
      brightness: Number.isFinite(rawBrightness)
        ? Math.max(0.1, Math.min(1.0, rawBrightness))
        : base.ambientSettings.brightness,
      globalHex,
      zones,
    },
  };
}

export function loadPersistedUserConfig() {
  const defaults = {
    studioThemeId: DEFAULT_STUDIO_THEME_ID,
    customization: cloneDefaultCustomization(),
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    const raw = window.localStorage.getItem(USER_CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    const studioThemeId = parsed.studioThemeId === 'light' || parsed.studioThemeId === 'dark'
      ? parsed.studioThemeId
      : DEFAULT_STUDIO_THEME_ID;
    const customization = sanitizeCustomization(parsed.customization || parsed);
    return { studioThemeId, customization };
  } catch {
    return defaults;
  }
}

export function savePersistedUserConfig(customization, studioThemeId = DEFAULT_STUDIO_THEME_ID) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const cleanCustom = sanitizeCustomization(customization);
    const cleanTheme = studioThemeId === 'light' || studioThemeId === 'dark'
      ? studioThemeId
      : DEFAULT_STUDIO_THEME_ID;
    window.localStorage.setItem(
      USER_CONFIG_STORAGE_KEY,
      JSON.stringify({
        version: 2,
        studioThemeId: cleanTheme,
        customization: cleanCustom,
      })
    );
    window.localStorage.setItem(
      AMBIENT_STORAGE_KEY,
      JSON.stringify({
        ambientLightingId: cleanCustom.ambientLightingId,
        ambientSettings: cleanCustom.ambientSettings,
      })
    );
    return true;
  } catch {
    return false;
  }
}

export function loadPersistedAmbient() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(AMBIENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const presetId =
      typeof parsed.ambientLightingId === 'string' && parsed.ambientLightingId.trim()
        ? parsed.ambientLightingId.trim()
        : DEFAULT_CUSTOMIZATION.ambientLightingId;
    const s = parsed.ambientSettings || {};
    const globalHex = normalizeHexColor(s.globalHex, DEFAULT_AMBIENT_SETTINGS.globalHex);
    const zones = {};
    for (const z of AMBIENT_ZONES) {
      zones[z.id] = normalizeHexColor(s.zones?.[z.id], globalHex);
    }
    return {
      ambientLightingId: presetId,
      ambientSettings: {
        enabled: s.enabled !== false && presetId !== 'off',
        syncZones: s.syncZones !== false,
        brightness: Math.max(0.1, Math.min(1.0, Number(s.brightness) || DEFAULT_AMBIENT_SETTINGS.brightness)),
        globalHex,
        zones,
      },
    };
  } catch {
    return null;
  }
}

export function savePersistedAmbient(ambientLightingId, ambientSettings) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(
      AMBIENT_STORAGE_KEY,
      JSON.stringify({ ambientLightingId, ambientSettings })
    );
    return true;
  } catch {
    return false;
  }
}

export function normalizeHexColor(value, fallback = '#1c69d4') {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return `#${cleaned.toLowerCase()}`;
  return fallback;
}

export function hexToRgb(hex) {
  const norm = normalizeHexColor(hex);
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  };
}

export function rgbToHex(r, g, b) {
  const clampByte = (n) => Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function resolveAmbientSettings(customization = {}) {
  const settings = customization.ambientSettings || DEFAULT_AMBIENT_SETTINGS;
  const preset = AMBIENT_LIGHT_PRESETS.find((a) => a.id === customization.ambientLightingId);
  const enabled = settings.enabled !== false && customization.ambientLightingId !== 'off';
  const brightness = Math.max(0.05, Math.min(1.0, settings.brightness ?? 0.82));
  const syncZones = settings.syncZones !== false;
  const globalHex = normalizeHexColor(settings.globalHex || preset?.primaryHex || '#1c69d4');
  const isMTrack = customization.ambientLightingId === 'm-tri';

  const getZoneHex = (zoneId) => {
    if (!enabled) return '#11141a';
    if (!syncZones) {
      return normalizeHexColor(settings.zones?.[zoneId] || globalHex, globalHex);
    }
    if (isMTrack && zoneId === 'console') {
      return preset?.secondaryHex || '#e22718';
    }
    return globalHex;
  };

  return {
    enabled,
    syncZones,
    brightness,
    globalHex,
    isMTrack,
    secondaryHex: enabled
      ? isMTrack
        ? preset?.secondaryHex || '#e22718'
        : getZoneHex('console')
      : '#11141a',
    zones: {
      dashboard: getZoneHex('dashboard'),
      frontDoors: getZoneHex('frontDoors'),
      rearDoors: getZoneHex('rearDoors'),
      console: getZoneHex('console'),
      footwells: getZoneHex('footwells'),
    },
  };
}
