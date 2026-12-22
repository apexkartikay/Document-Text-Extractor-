import { X } from 'lucide-react';
import type { EngineStatusResponse, ImplBadge } from '../types';

interface EngineDrawerProps {
  open: boolean;
  onClose: () => void;
  status: EngineStatusResponse | null;
}

export function BadgeTag({ badge }: { badge: ImplBadge }) {
  return <span className={`badge badge-${badge}`}>{badge}</span>;
}

export function EngineDrawer({ open, onClose, status }: EngineDrawerProps) {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()} aria-label="Engine Status">
        <div className="drawer-header">
          <div>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Engine Status</h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
              Implementation audit of IDP-420 components
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close drawer">
            <X size={15} />
          </button>
        </div>

        <div className="drawer-body">
          {status?.weights_notice && (
            <div className="alert-note mono">{status.weights_notice}</div>
          )}

          {!status && (
            <div className="empty-state">Loading engine diagnostics...</div>
          )}

          {status?.components.map((item) => (
            <div key={item.component} className="component-row">
              <div className="component-row-top">
                <strong style={{ fontSize: 13 }}>{item.component}</strong>
                <BadgeTag badge={item.status} />
              </div>
              <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                {item.category}
              </span>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                {item.details}
              </p>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
