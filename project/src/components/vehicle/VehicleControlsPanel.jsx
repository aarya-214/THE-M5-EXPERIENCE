import { useRef } from 'react';
import { DRIVE_MODES } from '../../systems/vehicle/useVehicleSimulation';
import { SEAT_PRESETS } from '../../data/vehicleManifest';

export default function VehicleControlsPanel({ isOpen, sim, onSelectSeat, onExitVehicle }) {
  const pedalDownAtRef = useRef(0);
  const pedalHeldLongRef = useRef(false);
  const brakeDownAtRef = useRef(0);
  const brakeHeldLongRef = useRef(false);

  if (!isOpen || !sim) return null;

  const gearDisplay =
    sim.gear === 'D' || sim.gear === 'S' ? `${sim.gear}${sim.gearNum}` : sim.gear;

  return (
    <aside className="customizer-drawer" aria-label="BMW M5 G90 Interactive Vehicle Controls">
      <div className="customizer-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <p className="customizer-kicker">M5 COCKPIT &amp; SYSTEMS</p>
            <h2 className="customizer-title">Interactive Vehicle Controls</h2>
          </div>
          <button
            type="button"
            className={`engine-start-btn ${sim.engineOn ? 'is-running' : ''} ${
              sim.engineStarting ? 'is-starting' : ''
            }`}
            onClick={sim.toggleEngine}
            title="Start or Stop S68 TwinPower V8 Engine"
          >
            {sim.engineStarting ? '...' : sim.engineOn ? 'STOP' : 'START'}
          </button>
        </div>

        {/* Live Telemetry Readout Strip */}
        <div className="telemetry-strip">
          <div className="telemetry-cell">
            <span className="tele-lbl">SPEED</span>
            <span className="tele-val">{sim.speedKmh} <small>km/h</small></span>
          </div>
          <div className="telemetry-cell">
            <span className="tele-lbl">RPM</span>
            <span className="tele-val">{sim.rpm}</span>
          </div>
          <div className="telemetry-cell">
            <span className="tele-lbl">GEAR</span>
            <span className="tele-val">{gearDisplay}</span>
          </div>
          <div className="telemetry-cell">
            <span className="tele-lbl">BOOST</span>
            <span className={`tele-val ${sim.boostActive ? 'is-boost' : ''}`}>
              {sim.boostActive ? 'ON' : 'OFF'}
            </span>
          </div>
        </div>
      </div>

      <div className="customizer-body">
        {/* 1. Performance & Gearbox */}
        <div className="customizer-section">
          <div className="section-label-row">
            <span className="section-label">Gearbox &amp; Performance (Simulated)</span>
            <span className="section-value">{sim.engineOn ? 'Active' : 'Engine Off'}</span>
          </div>

          <div className="finish-grid finish-grid-5">
            {['P', 'R', 'N', 'D', 'S'].map((g) => (
              <button
                key={g}
                type="button"
                className={`finish-pill ${sim.gear === g ? 'is-active' : ''}`}
                disabled={!sim.engineOn && g !== 'P'}
                onClick={() => sim.changeGear(g)}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="finish-grid" style={{ marginTop: 8 }}>
            {DRIVE_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`finish-pill ${sim.driveMode === m.id ? 'is-active' : ''}`}
                onClick={() => sim.setDriveMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Throttle / Rev / Brake / M Boost Pedals */}
          <div className="pedal-row" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="pedal-btn is-throttle"
              disabled={!sim.engineOn}
              onPointerDown={() => {
                pedalDownAtRef.current = Date.now();
                pedalHeldLongRef.current = false;
                sim.setThrottle(1);
              }}
              onPointerUp={() => {
                if (Date.now() - pedalDownAtRef.current >= 210) {
                  pedalHeldLongRef.current = true;
                }
                sim.setThrottle(0);
              }}
              onPointerLeave={() => sim.setThrottle(0)}
              onPointerCancel={() => sim.setThrottle(0)}
              onClick={() => {
                if (!pedalHeldLongRef.current && (sim.gear === 'P' || sim.gear === 'N')) {
                  sim.triggerRevPulse();
                }
                pedalHeldLongRef.current = false;
              }}
            >
              {sim.gear === 'P' || sim.gear === 'N' ? 'Hold / Click: Rev V8' : 'Hold: Accelerate'}
            </button>
            <button
              type="button"
              className={`pedal-btn is-brake ${sim.braking ? 'is-pressed' : ''}`}
              onPointerDown={() => {
                brakeDownAtRef.current = Date.now();
                brakeHeldLongRef.current = false;
                sim.setBraking(true);
              }}
              onPointerUp={() => {
                if (Date.now() - brakeDownAtRef.current >= 210) {
                  brakeHeldLongRef.current = true;
                  sim.setBraking(false);
                }
              }}
              onPointerLeave={() => {
                if (Date.now() - brakeDownAtRef.current >= 210) sim.setBraking(false);
              }}
              onClick={() => {
                if (!brakeHeldLongRef.current) {
                  sim.setBraking((b) => !b);
                }
                brakeHeldLongRef.current = false;
              }}
            >
              Brake {sim.braking ? 'ON' : ''}
            </button>
            <button
              type="button"
              className={`pedal-btn is-boost ${sim.boostActive ? 'is-active' : ''}`}
              disabled={!sim.engineOn}
              aria-pressed={Boolean(sim.boostActive)}
              onClick={sim.activateBoost}
            >
              {sim.boostActive ? 'M Boost: ON' : 'M Boost: OFF'}
            </button>
          </div>
        </div>

        {/* 2. Exterior Lights & Signals */}
        <div className="customizer-section" style={{ marginTop: 16 }}>
          <div className="section-label-row">
            <span className="section-label">Headlights &amp; Signals</span>
            <span className="section-value">{sim.headlightMode.toUpperCase()}</span>
          </div>
          <div className="finish-grid">
            {[
              ['off', 'Off'],
              ['parking', 'Parking'],
              ['low', 'Low Beam'],
              ['high', 'High Beam'],
            ].map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                className={`finish-pill ${sim.headlightMode === id ? 'is-active' : ''}`}
                onClick={() => sim.setHeadlightMode(id)}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="finish-grid finish-grid-4" style={{ marginTop: 8 }}>
            {[
              ['left', '◀ Left'],
              ['hazard', '⚠ Hazard'],
              ['right', 'Right ▶'],
              ['none', 'Off'],
            ].map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                className={`finish-pill ${sim.indicator === id ? 'is-active' : ''}`}
                onClick={() => sim.setIndicator(id)}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="finish-grid" style={{ marginTop: 8 }}>
            <button
              type="button"
              className={`finish-pill ${sim.wipersOn ? 'is-active' : ''}`}
              onClick={() => sim.setWipersOn((w) => !w)}
            >
              Wipers: {sim.wipersOn ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              className={`finish-pill ${sim.interiorDomeLight ? 'is-active' : ''}`}
              onClick={() => sim.setInteriorDomeLight((d) => !d)}
            >
              Dome Light: {sim.interiorDomeLight ? 'Bright' : 'Auto'}
            </button>
          </div>
        </div>

        {/* 3. Four Doors & Side Windows */}
        <div className="customizer-section" style={{ marginTop: 16 }}>
          <div className="section-label-row">
            <span className="section-label">Four-Door Access &amp; Glass</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="focus-btn" onClick={() => sim.setAllDoors(true)}>
                Open All
              </button>
              <button type="button" className="focus-btn" onClick={() => sim.setAllDoors(false)}>
                Close All
              </button>
            </div>
          </div>

          <div className="finish-grid">
            {[
              ['lf', 'Driver (FL)'],
              ['rf', 'Passenger (FR)'],
              ['lr', 'Rear Left (RL)'],
              ['rr', 'Rear Right (RR)'],
            ].map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                className={`finish-pill ${sim.doors[id] ? 'is-active' : ''}`}
                onClick={() => sim.toggleDoor(id)}
              >
                {lbl}: {sim.doors[id] ? 'Open' : 'Shut'}
              </button>
            ))}
          </div>

          <div className="finish-grid" style={{ marginTop: 8 }}>
            <button
              type="button"
              className={`finish-pill ${sim.compartments?.hood ? 'is-active' : ''}`}
              onClick={() => sim.toggleCompartment?.('hood')}
            >
              Front Bonnet: {sim.compartments?.hood ? 'Open' : 'Shut'}
            </button>
            <button
              type="button"
              className={`finish-pill ${sim.compartments?.boot ? 'is-active' : ''}`}
              onClick={() => sim.toggleCompartment?.('boot')}
            >
              Rear Boot (Dikki): {sim.compartments?.boot ? 'Open' : 'Shut'}
            </button>
          </div>

          <div className="section-label-row" style={{ marginTop: 10, marginBottom: 4 }}>
            <span className="section-label">Front / Rear Side Windows Drop</span>
            <span className="section-value">{Math.round((sim.windows.lf || 0) * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={sim.windows.lf}
            aria-label="Side windows roll level"
            className="window-slider"
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              for (const id of ['lf', 'rf', 'lr', 'rr']) {
                sim.setWindowLevel(id, val);
              }
            }}
          />
        </div>

        {/* 4. Four-Seat Cabin Selection */}
        <div className="customizer-section" style={{ marginTop: 16 }}>
          <div className="section-label-row">
            <span className="section-label">Four-Seat Experience</span>
            {sim.activeSeat && (
              <button type="button" className="focus-btn" onClick={onExitVehicle}>
                Exit Vehicle
              </button>
            )}
          </div>
          <div className="finish-grid">
            {SEAT_PRESETS.map((seat) => (
              <button
                key={seat.id}
                type="button"
                className={`finish-pill ${sim.activeSeat === seat.id ? 'is-active' : ''}`}
                onClick={() => onSelectSeat(seat.id)}
              >
                {seat.shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
