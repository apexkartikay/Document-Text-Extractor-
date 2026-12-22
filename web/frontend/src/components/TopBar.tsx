import { FileText } from 'lucide-react';
import type { HealthResponse } from '../types';

interface TopBarProps {
  health: HealthResponse | null;
  healthError: string | null;
}

export function TopBar({ health, healthError }: TopBarProps) {
  const isOk = Boolean(health && health.status === 'ok' && !healthError);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand-mark">
          <FileText size={17} strokeWidth={1.8} />
          <span>Document Text Extractor</span>
        </div>
        <div className="brand-divider" />
        <span className="brand-subtitle">Hybrid PDF &amp; Image Extraction</span>
      </div>

      <div className="topbar-right">
        <div className="health-pill mono" title={healthError || (health ? `Python ${health.python}` : 'Checking API...')}>
          <span className={`status-dot ${isOk ? 'ok' : healthError ? 'error' : ''}`} />
          <span>{isOk ? 'Ready' : healthError ? 'API Offline' : 'Connecting'}</span>
        </div>
      </div>
    </header>
  );
}
