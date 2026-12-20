import { useEffect, useRef, useState } from 'react';
import {
  AMBIENT_LIGHT_PRESETS,
  AMBIENT_SPECTRUM_SWATCHES,
  AMBIENT_ZONES,
  DEFAULT_AMBIENT_SETTINGS,
  hexToRgb,
  hsvToRgb,
  normalizeHexColor,
  resolveAmbientSettings,
  rgbToHex,
  rgbToHsv,
} from '../../data/customizationCatalog';

const WHEEL_SIZE = 132;

export default function InfotainmentAmbientPanel({ customization, onUpdateAmbient }) {
  const [activeZoneId, setActiveZoneId] = useState('dashboard');
  const wheelCanvasRef = useRef(null);
  const stripScrollRef = useRef(null);
  const draggingWheelRef = useRef(false);

  const resolved = resolveAmbientSettings(customization || {});
  const curSettings = customization?.ambientSettings || DEFAULT_AMBIENT_SETTINGS;
  const activeZoneHex = resolved.syncZones
    ? resolved.globalHex
    : resolved.zones[activeZoneId] || resolved.globalHex;
  const [hexDraft, setHexDraft] = useState(activeZoneHex.toUpperCase());

  useEffect(() => {
    setHexDraft(activeZoneHex.toUpperCase());
  }, [activeZoneHex]);

  // Draw radial HSV spectrum wheel once onto canvas
  useEffect(() => {
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const r = WHEEL_SIZE / 2;
    const img = ctx.createImageData(WHEEL_SIZE, WHEEL_SIZE);
    for (let y = 0; y < WHEEL_SIZE; y++) {
      for (let x = 0; x < WHEEL_SIZE; x++) {
        const dx = x - r;
        const dy = y - r;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * WHEEL_SIZE + x) * 4;
        if (dist <= r - 1) {
          const sat = Math.min(1, dist / (r - 1));
          let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
          if (deg < 0) deg += 360;
          const { r: cr, g: cg, b: cb } = hsvToRgb(deg, sat, 1);
          img.data[idx] = cr;
          img.data[idx + 1] = cg;
          img.data[idx + 2] = cb;
          img.data[idx + 3] = 255;
        } else {
          img.data[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, []);

  const activeRgb = hexToRgb(activeZoneHex);
  const activeHsv = rgbToHsv(activeRgb.r, activeRgb.g, activeRgb.b);

  const commitHex = (rawHex, presetId = 'custom-rgb') => {
    const clean = normalizeHexColor(rawHex, activeZoneHex);
    if (resolved.syncZones) {
      onUpdateAmbient(
        {
          enabled: true,
          globalHex: clean,
          zones: {
            dashboard: clean,
            frontDoors: clean,
            rearDoors: clean,
            console: presetId === 'm-tri' ? '#e22718' : clean,
            footwells: clean,
          },
        },
        presetId
      );
    } else {
      onUpdateAmbient(
        {
          enabled: true,
          zones: {
            ...curSettings.zones,
            [activeZoneId]: clean,
          },
        },
        'custom-rgb'
      );
    }
  };

  const pickWheelAt = (clientX, clientY) => {
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const r = rect.width / 2;
    const dx = clientX - (rect.left + r);
    const dy = clientY - (rect.top + r);
    const dist = Math.min(r, Math.sqrt(dx * dx + dy * dy));
    let hue = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (hue < 0) hue += 360;
    const sat = Math.max(0, Math.min(1, dist / r));
    const val = Math.max(0.35, activeHsv.v || 0.96);
    const { r: rr, g: gg, b: bb } = hsvToRgb(hue, sat, val);
    commitHex(rgbToHex(rr, gg, bb), 'custom-rgb');
  };

  const scrollStripBy = (deltaPx) => {
    stripScrollRef.current?.scrollBy({ left: deltaPx, behavior: 'smooth' });
  };

  // Compute wheel indicator position for current active color
  const radAngle = (activeHsv.h * Math.PI) / 180;
  const half = WHEEL_SIZE / 2;
  const thumbX = half + Math.cos(radAngle) * activeHsv.s * (half - 4);
  const thumbY = half + Math.sin(radAngle) * activeHsv.s * (half - 4);

  return (
    <div className="os85-ambient-root" aria-label="Ambient Lighting and Interior Light Design">
      {/* BMW OS 8.5 Cabin Light Design Preview Card */}
      <div className="os85-preview-card">
        <div
          className="os85-preview-glow"
          style={{
            background: resolved.enabled
              ? `radial-gradient(circle at 60% 58%, rgba(${activeRgb.r}, ${activeRgb.g}, ${activeRgb.b}, ${(0.48 * resolved.brightness).toFixed(2)}), transparent 68%)`
              : 'none',
          }}
        />
        <div
          className="os85-preview-blade"
          style={{
            background: resolved.enabled ? activeZoneHex : '#2a303d',
            boxShadow: resolved.enabled
              ? `0 0 ${Math.round(12 + resolved.brightness * 18)}px ${activeZoneHex}`
              : 'none',
            opacity: resolved.enabled ? 0.55 + resolved.brightness * 0.45 : 0.35,
          }}
        />
        <div className="os85-preview-meta">
          <div>
            <span className="os85-preview-kicker">AMBIENT LIGHTING / INTERIOR LIGHT DESIGN</span>
            <strong className="os85-preview-title">
              {resolved.enabled
                ? `${resolved.syncZones ? 'All Cabin Zones' : AMBIENT_ZONES.find((z) => z.id === activeZoneId)?.label} · ${activeZoneHex.toUpperCase()}`
                : 'Ambient Lighting Off'}
            </strong>
          </div>
          <div className="os85-preview-actions">
            <button
              type="button"
              aria-pressed={resolved.enabled}
              className={`os85-switch-btn ${resolved.enabled ? 'is-on' : ''}`}
              onClick={() =>
                onUpdateAmbient(
                  { enabled: !resolved.enabled },
                  !resolved.enabled
                    ? customization?.ambientLightingId === 'off'
                      ? 'm-tri'
                      : customization?.ambientLightingId
                    : 'off'
                )
              }
            >
              {resolved.enabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </div>

      {/* Horizontally Scrollable Colour Swatch Strip */}
      <div className="os85-section">
        <div className="section-label-row">
          <span className="section-label">Scroll Colour Spectrum</span>
          <span className="section-value">{activeZoneHex.toUpperCase()}</span>
        </div>

        <div className="os85-scroll-shell">
          <button
            type="button"
            className="os85-scroll-arrow"
            aria-label="Scroll colours left"
            onClick={() => scrollStripBy(-150)}
          >
            ‹
          </button>
          <div ref={stripScrollRef} className="os85-color-strip" role="listbox" aria-label="Ambient colour swatches">
            {AMBIENT_SPECTRUM_SWATCHES.map((sw) => {
              const selected = resolved.enabled && activeZoneHex === sw.hex;
              return (
                <button
                  key={sw.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  title={sw.label}
                  className={`os85-strip-swatch ${selected ? 'is-selected' : ''}`}
                  onClick={() => {
                    const presetMatch =
                      sw.id === 'm-tri'
                        ? 'm-tri'
                        : AMBIENT_LIGHT_PRESETS.find((p) => p.id !== 'm-tri' && p.primaryHex === sw.hex)?.id ||
                          'custom-rgb';
                    commitHex(sw.hex, resolved.syncZones ? presetMatch : 'custom-rgb');
                  }}
                >
                  <span className="os85-strip-dot" style={{ background: sw.swatch }} />
                  <span className="os85-strip-name">{sw.label.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="os85-scroll-arrow"
            aria-label="Scroll colours right"
            onClick={() => scrollStripBy(150)}
          >
            ›
          </button>
        </div>
      </div>

      {/* Full-Spectrum RGB Wheel + Direct HEX / R-G-B Input */}
      <div className="os85-wheel-grid">
        <div className="os85-wheel-wrap">
          <canvas
            ref={wheelCanvasRef}
            width={WHEEL_SIZE}
            height={WHEEL_SIZE}
            className="os85-wheel-canvas"
            aria-label="Interactive RGB spectrum colour wheel"
            onPointerDown={(e) => {
              draggingWheelRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              pickWheelAt(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (draggingWheelRef.current) pickWheelAt(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              draggingWheelRef.current = false;
            }}
          />
          <span
            className="os85-wheel-cursor"
            style={{
              left: `${thumbX}px`,
              top: `${thumbY}px`,
              background: activeZoneHex,
            }}
          />
        </div>

        <div className="os85-rgb-side">
          <div className="ambient-rgb-inputs">
            <input
              type="color"
              aria-label="Infotainment RGB colour picker"
              className="ambient-native-color"
              value={normalizeHexColor(activeZoneHex)}
              onChange={(e) => commitHex(e.target.value, 'custom-rgb')}
            />
            <input
              type="text"
              aria-label="Infotainment HEX colour code"
              className="ambient-hex-input"
              maxLength={7}
              value={hexDraft}
              onChange={(e) => {
                const val = e.target.value;
                setHexDraft(val);
                if (/^#?[0-9a-fA-F]{6}$/.test(val.trim())) {
                  commitHex(val, 'custom-rgb');
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && /^#?[0-9a-fA-F]{6}$/.test(hexDraft.trim())) {
                  commitHex(hexDraft, 'custom-rgb');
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
            ].map(([ch, label, val]) => (
              <label key={ch} className="ambient-rgb-channel">
                <span>{label}</span>
                <input
                  type="number"
                  min={0}
                  max={255}
                  aria-label={`Infotainment ${label} channel`}
                  value={val}
                  onChange={(e) => {
                    const next = { ...activeRgb, [ch]: e.target.value };
                    commitHex(rgbToHex(next.r, next.g, next.b), 'custom-rgb');
                  }}
                />
              </label>
            ))}
          </div>

          {/* Tone/Luminance Slider for Wheel (HSV Value 35%..100%) */}
          <div className="ambient-brightness-row">
            <div className="ambient-brightness-meta">
              <span>Tone Depth</span>
              <span>{Math.round((activeHsv.v || 1) * 100)}%</span>
            </div>
            <input
              type="range"
              min={35}
              max={100}
              step={2}
              aria-label="Colour lightness depth"
              className="window-slider"
              value={Math.round((activeHsv.v || 1) * 100)}
              onChange={(e) => {
                const nextV = Number(e.target.value) / 100;
                const { r: rr, g: gg, b: bb } = hsvToRgb(activeHsv.h, activeHsv.s, nextV);
                commitHex(rgbToHex(rr, gg, bb), 'custom-rgb');
              }}
            />
          </div>
        </div>
      </div>

      {/* Brightness & Zones Control Card */}
      <div className="ambient-rgb-card">
        <div className="ambient-brightness-row">
          <div className="ambient-brightness-meta">
            <span>LED Brightness</span>
            <span>{Math.round(resolved.brightness * 100)}%</span>
          </div>
          <input
            type="range"
            min={10}
            max={100}
            step={2}
            aria-label="Infotainment ambient brightness"
            className="window-slider"
            value={Math.round(resolved.brightness * 100)}
            onChange={(e) => onUpdateAmbient({ brightness: Number(e.target.value) / 100 })}
          />
        </div>

        <div className="ambient-toggle-row">
          <button
            type="button"
            aria-pressed={resolved.syncZones}
            className={`ambient-mini-btn ${resolved.syncZones ? 'is-active' : ''}`}
            onClick={() => {
              if (!resolved.syncZones) {
                const unified = normalizeHexColor(activeZoneHex, resolved.globalHex);
                onUpdateAmbient(
                  {
                    syncZones: true,
                    globalHex: unified,
                    zones: {
                      dashboard: unified,
                      frontDoors: unified,
                      rearDoors: unified,
                      console: resolved.isMTrack ? '#e22718' : unified,
                      footwells: unified,
                    },
                  },
                  resolved.isMTrack ? 'm-tri' : 'custom-rgb'
                );
              } else {
                onUpdateAmbient({ syncZones: false });
              }
            }}
          >
            {resolved.syncZones ? 'All Zones (Synchronized)' : 'Independent Zone Mode'}
          </button>
          <button
            type="button"
            className="ambient-mini-btn"
            onClick={() => onUpdateAmbient(DEFAULT_AMBIENT_SETTINGS, 'motorsport-red')}
          >
            Reset to Default
          </button>
        </div>

        <div className="ambient-zone-pills" role="group" aria-label="Cabin lighting zones">
          {AMBIENT_ZONES.map((zone) => {
            const selected = !resolved.syncZones && activeZoneId === zone.id;
            const zoneHex = resolved.zones[zone.id];
            return (
              <button
                key={zone.id}
                type="button"
                className={`ambient-zone-pill ${selected ? 'is-active' : ''}`}
                onClick={() => {
                  if (resolved.syncZones) {
                    onUpdateAmbient({ syncZones: false });
                  }
                  setActiveZoneId(zone.id);
                }}
              >
                <span className="ambient-zone-dot" style={{ background: zoneHex }} />
                <span>{zone.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
