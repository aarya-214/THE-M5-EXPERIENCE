import { useProgress } from '@react-three/drei';

export default function LoadingScreen({ visible }) {
  const { active, progress, item } = useProgress();

  if (!visible) return null;

  const pct = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div className={`loading-overlay ${!visible && !active ? 'is-hidden' : ''}`} role="status" aria-live="polite">
      <div className="loading-card">
        <div className="m-stripes" aria-hidden="true">
          <span className="m-stripe m-blue" />
          <span className="m-stripe m-navy" />
          <span className="m-stripe m-red" />
        </div>
        <p className="loading-kicker">THE M5 EXPERIENCE</p>
        <h2 className="loading-title">Preparing BMW M5 G90</h2>
        <div className="loading-bar-track">
          <div className="loading-bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="loading-meta">
          <span>{item ? 'Loading 3D vehicle asset…' : 'Initializing showroom…'}</span>
          <span>{pct}%</span>
        </div>
      </div>
    </div>
  );
}

