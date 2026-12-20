import { Component } from 'react';
import { BMW_M5_MODEL_PATH } from '../../data/vehicleManifest';

export class ModelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    this.props.onError?.(error);
  }

  render() {
    if (this.state.error) {
      return null;
    }
    return this.props.children;
  }
}

export default function ErrorFallback({ error, onRetry }) {
  if (!error) return null;

  return (
    <div className="error-overlay" role="alert">
      <div className="error-card">
        <div className="m-stripes" aria-hidden="true">
          <span className="m-stripe m-blue" />
          <span className="m-stripe m-navy" />
          <span className="m-stripe m-red" />
        </div>
        <p className="error-kicker">VEHICLE ASSET LOAD ERROR</p>
        <h2 className="error-title">Unable to Load BMW M5 G90</h2>
        <p className="error-body">
          The 3D vehicle file at <code>{BMW_M5_MODEL_PATH}</code> could not be loaded or initialized.
          No fallback substitute will be rendered.
        </p>
        <p className="error-detail">{error.message || String(error)}</p>
        {onRetry && (
          <button type="button" className="retry-button" onClick={onRetry}>
            Retry Loading
          </button>
        )}
      </div>
    </div>
  );
}

