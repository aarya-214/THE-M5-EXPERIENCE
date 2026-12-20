import { useEffect, useState } from 'react';
import {
  AMBIENT_LIGHT_PRESETS,
  AMBIENT_ZONES,
  BONNET_STYLE_PRESETS,
  CALIPER_COLOR_PRESETS,
  DEFAULT_AMBIENT_SETTINGS,
  DISC_STYLE_PRESETS,
  FACTORY_CUSTOMIZATION,
  hexToRgb,
  INTERIOR_ACCENT_PRESETS,
  INTERIOR_SEAT_PRESETS,
  INTERIOR_TRIM_PRESETS,
  MIRROR_CAP_PRESETS,
  normalizeHexColor,
  PAINT_FINISHES,
  PAINT_PRESETS,
  resolveAmbientSettings,
  rgbToHex,
  WHEEL_COLOR_PRESETS,
  WHEEL_FINISHES,
} from '../../data/customizationCatalog';

export default function CustomizationPanel({
  isOpen,
  customization,
  onUpdate,
  onResetSection,
  onResetAll,
  onFocusWheel,
  onFocusBonnet,
  onFocusMirror,
  onFocusInterior,
}) {
  const [activeTab, setActiveTab] = useState('paint');
  const [activeAmbientZone, setActiveAmbientZone] = useState('dashboard');

  const resolvedAmbient = resolveAmbientSettings(customization);
  const activeZoneHex = resolvedAmbient.syncZones
    ? resolvedAmbient.globalHex
    : resolvedAmbient.zones[activeAmbientZone] || resolvedAmbient.globalHex;
  const [hexDraft, setHexDraft] = useState(activeZoneHex.toUpperCase());

  useEffect(() => {
    setHexDraft(activeZoneHex.toUpperCase());
  }, [activeZoneHex]);

  if (!isOpen) return null;

  const activePaintLabel =
    customization.paintId === 'custom'
      ? `Custom (${customization.customPaintHex.toUpperCase()})`
      : PAINT_PRESETS.find((p) => p.id === customization.paintId)?.label || 'Factory Original';

  const activeFinishLabel =
    PAINT_FINISHES.find((f) => f.id === customization.paintFinish)?.label || 'Original';

  const activeBonnetLabel =
    BONNET_STYLE_PRESETS.find((b) => b.id === customization.bonnetStyleId)?.label ||
    'Gloss Carbon';

  const activeMirrorLabel =
    MIRROR_CAP_PRESETS.find((m) => m.id === customization.mirrorCapStyleId)?.label ||
    'Gloss Carbon';

  const activeWheelLabel =
    WHEEL_COLOR_PRESETS.find((w) => w.id === customization.wheelColorId)?.label ||
    'Factory Original';

  const activeWheelFinishLabel =
    WHEEL_FINISHES.find((f) => f.id === customization.wheelFinish)?.label || 'Original';

  const activeCaliperLabel =
    CALIPER_COLOR_PRESETS.find((c) => c.id === customization.caliperColorId)?.label ||
    'Factory Green';

  const activeSeatLabel =
    INTERIOR_SEAT_PRESETS.find((s) => s.id === customization.interiorSeatId)?.label ||
    'Fiona Red / Black';

  const activeInteriorTrimLabel =
    INTERIOR_TRIM_PRESETS.find((t) => t.id === customization.interiorTrimId)?.label ||
    'M Carbon Fibre';

  const activeInteriorAccentLabel =
    INTERIOR_ACCENT_PRESETS.find((a) => a.id === customization.interiorAccentId)?.label ||
    'Match Seats';

  const activeAmbientLabel = !resolvedAmbient.enabled
    ? 'Off'
    : customization.ambientLightingId === 'custom-rgb'
      ? `Custom (${activeZoneHex.toUpperCase()})`
      : AMBIENT_LIGHT_PRESETS.find((l) => l.id === customization.ambientLightingId)?.label ||
        'BMW M Track';

  const currentAmbientSettings = customization.ambientSettings || DEFAULT_AMBIENT_SETTINGS;
  const activeRgb = hexToRgb(activeZoneHex);

  const patchAmbientSettings = (patch, nextPresetId = customization.ambientLightingId) => {
    onUpdate({
      ambientLightingId: nextPresetId,
      ambientSettings: {
        ...currentAmbientSettings,
        ...patch,
      },
    });
  };

  const applyAmbientHex = (rawHex) => {
    const clean = normalizeHexColor(rawHex, activeZoneHex);
    if (resolvedAmbient.syncZones) {
      patchAmbientSettings(
        {
          enabled: true,
          globalHex: clean,
          zones: {
            dashboard: clean,
            frontDoors: clean,
            rearDoors: clean,
            console: clean,
            footwells: clean,
          },
        },
        'custom-rgb'
      );
    } else {
      patchAmbientSettings(
        {
          enabled: true,
          zones: {
            ...currentAmbientSettings.zones,
            [activeAmbientZone]: clean,
          },
        },
        'custom-rgb'
      );
    }
  };

  const handleSelectAmbientPreset = (light) => {
    if (light.id === 'off') {
      patchAmbientSettings({ enabled: false }, 'off');
      return;
    }
    const nextZones = resolvedAmbient.syncZones
      ? {
          dashboard: light.primaryHex,
          frontDoors: light.primaryHex,
          rearDoors: light.primaryHex,
          console: light.secondaryHex || light.primaryHex,
          footwells: light.primaryHex,
        }
      : {
          ...currentAmbientSettings.zones,
          [activeAmbientZone]: light.primaryHex,
        };
    patchAmbientSettings(
      {
        enabled: true,
        globalHex: resolvedAmbient.syncZones ? light.primaryHex : currentAmbientSettings.globalHex,
        zones: nextZones,
      },
      resolvedAmbient.syncZones ? light.id : 'custom-rgb'
    );
  };

  const handleSelectPaint = (preset) => {
    if (preset.id === 'original') {
      onUpdate({ paintId: 'original', paintFinish: 'original' });
      return;
    }
    const nextFinish =
      customization.paintFinish === 'original'
        ? preset.recommendedFinish || 'metallic'
        : customization.paintFinish;
    onUpdate({ paintId: preset.id, paintFinish: nextFinish });
  };

  const handleCustomColorChange = (hex) => {
    const nextFinish =
      customization.paintFinish === 'original' ? 'metallic' : customization.paintFinish;
    onUpdate({
      paintId: 'custom',
      customPaintHex: hex,
      paintFinish: nextFinish,
    });
  };

  const handleSelectWheelColor = (preset) => {
    if (preset.id === 'original') {
      onUpdate({ wheelColorId: 'original', wheelFinish: 'original' });
      return;
    }
    const nextFinish =
      customization.wheelFinish === 'original'
        ? preset.recommendedFinish || 'metallic'
        : customization.wheelFinish;
    onUpdate({ wheelColorId: preset.id, wheelFinish: nextFinish });
  };

  const isDirty =
    customization.paintId !== FACTORY_CUSTOMIZATION.paintId ||
    customization.paintFinish !== FACTORY_CUSTOMIZATION.paintFinish ||
    customization.bonnetStyleId !== FACTORY_CUSTOMIZATION.bonnetStyleId ||
    customization.mirrorCapStyleId !== FACTORY_CUSTOMIZATION.mirrorCapStyleId ||
    customization.wheelColorId !== FACTORY_CUSTOMIZATION.wheelColorId ||
    customization.wheelFinish !== FACTORY_CUSTOMIZATION.wheelFinish ||
    customization.caliperColorId !== FACTORY_CUSTOMIZATION.caliperColorId ||
    customization.discStyleId !== FACTORY_CUSTOMIZATION.discStyleId ||
    customization.interiorSeatId !== FACTORY_CUSTOMIZATION.interiorSeatId ||
    customization.interiorTrimId !== FACTORY_CUSTOMIZATION.interiorTrimId ||
    customization.interiorAccentId !== FACTORY_CUSTOMIZATION.interiorAccentId ||
    customization.ambientLightingId !== FACTORY_CUSTOMIZATION.ambientLightingId ||
    JSON.stringify(currentAmbientSettings) !== JSON.stringify(FACTORY_CUSTOMIZATION.ambientSettings);

  return (
    <aside className="customizer-drawer" aria-label="BMW M5 G90 Customizer">
      <div className="customizer-header">
        <div>
          <p className="customizer-kicker">BMW INDIVIDUAL</p>
          <h2 className="customizer-title">G90 Studio Configurator</h2>
        </div>
      </div>

      <div className="customizer-tabs customizer-tabs-3" role="tablist" aria-label="Customization sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'paint'}
          className={`customizer-tab ${activeTab === 'paint' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('paint')}
        >
          Exterior
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'wheels'}
          className={`customizer-tab ${activeTab === 'wheels' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('wheels')}
        >
          Wheels
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'interior'}
          className={`customizer-tab ${activeTab === 'interior' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('interior')}
        >
          Interior
        </button>
      </div>

      <div className="customizer-body">
        {activeTab === 'paint' && (
          <div className="customizer-section">
            <div className="section-label-row">
              <span className="section-label">Body Colour</span>
              <span className="section-value">{activePaintLabel}</span>
            </div>

            <div className="swatch-grid">
              {PAINT_PRESETS.map((preset) => {
                const selected = customization.paintId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    aria-label={preset.label}
                    aria-pressed={selected}
                    className={`swatch-btn ${selected ? 'is-selected' : ''}`}
                    onClick={() => handleSelectPaint(preset)}
                  >
                    <span
                      className="swatch-chip"
                      style={{ background: preset.swatch }}
                    />
                  </button>
                );
              })}

              {/* Live Custom Colour Picker */}
              <label
                className={`swatch-btn swatch-custom ${
                  customization.paintId === 'custom' ? 'is-selected' : ''
                }`}
                title="Custom Colour Picker"
                aria-label="Custom Colour Picker"
              >
                <input
                  type="color"
                  className="color-input-hidden"
                  value={customization.customPaintHex}
                  onChange={(e) => handleCustomColorChange(e.target.value)}
                />
                <span
                  className="swatch-chip swatch-rainbow"
                  style={
                    customization.paintId === 'custom'
                      ? { background: customization.customPaintHex }
                      : undefined
                  }
                />
                <span className="custom-badge">HEX</span>
              </label>
            </div>

            <div className="section-label-row" style={{ marginTop: 18 }}>
              <span className="section-label">Surface Finish</span>
              <span className="section-value">{activeFinishLabel}</span>
            </div>

            <div className="finish-grid">
              {PAINT_FINISHES.map((finish) => {
                const selected = customization.paintFinish === finish.id;
                return (
                  <button
                    key={finish.id}
                    type="button"
                    aria-pressed={selected}
                    className={`finish-pill ${selected ? 'is-active' : ''}`}
                    onClick={() => onUpdate({ paintFinish: finish.id })}
                  >
                    {finish.label}
                  </button>
                );
              })}
            </div>

            <div className="section-label-row" style={{ marginTop: 18 }}>
              <span className="section-label">Bonnet Material</span>
              <span className="section-value">{activeBonnetLabel}</span>
            </div>

            <div className="finish-grid">
              {BONNET_STYLE_PRESETS.map((style) => {
                const selected = customization.bonnetStyleId === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    aria-pressed={selected}
                    className={`finish-pill ${selected ? 'is-active' : ''}`}
                    onClick={() => onUpdate({ bonnetStyleId: style.id })}
                  >
                    {style.label}
                  </button>
                );
              })}
            </div>

            <div className="section-label-row" style={{ marginTop: 18 }}>
              <span className="section-label">Mirror Caps</span>
              <span className="section-value">{activeMirrorLabel}</span>
            </div>

            <div className="finish-grid">
              {MIRROR_CAP_PRESETS.map((style) => {
                const selected = customization.mirrorCapStyleId === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    aria-pressed={selected}
                    className={`finish-pill ${selected ? 'is-active' : ''}`}
                    onClick={() => onUpdate({ mirrorCapStyleId: style.id })}
                  >
                    {style.label}
                  </button>
                );
              })}
            </div>

            <div className="wheel-focus-row" style={{ marginTop: 14, marginBottom: 0 }}>
              <span className="wheel-focus-hint">Inspect bonnet or side mirror</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="focus-btn" onClick={onFocusBonnet}>
                  Bonnet
                </button>
                <button type="button" className="focus-btn" onClick={onFocusMirror}>
                  Mirror
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'wheels' && (
          <div className="customizer-section">
            <div className="wheel-focus-row">
              <span className="wheel-focus-hint">Inspect rims &amp; rotors up close</span>
              <button type="button" className="focus-btn" onClick={onFocusWheel}>
                Focus Wheel
              </button>
            </div>

            <div className="section-label-row">
              <span className="section-label">Wheel Rim Colour</span>
              <span className="section-value">{activeWheelLabel}</span>
            </div>

            <div className="swatch-grid">
              {WHEEL_COLOR_PRESETS.map((preset) => {
                const selected = customization.wheelColorId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    aria-label={preset.label}
                    aria-pressed={selected}
                    className={`swatch-btn ${selected ? 'is-selected' : ''}`}
                    onClick={() => handleSelectWheelColor(preset)}
                  >
                    <span className="swatch-chip" style={{ background: preset.swatch }} />
                  </button>
                );
              })}
            </div>

            <div className="section-label-row" style={{ marginTop: 16 }}>
              <span className="section-label">Wheel Finish</span>
              <span className="section-value">{activeWheelFinishLabel}</span>
            </div>

            <div className="finish-grid">
              {WHEEL_FINISHES.map((finish) => {
                const selected = customization.wheelFinish === finish.id;
                return (
                  <button
                    key={finish.id}
                    type="button"
                    aria-pressed={selected}
                    className={`finish-pill ${selected ? 'is-active' : ''}`}
                    onClick={() => onUpdate({ wheelFinish: finish.id })}
                  >
                    {finish.label}
                  </button>
                );
              })}
            </div>

            <div className="section-label-row" style={{ marginTop: 18 }}>
              <span className="section-label">Brake Calipers</span>
              <span className="section-value">{activeCaliperLabel}</span>
            </div>

            <div className="swatch-grid">
              {CALIPER_COLOR_PRESETS.map((preset) => {
                const selected = customization.caliperColorId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    aria-label={preset.label}
                    aria-pressed={selected}
                    className={`swatch-btn ${selected ? 'is-selected' : ''}`}
                    onClick={() => onUpdate({ caliperColorId: preset.id })}
                  >
                    <span className="swatch-chip" style={{ background: preset.swatch }} />
                  </button>
                );
              })}
            </div>

            <div className="section-label-row" style={{ marginTop: 18 }}>
              <span className="section-label">Brake Discs</span>
            </div>

            <div className="disc-list">
              {DISC_STYLE_PRESETS.map((disc) => {
                const selected = customization.discStyleId === disc.id;
                return (
                  <button
                    key={disc.id}
                    type="button"
                    aria-pressed={selected}
                    className={`disc-btn ${selected ? 'is-active' : ''}`}
                    onClick={() => onUpdate({ discStyleId: disc.id })}
                  >
                    <span className="disc-name">{disc.label}</span>
                    <span className="disc-desc">{disc.description}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'interior' && (
          <div className="customizer-section">
            <div className="wheel-focus-row">
              <span className="wheel-focus-hint">Explore cabin angles</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="focus-btn"
                  onClick={() => onFocusInterior?.('cockpit')}
                >
                  Cockpit
                </button>
                <button
                  type="button"
                  className="focus-btn"
                  onClick={() => onFocusInterior?.('console')}
                >
                  Console
                </button>
              </div>
            </div>

            <div className="section-label-row">
              <span className="section-label">Merino Upholstery</span>
              <span className="section-value">{activeSeatLabel}</span>
            </div>

            <div className="swatch-grid">
              {INTERIOR_SEAT_PRESETS.map((preset) => {
                const selected = customization.interiorSeatId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    aria-label={preset.label}
                    aria-pressed={selected}
                    className={`swatch-btn ${selected ? 'is-selected' : ''}`}
                    onClick={() => onUpdate({ interiorSeatId: preset.id })}
                  >
                    <span className="swatch-chip" style={{ background: preset.swatch }} />
                  </button>
                );
              })}
            </div>

            <div className="section-label-row" style={{ marginTop: 18 }}>
              <span className="section-label">Dash &amp; Console Trim</span>
              <span className="section-value">{activeInteriorTrimLabel}</span>
            </div>

            <div className="finish-grid">
              {INTERIOR_TRIM_PRESETS.map((trim) => {
                const selected = customization.interiorTrimId === trim.id;
                return (
                  <button
                    key={trim.id}
                    type="button"
                    aria-pressed={selected}
                    className={`finish-pill ${selected ? 'is-active' : ''}`}
                    onClick={() => onUpdate({ interiorTrimId: trim.id })}
                  >
                    {trim.label}
                  </button>
                );
              })}
            </div>

            <div className="section-label-row" style={{ marginTop: 18 }}>
              <span className="section-label">Door &amp; Armrest Leather</span>
              <span className="section-value">{activeInteriorAccentLabel}</span>
            </div>

            <div className="swatch-grid">
              {INTERIOR_ACCENT_PRESETS.map((accent) => {
                const selected = customization.interiorAccentId === accent.id;
                return (
                  <button
                    key={accent.id}
                    type="button"
                    title={accent.label}
                    aria-label={accent.label}
                    aria-pressed={selected}
                    className={`swatch-btn ${selected ? 'is-selected' : ''}`}
                    onClick={() => onUpdate({ interiorAccentId: accent.id })}
                  >
                    <span className="swatch-chip" style={{ background: accent.swatch }} />
                  </button>
                );
              })}
            </div>

            <div className="section-label-row" style={{ marginTop: 18 }}>
              <span className="section-label">Cabin Ambient RGB</span>
              <span className="section-value">{activeAmbientLabel}</span>
            </div>

            <div className="swatch-grid">
              {AMBIENT_LIGHT_PRESETS.map((light) => {
                const selected =
                  light.id === 'off'
                    ? !resolvedAmbient.enabled
                    : resolvedAmbient.enabled && customization.ambientLightingId === light.id;
                return (
                  <button
                    key={light.id}
                    type="button"
                    title={light.label}
                    aria-label={light.label}
                    aria-pressed={selected}
                    className={`swatch-btn ${selected ? 'is-selected' : ''}`}
                    onClick={() => handleSelectAmbientPreset(light)}
                  >
                    <span className="swatch-chip" style={{ background: light.swatch }} />
                  </button>
                );
              })}
            </div>

            <div className="ambient-rgb-card">
              <div className="ambient-toggle-row">
                <div className="ambient-pill-group">
                  <button
                    type="button"
                    aria-pressed={resolvedAmbient.enabled}
                    className={`ambient-mini-btn ${resolvedAmbient.enabled ? 'is-active' : ''}`}
                    onClick={() =>
                      patchAmbientSettings(
                        { enabled: !resolvedAmbient.enabled },
                        !resolvedAmbient.enabled ? 'custom-rgb' : 'off'
                      )
                    }
                  >
                    {resolvedAmbient.enabled ? 'LEDs On' : 'LEDs Off'}
                  </button>
                  <button
                    type="button"
                    aria-pressed={resolvedAmbient.syncZones}
                    className={`ambient-mini-btn ${resolvedAmbient.syncZones ? 'is-active' : ''}`}
                    onClick={() => {
                      if (!resolvedAmbient.syncZones) {
                        const unified = normalizeHexColor(activeZoneHex, resolvedAmbient.globalHex);
                        patchAmbientSettings(
                          {
                            syncZones: true,
                            globalHex: unified,
                            zones: {
                              dashboard: unified,
                              frontDoors: unified,
                              rearDoors: unified,
                              console: resolvedAmbient.isMTrack ? '#e22718' : unified,
                              footwells: unified,
                            },
                          },
                          resolvedAmbient.isMTrack ? 'm-tri' : 'custom-rgb'
                        );
                      } else {
                        patchAmbientSettings({ syncZones: false });
                      }
                    }}
                  >
                    {resolvedAmbient.syncZones ? 'Sync All Zones' : 'Per-Zone RGB'}
                  </button>
                </div>
                <button
                  type="button"
                  className="ambient-mini-btn"
                  onClick={() => patchAmbientSettings(DEFAULT_AMBIENT_SETTINGS, 'motorsport-red')}
                >
                  Reset
                </button>
              </div>

              {!resolvedAmbient.syncZones && (
                <div className="ambient-zone-pills" role="group" aria-label="Ambient Lighting Zones">
                  {AMBIENT_ZONES.map((zone) => {
                    const selected = activeAmbientZone === zone.id;
                    const zoneHex = resolvedAmbient.zones[zone.id];
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        disabled={!resolvedAmbient.enabled}
                        className={`ambient-zone-pill ${selected ? 'is-active' : ''}`}
                        onClick={() => setActiveAmbientZone(zone.id)}
                      >
                        <span className="ambient-zone-dot" style={{ background: zoneHex }} />
                        <span>{zone.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="ambient-rgb-inputs">
                <input
                  type="color"
                  aria-label="Cabin RGB color picker"
                  className="ambient-native-color"
                  value={normalizeHexColor(activeZoneHex)}
                  onChange={(e) => applyAmbientHex(e.target.value)}
                />
                <input
                  type="text"
                  aria-label="Cabin ambient HEX color"
                  className="ambient-hex-input"
                  maxLength={7}
                  value={hexDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHexDraft(val);
                    if (/^#?[0-9a-fA-F]{6}$/.test(val.trim())) {
                      applyAmbientHex(val);
                    }
                  }}
                  onBlur={() => setHexDraft(activeZoneHex.toUpperCase())}
                />
              </div>

              <div className="ambient-rgb-channels">
                {[
                  ['r', 'R', activeRgb.r],
                  ['g', 'G', activeRgb.g],
                  ['b', 'B', activeRgb.b],
                ].map(([channel, label, val]) => (
                  <label key={channel} className="ambient-rgb-channel">
                    <span>{label}</span>
                    <input
                      type="number"
                      min={0}
                      max={255}
                      aria-label={`Ambient ${label} channel`}
                      value={val}
                      onChange={(e) => {
                        const next = { ...activeRgb, [channel]: e.target.value };
                        applyAmbientHex(rgbToHex(next.r, next.g, next.b));
                      }}
                    />
                  </label>
                ))}
              </div>

              <div className="ambient-brightness-row">
                <div className="ambient-brightness-meta">
                  <span>Intensity</span>
                  <span>{Math.round(resolvedAmbient.brightness * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={2}
                  aria-label="Ambient brightness"
                  className="window-slider"
                  value={Math.round(resolvedAmbient.brightness * 100)}
                  onChange={(e) =>
                    patchAmbientSettings({ brightness: Number(e.target.value) / 100 })
                  }
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="customizer-footer">
        <button
          type="button"
          className="reset-btn"
          onClick={() => onResetSection(activeTab)}
        >
          Reset{' '}
          {activeTab === 'paint'
            ? 'Exterior'
            : activeTab === 'wheels'
            ? 'Wheels & Brakes'
            : 'Interior'}
        </button>
        <button
          type="button"
          className="reset-btn reset-all"
          disabled={!isDirty}
          onClick={onResetAll}
        >
          Reset All
        </button>
      </div>
    </aside>
  );
}

