import { useEffect, useState } from 'react';
import { subscribePerfMetrics } from '../../systems/performance/gpuPerformanceManager';
import {
  CAMERA_PRESETS,
  QUALITY_PRESETS,
  SEAT_PRESETS,
  STUDIO_THEMES,
  VEHICLE_SPEC,
} from '../../data/vehicleManifest';
import CustomizationPanel from '../customization/CustomizationPanel';
import InfotainmentMusicPanel from '../vehicle/InfotainmentMusicPanel';
import VehicleControlsPanel from '../vehicle/VehicleControlsPanel';

const DOOR_NAMES = {
  lf: 'Front Left (Driver) Door',
  rf: 'Front Right (Passenger) Door',
  lr: 'Rear Left Passenger Door',
  rr: 'Rear Right Passenger Door',
};

const COMPARTMENT_NAMES = {
  hood: 'Front Bonnet (Hood)',
  boot: 'Rear Boot (Dikki)',
};

function GpuPerfBadge() {
  const [perf, setPerf] = useState({ fps: 60, tier: 0, drawCalls: 0 });
  useEffect(() => subscribePerfMetrics(setPerf), []);
  return (
    <span
      className={`perf-badge ${perf.tier > 0 ? 'is-throttled' : ''}`}
      title={`Adaptive GPU Controller · Tier ${perf.tier} · ${perf.drawCalls} draw calls`}
    >
      {perf.fps} FPS
    </span>
  );
}

export default function ShowroomOverlay({
  activePreset,
  onSelectPreset,
  onSelectSeat,
  onExitVehicle,
  qualityId,
  onSelectQuality,
  studioThemeId,
  onSelectStudioTheme,
  vehicleReport,
  customization,
  onUpdateCustomization,
  onUpdateAmbient,
  onResetSection,
  onResetAll,
  sim,
}) {
  const [activeDrawer, setActiveDrawer] = useState('controls');
  const [infotainmentSection, setInfotainmentSection] = useState('media');

  useEffect(() => {
    if (sim?.ambientDrawerTrigger) {
      setActiveDrawer('music');
      setInfotainmentSection('ambient');
    }
  }, [sim?.ambientDrawerTrigger]);

  useEffect(() => {
    if (sim?.spotify?.oauthDrawerTrigger) {
      setActiveDrawer('music');
      setInfotainmentSection('media');
    }
  }, [sim?.spotify?.oauthDrawerTrigger]);

  const toggleDrawer = (drawerName) => {
    setActiveDrawer((prev) => (prev === drawerName ? null : drawerName));
  };

  const activePresetObj = CAMERA_PRESETS.find((p) => p.id === activePreset) || CAMERA_PRESETS[0];
  const isInteriorCamera = Boolean(sim?.activeSeat) || activePresetObj.group === 'interior';
  const exteriorPresets = CAMERA_PRESETS.filter((p) => p.group !== 'interior');
  const interiorPresets = CAMERA_PRESETS.filter((p) => p.group === 'interior');
  const visiblePresets = isInteriorCamera ? interiorPresets : exteriorPresets;

  const isFreeCamera = sim?.cameraMode === 'free';
  const curTrack =
    sim?.activePlaylistTracks?.[sim.music.trackIndex % (sim?.activePlaylistTracks?.length || 1)];

  const handleToggleCabinMode = () => {
    if (isInteriorCamera) {
      onExitVehicle();
    } else {
      onSelectSeat('driver');
    }
  };

  return (
    <div className={`showroom-hud theme-${studioThemeId}`}>
      {/* Top Bar */}
      <header className="hud-topbar">
        <div className="brand-block">
          <div className="m-stripes" aria-hidden="true">
            <span className="m-stripe m-blue" />
            <span className="m-stripe m-navy" />
            <span className="m-stripe m-red" />
          </div>
          <div>
            <p className="brand-kicker">THE M5 EXPERIENCE</p>
            <h1 className="brand-title">
              {VEHICLE_SPEC.model} <span className="brand-year">{VEHICLE_SPEC.year}</span>
            </h1>
          </div>
        </div>

        <div className="hud-actions">
          {/* Camera Mode: Orbit vs Free Walk */}
          {sim && (
            <div className="quality-switcher" role="group" aria-label="Camera mode">
              <span className="control-label">CAM</span>
              <button
                type="button"
                className={`pill-btn ${!isFreeCamera ? 'is-active' : ''}`}
                onClick={() => sim.setCameraMode('orbit')}
              >
                Orbit
              </button>
              <button
                type="button"
                className={`pill-btn ${isFreeCamera ? 'is-active' : ''}`}
                onClick={() => {
                  sim.setActiveSeat(null);
                  sim.setCameraMode('free');
                }}
              >
                Free Walk
              </button>
            </div>
          )}

          <div className="quality-switcher" role="group" aria-label="Studio backdrop">
            <span className="control-label">STUDIO</span>
            {Object.values(STUDIO_THEMES).map((theme) => (
              <button
                key={theme.id}
                type="button"
                className={`pill-btn ${studioThemeId === theme.id ? 'is-active' : ''}`}
                onClick={() => onSelectStudioTheme(theme.id)}
              >
                {theme.label}
              </button>
            ))}
          </div>

          <div className="quality-switcher" role="group" aria-label="Graphics quality">
            <span className="control-label">GPU</span>
            {Object.values(QUALITY_PRESETS).map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`pill-btn ${qualityId === preset.id ? 'is-active' : ''}`}
                onClick={() => onSelectQuality(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <GpuPerfBadge />

          {sim && (
            <button
              type="button"
              className="pill-btn registry-toggle"
              onClick={sim.toggleMuteAll}
              title={sim.soundMuted ? 'Unmute Audio' : 'Mute Audio'}
            >
              {sim.soundMuted ? 'Sound Off' : 'Audio On'}
            </button>
          )}

          <button
            type="button"
            className={`pill-btn registry-toggle ${activeDrawer === 'controls' ? 'is-active' : ''}`}
            onClick={() => toggleDrawer('controls')}
          >
            {activeDrawer === 'controls' ? 'Hide Controls' : 'Vehicle Controls'}
          </button>

          <button
            type="button"
            className={`pill-btn registry-toggle ${activeDrawer === 'music' ? 'is-active' : ''}`}
            onClick={() => toggleDrawer('music')}
          >
            {activeDrawer === 'music' ? 'Hide Infotainment' : 'Infotainment'}
          </button>

          <button
            type="button"
            className={`pill-btn registry-toggle ${activeDrawer === 'customizer' ? 'is-active' : ''}`}
            onClick={() => toggleDrawer('customizer')}
          >
            {activeDrawer === 'customizer' ? 'Hide Customizer' : 'Customize'}
          </button>

          {vehicleReport && (
            <button
              type="button"
              className={`pill-btn registry-toggle ${activeDrawer === 'registry' ? 'is-active' : ''}`}
              onClick={() => toggleDrawer('registry')}
            >
              {activeDrawer === 'registry' ? 'Hide Info' : 'Specs'}
            </button>
          )}
        </div>
      </header>

      {/* Contextual Floating Hints & Interactive Notifications */}
      {sim?.hoveredDoor && (
        <div className="contextual-toast">
          <span>
            {DOOR_NAMES[sim.hoveredDoor]} — Click to{' '}
            {sim.doors[sim.hoveredDoor] ? 'Close' : 'Open'}
          </span>
        </div>
      )}
      {!sim?.hoveredDoor && sim?.hoveredCompartment && (
        <div className="contextual-toast">
          <span>
            {COMPARTMENT_NAMES[sim.hoveredCompartment]} — Click to{' '}
            {sim.compartments?.[sim.hoveredCompartment] ? 'Close' : 'Open'}
          </span>
        </div>
      )}

      {isFreeCamera && (
        <div className="free-cam-help">
          Free Exploration · Drag to look · WASD / Arrows to move · Q / E up/down · Shift fast · Scroll zoom
        </div>
      )}

      {/* Drawers (at most one open cleanly on right side) */}
      {vehicleReport && (
        <VehicleControlsPanel
          isOpen={activeDrawer === 'controls'}
          sim={sim}
          onSelectSeat={onSelectSeat}
          onExitVehicle={onExitVehicle}
        />
      )}

      {vehicleReport && (
        <InfotainmentMusicPanel
          isOpen={activeDrawer === 'music'}
          sim={sim}
          customization={customization}
          onUpdateAmbient={onUpdateAmbient}
          section={infotainmentSection}
          onChangeSection={setInfotainmentSection}
        />
      )}

      {vehicleReport && (
        <CustomizationPanel
          isOpen={activeDrawer === 'customizer'}
          customization={customization}
          onUpdate={onUpdateCustomization}
          onResetSection={onResetSection}
          onResetAll={onResetAll}
          onFocusWheel={() => onSelectPreset('wheel')}
          onFocusBonnet={() => onSelectPreset('bonnet')}
          onFocusMirror={() => onSelectPreset('mirror')}
          onFocusInterior={(presetId) => onSelectPreset(presetId || 'cockpit')}
        />
      )}

      {activeDrawer === 'registry' && vehicleReport && (
        <aside className="registry-drawer" aria-label="Vehicle asset registry">
          <div className="registry-header">
            <span>G90 GLB Inspection &amp; Material Zones</span>
            <span className="registry-badge">Phase 4 Live</span>
          </div>
          <div className="registry-stats">
            <div>
              <span className="stat-label">Dimensions (W × H × L)</span>
              <span className="stat-val">
                {vehicleReport.bounds.size.map((n) => n.toFixed(2)).join('m × ')}m
              </span>
            </div>
            <div>
              <span className="stat-label">Meshes / Vertices</span>
              <span className="stat-val">
                {vehicleReport.stats.meshCount.toLocaleString()} /{' '}
                {vehicleReport.stats.totalVertices.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="stat-label">Materials / Shadow Casters</span>
              <span className="stat-val">
                {vehicleReport.stats.uniqueMaterialCount} / {vehicleReport.stats.shadowCasters}
              </span>
            </div>
          </div>
          <div className="registry-zones">
            {Object.entries(vehicleReport.zones).map(([zone, info]) => (
              <div key={zone} className="zone-row">
                <span className="zone-name">{zone}</span>
                <span className="zone-meta">
                  {info.meshCount} meshes · {info.materialCount} mats
                </span>
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* Contextual 4-Seat Bar when Inside Cabin */}
      {isInteriorCamera && sim && (
        <div className="seat-switcher-bar" role="group" aria-label="Four-seat selector">
          <span className="seat-bar-label">SEAT</span>
          {SEAT_PRESETS.map((seat) => (
            <button
              key={seat.id}
              type="button"
              className={`camera-btn ${sim.activeSeat === seat.id ? 'is-active' : ''}`}
              onClick={() => onSelectSeat(seat.id)}
            >
              {seat.shortLabel}
            </button>
          ))}
          <span className="camera-divider" aria-hidden="true" />
          <button type="button" className="camera-btn camera-mode-toggle is-interior" onClick={onExitVehicle}>
            Exit Vehicle
          </button>
        </div>
      )}

      {/* Bottom Bar */}
      <footer className="hud-bottombar">
        <div className="spec-strip">
          {sim?.engineOn ? (
            <>
              <span>{sim.speedKmh} km/h</span>
              <span className="dot" aria-hidden="true" />
              <span>{sim.rpm} RPM</span>
              <span className="dot" aria-hidden="true" />
              <span>{sim.driveMode.replace('_', ' ')}</span>
              {sim.boostActive && (
                <>
                  <span className="dot" aria-hidden="true" />
                  <span style={{ color: '#ff6d59', fontWeight: 700 }}>
                    BOOST ON
                  </span>
                </>
              )}
            </>
          ) : (
            <>
              <span>{VEHICLE_SPEC.powertrain}</span>
              <span className="dot" aria-hidden="true" />
              <span>{VEHICLE_SPEC.output}</span>
              {curTrack && sim?.music?.isPlaying && (
                <>
                  <span className="dot" aria-hidden="true" />
                  <span style={{ color: '#1ed760' }}>♪ {curTrack.title}</span>
                </>
              )}
            </>
          )}
        </div>

        <nav className="camera-bar" aria-label="Camera angles">
          <button
            type="button"
            className={`camera-btn camera-mode-toggle ${isInteriorCamera ? 'is-interior' : ''}`}
            onClick={handleToggleCabinMode}
          >
            {isInteriorCamera ? 'Exit Vehicle' : 'Enter Driver Seat'}
          </button>
          <span className="camera-divider" aria-hidden="true" />
          {visiblePresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`camera-btn ${!sim?.activeSeat && activePreset === preset.id ? 'is-active' : ''}`}
              onClick={() => onSelectPreset(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </nav>

        <p className="orbit-hint">
          {isFreeCamera
            ? 'Free Cam · Drag Look · WASD Move'
            : 'Click doors / screens to interact'}
        </p>
      </footer>
    </div>
  );
}
